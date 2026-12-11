-- =============================================================================
-- Aba Início: resumo do mês, movimentações, orçamento por categoria e
-- sugestões do Lançar.
--
-- Todos os números da tela saem daqui. O app só exibe.
-- Todas as funções são security invoker: a RLS das tabelas continua valendo.
--
-- Visão (p_person):
-- - nulo = Casal: tudo da casa, valor cheio.
-- - id de um membro: lançamentos pessoais dele + a parte dele nos lançamentos
--   da casa (scope = 'shared').
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Parte de uma pessoa num lançamento, em centavos.
-- Nos lançamentos da casa, a parte do dono é arredondada (meio centavo para
-- cima) e a do outro é o resto: as duas partes sempre somam o valor cheio.
-- -----------------------------------------------------------------------------

create function public.share_cents(
  p_amount bigint,
  p_scope public.transaction_scope,
  p_owner uuid,
  p_owner_pct smallint,
  p_person uuid
)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case
    when p_person is null then p_amount
    when p_scope = 'personal' then case when p_owner = p_person then p_amount else 0 end
    when p_owner = p_person then (p_amount * coalesce(p_owner_pct, 50) + 50) / 100
    else p_amount - (p_amount * coalesce(p_owner_pct, 50) + 50) / 100
  end;
$$;

-- Sinal do lançamento no extrato: o que entra na conta é positivo.
create function public.signed_cents(p_kind public.transaction_kind, p_cents bigint)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case when p_kind in ('income', 'savings_out') then p_cents else -p_cents end;
$$;

-- -----------------------------------------------------------------------------
-- Lançamentos de um mês de competência na visão pedida, com a parte da visão.
-- Base de todas as outras funções desta migration.
-- -----------------------------------------------------------------------------

create function public.entries_for_view(p_month public.month_key, p_person uuid default null)
returns table (
  id uuid,
  date date,
  created_at timestamptz,
  description text,
  kind public.transaction_kind,
  status public.transaction_status,
  payment_method public.payment_method,
  category_id uuid,
  owner_id uuid,
  paid_by uuid,
  scope public.transaction_scope,
  owner_share_pct smallint,
  is_refund boolean,
  third_party_id uuid,
  savings_box_id uuid,
  reconciled boolean,
  amount_cents bigint,
  view_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select *
  from (
    select
      t.id, t.date, t.created_at, t.description, t.kind, t.status, t.payment_method, t.category_id,
      t.owner_id, t.paid_by, t.scope, t.owner_share_pct, t.is_refund, t.third_party_id,
      t.savings_box_id, t.reconciled, t.amount_cents,
      public.share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, p_person) as view_cents
    from public.transactions t
    where t.household_id = public.current_household_id()
      and t.competence_month = p_month
      and (
        p_person is null
        or exists (
          select 1 from public.household_members m
          where m.household_id = t.household_id and m.user_id = p_person
        )
      )
  ) e
  where e.view_cents > 0;
$$;

-- -----------------------------------------------------------------------------
-- Resumo do Início (uma linha).
--
-- base (dinheiro do mês) = entradas do mês (realizadas e previstas), sem
--   reembolsos de terceiros (is_refund ou third_party_id) e menos o que foi
--   para a caixinha (savings_in).
-- spent (já gasto) = saídas realizadas, sem a parte de terceiros.
-- committed (comprometido) = saídas previstas, sem a parte de terceiros.
-- free (livre para gastar) = base - spent - committed.
-- spent_pct = spent / base; committed_pct = (spent + committed) / base.
--   Nulos quando base <= 0 (nunca divide por zero).
--
-- Caixinha: saldo acumulado até o fim do mês (savings_in - savings_out realizados).
-- Fixos: itens recorrentes ativos; na visão de uma pessoa, os pessoais dela e
--   metade dos da casa.
-- Acerto do casal (independe da visão): cada saída realizada da casa no mês
--   gera dívida da parte de cada um com quem pagou; acertos já registrados em
--   settlements abatem. Devolve só o saldo líquido.
-- Conferência: quantos lançamentos realizados da visão já foram conferidos.
-- -----------------------------------------------------------------------------

