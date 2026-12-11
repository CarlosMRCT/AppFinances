-- =====================================================================
-- Cartão: compra parcelada, fatura do mês, responsável e reembolso.
--
-- - Compra no cartão (create_card_purchase): grava card_purchases; o trigger
--   já existente gera card_installments; aqui se cria um lançamento de
--   crédito por parcela ("Shein 2/4"), na competência da fatura.
-- - Fatura do mês M = a que fecha no dia de fechamento de M. Compra no dia
--   do fechamento ou depois cai na fatura seguinte.
-- - Responsável: owner (dono do cartão), shared (Casal, 50/50, entra no
--   acerto) ou third_party (ex.: Mãe, pessoal do dono até ela reembolsar).
-- - Reembolso do terceiro (register_third_party_payment): lançamento de
--   entrada com is_refund, ligado à fatura por card_bill_payments. O valor
--   é calculado aqui (devido - já pago), nunca digitado.
-- =====================================================================

-- Chave Pix de quem recebe a cobrança (vai no texto para a Mãe).
alter table public.profiles
  add column pix_key text check (char_length(trim(pix_key)) between 1 and 140);

create table public.card_bill_payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  card_id uuid not null,
  bill_month public.month_key not null,
  third_party_id uuid not null,
  -- Apagar o lançamento de reembolso desfaz o pagamento.
  transaction_id uuid not null unique references public.transactions (id) on delete cascade,
  created_at timestamptz not null default now(),
  foreign key (card_id, household_id) references public.credit_cards (id, household_id) on delete cascade,
  foreign key (third_party_id, household_id) references public.third_parties (id, household_id) on delete cascade
);

create index card_bill_payments_bill_idx on public.card_bill_payments (card_id, bill_month);

alter table public.card_bill_payments enable row level security;

create policy "card_bill_payments_all_member" on public.card_bill_payments
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create index card_installments_purchase_idx on public.card_installments (purchase_id);
create index transactions_card_installment_idx on public.transactions (card_installment_id);

-- ---------------------------------------------------------------------
-- Utilitários
-- ---------------------------------------------------------------------

-- Fatura em que cai uma compra feita em p_date.
create function public.card_bill_month(p_date date, p_closing_day smallint)
returns public.month_key
language sql
immutable
set search_path = ''
as $$
  select case
    when p_date >= public.month_day(to_char(p_date, 'YYYY-MM')::public.month_key, p_closing_day)
      then public.add_months(to_char(p_date, 'YYYY-MM')::public.month_key, 1)
    else to_char(p_date, 'YYYY-MM')::public.month_key
  end;
$$;

