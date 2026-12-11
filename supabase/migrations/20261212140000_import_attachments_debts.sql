-- =============================================================================
-- Importar & Dívidas: importação de extrato, anexos no Storage e dívidas.
--
-- Importação
-- - Extrato da conta: o app grava os lançamentos direto em transactions num
--   insert único (atômico), já realizados e conferidos (reconciled = true).
-- - Fatura do cartão (import_card_bill): cada linha vira uma compra no cartão.
--   "Parcela 2/4" na fatura de M = compra de 4 parcelas cuja 1ª fatura foi
--   M - 1. Só a parcela importada e as seguintes ficam com lançamento (as
--   anteriores são de antes do app). A parcela importada entra conferida.
-- - Histórico (import_category_history): descrições já lançadas com a
--   categoria usada, para sugerir na pré-visualização.
--
-- Anexos
-- - Bucket privado "attachments". Caminho: household_id/AAAA/MM/arquivo.
-- - Policies do Storage: só membros da casa do 1º segmento do caminho.
-- - Linha em attachments sem lançamento e não arquivada = "A classificar".
--
-- Dívidas e alívio (debts_overview)
-- - Parcelas pagas calculadas pelo mês atual (nunca coluna digitada).
-- - "Quando as parcelas acabam": mês da última parcela de cada dívida ativa e
--   de cada parcelamento do cartão, com o valor que deixa de sair. Parcela de
--   terceiro (ex.: Mãe) aparece com a etiqueta, mas não conta como alívio.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- attachments: nome original, arquivado e caminho dentro da casa
-- -----------------------------------------------------------------------------

alter table public.attachments
  add column file_name text check (file_name is null or length(trim(file_name)) between 1 and 200),
  -- Documento só guardado (ex.: contracheque): sai de "A classificar".
  add column archived boolean not null default false,
  add constraint attachments_path_in_household
    check (storage_path ~ ('^' || household_id::text || '/[0-9]{4}/(0[1-9]|1[0-2])/[^/]+$'));

create index attachments_household_created_idx on public.attachments (household_id, created_at desc);
create index attachments_transaction_idx on public.attachments (transaction_id) where transaction_id is not null;

-- Excluir um anexo: o app apaga o arquivo pela API do Storage e depois a linha
-- (o Supabase não permite apagar objetos do Storage por SQL).

-- -----------------------------------------------------------------------------
-- Storage
-- -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Casa dona de um objeto: 1º segmento do caminho, se for um uuid.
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

create policy "attachments: membros veem os arquivos da casa"
  on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)));

-- Só aceita household_id/AAAA/MM/arquivo.
create policy "attachments: membros enviam para a casa"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and public.is_household_member(public.storage_household_id(name))
    and name ~ '^[0-9a-f-]{36}/[0-9]{4}/(0[1-9]|1[0-2])/[^/]+$'
  );

create policy "attachments: membros apagam os arquivos da casa"
  on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.is_household_member(public.storage_household_id(name)));

-- -----------------------------------------------------------------------------
-- Importação
-- -----------------------------------------------------------------------------

-- Descrições lançadas nos últimos 400 dias, com a categoria e quantas vezes
-- foram usadas. O app normaliza a descrição e fica com a mais usada.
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
  where t.household_id = public.current_household_id()
    and t.category_id is not null
    and t.kind in ('income', 'expense')
    and t.date >= public.today_sp() - 400
  group by lower(t.description), t.kind, t.category_id
  order by count(*) desc
  limit 2000;
$$;

