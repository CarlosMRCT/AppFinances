-- =====================================================================
-- Acerto do casal e ajustes no resumo do mês.
--
-- Acerto (couple_settlement): em cada lançamento do Casal realizado no mês,
-- quem pagou (paid_by) adianta a parte do outro. Soma-se o que cada um
-- adiantou e abatem-se os Pix de acerto já feitos (transactions.kind =
-- 'settlement'). O resultado é quem transfere quanto para quem.
--
-- "Marcar como quitado" (settle_couple_month) grava em settlements e cria o
-- lançamento de acerto ligado a ele. Como todo settlement tem o seu
-- lançamento, o cálculo usa só os lançamentos: nada conta duas vezes.
--
-- home_summary passa a:
-- - usar couple_settlement no bloco Acerto (mesmo número da aba Cartão);
-- - abater reembolsos realizados (ex.: Mãe pagou a parte dela) do já gasto.
-- category_budget deixa a parte de terceiros fora do gasto por categoria.
-- =====================================================================

alter table public.settlements
  add column transaction_id uuid unique references public.transactions (id) on delete cascade;

-- ---------------------------------------------------------------------
-- Acerto do mês. Com menos de duas pessoas na casa, ready = false.
-- ---------------------------------------------------------------------
create function public.couple_settlement(p_month public.month_key)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_members uuid[];
  v_a uuid;
  v_b uuid;
  v_adv_a bigint;
  v_adv_b bigint;
  v_sent_a bigint;
  v_sent_b bigint;
  v_net bigint; -- > 0: A transfere para B
  v_items jsonb;
  v_transfers jsonb;
begin
  select array_agg(user_id order by joined_at, user_id) into v_members
  from public.household_members where household_id = v_household;

  if coalesce(cardinality(v_members), 0) < 2 then
    return jsonb_build_object(
      'ready', false, 'debtor_id', null, 'creditor_id', null, 'amount_cents', 0,
      'advanced', '[]'::jsonb, 'transferred', '[]'::jsonb, 'items', '[]'::jsonb, 'transfers', '[]'::jsonb
    );
  end if;
  v_a := v_members[1];
  v_b := v_members[2];

  with items as (
    select
      t.id, t.date, t.created_at, t.description, t.amount_cents, t.paid_by,
      t.amount_cents - public.person_share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, t.paid_by)
        as advanced_cents
    from public.transactions t
    where t.household_id = v_household
      and t.competence_month = p_month
      and t.kind = 'expense'
      and t.status = 'done'
      and t.scope = 'shared'
  )
  select
    coalesce(sum(advanced_cents) filter (where paid_by = v_a), 0),
    coalesce(sum(advanced_cents) filter (where paid_by = v_b), 0),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'date', date, 'description', description, 'amount_cents', amount_cents,
      'paid_by', paid_by, 'advanced_cents', advanced_cents
    ) order by date desc, created_at desc) filter (where advanced_cents > 0), '[]'::jsonb)
  into v_adv_a, v_adv_b, v_items
  from items;

  with transfers as (
    select t.id, t.date, t.created_at, t.description, t.amount_cents, coalesce(t.paid_by, t.owner_id) as from_user
    from public.transactions t
    where t.household_id = v_household
      and t.competence_month = p_month
      and t.kind = 'settlement'
      and t.status = 'done'
  )
  select
    coalesce(sum(amount_cents) filter (where from_user = v_a), 0),
    coalesce(sum(amount_cents) filter (where from_user = v_b), 0),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'date', date, 'description', description, 'amount_cents', amount_cents, 'from_user', from_user
    ) order by date desc, created_at desc), '[]'::jsonb)
  into v_sent_a, v_sent_b, v_transfers
  from transfers;

  v_net := (v_adv_b - v_adv_a) - v_sent_a + v_sent_b;

  return jsonb_build_object(
    'ready', true,
    'debtor_id', case when v_net > 0 then v_a when v_net < 0 then v_b end,
    'creditor_id', case when v_net > 0 then v_b when v_net < 0 then v_a end,
    'amount_cents', abs(v_net),
    'advanced', jsonb_build_array(
      jsonb_build_object('user_id', v_a, 'cents', v_adv_a),
      jsonb_build_object('user_id', v_b, 'cents', v_adv_b)
    ),
    'transferred', jsonb_build_array(
      jsonb_build_object('user_id', v_a, 'cents', v_sent_a),
      jsonb_build_object('user_id', v_b, 'cents', v_sent_b)
    ),
    'items', v_items,
    'transfers', v_transfers
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Marca o acerto do mês como quitado: settlements + lançamento de acerto.
-- O valor é o calculado agora; sem nada a acertar, erro nothing_to_settle.
-- ---------------------------------------------------------------------
create function public.settle_couple_month(p_month public.month_key)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_result jsonb;
  v_debtor uuid;
  v_creditor uuid;
  v_amount bigint;
  v_creditor_name text;
  v_transaction uuid;
begin
  -- Serializa: dois toques em "Marcar como quitado" não geram dois acertos.
  perform 1 from public.households where id = v_household for update;

  v_result := public.couple_settlement(p_month);
  v_amount := (v_result ->> 'amount_cents')::bigint;
  if not (v_result ->> 'ready')::boolean or v_amount <= 0 then
    raise exception 'nothing_to_settle' using errcode = 'P0001';
  end if;
  v_debtor := (v_result ->> 'debtor_id')::uuid;
  v_creditor := (v_result ->> 'creditor_id')::uuid;

  select coalesce(nullif(trim(nickname), ''), nullif(trim(display_name), ''), 'parceiro(a)')
  into v_creditor_name
  from public.profiles where id = v_creditor;

  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    payment_method, status, scope
  )
  values (
    v_household, v_debtor, v_debtor, 'settlement',
    'Acerto ' || to_char((p_month || '-01')::date, 'MM/YYYY') || ' para ' || v_creditor_name,
    v_amount, public.today_sao_paulo(), p_month, 'pix', 'done', 'personal'
  )
  returning id into v_transaction;

  insert into public.settlements (household_id, month, from_user, to_user, amount_cents, transaction_id)
  values (v_household, p_month, v_debtor, v_creditor, v_amount, v_transaction);

  return jsonb_build_object('debtor_id', v_debtor, 'creditor_id', v_creditor, 'amount_cents', v_amount);
