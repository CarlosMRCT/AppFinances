-- =====================================================================
-- Aba Início: todos os números saem daqui, nunca somados no app.
--
-- Visão (p_person):
-- - uuid de uma pessoa: lançamentos pessoais dela + a parte dela dos
--   lançamentos do Casal (scope = 'shared').
-- - null: Casal, tudo da casa pelo valor cheio.
--
-- Todas as funções são security invoker: a RLS das tabelas continua valendo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Parte de uma pessoa num lançamento, em centavos.
-- Lançamento do Casal: o dono fica com floor(valor * pct / 100) e o outro
-- com o resto, então as duas partes sempre somam o valor cheio.
-- ---------------------------------------------------------------------
create function public.person_share_cents(
  p_amount_cents bigint,
  p_scope public.expense_scope,
  p_owner_id uuid,
  p_owner_share_pct smallint,
  p_person uuid
)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_person is null then p_amount_cents
    when p_scope = 'personal' then case when p_owner_id = p_person then p_amount_cents else 0 end
    when p_owner_id = p_person then (p_amount_cents * coalesce(p_owner_share_pct, 50)) / 100
    else p_amount_cents - (p_amount_cents * coalesce(p_owner_share_pct, 50)) / 100
  end;
$$;

-- Casa do usuário logado. Erro se ainda não tem casa.
create function public.my_household_id()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid;
begin
  select household_id into v_household
  from public.household_members
  where user_id = (select auth.uid());
  if v_household is null then
    raise exception 'not_in_household' using errcode = 'P0001';
  end if;
  return v_household;
end;
$$;

