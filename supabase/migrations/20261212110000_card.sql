-- =============================================================================
-- Cartão: compra parcelada, fatura do mês, responsável e reembolso.
--
-- - Fatura do mês M = a que fecha no dia de fechamento de M. Compra no dia do
--   fechamento ou depois cai na fatura seguinte.
-- - add_card_purchase grava a compra com o mês da 1ª fatura calculado aqui.
--   O trigger da compra gera as parcelas (card_installments) e um lançamento
--   de crédito por parcela ("Shein 2/4"), na competência da fatura.
-- - Responsável: owner (dono do cartão), shared (Casal, 50/50, entra no
--   acerto) ou third_party (ex.: Mãe; não conta como gasto do casal).
--   Trocar o responsável atualiza os lançamentos das parcelas.
-- - register_third_party_payment ("Mãe pagou"): entrada de Reembolso ligada à
--   fatura (bill_card_id + competência). O valor é calculado aqui (devido -
--   já pago), nunca digitado.
-- - Totais e percentuais da fatura saem de card_bill. O app só exibe.
-- =============================================================================

-- Chave Pix de quem recebe (vai no texto da cobrança).
alter table public.profiles
  add column pix_key text check (pix_key is null or length(trim(pix_key)) between 1 and 140);

grant update (pix_key) on public.profiles to authenticated;

-- Cartão da fatura a que um reembolso de terceiro se refere.
alter table public.transactions
  add column bill_card_id uuid,
  add foreign key (household_id, bill_card_id) references public.credit_cards (household_id, id)
    on delete set null (bill_card_id);

-- -----------------------------------------------------------------------------
-- Utilitários
-- -----------------------------------------------------------------------------

-- "2027-01" -> "janeiro"
create function public.month_name_pt(p_month public.month_key)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array[
    'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
  ])[substr(p_month, 6, 2)::integer];
$$;

-- Mês da fatura em que cai uma compra feita em p_date.
create function public.card_bill_month(p_closing_day smallint, p_date date)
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

-- -----------------------------------------------------------------------------
-- Parcelas e lançamentos da compra
-- -----------------------------------------------------------------------------

-- Substitui a versão da migration inicial: além das parcelas, mantém um
-- lançamento de crédito por parcela.
create or replace function public.sync_card_installments()
returns trigger
language plpgsql
security definer -- card_installments não aceita escrita direta do app
set search_path = ''
as $$
declare
  v_owner uuid;
begin
  select c.owner_id into v_owner from public.credit_cards c where c.id = new.card_id;

  if tg_op = 'INSERT'
     or new.installment_cents <> old.installment_cents
     or new.installments <> old.installments
     or new.first_bill_month <> old.first_bill_month
     or new.card_id <> old.card_id
     or new.purchase_date <> old.purchase_date then

    if tg_op = 'UPDATE' then
      delete from public.transactions t
      using public.card_installments i
      where t.card_installment_id = i.id and i.purchase_id = new.id;
      delete from public.card_installments where purchase_id = new.id;
    end if;

    insert into public.card_installments (household_id, purchase_id, number, bill_month, amount_cents)
    select new.household_id, new.id, n, public.add_months(new.first_bill_month, n - 1), new.installment_cents
    from generate_series(1, new.installments) as n;

    insert into public.transactions (
      household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
      category_id, payment_method, status, scope, owner_share_pct, third_party_id, card_installment_id
    )
    select
      new.household_id, v_owner, v_owner, 'expense',
      left(new.description, 112) || case when new.installments > 1 then ' ' || i.number || '/' || new.installments else '' end,
      i.amount_cents,
      (new.purchase_date + make_interval(months => i.number - 1))::date,
      i.bill_month,
      new.category_id, 'credit', 'done',
      case when new.responsible = 'shared' then 'shared' else 'personal' end::public.transaction_scope,
      case when new.responsible = 'shared' then 50 end,
      new.third_party_id,
      i.id
    from public.card_installments i
    where i.purchase_id = new.id;

  elsif new.description is distinct from old.description
     or new.category_id is distinct from old.category_id
     or new.responsible is distinct from old.responsible
     or new.third_party_id is distinct from old.third_party_id then

    update public.transactions t
    set description = left(new.description, 112)
          || case when new.installments > 1 then ' ' || i.number || '/' || new.installments else '' end,
        category_id = new.category_id,
        scope = case when new.responsible = 'shared' then 'shared' else 'personal' end::public.transaction_scope,
        owner_share_pct = case
          when new.responsible <> 'shared' then null
          when old.responsible = 'shared' then t.owner_share_pct
          else 50
        end,
        third_party_id = new.third_party_id
    from public.card_installments i
    where t.card_installment_id = i.id and i.purchase_id = new.id;
  end if;

  return new;
end;
$$;