end;
$$;

-- ---------------------------------------------------------------------
-- home_summary: igual à versão anterior, com duas mudanças:
-- 1. Já gasto = saídas realizadas - reembolsos realizados (o reembolso da
--    Mãe abate o custo do cartão; continua fora da base do mês).
-- 2. Bloco Acerto vem de couple_settlement.
-- ---------------------------------------------------------------------
create or replace function public.home_summary(p_month public.month_key, p_person uuid default null)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_uid uuid := (select auth.uid());
  v_income bigint;
  v_savings_in bigint;
  v_savings_out bigint;
  v_spent bigint;
  v_planned bigint;
  v_base bigint;
  v_savings jsonb;
  v_couple jsonb;
  v_fixed jsonb;
  v_reconciliation jsonb;
begin
  perform public.assert_person_in_household(v_household, p_person);

  select
    coalesce(sum(share_cents) filter (where kind = 'income' and not is_refund), 0),
    coalesce(sum(share_cents) filter (where kind = 'savings_in'), 0),
    coalesce(sum(share_cents) filter (where kind = 'savings_out'), 0),
    coalesce(sum(share_cents) filter (where kind = 'expense' and status = 'done'), 0)
      - coalesce(sum(share_cents) filter (where kind = 'income' and is_refund and status = 'done'), 0),
    coalesce(sum(share_cents) filter (where kind = 'expense' and status = 'planned'), 0)
  into v_income, v_savings_in, v_savings_out, v_spent, v_planned
  from public.month_lines(p_month, p_person);

  v_base := v_income - v_savings_in + v_savings_out;

  -- Caixinha: saldo acumulado até o fim do mês (só movimentos realizados).
  select jsonb_build_object(
    'balance_cents', coalesce((
      select sum(
        case when t.kind = 'savings_in' then 1 else -1 end
        * public.person_share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, p_person)
      )
      from public.transactions t
      where t.household_id = v_household
        and t.kind in ('savings_in', 'savings_out')
        and t.status = 'done'
        and t.competence_month <= p_month
    ), 0),
    'box_count', count(b.id),
    'institution', case when count(distinct coalesce(b.institution, b.name)) = 1
                        then min(coalesce(b.institution, b.name)) end
  )
  into v_savings
  from public.savings_boxes b
  where b.household_id = v_household
    and (p_person is null or b.owner_id = p_person);

  -- Acerto do casal: o mesmo cálculo da aba Cartão & Acerto.
  v_couple := public.couple_settlement(p_month);

  -- Fixos ativos da visão. Fixo do Casal divide 50/50.
  with items as (
    select
      r.id,
      r.description,
      r.day_of_month,
      public.person_share_cents(r.amount_cents, r.scope, r.owner_id, case when r.scope = 'shared' then 50::smallint end, p_person) as share_cents
    from public.recurring_items r
    where r.household_id = v_household and r.is_active
  )
  select jsonb_build_object(
    'total_cents', coalesce(sum(share_cents), 0),
    'count', count(*),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'description', description, 'day_of_month', day_of_month, 'amount_cents', share_cents
    ) order by day_of_month, description), '[]'::jsonb)
  )
  into v_fixed
  from items
  where share_cents > 0;

  -- Conferência com o banco: sempre a de quem está logado (RLS: só o dono vê).
  select jsonb_build_object(
    'checked', r.bank_balance_cents is not null,
    'checked_at', r.bank_balance_at
  )
  into v_reconciliation
  from public.monthly_reconciliations r
  where r.owner_id = v_uid and r.month = p_month;

  return jsonb_build_object(
    'month', p_month,
    'person_id', p_person,
    'income_cents', v_income,
    'savings_in_cents', v_savings_in,
    'savings_out_cents', v_savings_out,
    'base_cents', v_base,
    'spent_cents', v_spent,
    'planned_cents', v_planned,
    'committed_cents', v_spent + v_planned,
    'free_cents', v_base - v_spent - v_planned,
    'spent_bp', case when v_base > 0 then (v_spent * 10000) / v_base end,
    'committed_bp', case when v_base > 0 then ((v_spent + v_planned) * 10000) / v_base end,
    'savings', v_savings,
    'settlement', jsonb_build_object(
      'debtor_id', v_couple -> 'debtor_id',
      'creditor_id', v_couple -> 'creditor_id',
      'amount_cents', (v_couple ->> 'amount_cents')::bigint
    ),
    'fixed', v_fixed,
    'reconciliation', coalesce(v_reconciliation, jsonb_build_object('checked', false, 'checked_at', null))
  );