-- Lançamentos já existentes entre duas datas (para marcar duplicados).
create function public.import_existing(p_from date, p_to date)
returns table (
  date date,
  description text,
  kind public.transaction_kind,
  amount_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select t.date, t.description, t.kind, t.amount_cents
  from public.transactions t
  where t.household_id = public.current_household_id()
    and t.date between p_from and p_to;
$$;

-- Importa linhas da fatura de um cartão. p_items é um array de:
-- { description, amount_cents, date, number, installments, category_id,
--   responsible, third_party_id }
-- amount_cents = valor da parcela (positivo). Tudo ou nada.
-- Devolve quantas linhas viraram compra (as que já existiam são puladas).
-- Erros: CARD_NOT_FOUND, NOTHING_TO_IMPORT, INVALID_ITEM, THIRD_PARTY_REQUIRED.
create function public.import_card_bill(
  p_card uuid,
  p_bill_month public.month_key,
  p_items jsonb
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_card public.credit_cards;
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
  select * into v_card
  from public.credit_cards c
  where c.id = p_card and c.household_id = public.current_household_id()
  for update; -- serializa duas importações do mesmo cartão
  if not found then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'NOTHING_TO_IMPORT' using errcode = 'P0001';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_description := trim(coalesce(v_item ->> 'description', ''));
    v_amount := (v_item ->> 'amount_cents')::bigint;
    v_date := (v_item ->> 'date')::date;
    v_number := coalesce((v_item ->> 'number')::integer, 1);
    v_installments := coalesce((v_item ->> 'installments')::integer, 1);
    v_responsible := coalesce(nullif(v_item ->> 'responsible', ''), 'owner')::public.card_responsible;
    v_category := nullif(v_item ->> 'category_id', '')::uuid;
    v_third_party := case when v_responsible = 'third_party' then nullif(v_item ->> 'third_party_id', '')::uuid end;

    if length(v_description) not between 1 and 110
       or v_amount is null or v_amount <= 0
       or v_date is null
       or v_installments not between 1 and 72
       or v_number not between 1 and v_installments then
      raise exception 'INVALID_ITEM' using errcode = 'P0001', detail = v_item::text;
    end if;
    if v_responsible = 'third_party' and v_third_party is null then
      raise exception 'THIRD_PARTY_REQUIRED' using errcode = 'P0001';
    end if;

    v_first := public.add_months(p_bill_month, -(v_number - 1));

    -- A mesma compra já cadastrada (pela aba Cartão ou por importação anterior).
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

    -- O trigger gera as parcelas e um lançamento por parcela.
    insert into public.card_purchases (
      household_id, card_id, description, installment_cents, installments, first_bill_month,
      category_id, responsible, third_party_id, purchase_date
    )
    values (
      v_card.household_id, v_card.id, v_description, v_amount, v_installments, v_first,
      v_category, v_responsible, v_third_party,
      (v_date - make_interval(months => v_number - 1))::date
    )
    returning id into v_purchase;

    -- Parcelas de antes da importada ficaram em faturas de antes do app.
    delete from public.transactions t
    using public.card_installments i
    where t.card_installment_id = i.id and i.purchase_id = v_purchase and i.number < v_number;

    update public.transactions t
    set reconciled = true
    from public.card_installments i
    where t.card_installment_id = i.id and i.purchase_id = v_purchase and i.number = v_number;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Dívidas e "Quando as parcelas acabam"
-- -----------------------------------------------------------------------------

-- Meses de p_from até p_to ('2026-12' -> '2027-02' = 2).
create function public.month_diff(p_from public.month_key, p_to public.month_key)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (split_part(p_to, '-', 1)::integer * 12 + split_part(p_to, '-', 2)::integer)
       - (split_part(p_from, '-', 1)::integer * 12 + split_part(p_from, '-', 2)::integer);
$$;

-- Marcar como quitada grava quando; voltar para ativa limpa a data.
create function public.normalize_debt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'paid' and new.paid_at is null then
    new.paid_at := now();
  elsif new.status = 'active' then
    new.paid_at := null;
  end if;
  return new;
end;
$$;

create trigger debts_normalize
  before insert or update on public.debts
  for each row execute function public.normalize_debt();

-- Dívidas da visão e linha do tempo do alívio. p_person nulo = Casal.
-- Na visão de uma pessoa: dívidas dela; parcelamentos dos cartões dela (os de
-- terceiros entram só como etiqueta) e a parte dela nos do Casal.
-- Erro: PERSON_NOT_IN_HOUSEHOLD.
create function public.debts_overview(p_person uuid default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.current_household_id();
  v_month public.month_key := public.current_month_key();
  v_debts jsonb;
  v_timeline jsonb;
begin
  if p_person is not null and not exists (
    select 1 from public.household_members m where m.household_id = v_household and m.user_id = p_person
  ) then
    raise exception 'PERSON_NOT_IN_HOUSEHOLD' using errcode = 'P0001';
  end if;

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
      d.installments::integer as installments,
      public.add_months(d.first_month, d.installments - 1) as last_month,
      d.installment_cents as amount_cents,
      d.owner_id as owner_id,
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
      p.installments::integer,
      public.add_months(p.first_bill_month, p.installments - 1),
      case when p.responsible = 'shared'
           then public.share_cents(p.installment_cents, 'shared', c.owner_id, coalesce(last_tx.owner_share_pct, 50::smallint), p_person)
           else p.installment_cents end,
      case when p.responsible = 'shared' then null else c.owner_id end,
      tp.name,
      p.responsible <> 'third_party'
    from public.card_purchases p
    join public.credit_cards c on c.id = p.card_id
    left join public.third_parties tp on tp.id = p.third_party_id
    left join lateral (
      select t.owner_share_pct
      from public.card_installments i
      join public.transactions t on t.card_installment_id = i.id
      where i.purchase_id = p.id
      order by i.number desc
      limit 1
    ) last_tx on true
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
        'owner_id', owner_id,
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

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.normalize_debt() from public, anon, authenticated;
revoke execute on function public.storage_household_id(text) from public, anon;
revoke execute on function public.import_category_history() from public, anon;
revoke execute on function public.import_existing(date, date) from public, anon;
revoke execute on function public.import_card_bill(uuid, public.month_key, jsonb) from public, anon;
revoke execute on function public.month_diff(public.month_key, public.month_key) from public, anon;
revoke execute on function public.debts_overview(uuid) from public, anon;

-- Usada pelas policies do Storage, avaliadas como o usuário logado.
grant execute on function public.storage_household_id(text) to authenticated;
grant execute on function public.import_category_history() to authenticated;
grant execute on function public.import_existing(date, date) to authenticated;
grant execute on function public.import_card_bill(uuid, public.month_key, jsonb) to authenticated;
grant execute on function public.month_diff(public.month_key, public.month_key) to authenticated;
grant execute on function public.debts_overview(uuid) to authenticated;