-- Apagar a compra apaga os lançamentos das parcelas (a FK só soltaria o vínculo).
create function public.delete_card_purchase_transactions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.transactions t
  using public.card_installments i
  where t.card_installment_id = i.id and i.purchase_id = old.id;
  return old;
end;
$$;

create trigger card_purchases_delete_transactions
  before delete on public.card_purchases
  for each row execute function public.delete_card_purchase_transactions();

-- -----------------------------------------------------------------------------
-- Compra no cartão. Devolve o id da compra.
-- Erros: CARD_NOT_FOUND, THIRD_PARTY_REQUIRED.
-- -----------------------------------------------------------------------------

create function public.add_card_purchase(
  p_card uuid,
  p_description text,
  p_installment_cents bigint,
  p_installments smallint,
  p_responsible public.card_responsible,
  p_third_party uuid,
  p_category uuid,
  p_purchase_date date
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_closing smallint;
  v_id uuid;
begin
  select c.closing_day into v_closing
  from public.credit_cards c
  where c.id = p_card and c.household_id = public.current_household_id();
  if not found then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_responsible = 'third_party' and p_third_party is null then
    raise exception 'THIRD_PARTY_REQUIRED' using errcode = 'P0001';
  end if;

  insert into public.card_purchases (
    card_id, description, installment_cents, installments, first_bill_month,
    category_id, responsible, third_party_id, purchase_date
  )
  values (
    p_card, trim(p_description), p_installment_cents, p_installments,
    public.card_bill_month(v_closing, p_purchase_date),
    p_category, p_responsible,
    case when p_responsible = 'third_party' then p_third_party end,
    p_purchase_date
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fatura de um cartão num mês (uma linha).
-- Colunas da divisão: terceiro (third_party), dono do cartão (owner), casal
-- (shared). Percentuais inteiros sobre o total; nulos quando o total é 0.
-- third_party_due_cents = parte do terceiro - reembolsos já registrados.
-- -----------------------------------------------------------------------------

create function public.card_bill(p_card uuid, p_month public.month_key)
returns table (
  card_id uuid,
  card_name text,
  owner_id uuid,
  owner_pix_key text,
  closing_date date,
  due_date date,
  total_cents bigint,
  third_party_cents bigint,
  owner_cents bigint,
  shared_cents bigint,
  third_party_pct integer,
  owner_pct integer,
  shared_pct integer,
  third_party_id uuid,
  third_party_name text,
  third_party_paid_cents bigint,
  third_party_due_cents bigint,
  item_count integer
)
language sql
stable
set search_path = ''
as $$
  with
  card as (
    select c.*
    from public.credit_cards c
    where c.id = p_card and c.household_id = public.current_household_id()
  ),
  items as (
    select i.amount_cents, p.responsible
    from public.card_installments i
    join public.card_purchases p on p.id = i.purchase_id
    where p.card_id = p_card and i.bill_month = p_month
  ),
  totals as (
    select
      coalesce(sum(amount_cents), 0)::bigint as total,
      coalesce(sum(amount_cents) filter (where responsible = 'third_party'), 0)::bigint as third,
      coalesce(sum(amount_cents) filter (where responsible = 'owner'), 0)::bigint as own,
      coalesce(sum(amount_cents) filter (where responsible = 'shared'), 0)::bigint as shared,
      count(*)::integer as n
    from items
  ),
  -- Terceiro da casa: o da fatura, se houver; senão o primeiro cadastrado.
  third as (
    select tp.id, tp.name
    from public.third_parties tp
    where tp.household_id = public.current_household_id()
    order by (
      exists (
        select 1 from public.card_installments i
        join public.card_purchases p on p.id = i.purchase_id
        where p.card_id = p_card and i.bill_month = p_month and p.third_party_id = tp.id
      )
    ) desc, tp.created_at
    limit 1
  ),
  paid as (
    select coalesce(sum(t.amount_cents), 0)::bigint as cents
    from public.transactions t
    where t.household_id = public.current_household_id()
      and t.bill_card_id = p_card
      and t.competence_month = p_month
      and t.kind = 'income'
      and t.is_refund
      and t.third_party_id is not null
  )
  select
    c.id,
    c.name,
    c.owner_id,
    (select pr.pix_key from public.profiles pr where pr.id = c.owner_id),
    public.month_day(p_month, c.closing_day),
    case
      when c.due_day > c.closing_day then public.month_day(p_month, c.due_day)
      else public.month_day(public.add_months(p_month, 1), c.due_day)
    end,
    t.total,
    t.third,
    t.own,
    t.shared,
    case when t.total > 0 then round(t.third * 100.0 / t.total)::integer end,
    case when t.total > 0 then round(t.own * 100.0 / t.total)::integer end,
    case when t.total > 0 then round(t.shared * 100.0 / t.total)::integer end,
    (select id from third),
    (select name from third),
    (select cents from paid),
    greatest(t.third - (select cents from paid), 0),
    t.n
  from card c
  cross join totals t;
$$;

-- Compras e parcelas que caem na fatura.
create function public.card_bill_items(p_card uuid, p_month public.month_key)
returns table (
  purchase_id uuid,
  installment_id uuid,
  description text,
  label text,
  number smallint,
  installments smallint,
  amount_cents bigint,
  responsible public.card_responsible,
  third_party_id uuid,
  category_id uuid,
  category_name text,
  purchase_date date
)
language sql
stable
set search_path = ''
as $$
  select
    p.id, i.id, p.description,
    p.description || case when p.installments > 1 then ' ' || i.number || '/' || p.installments else '' end,
    i.number, p.installments, i.amount_cents, p.responsible, p.third_party_id,
    p.category_id, c.name, p.purchase_date
  from public.card_installments i
  join public.card_purchases p on p.id = i.purchase_id
  left join public.categories c on c.id = p.category_id
  where p.card_id = p_card
    and p.household_id = public.current_household_id()
    and i.bill_month = p_month
  order by p.purchase_date desc, p.created_at desc;
$$;

-- Compras parceladas que ainda têm parcela no mês ou depois.
-- paid_count = parcelas em faturas até o mês (inclusive); paid_pct = paid_count / installments.
create function public.card_active_installments(p_card uuid, p_month public.month_key)
returns table (
  purchase_id uuid,
  description text,
  installment_cents bigint,
  installments smallint,
  paid_count integer,
  paid_pct integer,
  last_bill_month public.month_key,
  responsible public.card_responsible
)
language sql
stable
set search_path = ''
as $$
  select
    p.id, p.description, p.installment_cents, p.installments,
    paid.n,
    round(paid.n * 100.0 / p.installments)::integer,
    public.add_months(p.first_bill_month, p.installments - 1),
    p.responsible
  from public.card_purchases p
  cross join lateral (
    select count(*)::integer as n from public.card_installments i
    where i.purchase_id = p.id and i.bill_month <= p_month
  ) paid
  where p.card_id = p_card
    and p.household_id = public.current_household_id()
    and p.installments > 1
    and p.first_bill_month <= p_month
    and public.add_months(p.first_bill_month, p.installments - 1) >= p_month
  order by public.add_months(p.first_bill_month, p.installments - 1), p.description;
$$;

-- -----------------------------------------------------------------------------
-- "Mãe pagou": registra o reembolso do que falta da parte do terceiro.
-- Devolve o valor registrado. Erros: CARD_NOT_FOUND, NOTHING_DUE.
-- -----------------------------------------------------------------------------

create function public.register_third_party_payment(p_card uuid, p_month public.month_key)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_bill record;
  v_category uuid;
begin
  select * into v_bill from public.card_bill(p_card, p_month);
  if not found then
    raise exception 'CARD_NOT_FOUND' using errcode = 'P0001';
  end if;
  if v_bill.third_party_due_cents <= 0 or v_bill.third_party_id is null then
    raise exception 'NOTHING_DUE' using errcode = 'P0001';
  end if;

  select c.id into v_category
  from public.categories c
  where c.household_id = public.current_household_id()
    and c.kind = 'income'
    and c.name = 'Reembolso';

  insert into public.transactions (
    owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, third_party_id, is_refund, bill_card_id
  )
  values (
    v_bill.owner_id, v_bill.owner_id, 'income',
    left(v_bill.third_party_name || ' · fatura de ' || public.month_name_pt(p_month), 120),
    v_bill.third_party_due_cents,
    public.today_sp(), p_month,
    v_category, 'pix', 'done', 'personal', v_bill.third_party_id, true, p_card
  );

  return v_bill.third_party_due_cents;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.delete_card_purchase_transactions() from public, anon, authenticated;
revoke execute on function public.month_name_pt(public.month_key) from public, anon;
revoke execute on function public.card_bill_month(smallint, date) from public, anon;
revoke execute on function public.add_card_purchase(uuid, text, bigint, smallint, public.card_responsible, uuid, uuid, date) from public, anon;
revoke execute on function public.card_bill(uuid, public.month_key) from public, anon;
revoke execute on function public.card_bill_items(uuid, public.month_key) from public, anon;
revoke execute on function public.card_active_installments(uuid, public.month_key) from public, anon;
revoke execute on function public.register_third_party_payment(uuid, public.month_key) from public, anon;

grant execute on function public.month_name_pt(public.month_key) to authenticated;
grant execute on function public.card_bill_month(smallint, date) to authenticated;
grant execute on function public.add_card_purchase(uuid, text, bigint, smallint, public.card_responsible, uuid, uuid, date) to authenticated;
grant execute on function public.card_bill(uuid, public.month_key) to authenticated;
grant execute on function public.card_bill_items(uuid, public.month_key) to authenticated;
grant execute on function public.card_active_installments(uuid, public.month_key) to authenticated;
grant execute on function public.register_third_party_payment(uuid, public.month_key) to authenticated;