create function public.home_summary(p_month public.month_key, p_person uuid default null)
returns table (
  income_cents bigint,
  refunds_cents bigint,
  savings_in_cents bigint,
  base_cents bigint,
  spent_cents bigint,
  committed_cents bigint,
  free_cents bigint,
  spent_pct numeric,
  committed_pct numeric,
  savings_balance_cents bigint,
  savings_institutions text[],
  fixed_total_cents bigint,
  fixed_count integer,
  fixed_names text[],
  settlement_debtor uuid,
  settlement_creditor uuid,
  settlement_cents bigint,
  done_count integer,
  reconciled_count integer,
  bank_checked_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with
  e as (
    select * from public.entries_for_view(p_month, p_person)
  ),
  totals as (
    select
      coalesce(sum(view_cents) filter (
        where kind = 'income' and not is_refund and third_party_id is null), 0)::bigint as income,
      coalesce(sum(view_cents) filter (
        where kind = 'income' and (is_refund or third_party_id is not null)), 0)::bigint as refunds,
      coalesce(sum(view_cents) filter (where kind = 'savings_in'), 0)::bigint as savings_in,
      coalesce(sum(view_cents) filter (
        where kind = 'expense' and status = 'done' and third_party_id is null), 0)::bigint as spent,
      coalesce(sum(view_cents) filter (
        where kind = 'expense' and status = 'planned' and third_party_id is null), 0)::bigint as committed,
      (count(*) filter (where status = 'done'))::integer as done_count,
      (count(*) filter (where status = 'done' and reconciled))::integer as reconciled_count
    from e
  ),
  money as (
    select t.*, t.income - t.savings_in as base from totals t
  ),
  savings as (
    -- Para a caixinha o sinal é o inverso do extrato: savings_in soma, savings_out tira.
    select coalesce(sum(-public.signed_cents(
      t.kind, public.share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, p_person)
    )), 0)::bigint as balance
    from public.transactions t
    where t.household_id = public.current_household_id()
      and t.kind in ('savings_in', 'savings_out')
      and t.status = 'done'
      and t.competence_month <= p_month
  ),
  boxes as (
    select coalesce(array_agg(distinct b.institution order by b.institution)
      filter (where b.institution is not null), '{}') as institutions
    from public.savings_boxes b
    where b.household_id = public.current_household_id()
      and (p_person is null or b.owner_id = p_person)
  ),
  fixed as (
    select
      r.description,
      r.day_of_month,
      public.share_cents(r.amount_cents, r.scope, r.owner_id, 50::smallint, p_person) as cents
    from public.recurring_items r
    where r.household_id = public.current_household_id()
      and r.is_active
  ),
  fixed_agg as (
    select
      coalesce(sum(cents), 0)::bigint as total,
      count(*)::integer as n,
      coalesce((array_agg(description order by day_of_month, description))[1:3], '{}') as names
    from fixed
    where cents > 0
  ),
  debts as (
    -- Parte de cada membro que não pagou, devida a quem pagou.
    select m.user_id as debtor, t.paid_by as creditor,
      public.share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, m.user_id) as cents
    from public.transactions t
    join public.household_members m on m.household_id = t.household_id and m.user_id <> t.paid_by
    where t.household_id = public.current_household_id()
      and t.competence_month = p_month
      and t.kind = 'expense'
      and t.status = 'done'
      and t.third_party_id is null
    union all
    -- Acerto pago: quem pagou passa a ter crédito com quem recebeu.
    select s.to_user, s.from_user, s.amount_cents
    from public.settlements s
    where s.household_id = public.current_household_id()
      and s.month = p_month
  ),
  pairs as (
    select debtor, creditor, sum(cents)::bigint as cents from debts group by debtor, creditor
  ),
  net as (
    select p.debtor, p.creditor,
      p.cents - coalesce((
        select q.cents from pairs q where q.debtor = p.creditor and q.creditor = p.debtor
      ), 0) as cents
    from pairs p
  ),
  settlement as (
    select debtor, creditor, cents from net where cents > 0 order by cents desc limit 1
  ),
  reconciliation as (
    select r.bank_balance_at
    from public.monthly_reconciliations r
    where r.owner_id = (select auth.uid()) and r.month = p_month
  )
  select
    m.income,
    m.refunds,
    m.savings_in,
    m.base,
    m.spent,
    m.committed,
    m.base - m.spent - m.committed,
    case when m.base > 0 then round(m.spent * 100.0 / m.base, 1) end,
    case when m.base > 0 then round((m.spent + m.committed) * 100.0 / m.base, 1) end,
    (select balance from savings),
    (select institutions from boxes),
    f.total,
    f.n,
    f.names,
    (select debtor from settlement),
    (select creditor from settlement),
    coalesce((select cents from settlement), 0),
    m.done_count,
    m.reconciled_count,
    (select bank_balance_at from reconciliation)
  from money m
  cross join fixed_agg f;
