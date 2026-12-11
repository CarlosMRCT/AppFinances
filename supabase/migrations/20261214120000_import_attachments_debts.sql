-- =====================================================================
-- Importar & Dívidas: importação de extrato, anexos e dívidas.
--
-- Importação
-- - Extrato da conta: o app grava os lançamentos direto em transactions
--   (insert único, atômico), já realizados e conferidos (reconciled).
-- - Fatura do cartão (import_card_bill): cada linha vira uma compra no
--   cartão. "Parcela 2/4" na fatura de M = compra de 4 parcelas cuja
--   primeira fatura foi M - 1; só a parcela da fatura e as seguintes ganham
--   lançamento (as anteriores são de antes do app). A parcela importada
--   entra conferida.
-- - Histórico de categorias (import_category_history): descrições já
--   lançadas com a categoria usada, para sugerir na pré-visualização.
--
-- Anexos (Storage)
-- - Bucket privado "attachments". Caminho: household_id/AAAA/MM/arquivo.
-- - Policies: só membros da casa do primeiro segmento do caminho.
-- - Linha em attachments sem lançamento e não arquivada = "A classificar".
--
-- Dívidas e alívio (debts_overview)
-- - Dívidas com parcelas pagas pelo mês atual (calculado, nunca coluna).
-- - Linha do tempo "Quando as parcelas acabam": mês da última parcela de
--   cada dívida ativa e de cada parcelamento do cartão, com o valor que
--   deixa de sair. Parcela de terceiro (ex.: Mãe) aparece, mas não conta
--   como alívio de ninguém da casa.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Anexos: nome do arquivo, arquivado e vínculo com lançamento da mesma casa
-- ---------------------------------------------------------------------
alter table public.attachments
  add column file_name text check (char_length(trim(file_name)) between 1 and 200),
  -- Documento que só fica guardado (ex.: contracheque), fora de "A classificar".
  add column archived boolean not null default false,
  add constraint attachments_path_in_household
    check (storage_path like household_id::text || '/%');

-- O lançamento do anexo precisa ser da mesma casa (FK composta).
alter table public.transactions
  add constraint transactions_id_household_key unique (id, household_id);

alter table public.attachments
  drop constraint attachments_transaction_id_fkey,
  add constraint attachments_transaction_id_fkey
    foreign key (transaction_id, household_id)
    references public.transactions (id, household_id)
    on delete set null (transaction_id);

create index attachments_household_created_idx on public.attachments (household_id, created_at desc);
create index attachments_transaction_idx on public.attachments (transaction_id);

-- ---------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Casa dona de um objeto: primeiro segmento do caminho, se for um uuid.
create function public.storage_household_id(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then split_part(p_name, '/', 1)::uuid
  end;
$$;

create policy "attachments_objects_select_member" on storage.objects
  for select to authenticated
  using (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)));

-- Só aceita o formato household_id/AAAA/MM/arquivo.
create policy "attachments_objects_insert_member" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and public.is_household_member(public.storage_household_id(name))
    and name ~ '^[0-9a-f-]{36}/[0-9]{4}/(0[1-9]|1[0-2])/[^/]+$'
  );

create policy "attachments_objects_update_member" on storage.objects
  for update to authenticated
  using (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)))
  with check (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)));

create policy "attachments_objects_delete_member" on storage.objects
  for delete to authenticated
  using (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)));

-- ---------------------------------------------------------------------
-- Importação
-- ---------------------------------------------------------------------

-- Descrições já lançadas (últimos 400 dias) com a categoria e quantas vezes
-- foram usadas. O app normaliza a descrição e escolhe a mais usada.
create function public.import_category_history()
returns table (
  description text,
  kind public.transaction_kind,
  category_id uuid,
  uses integer
)
language sql
stable
set search_path = ''
as $$
  select min(t.description), t.kind, t.category_id, count(*)::integer
  from public.transactions t
  where t.household_id = public.my_household_id()
    and t.category_id is not null
    and t.kind in ('income', 'expense')
    and t.date >= public.today_sao_paulo() - 400
  group by lower(t.description), t.kind, t.category_id
  order by count(*) desc
  limit 2000;
$$;