-- "Shein" + 2 de 4 -> "Shein 2/4". À vista fica só o nome.
create function public.installment_label(p_description text, p_number integer, p_installments integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_installments > 1 then p_description || ' ' || p_number || '/' || p_installments
              else p_description end;
$$;

-- Terceiro padrão da casa (o mais antigo). Se não houver, cria "Mãe".
create function public.default_third_party(p_household uuid)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.third_parties
  where household_id = p_household
  order by created_at, name
  limit 1;

  if v_id is null then
    insert into public.third_parties (household_id, name)
    values (p_household, 'Mãe')
    on conflict (household_id, name) do update set name = excluded.name
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- Cartão da casa do usuário. Erro se não existir.
create function public.my_card(p_card_id uuid)
returns public.credit_cards
language plpgsql
stable
set search_path = ''
as $$
declare
  v_card public.credit_cards;
begin
  select * into v_card from public.credit_cards
  where id = p_card_id and household_id = public.my_household_id();
  if not found then
    raise exception 'invalid_card' using errcode = 'P0001';
  end if;
  return v_card;
end;
$$;

-- ---------------------------------------------------------------------
-- Compra no cartão
-- ---------------------------------------------------------------------
create function public.create_card_purchase(
  p_card_id uuid,
  p_description text,
  p_installment_cents bigint,
  p_installments integer,
  p_responsible public.card_responsible,
  p_category_id uuid default null,
  p_purchase_date date default null,
  p_third_party_id uuid default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_card public.credit_cards := public.my_card(p_card_id);
  v_date date := coalesce(p_purchase_date, public.today_sao_paulo());
  v_description text := trim(coalesce(p_description, ''));
  v_third_party uuid;
  v_purchase uuid;
begin
  if char_length(v_description) not between 1 and 110 then
    raise exception 'invalid_description' using errcode = 'P0001';
  end if;
  if p_installment_cents is null or p_installment_cents <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  if p_installments is null or p_installments not between 1 and 72 then
    raise exception 'invalid_installments' using errcode = 'P0001';
  end if;

  if p_responsible = 'third_party' then
    v_third_party := coalesce(p_third_party_id, public.default_third_party(v_card.household_id));
  end if;

  insert into public.card_purchases (
    household_id, card_id, description, installment_cents, installments, first_bill_month,
    category_id, responsible, third_party_id, purchase_date
  )
  values (
    v_card.household_id, v_card.id, v_description, p_installment_cents, p_installments,
    public.card_bill_month(v_date, v_card.closing_day),
    p_category_id, p_responsible, v_third_party, v_date
  )
  returning id into v_purchase;

  -- As parcelas já foram geradas pelo trigger card_purchases_generate_installments.
  -- Parcela 1 fica na data da compra; as seguintes, no fechamento da fatura delas.
  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, owner_share_pct, third_party_id, card_installment_id
  )
  select
    v_card.household_id, v_card.owner_id, v_card.owner_id, 'expense',
    public.installment_label(v_description, i.number, p_installments),
    i.amount_cents,
    case when i.number = 1 then v_date else public.month_day(i.bill_month, v_card.closing_day) end,
    i.bill_month,
    p_category_id, 'credit', 'done',
    case when p_responsible = 'shared' then 'shared' else 'personal' end::public.expense_scope,
    case when p_responsible = 'shared' then 50 end,
    v_third_party, i.id
  from public.card_installments i
  where i.purchase_id = v_purchase;

  return v_purchase;
end;
$$;

-- Troca o responsável da compra inteira (todas as parcelas e lançamentos).
create function public.set_card_purchase_responsible(
  p_purchase_id uuid,
  p_responsible public.card_responsible,
  p_third_party_id uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_third_party uuid;
begin
  if not exists (select 1 from public.card_purchases where id = p_purchase_id and household_id = v_household) then
    raise exception 'invalid_purchase' using errcode = 'P0001';
  end if;

  if p_responsible = 'third_party' then
    v_third_party := coalesce(p_third_party_id, public.default_third_party(v_household));
  end if;

  update public.card_purchases
  set responsible = p_responsible, third_party_id = v_third_party
  where id = p_purchase_id;

  update public.transactions t
  set scope = case when p_responsible = 'shared' then 'shared' else 'personal' end::public.expense_scope,
      owner_share_pct = case when p_responsible = 'shared' then coalesce(t.owner_share_pct, 50) end,
      third_party_id = v_third_party
  where t.card_installment_id in (select i.id from public.card_installments i where i.purchase_id = p_purchase_id);
end;
$$;

-- Exclui a compra com todas as parcelas e os lançamentos delas.
create function public.delete_card_purchase(p_purchase_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
begin
  if not exists (select 1 from public.card_purchases where id = p_purchase_id and household_id = v_household) then
    raise exception 'invalid_purchase' using errcode = 'P0001';
  end if;

  delete from public.transactions
  where card_installment_id in (select i.id from public.card_installments i where i.purchase_id = p_purchase_id);

  delete from public.card_purchases where id = p_purchase_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Fatura do mês + parcelamentos ativos. Todos os números saem daqui.
-- Percentuais em pontos-base (10000 = 100%), nulos com fatura zerada.
-- ---------------------------------------------------------------------
create function public.card_overview(p_card_id uuid, p_month public.month_key)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_card public.credit_cards := public.my_card(p_card_id);
  v_due_month public.month_key := case when v_card.due_day > v_card.closing_day then p_month
                                       else public.add_months(p_month, 1) end;
  v_total bigint;
  v_owner bigint;
  v_shared bigint;
  v_third bigint;
  v_items jsonb;
  v_third_parties jsonb;
  v_plans jsonb;
begin
  with lines as (
    select
      i.id as installment_id,
      p.id as purchase_id,
      p.description,
      i.number,
      p.installments,
      i.amount_cents,
      p.responsible,
      p.third_party_id,
      tp.name as third_party_name,
      c.name as category_name,
      p.purchase_date,
      p.created_at
    from public.card_installments i
    join public.card_purchases p on p.id = i.purchase_id
    left join public.third_parties tp on tp.id = p.third_party_id
    left join public.categories c on c.id = p.category_id
    where p.card_id = v_card.id and i.bill_month = p_month
  )
  select
    coalesce(sum(amount_cents), 0),
    coalesce(sum(amount_cents) filter (where responsible = 'owner'), 0),
    coalesce(sum(amount_cents) filter (where responsible = 'shared'), 0),
    coalesce(sum(amount_cents) filter (where responsible = 'third_party'), 0),
    coalesce(jsonb_agg(jsonb_build_object(
      'installment_id', installment_id,
      'purchase_id', purchase_id,
      'label', public.installment_label(description, number, installments),
      'number', number,
      'installments', installments,
      'amount_cents', amount_cents,
      'responsible', responsible,
      'third_party_id', third_party_id,
      'third_party_name', third_party_name,
      'category_name', category_name,
      'purchase_date', purchase_date
    ) order by purchase_date desc, created_at desc, number), '[]'::jsonb)
  into v_total, v_owner, v_shared, v_third, v_items
  from lines;

  -- Parte de cada terceiro na fatura, com o que já foi reembolsado.
  with due as (
    select p.third_party_id, sum(i.amount_cents) as due_cents,
           jsonb_agg(jsonb_build_object(
             'label', public.installment_label(p.description, i.number, p.installments),
             'amount_cents', i.amount_cents
           ) order by p.purchase_date, p.created_at) as items
    from public.card_installments i
    join public.card_purchases p on p.id = i.purchase_id
    where p.card_id = v_card.id and i.bill_month = p_month and p.responsible = 'third_party'
    group by p.third_party_id
  ),
  paid as (
    select bp.third_party_id, sum(t.amount_cents) as paid_cents, max(t.date) as last_paid_on
    from public.card_bill_payments bp
    join public.transactions t on t.id = bp.transaction_id
    where bp.card_id = v_card.id and bp.bill_month = p_month
    group by bp.third_party_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', tp.id,
    'name', tp.name,
    'due_cents', coalesce(d.due_cents, 0),
    'paid_cents', coalesce(pd.paid_cents, 0),
    'open_cents', coalesce(d.due_cents, 0) - coalesce(pd.paid_cents, 0),
    'last_paid_on', pd.last_paid_on,
    'items', coalesce(d.items, '[]'::jsonb)
  ) order by tp.created_at, tp.name), '[]'::jsonb)
  into v_third_parties
  from public.third_parties tp
  left join due d on d.third_party_id = tp.id
  left join paid pd on pd.third_party_id = tp.id
  where tp.household_id = v_card.household_id
    and (d.third_party_id is not null or pd.third_party_id is not null);

  -- Parcelados que ainda têm parcela nesta fatura ou depois.
  with plans as (
    select
      p.id,
      p.description,
      p.installment_cents,
      p.installments,
      p.responsible,
      p.third_party_id,
      public.add_months(p.first_bill_month, p.installments - 1) as last_bill_month,
      (select count(*) from public.card_installments i where i.purchase_id = p.id and i.bill_month <= p_month) as paid_count,
      p.created_at
    from public.card_purchases p
    where p.card_id = v_card.id
      and p.installments > 1
      and public.add_months(p.first_bill_month, p.installments - 1) >= p_month
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'purchase_id', id,
    'description', description,
    'installment_cents', installment_cents,
    'installments', installments,
    'paid_count', paid_count,
    'progress_bp', (paid_count * 10000) / installments,
    'last_bill_month', last_bill_month,
    'responsible', responsible,
    'third_party_id', third_party_id
  ) order by last_bill_month, created_at), '[]'::jsonb)
  into v_plans
  from plans;

  return jsonb_build_object(
    'card', jsonb_build_object(
      'id', v_card.id, 'name', v_card.name, 'owner_id', v_card.owner_id,
      'closing_day', v_card.closing_day, 'due_day', v_card.due_day
    ),
    'bill_month', p_month,
    'closing_date', public.month_day(p_month, v_card.closing_day),
    'due_date', public.month_day(v_due_month, v_card.due_day),
    'total_cents', v_total,
    'owner_cents', v_owner,
    'shared_cents', v_shared,
    'third_party_cents', v_third,
    'owner_bp', case when v_total > 0 then (v_owner * 10000) / v_total end,
    'shared_bp', case when v_total > 0 then (v_shared * 10000) / v_total end,
    'third_party_bp', case when v_total > 0 then (v_third * 10000) / v_total end,
    'items', v_items,
    'third_parties', v_third_parties,
    'plans', v_plans
  );