$$;

-- -----------------------------------------------------------------------------
-- Movimentações do mês para a lista do Início.
-- p_status nulo = todos. day_total_cents soma as linhas do mesmo dia já
-- filtradas, com sinal (entradas positivas).
-- -----------------------------------------------------------------------------

create function public.month_entries(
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
  payment_method public.payment_method,
  category_id uuid,
  category_name text,
  owner_id uuid,
  paid_by uuid,
  scope public.transaction_scope,
  owner_share_pct smallint,
  is_refund boolean,
  savings_box_id uuid,
  amount_cents bigint,
  view_cents bigint,
  signed_view_cents bigint,
  day_total_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select
    e.id, e.date, e.description, e.kind, e.status, e.payment_method, e.category_id, c.name,
    e.owner_id, e.paid_by, e.scope, e.owner_share_pct, e.is_refund, e.savings_box_id,
    e.amount_cents, e.view_cents,
    public.signed_cents(e.kind, e.view_cents),
    (sum(public.signed_cents(e.kind, e.view_cents)) over (partition by e.date))::bigint
  from public.entries_for_view(p_month, p_person) e
  left join public.categories c on c.id = e.category_id
  where p_status is null or e.status = p_status
  order by e.date desc, e.created_at desc;
$$;

-- -----------------------------------------------------------------------------
-- Orçamento por categoria: esperado x gasto (saídas realizadas, sem terceiros).
-- Orçamento do casal tem owner_id nulo; o de uma pessoa, owner_id = ela.
-- Entram as categorias com orçamento no mês ou com gasto no mês. Gasto sem
-- categoria aparece numa linha "Sem categoria", para nada sumir do total.
-- spent_pct nulo quando o esperado é 0 ("sem limite").
-- -----------------------------------------------------------------------------

create function public.budget_by_category(p_month public.month_key, p_person uuid default null)
returns table (
  category_id uuid,
  name text,
  expected_cents bigint,
  spent_cents bigint,
  spent_pct numeric
)
language sql
stable
set search_path = ''
as $$
  with
  b as (
    select bu.category_id, bu.expected_cents
    from public.budgets bu
    where bu.household_id = public.current_household_id()
      and bu.month = p_month
      and bu.owner_id is not distinct from p_person
  ),
  s as (
    select e.category_id, sum(e.view_cents)::bigint as spent
    from public.entries_for_view(p_month, p_person) e
    where e.kind = 'expense' and e.status = 'done' and e.third_party_id is null
    group by e.category_id
  ),
  rows as (
    select c.id, c.name, c.sort_order,
      coalesce(b.expected_cents, 0)::bigint as expected,
      coalesce(s.spent, 0)::bigint as spent
    from public.categories c
    left join b on b.category_id = c.id
    left join s on s.category_id = c.id
    where c.household_id = public.current_household_id()
      and c.kind = 'expense'
      and (b.category_id is not null or s.category_id is not null)
    union all
    select null, 'Sem categoria', 2147483647, 0, s.spent
    from s
    where s.category_id is null
  )
  select id, name, expected, spent,
    case when expected > 0 then round(spent * 100.0 / expected, 1) end
  from rows
  order by sort_order, name;
$$;

-- -----------------------------------------------------------------------------
-- Ajustes > Orçamento
-- -----------------------------------------------------------------------------

create function public.set_budget(
  p_month public.month_key,
  p_owner uuid,
  p_category uuid,
  p_expected_cents bigint
)
returns void
language sql
set search_path = ''
as $$
  insert into public.budgets (owner_id, category_id, month, expected_cents)
  values (p_owner, p_category, p_month, p_expected_cents)
  on conflict (household_id, owner_id, category_id, month)
  do update set expected_cents = excluded.expected_cents;
$$;

-- Copia os valores do mês anterior (só os maiores que zero). Sobrescreve o que
-- já existir no mês. Devolve quantas categorias foram copiadas.
create function public.copy_budgets_from_previous_month(p_month public.month_key, p_owner uuid default null)
returns integer
language sql
set search_path = ''
as $$
  with copied as (
    insert into public.budgets (owner_id, category_id, month, expected_cents)
    select bu.owner_id, bu.category_id, p_month, bu.expected_cents
    from public.budgets bu
    where bu.household_id = public.current_household_id()
      and bu.month = public.add_months(p_month, -1)
      and bu.owner_id is not distinct from p_owner
      and bu.expected_cents > 0
    on conflict (household_id, owner_id, category_id, month)
    do update set expected_cents = excluded.expected_cents
    returning 1
  )
  select count(*)::integer from copied;
$$;

-- -----------------------------------------------------------------------------
-- Autocompletar do Lançar: descrições já usadas que contêm o texto, com a
-- categoria e a forma de pagamento do último uso. Prefixo primeiro.
-- -----------------------------------------------------------------------------

create function public.description_suggestions(p_query text, p_limit integer default 5)
returns table (
  description text,
  kind public.transaction_kind,
  category_id uuid,
  category_name text,
  payment_method public.payment_method
)
language sql
stable
set search_path = ''
as $$
  with
  q as (
    select replace(replace(replace(lower(trim(p_query)), '\', '\\'), '%', '\%'), '_', '\_') as term
  ),
  last_use as (
    select distinct on (lower(t.description))
      t.description, t.kind, t.category_id, c.name as category_name, t.payment_method, t.date, t.created_at
    from public.transactions t
    left join public.categories c on c.id = t.category_id
    cross join q
    where t.household_id = public.current_household_id()
      and t.kind <> 'settlement'
      and length(q.term) >= 2
      and lower(t.description) like '%' || q.term || '%'
    order by lower(t.description), t.date desc, t.created_at desc
  )
  select l.description, l.kind, l.category_id, l.category_name, l.payment_method
  from last_use l
  cross join q
  order by (lower(l.description) like q.term || '%') desc, l.date desc, l.created_at desc
  limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

-- -----------------------------------------------------------------------------
-- Permissões: só usuários logados; a RLS das tabelas filtra a casa.
-- -----------------------------------------------------------------------------

revoke execute on function public.share_cents(bigint, public.transaction_scope, uuid, smallint, uuid) from public, anon;
revoke execute on function public.signed_cents(public.transaction_kind, bigint) from public, anon;
revoke execute on function public.entries_for_view(public.month_key, uuid) from public, anon;
revoke execute on function public.home_summary(public.month_key, uuid) from public, anon;
revoke execute on function public.month_entries(public.month_key, uuid, public.transaction_status) from public, anon;
revoke execute on function public.budget_by_category(public.month_key, uuid) from public, anon;
revoke execute on function public.set_budget(public.month_key, uuid, uuid, bigint) from public, anon;
revoke execute on function public.copy_budgets_from_previous_month(public.month_key, uuid) from public, anon;
revoke execute on function public.description_suggestions(text, integer) from public, anon;

-- A migration inicial revogou estas duas de todos. Sem elas, o default de
-- transactions.date (today_sp) e as funções acima (add_months) falham para
-- quem está logado.
grant execute on function public.today_sp() to authenticated;
grant execute on function public.add_months(public.month_key, integer) to authenticated;

grant execute on function public.share_cents(bigint, public.transaction_scope, uuid, smallint, uuid) to authenticated;
grant execute on function public.signed_cents(public.transaction_kind, bigint) to authenticated;
grant execute on function public.entries_for_view(public.month_key, uuid) to authenticated;
grant execute on function public.home_summary(public.month_key, uuid) to authenticated;
grant execute on function public.month_entries(public.month_key, uuid, public.transaction_status) to authenticated;
grant execute on function public.budget_by_category(public.month_key, uuid) to authenticated;
grant execute on function public.set_budget(public.month_key, uuid, uuid, bigint) to authenticated;
grant execute on function public.copy_budgets_from_previous_month(public.month_key, uuid) to authenticated;
grant execute on function public.description_suggestions(text, integer) to authenticated;