-- Garante que a pessoa da visão é da mesma casa (null = Casal, sempre válido).
create function public.assert_person_in_household(p_household uuid, p_person uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_person is not null and not exists (
    select 1 from public.household_members where household_id = p_household and user_id = p_person
  ) then
    raise exception 'invalid_person' using errcode = 'P0001';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Lançamentos do mês na visão, com a parte da visão (share_cents) e o
-- sinal para o extrato (signed_cents): entra dinheiro = positivo.
-- Base de todas as outras funções desta migration.
-- ---------------------------------------------------------------------
create function public.month_lines(p_month public.month_key, p_person uuid default null)
returns table (
  id uuid,
  date date,
  created_at timestamptz,
  description text,
  kind public.transaction_kind,
  status public.transaction_status,
  amount_cents bigint,
  share_cents bigint,
  signed_cents bigint,
  owner_id uuid,
  paid_by uuid,
  scope public.expense_scope,
  owner_share_pct smallint,
  category_id uuid,
  payment_method public.payment_method,
  savings_box_id uuid,
  card_installment_id uuid,
  is_refund boolean
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
begin
  perform public.assert_person_in_household(v_household, p_person);

  return query
  select
    s.id, s.date, s.created_at, s.description, s.kind, s.status, s.amount_cents,
    s.share_cents,
    case when s.kind in ('income', 'savings_out') then s.share_cents else -s.share_cents end,
    s.owner_id, s.paid_by, s.scope, s.owner_share_pct, s.category_id, s.payment_method,
    s.savings_box_id, s.card_installment_id, s.is_refund
  from (
    select t.*, public.person_share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, p_person) as share_cents
    from public.transactions t
    where t.household_id = v_household
      and t.competence_month = p_month
      -- Acerto entre os dois não é gasto nem entrada: fica fora do extrato e dos totais.
      and t.kind <> 'settlement'
  ) s
  where s.share_cents > 0;
end;
$$;

-- ---------------------------------------------------------------------
-- Movimentações da aba Início, agrupáveis por dia.
-- p_status: null = Todos, 'planned' = Previstos, 'done' = Realizados.
-- day_total_cents já respeita o filtro.
-- ---------------------------------------------------------------------
create function public.month_movements(
  p_month public.month_key,
  p_person uuid default null,
  p_status public.transaction_status default null
)
returns table (
  id uuid,
  date date,
  description text,
  kind public.transaction_kind,
  status public.transaction_status,
  amount_cents bigint,
  share_cents bigint,
  signed_cents bigint,
  day_total_cents bigint,
  owner_id uuid,
  paid_by uuid,
  scope public.expense_scope,
  owner_share_pct smallint,
  category_id uuid,
  category_name text,
  payment_method public.payment_method,
  is_refund boolean
)
language sql
stable
set search_path = ''
as $$
  select
    l.id, l.date, l.description, l.kind, l.status, l.amount_cents, l.share_cents, l.signed_cents,
    sum(l.signed_cents) over (partition by l.date)::bigint,
    l.owner_id, l.paid_by, l.scope, l.owner_share_pct, l.category_id, c.name, l.payment_method, l.is_refund
  from public.month_lines(p_month, p_person) l
  left join public.categories c on c.id = l.category_id
  where p_status is null or l.status = p_status
  order by l.date desc, l.created_at desc;
$$;

-- ---------------------------------------------------------------------
-- Card principal + blocos (Caixinha, Acerto, Fixos) + conferência.
--
-- Dinheiro do mês (base) = entradas (realizadas e previstas), sem reembolsos
-- de terceiros, menos o que foi para a caixinha, mais o que saiu dela.
-- Livre para gastar = base - já gasto (saídas realizadas) - comprometido
-- (saídas previstas). Percentuais em pontos-base (10000 = 100%); nulos
-- quando a base é zero ou negativa, para o app mostrar "sem base".
-- ---------------------------------------------------------------------
create function public.home_summary(p_month public.month_key, p_person uuid default null)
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
  v_settlement jsonb;
  v_fixed jsonb;
  v_reconciliation jsonb;
begin
  perform public.assert_person_in_household(v_household, p_person);

  select
    coalesce(sum(share_cents) filter (where kind = 'income' and not is_refund), 0),
    coalesce(sum(share_cents) filter (where kind = 'savings_in'), 0),
    coalesce(sum(share_cents) filter (where kind = 'savings_out'), 0),
    coalesce(sum(share_cents) filter (where kind = 'expense' and status = 'done'), 0),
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

  -- Acerto do casal no mês: cada um deve a sua parte do que o outro pagou.
  -- net > 0 = a pessoa deve. Acertos já quitados (settlements) abatem.
  with members as (
    select user_id from public.household_members where household_id = v_household
  ),
  net as (
    select
      m.user_id,
      coalesce((
        select sum(
          public.person_share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, m.user_id)
          - case when t.paid_by = m.user_id then t.amount_cents else 0 end
        )
        from public.transactions t
        where t.household_id = v_household
          and t.competence_month = p_month
          and t.kind = 'expense'
          and t.status = 'done'
      ), 0)
      - coalesce((select sum(s.amount_cents) from public.settlements s
                  where s.household_id = v_household and s.month = p_month and s.from_user = m.user_id), 0)
      + coalesce((select sum(s.amount_cents) from public.settlements s
                  where s.household_id = v_household and s.month = p_month and s.to_user = m.user_id), 0)
      as net_cents
    from members m
  )
  select case
    when count(*) = 2 and max(net_cents) > 0 then jsonb_build_object(
      'debtor_id', (select user_id from net order by net_cents desc limit 1),
      'creditor_id', (select user_id from net order by net_cents asc limit 1),
      'amount_cents', max(net_cents)
    )
    else jsonb_build_object('debtor_id', null, 'creditor_id', null, 'amount_cents', 0)
  end
  into v_settlement
  from net;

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
    'settlement', v_settlement,
    'fixed', v_fixed,
    'reconciliation', coalesce(v_reconciliation, jsonb_build_object('checked', false, 'checked_at', null))
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Orçamento por categoria: esperado x gasto (saídas realizadas).
-- Orçamento da pessoa = budgets.owner_id; do Casal = owner_id nulo.
-- spent_bp nulo quando esperado = 0 ("sem limite"), nunca divisão por zero.
-- Mostra categorias com orçamento ou com gasto; gasto sem categoria vira
-- uma linha "Sem categoria" (category_id nulo).
-- ---------------------------------------------------------------------
create function public.category_budget(p_month public.month_key, p_person uuid default null)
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
    where l.kind = 'expense' and l.status = 'done'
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
-- Autocompletar do lançamento: últimas descrições que começam com o texto,
-- com a categoria e a forma de pagamento do uso mais recente.
-- ---------------------------------------------------------------------
create function public.description_suggestions(p_query text, p_limit integer default 5)
returns table (
  description text,
  kind public.transaction_kind,
  category_id uuid,
  payment_method public.payment_method,
  last_date date
)
language sql
stable
set search_path = ''
as $$
  select d.description, d.kind, d.category_id, d.payment_method, d.date
  from (
    select distinct on (lower(t.description))
      t.description, t.kind, t.category_id, t.payment_method, t.date, t.created_at
    from public.transactions t
    where t.household_id = public.my_household_id()
      and t.kind <> 'settlement'
      and char_length(trim(coalesce(p_query, ''))) >= 2
      -- Escapa curingas do LIKE digitados pelo usuário.
      and t.description ilike replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
    order by lower(t.description), t.date desc, t.created_at desc
  ) d
  order by d.date desc, d.created_at desc
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