end;
$$;

-- ---------------------------------------------------------------------
-- "Mãe pagou": cria a entrada Reembolso com o que falta da parte dela.
-- Retorna o valor lançado. Chamar de novo sem nada em aberto dá erro.
-- ---------------------------------------------------------------------
create function public.register_third_party_payment(
  p_card_id uuid,
  p_bill_month public.month_key,
  p_third_party_id uuid
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_card public.credit_cards := public.my_card(p_card_id);
  v_name text;
  v_due bigint;
  v_paid bigint;
  v_open bigint;
  v_category uuid;
  v_transaction uuid;
begin
  -- Serializa pagamentos da mesma fatura (dois toques, dois celulares).
  perform 1 from public.credit_cards where id = v_card.id for update;

  select name into v_name from public.third_parties
  where id = p_third_party_id and household_id = v_card.household_id;
  if v_name is null then
    raise exception 'invalid_third_party' using errcode = 'P0001';
  end if;

  select coalesce(sum(i.amount_cents), 0) into v_due
  from public.card_installments i
  join public.card_purchases p on p.id = i.purchase_id
  where p.card_id = v_card.id and i.bill_month = p_bill_month
    and p.responsible = 'third_party' and p.third_party_id = p_third_party_id;

  select coalesce(sum(t.amount_cents), 0) into v_paid
  from public.card_bill_payments bp
  join public.transactions t on t.id = bp.transaction_id
  where bp.card_id = v_card.id and bp.bill_month = p_bill_month and bp.third_party_id = p_third_party_id;

  v_open := v_due - v_paid;
  if v_open <= 0 then
    raise exception 'nothing_to_refund' using errcode = 'P0001';
  end if;

  select id into v_category from public.categories
  where household_id = v_card.household_id and kind = 'income' and name = 'Reembolso';

  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, third_party_id, is_refund
  )
  values (
    v_card.household_id, v_card.owner_id, v_card.owner_id, 'income',
    'Reembolso ' || v_name || ' · fatura ' || to_char((p_bill_month || '-01')::date, 'MM/YYYY'),
    v_open, public.today_sao_paulo(), p_bill_month,
    v_category, 'pix', 'done', 'personal', p_third_party_id, true
  )
  returning id into v_transaction;

  insert into public.card_bill_payments (household_id, card_id, bill_month, third_party_id, transaction_id)
  values (v_card.household_id, v_card.id, p_bill_month, p_third_party_id, v_transaction);

  return v_open;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.card_bill_month(date, smallint) from public, anon;