end;
$$;

-- ---------------------------------------------------------------------
-- category_budget: igual à anterior, sem a parte de terceiros (ex.: compras
-- da Mãe no cartão), que não é consumo da casa.
-- ---------------------------------------------------------------------
create or replace function public.category_budget(p_month public.month_key, p_person uuid default null)
returns table (
  category_id uuid,
  category_name text,
  expected_cents bigint,
  spent_cents bigint,
  spent_bp bigint
)
language sql
stable
set search_path = ''
as $$
  with spent as (
    select l.category_id, sum(l.share_cents)::bigint as cents
    from public.month_lines(p_month, p_person) l
    join public.transactions t on t.id = l.id
    where l.kind = 'expense' and l.status = 'done' and t.third_party_id is null
    group by l.category_id
  ),
  expected as (
    select b.category_id, b.expected_cents
    from public.budgets b
    where b.household_id = public.my_household_id()
      and b.month = p_month
      and b.owner_id is not distinct from p_person
  ),
  rows as (
    select
      c.id as category_id,
      c.name as category_name,
      c.sort_order,
      coalesce(e.expected_cents, 0) as expected_cents,
      coalesce(s.cents, 0) as spent_cents
    from public.categories c
    left join expected e on e.category_id = c.id
    left join spent s on s.category_id = c.id
    where c.household_id = public.my_household_id()
      and c.kind = 'expense'
    union all
    select null, 'Sem categoria', 100000, 0, s.cents
    from spent s
    where s.category_id is null
  )
  select
    r.category_id,
    r.category_name,
    r.expected_cents,
    r.spent_cents,
    case when r.expected_cents > 0 then (r.spent_cents * 10000) / r.expected_cents end
  from rows r
  where r.expected_cents > 0 or r.spent_cents > 0
  order by r.sort_order, r.category_name;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.couple_settlement(public.month_key) from public, anon;
revoke execute on function public.settle_couple_month(public.month_key) from public, anon;
grant execute on function public.couple_settlement(public.month_key) to authenticated;
grant execute on function public.settle_couple_month(public.month_key) to authenticated;