-- ---------------------------------------------------------------------
-- Ajustes > Orçamento
-- ---------------------------------------------------------------------

-- Grava o esperado de uma categoria (owner nulo = orçamento do Casal).
create function public.set_budget(
  p_month public.month_key,
  p_owner uuid,
  p_category_id uuid,
  p_expected_cents bigint
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
begin
  perform public.assert_person_in_household(v_household, p_owner);
  if p_expected_cents is null or p_expected_cents < 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  update public.budgets
  set expected_cents = p_expected_cents
  where household_id = v_household
    and owner_id is not distinct from p_owner
    and category_id = p_category_id
    and month = p_month;

  if not found then
    insert into public.budgets (household_id, owner_id, category_id, month, expected_cents)
    values (v_household, p_owner, p_category_id, p_month, p_expected_cents);
  end if;
end;
$$;

-- Copia os valores do mês anterior para p_month (sobrescreve o que houver).
-- Retorna quantas categorias foram copiadas.
create function public.copy_budgets_from_previous_month(p_month public.month_key, p_owner uuid default null)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
  v_previous public.month_key := public.add_months(p_month, -1);
  v_updated integer;
  v_inserted integer;
begin
  perform public.assert_person_in_household(v_household, p_owner);

  update public.budgets cur
  set expected_cents = prev.expected_cents
  from public.budgets prev
  where prev.household_id = v_household
    and prev.owner_id is not distinct from p_owner
    and prev.month = v_previous
    and cur.household_id = v_household
    and cur.owner_id is not distinct from p_owner
    and cur.month = p_month
    and cur.category_id = prev.category_id;
  get diagnostics v_updated = row_count;

  insert into public.budgets (household_id, owner_id, category_id, month, expected_cents)
  select v_household, p_owner, prev.category_id, p_month, prev.expected_cents
  from public.budgets prev
  where prev.household_id = v_household
    and prev.owner_id is not distinct from p_owner
    and prev.month = v_previous
    and not exists (
      select 1 from public.budgets cur
      where cur.household_id = v_household
        and cur.owner_id is not distinct from p_owner
        and cur.month = p_month
        and cur.category_id = prev.category_id
    );
  get diagnostics v_inserted = row_count;

  return v_updated + v_inserted;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.person_share_cents(bigint, public.expense_scope, uuid, smallint, uuid) from public, anon;
revoke execute on function public.my_household_id() from public, anon;
revoke execute on function public.assert_person_in_household(uuid, uuid) from public, anon;
revoke execute on function public.month_lines(public.month_key, uuid) from public, anon;
revoke execute on function public.month_movements(public.month_key, uuid, public.transaction_status) from public, anon;
revoke execute on function public.home_summary(public.month_key, uuid) from public, anon;
revoke execute on function public.category_budget(public.month_key, uuid) from public, anon;
revoke execute on function public.description_suggestions(text, integer) from public, anon;
revoke execute on function public.set_budget(public.month_key, uuid, uuid, bigint) from public, anon;
revoke execute on function public.copy_budgets_from_previous_month(public.month_key, uuid) from public, anon;

grant execute on function public.person_share_cents(bigint, public.expense_scope, uuid, smallint, uuid) to authenticated;
grant execute on function public.my_household_id() to authenticated;
grant execute on function public.assert_person_in_household(uuid, uuid) to authenticated;
grant execute on function public.month_lines(public.month_key, uuid) to authenticated;
grant execute on function public.month_movements(public.month_key, uuid, public.transaction_status) to authenticated;
grant execute on function public.home_summary(public.month_key, uuid) to authenticated;
grant execute on function public.category_budget(public.month_key, uuid) to authenticated;
grant execute on function public.description_suggestions(text, integer) to authenticated;
grant execute on function public.set_budget(public.month_key, uuid, uuid, bigint) to authenticated;
grant execute on function public.copy_budgets_from_previous_month(public.month_key, uuid) to authenticated;