-- Importa linhas da fatura de um cartão. p_items é um array de:
-- { description, amount_cents, date, number, installments, category_id,
--   responsible, third_party_id }
-- amount_cents = valor da parcela (positivo). Tudo ou nada.
-- Retorna quantas linhas viraram compra (as que já existiam são puladas).
create function public.import_card_bill(
  p_card_id uuid,
  p_bill_month public.month_key,
  p_items jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_card public.credit_cards := public.my_card(p_card_id);
  v_item jsonb;
  v_description text;
  v_amount bigint;
  v_date date;
  v_number integer;
  v_installments integer;
  v_first public.month_key;
  v_responsible public.card_responsible;
  v_third_party uuid;
  v_category uuid;
  v_purchase uuid;
  v_count integer := 0;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'nothing_to_import' using errcode = 'P0001';
  end if;

  -- Serializa duas importações da mesma fatura.
  perform 1 from public.credit_cards where id = v_card.id for update;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_description := trim(coalesce(v_item ->> 'description', ''));
    v_amount := (v_item ->> 'amount_cents')::bigint;
    v_date := (v_item ->> 'date')::date;
    v_number := coalesce((v_item ->> 'number')::integer, 1);
    v_installments := coalesce((v_item ->> 'installments')::integer, 1);
    v_responsible := coalesce(v_item ->> 'responsible', 'owner')::public.card_responsible;
    v_category := nullif(v_item ->> 'category_id', '')::uuid;
    v_third_party := null;

    if char_length(v_description) not between 1 and 110 then
      raise exception 'invalid_description' using errcode = 'P0001';
    end if;
    if v_amount is null or v_amount <= 0 then
      raise exception 'invalid_amount' using errcode = 'P0001';
    end if;
    if v_installments not between 1 and 72 or v_number not between 1 and v_installments then
      raise exception 'invalid_installments' using errcode = 'P0001';
    end if;
    if v_date is null then
      raise exception 'invalid_date' using errcode = 'P0001';
    end if;
    if v_category is not null and not exists (
      select 1 from public.categories where id = v_category and household_id = v_card.household_id and kind = 'expense'
    ) then
      raise exception 'invalid_category' using errcode = 'P0001';
    end if;
    if v_responsible = 'third_party' then
      v_third_party := coalesce(nullif(v_item ->> 'third_party_id', '')::uuid, public.default_third_party(v_card.household_id));
    end if;

    v_first := public.add_months(p_bill_month, -(v_number - 1));

    -- A mesma compra já cadastrada (pelo fluxo do cartão ou importação anterior).
    if exists (
      select 1 from public.card_purchases p
      where p.card_id = v_card.id
        and lower(p.description) = lower(v_description)
        and p.installment_cents = v_amount
        and p.installments = v_installments
        and p.first_bill_month = v_first
    ) then
      continue;
    end if;

    insert into public.card_purchases (
      household_id, card_id, description, installment_cents, installments, first_bill_month,
      category_id, responsible, third_party_id, purchase_date
    )
    values (
      v_card.household_id, v_card.id, v_description, v_amount, v_installments, v_first,
      v_category, v_responsible, v_third_party, v_date
    )
    returning id into v_purchase;

    -- Parcelas geradas pelo trigger. Lançamento só da parcela importada em diante.
    insert into public.transactions (
      household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
      category_id, payment_method, status, scope, owner_share_pct, third_party_id, card_installment_id,
      reconciled
    )
    select
      v_card.household_id, v_card.owner_id, v_card.owner_id, 'expense',
      public.installment_label(v_description, i.number, v_installments),
      i.amount_cents,
      case when i.number = v_number then v_date else public.month_day(i.bill_month, v_card.closing_day) end,
      i.bill_month,
      v_category, 'credit', 'done',
      case when v_responsible = 'shared' then 'shared' else 'personal' end::public.expense_scope,
      case when v_responsible = 'shared' then 50 end,
      v_third_party, i.id,
      i.number = v_number
    from public.card_installments i
    where i.purchase_id = v_purchase and i.number >= v_number;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- Dívidas e "Quando as parcelas acabam"
-- ---------------------------------------------------------------------

-- Meses de a até b ('2026-12' -> '2027-02' = 2).
create function public.month_diff(p_from public.month_key, p_to public.month_key)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (split_part(p_to, '-', 1)::integer * 12 + split_part(p_to, '-', 2)::integer)
       - (split_part(p_from, '-', 1)::integer * 12 + split_part(p_from, '-', 2)::integer);
$$;

-- Dívidas da visão e linha do tempo do alívio. p_person nulo = Casal.
-- Na visão de uma pessoa: dívidas dela; parcelamentos dos cartões dela
-- (os de terceiros entram só como etiqueta) e a parte dela dos do Casal.
create function public.debts_overview(p_person uuid default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_month public.month_key := public.current_month_key();
  v_debts jsonb;
  v_timeline jsonb;
begin
  perform public.assert_person_in_household(v_household, p_person);

  with d as (
    select
      d.*,
      public.add_months(d.first_month, d.installments - 1) as last_month,
      case when d.status = 'paid' then d.installments
           else least(d.installments, greatest(0, public.month_diff(d.first_month, v_month) + 1))
      end as paid_count
    from public.debts d
    where d.household_id = v_household
      and (p_person is null or d.owner_id = p_person)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'owner_id', owner_id,
    'name', name,
    'total_cents', total_cents,
    'installment_cents', installment_cents,
    'installments', installments,
    'first_month', first_month,
    'last_month', last_month,
    'paid_count', paid_count,
    'remaining_cents', case when status = 'paid' then 0
                            else greatest(total_cents - installment_cents * paid_count, 0) end,
    'status', status,
    'paid_month', case when paid_at is not null
                       then to_char(paid_at at time zone 'America/Sao_Paulo', 'YYYY-MM') end
  ) order by (status = 'paid'), last_month, created_at), '[]'::jsonb)
  into v_debts
  from d;

  with items as (
    select
      'debt'::text as source,
      d.id,
      d.name as label,
      d.installments,
      public.add_months(d.first_month, d.installments - 1) as last_month,
      d.installment_cents::bigint as amount_cents,
      null::text as third_party_name,
      true as counts
    from public.debts d
    where d.household_id = v_household
      and d.status = 'active'
      and (p_person is null or d.owner_id = p_person)
    union all
    select
      'card',
      p.id,
      p.description,
      p.installments,
      public.add_months(p.first_bill_month, p.installments - 1),
      case when p.responsible = 'shared'
           then public.person_share_cents(p.installment_cents, 'shared', c.owner_id, 50::smallint, p_person)
           else p.installment_cents end,
      tp.name,
      p.responsible <> 'third_party'
    from public.card_purchases p
    join public.credit_cards c on c.id = p.card_id
    left join public.third_parties tp on tp.id = p.third_party_id
    where p.household_id = v_household
      and p.installments > 1
      and (p_person is null or c.owner_id = p_person or p.responsible = 'shared')
  ),
  months as (
    select
      last_month,
      coalesce(sum(amount_cents) filter (where counts), 0)::bigint as relief_cents,
      jsonb_agg(jsonb_build_object(
        'source', source,
        'id', id,
        'label', label,
        'installments', installments,
        'amount_cents', amount_cents,
        'third_party_name', third_party_name,
        'counts', counts
      ) order by counts desc, amount_cents desc, label) as items
    from items
    where last_month >= v_month
    group by last_month
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'month', last_month,
    'relief_cents', relief_cents,
    'items', items
  ) order by last_month), '[]'::jsonb)
  into v_timeline
  from months;

  return jsonb_build_object('current_month', v_month, 'debts', v_debts, 'timeline', v_timeline);
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.storage_household_id(text) from public, anon;
revoke execute on function public.import_category_history() from public, anon;
revoke execute on function public.import_card_bill(uuid, public.month_key, jsonb) from public, anon;
revoke execute on function public.month_diff(public.month_key, public.month_key) from public, anon;
revoke execute on function public.debts_overview(uuid) from public, anon;

grant execute on function public.storage_household_id(text) to authenticated;
grant execute on function public.import_category_history() to authenticated;
grant execute on function public.import_card_bill(uuid, public.month_key, jsonb) to authenticated;
grant execute on function public.month_diff(public.month_key, public.month_key) to authenticated;
grant execute on function public.debts_overview(uuid) to authenticated;
