-- =============================================================================
-- Acerto do casal.
--
-- Para o mês: em cada saída realizada da casa (scope = 'shared'), quem pagou
-- (paid_by) adiantou a parte do outro (100% - owner_share_pct, quando quem
-- pagou é o dono). Somam-se os adiantamentos de cada um e abatem-se os Pix de
-- acerto já feitos entre os dois (transactions.kind = 'settlement': paid_by
-- mandou para o outro membro). O resultado é um valor líquido: quem transfere,
-- para quem e quanto.
--
-- "Marcar como quitado" (settle_couple) grava em settlements e cria o
-- lançamento de acerto (kind = 'settlement', settlement_id). A conta usa só os
-- lançamentos; a linha de settlements é o registro. Apagar um apaga o outro.
--
-- home_summary passa a usar a mesma conta, para o Início e o Cartão nunca
-- mostrarem números diferentes.
-- =============================================================================

alter table public.transactions
  add column settlement_id uuid unique references public.settlements (id) on delete cascade,
  add check (settlement_id is null or kind = 'settlement');

-- Apagar o lançamento de acerto apaga o registro do acerto.
create function public.delete_settlement_of_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.settlements where id = old.settlement_id;
  return old;
end;
$$;

create trigger transactions_delete_settlement
  after delete on public.transactions
  for each row
  when (old.settlement_id is not null)
  execute function public.delete_settlement_of_transaction();

-- -----------------------------------------------------------------------------
-- Itens que entram na conta do mês.
-- kind = 'expense': creditor (quem pagou) adiantou advanced_cents (a parte do
--   debtor).
-- kind = 'settlement': creditor mandou advanced_cents para o debtor (Pix de
--   acerto), o que abate a dívida de quem mandou.
-- -----------------------------------------------------------------------------

create function public.couple_settlement_items(p_month public.month_key)
returns table (
  id uuid,
  date date,
  description text,
  kind public.transaction_kind,
  creditor uuid,
  debtor uuid,
  amount_cents bigint,
  advanced_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select i.id, i.date, i.description, i.kind, i.creditor, i.debtor, i.amount_cents, i.advanced_cents
  from (
    select
      t.id, t.date, t.description, t.kind, t.paid_by as creditor, m.user_id as debtor, t.amount_cents,
      case
        when t.kind = 'settlement' then t.amount_cents
        else public.share_cents(t.amount_cents, t.scope, t.owner_id, t.owner_share_pct, m.user_id)
      end as advanced_cents,
      t.created_at
    from public.transactions t
    join public.household_members m on m.household_id = t.household_id and m.user_id <> t.paid_by
    where t.household_id = public.current_household_id()
      and t.competence_month = p_month
      and t.status = 'done'
      and (
        (t.kind = 'expense' and t.scope = 'shared' and t.third_party_id is null)
        or t.kind = 'settlement'
      )
  ) i
  where i.advanced_cents > 0
  order by i.kind, i.date desc, i.created_at desc;
$$;

-- -----------------------------------------------------------------------------
-- Resultado líquido do mês (uma linha): debtor transfere net_cents para
-- creditor. debtor e creditor nulos quando zera.
-- -----------------------------------------------------------------------------

create function public.couple_settlement(p_month public.month_key)
returns table (
  debtor uuid,
  creditor uuid,
  net_cents bigint,
  item_count integer
)
language sql
stable
set search_path = ''
as $$
  with
  items as (
    select * from public.couple_settlement_items(p_month)
  ),
  pairs as (
    select i.debtor, i.creditor, sum(i.advanced_cents)::bigint as cents
    from items i
    group by i.debtor, i.creditor
  ),
  net as (
    select p.debtor, p.creditor,
      p.cents - coalesce((
        select q.cents from pairs q where q.debtor = p.creditor and q.creditor = p.debtor
      ), 0) as cents
    from pairs p
  ),
  result as (
    select n.debtor, n.creditor, n.cents from net n where n.cents > 0 order by n.cents desc limit 1
  )
  select
    (select r.debtor from result r),
    (select r.creditor from result r),
    coalesce((select r.cents from result r), 0)::bigint,
    (select count(*)::integer from items);
$$;

-- -----------------------------------------------------------------------------
-- "Marcar como quitado". Devolve o valor quitado.
-- Erro: NOTHING_TO_SETTLE.
-- -----------------------------------------------------------------------------

create function public.settle_couple(p_month public.month_key)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_result record;
  v_settlement uuid;
begin
  -- Trava a casa: dois toques ao mesmo tempo não quitam duas vezes.
  perform 1 from public.households where id = public.current_household_id() for update;

  select * into v_result from public.couple_settlement(p_month);
  if v_result.net_cents <= 0 or v_result.debtor is null then
    raise exception 'NOTHING_TO_SETTLE' using errcode = 'P0001';
  end if;

  insert into public.settlements (month, from_user, to_user, amount_cents)
  values (p_month, v_result.debtor, v_result.creditor, v_result.net_cents)
  returning id into v_settlement;

  insert into public.transactions (
    owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    payment_method, status, scope, settlement_id
  )
  values (
    v_result.debtor, v_result.debtor, 'settlement',
    'Acerto de ' || public.month_name_pt(p_month),
    v_result.net_cents, public.today_sp(), p_month,
    'pix', 'done', 'personal', v_settlement
  );

  return v_result.net_cents;
end;
$$;

-- -----------------------------------------------------------------------------
-- home_summary: mesma assinatura, acerto vindo de couple_settlement.
-- -----------------------------------------------------------------------------

create or replace function public.home_summary(p_month public.month_key, p_person uuid default null)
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
  settlement as (
    select * from public.couple_settlement(p_month)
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
    (select net_cents from settlement),
    m.done_count,
    m.reconciled_count,
    (select bank_balance_at from reconciliation)
  from money m
  cross join fixed_agg f;
$$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.delete_settlement_of_transaction() from public, anon, authenticated;
revoke execute on function public.couple_settlement_items(public.month_key) from public, anon;
revoke execute on function public.couple_settlement(public.month_key) from public, anon;
revoke execute on function public.settle_couple(public.month_key) from public, anon;
grant execute on function public.couple_settlement_items(public.month_key) to authenticated;
grant execute on function public.couple_settlement(public.month_key) to authenticated;
grant execute on function public.settle_couple(public.month_key) to authenticated;