revoke execute on function public.installment_label(text, integer, integer) from public, anon;
revoke execute on function public.default_third_party(uuid) from public, anon;
revoke execute on function public.my_card(uuid) from public, anon;
revoke execute on function public.create_card_purchase(uuid, text, bigint, integer, public.card_responsible, uuid, date, uuid) from public, anon;
revoke execute on function public.set_card_purchase_responsible(uuid, public.card_responsible, uuid) from public, anon;
revoke execute on function public.delete_card_purchase(uuid) from public, anon;
revoke execute on function public.card_overview(uuid, public.month_key) from public, anon;
revoke execute on function public.register_third_party_payment(uuid, public.month_key, uuid) from public, anon;

grant execute on function public.card_bill_month(date, smallint) to authenticated;
grant execute on function public.installment_label(text, integer, integer) to authenticated;
grant execute on function public.default_third_party(uuid) to authenticated;
grant execute on function public.my_card(uuid) to authenticated;
grant execute on function public.create_card_purchase(uuid, text, bigint, integer, public.card_responsible, uuid, date, uuid) to authenticated;
grant execute on function public.set_card_purchase_responsible(uuid, public.card_responsible, uuid) to authenticated;
grant execute on function public.delete_card_purchase(uuid) to authenticated;
grant execute on function public.card_overview(uuid, public.month_key) to authenticated;
grant execute on function public.register_third_party_payment(uuid, public.month_key, uuid) to authenticated;
