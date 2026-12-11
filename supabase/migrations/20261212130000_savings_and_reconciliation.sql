-- =============================================================================
-- Caixinha e Conferência com o banco.
--
-- Caixinha
-- - Guardar = lançamento savings_in: sai do dinheiro do mês, como na planilha
--   (home_summary já desconta savings_in da base).
-- - Resgatar = savings_out com a categoria de entrada "Resgate".
-- - Saldo, total e progresso da meta saem dos lançamentos realizados, nunca de
--   coluna digitada. Resgate maior que o saldo é recusado.
-- - Movimentos sem caixinha (lançados antes de existir uma) aparecem numa
--   linha "Sem caixinha", para nada sumir do total.
--
-- Conferência (privada: sempre a de quem está logado)
-- - A conta de uma pessoa = lançamentos que passam pela conta dela: os que ela
--   pagou (paid_by), com entradas e resgates somando e saídas, guardados e
--   acertos pagos subtraindo, mais os acertos que ela recebeu.
-- - Dinheiro vivo (cash) não passa pelo banco e fica fora.
-- - Crédito conta no mês da fatura (competência), quando sai da conta.
-- - Tudo pelo mês de competência. Lançamentos com data em outro mês aparecem
--   numa lista própria, para explicar diferenças com o extrato.
-- - Saldo calculado = inicial + entradas realizadas - saídas realizadas.
-- - Projeção = saldo calculado + entradas previstas - saídas previstas.
-- - Diferença = saldo do banco - saldo calculado. Zero = conferido.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Caixinha
-- -----------------------------------------------------------------------------

-- Saldo realizado de uma caixinha (p_box nulo = movimentos sem caixinha).
create function public.savings_box_balance(p_box uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(case when t.kind = 'savings_in' then t.amount_cents else -t.amount_cents end), 0)::bigint
  from public.transactions t
  where t.household_id = public.current_household_id()
    and t.savings_box_id is not distinct from p_box
    and t.kind in ('savings_in', 'savings_out')
    and t.status = 'done';
$$;

-- Caixinha da casa, travada para a operação (dois resgates ao mesmo tempo não
-- passam do saldo). Erro SAVINGS_BOX_NOT_FOUND.
create function public.lock_savings_box(p_box uuid)
returns public.savings_boxes
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes;
begin
  select * into v_box
  from public.savings_boxes b
  where b.id = p_box and b.household_id = public.current_household_id()
  for update;
  if not found then
    raise exception 'SAVINGS_BOX_NOT_FOUND' using errcode = 'P0001';
  end if;
  return v_box;
end;
$$;

-- Caixinhas da casa com saldo e meta. Uma linha por caixinha, mais "Sem
-- caixinha" (id nulo) quando há saldo fora delas.
-- goal_pct: saldo / meta, nulo sem meta. total_cents: soma de todas as
-- linhas, igual em todas (a tela não soma nada).
create function public.savings_boxes_overview()
returns table (
  id uuid,
  owner_id uuid,
  name text,
  institution text,
  goal_cents bigint,
  saved_cents bigint,
  withdrawn_cents bigint,
  balance_cents bigint,
  goal_pct numeric,
  goal_remaining_cents bigint,
  total_cents bigint
)
language sql
stable
set search_path = ''
as $$
  with
  moves as (
    select
      t.savings_box_id as box_id,
      coalesce(sum(t.amount_cents) filter (where t.kind = 'savings_in'), 0)::bigint as saved,
      coalesce(sum(t.amount_cents) filter (where t.kind = 'savings_out'), 0)::bigint as withdrawn
    from public.transactions t
    where t.household_id = public.current_household_id()
      and t.kind in ('savings_in', 'savings_out')
      and t.status = 'done'
    group by t.savings_box_id
  ),
  rows as (
    select
      b.id, b.owner_id, b.name, b.institution, b.goal_cents, b.created_at,
      coalesce(m.saved, 0)::bigint as saved,
      coalesce(m.withdrawn, 0)::bigint as withdrawn
    from public.savings_boxes b
    left join moves m on m.box_id = b.id
    where b.household_id = public.current_household_id()
    union all
    select null, null, 'Sem caixinha', null, null, 'infinity'::timestamptz, m.saved, m.withdrawn
    from moves m
    where m.box_id is null and m.saved <> m.withdrawn
  )
  select
    r.id,
    r.owner_id,
    r.name,
    r.institution,
    r.goal_cents,
    r.saved,
    r.withdrawn,
    r.saved - r.withdrawn,
    case when r.goal_cents > 0 then round(greatest(r.saved - r.withdrawn, 0) * 100.0 / r.goal_cents, 1) end,
    case when r.goal_cents > 0 then greatest(r.goal_cents - (r.saved - r.withdrawn), 0) end,
    (sum(r.saved - r.withdrawn) over ())::bigint
  from rows r
  order by r.created_at, r.name;
$$;

-- Histórico de uma caixinha (p_box nulo = sem caixinha), do mais recente para o
-- mais antigo. balance_after_cents: saldo logo depois do movimento (nulo nos
-- previstos, que ainda não mexeram no saldo).
create function public.savings_box_history(p_box uuid)
returns table (
  id uuid,
  date date,
  competence_month public.month_key,
  kind public.transaction_kind,
  status public.transaction_status,
  description text,
  owner_id uuid,
  amount_cents bigint,
  signed_cents bigint,
  balance_after_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select h.id, h.date, h.competence_month, h.kind, h.status, h.description, h.owner_id, h.amount_cents,
    h.signed, case when h.status = 'done' then h.running end
  from (
    select
      t.id, t.date, t.created_at, t.competence_month, t.kind, t.status, t.description, t.owner_id, t.amount_cents,
      case when t.kind = 'savings_in' then t.amount_cents else -t.amount_cents end as signed,
      (sum(case
        when t.status <> 'done' then 0
        when t.kind = 'savings_in' then t.amount_cents
        else -t.amount_cents
      end) over (order by t.date, t.created_at, t.id rows unbounded preceding))::bigint as running
    from public.transactions t
    where t.household_id = public.current_household_id()
      and t.savings_box_id is not distinct from p_box
      and t.kind in ('savings_in', 'savings_out')
  ) h
  order by h.date desc, h.created_at desc, h.id desc;
$$;

-- Guardar. Lança savings_in no nome do dono da caixinha. Devolve o id do
-- lançamento. p_competence_month nulo = mês da data (guardar hoje a sobra de
-- novembro passa novembro, e a sobra sai de novembro).
-- Erros: SAVINGS_BOX_NOT_FOUND, INVALID_AMOUNT.
create function public.savings_deposit(
  p_box uuid,
  p_amount_cents bigint,
  p_date date default null,
  p_competence_month public.month_key default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes := public.lock_savings_box(p_box);
  v_date date := coalesce(p_date, public.today_sp());
  v_id uuid;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;

  insert into public.transactions (
    owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    payment_method, status, scope, savings_box_id
  )
  values (
    v_box.owner_id, v_box.owner_id, 'savings_in', left('Guardado na caixinha ' || v_box.name, 120),
    p_amount_cents, v_date, coalesce(p_competence_month, to_char(v_date, 'YYYY-MM')),
    'savings', 'done', 'personal', v_box.id
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Resgatar. Lança savings_out (entrada "Resgate"). Devolve o id do lançamento.
-- Erros: SAVINGS_BOX_NOT_FOUND, INVALID_AMOUNT, INSUFFICIENT_BALANCE.
create function public.savings_withdraw(
  p_box uuid,
  p_amount_cents bigint,
  p_date date default null,
  p_competence_month public.month_key default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes := public.lock_savings_box(p_box);
  v_date date := coalesce(p_date, public.today_sp());
  v_category uuid;
  v_id uuid;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'INVALID_AMOUNT' using errcode = 'P0001';
  end if;
  if p_amount_cents > public.savings_box_balance(v_box.id) then
    raise exception 'INSUFFICIENT_BALANCE' using errcode = 'P0001';
  end if;

  select c.id into v_category
  from public.categories c
  where c.household_id = v_box.household_id and c.kind = 'income' and c.name = 'Resgate';

  insert into public.transactions (
    owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, savings_box_id
  )
  values (
    v_box.owner_id, v_box.owner_id, 'savings_out', left('Resgate da caixinha ' || v_box.name, 120),
    p_amount_cents, v_date, coalesce(p_competence_month, to_char(v_date, 'YYYY-MM')),
    v_category, 'savings', 'done', 'personal', v_box.id
  )
  returning id into v_id;

  return v_id;
end;
$$;

-- Exclui uma caixinha zerada. Os lançamentos ficam (como "sem caixinha", com
-- saldo zero), para o histórico do mês não mudar.
-- Erros: SAVINGS_BOX_NOT_FOUND, BOX_HAS_BALANCE.
create function public.delete_savings_box(p_box uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes := public.lock_savings_box(p_box);
begin
  if public.savings_box_balance(v_box.id) <> 0 then
    raise exception 'BOX_HAS_BALANCE' using errcode = 'P0001';
  end if;
  update public.transactions set savings_box_id = null where savings_box_id = v_box.id;
  delete from public.savings_boxes where id = v_box.id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Conferência com o banco
-- -----------------------------------------------------------------------------

-- Lançamentos da conta de quem está logado que tocam o mês: os de competência
-- no mês (counts_in_month) e os com data no mês e competência em outro.
-- signed_cents: efeito no saldo da conta (entra = positivo).
-- off_month: data e competência em meses diferentes. Crédito segue a fatura
-- (a data é a da compra), então nunca é off_month e só entra pela competência.
create function public.account_lines(p_month public.month_key)
returns table (
  id uuid,
  date date,
  created_at timestamptz,
  competence_month public.month_key,
  description text,
  kind public.transaction_kind,
  status public.transaction_status,
  payment_method public.payment_method,
  category_name text,
  amount_cents bigint,
  signed_cents bigint,
  reconciled boolean,
  counts_in_month boolean,
  off_month boolean
)
language sql
stable
set search_path = ''
as $$
  select
    t.id, t.date, t.created_at, t.competence_month, t.description, t.kind, t.status, t.payment_method,
    c.name,
    t.amount_cents,
    case
      when t.kind = 'settlement' and s.to_user = (select auth.uid()) then t.amount_cents
      when t.kind in ('income', 'savings_out') then t.amount_cents
      else -t.amount_cents
    end,
    t.reconciled,
    t.competence_month = p_month,
    t.payment_method <> 'credit' and to_char(t.date, 'YYYY-MM') <> t.competence_month
  from public.transactions t
  left join public.settlements s on s.id = t.settlement_id
  left join public.categories c on c.id = t.category_id
  where t.household_id = public.current_household_id()
    and t.payment_method <> 'cash'
    and (
      t.competence_month = p_month
      or (t.payment_method <> 'credit' and to_char(t.date, 'YYYY-MM') = p_month)
    )
    and (
      t.paid_by = (select auth.uid())
      or (t.kind = 'settlement' and s.to_user = (select auth.uid()))
    )
  order by t.date, t.created_at, t.id;
$$;

-- Saldo calculado no fim do mês: inicial informado + realizados do mês.
-- Nulo se o saldo inicial do mês não foi informado.
create function public.account_calculated_balance(p_month public.month_key)
returns bigint
language sql
stable
set search_path = ''
as $$
  select r.opening_balance_cents + coalesce((
    select sum(l.signed_cents)
    from public.account_lines(p_month) l
    where l.counts_in_month and l.status = 'done'
  ), 0)::bigint
  from public.monthly_reconciliations r
  where r.owner_id = (select auth.uid()) and r.month = p_month;
$$;

-- Conferência do mês de quem está logado (uma linha).
-- suggested_opening_cents: saldo final calculado do mês anterior (nulo se o
-- mês anterior não tem saldo inicial).
-- calculated, difference e projection ficam nulos sem saldo inicial;
-- difference também sem o saldo do banco.
create function public.reconciliation(p_month public.month_key)
returns table (
  has_record boolean,
  opening_balance_cents bigint,
  suggested_opening_cents bigint,
  income_cents bigint,
  expense_cents bigint,
  calculated_cents bigint,
  bank_balance_cents bigint,
  bank_balance_at timestamptz,
  difference_cents bigint,
  planned_income_cents bigint,
  planned_expense_cents bigint,
  projection_cents bigint,
  done_count integer,
  reconciled_count integer,
  off_month_count integer
)
language sql
stable
set search_path = ''
as $$
  with
  lines as (
    select * from public.account_lines(p_month)
  ),
  totals as (
    select
      coalesce(sum(l.signed_cents) filter (
        where l.counts_in_month and l.status = 'done' and l.signed_cents > 0), 0)::bigint as income,
      coalesce(-sum(l.signed_cents) filter (
        where l.counts_in_month and l.status = 'done' and l.signed_cents < 0), 0)::bigint as expense,
      coalesce(sum(l.signed_cents) filter (
        where l.counts_in_month and l.status = 'planned' and l.signed_cents > 0), 0)::bigint as planned_income,
      coalesce(-sum(l.signed_cents) filter (
        where l.counts_in_month and l.status = 'planned' and l.signed_cents < 0), 0)::bigint as planned_expense,
      (count(*) filter (where l.counts_in_month and l.status = 'done'))::integer as done_n,
      (count(*) filter (where l.counts_in_month and l.status = 'done' and l.reconciled))::integer as reconciled_n,
      (count(*) filter (where l.off_month and l.status = 'done'))::integer as off_month_n
    from lines l
  ),
  rec as (
    select r.opening_balance_cents, r.bank_balance_cents, r.bank_balance_at
    from public.monthly_reconciliations r
    where r.owner_id = (select auth.uid()) and r.month = p_month
  ),
  calc as (
    select
      t.*,
      r.opening_balance_cents as opening,
      r.bank_balance_cents as bank,
      r.bank_balance_at as bank_at,
      r.opening_balance_cents is not null as has_record,
      r.opening_balance_cents + t.income - t.expense as calculated
    from totals t
    left join rec r on true
  )
  select
    c.has_record,
    c.opening,
    public.account_calculated_balance(public.add_months(p_month, -1)),
    c.income,
    c.expense,
    c.calculated,
    c.bank,
    c.bank_at,
    c.bank - c.calculated,
    c.planned_income,
    c.planned_expense,
    c.calculated + c.planned_income - c.planned_expense,
    c.done_n,
    c.reconciled_n,
    c.off_month_n
  from calc c;
$$;

-- Grava o saldo inicial e o saldo do banco do mês de quem está logado.
-- p_bank_balance_cents nulo apaga o saldo do banco (e a data/hora).
-- p_bank_balance_at nulo com saldo informado = agora.
create function public.save_reconciliation(
  p_month public.month_key,
  p_opening_balance_cents bigint,
  p_bank_balance_cents bigint default null,
  p_bank_balance_at timestamptz default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if p_opening_balance_cents is null then
    raise exception 'OPENING_REQUIRED' using errcode = 'P0001';
  end if;

  insert into public.monthly_reconciliations (month, opening_balance_cents, bank_balance_cents, bank_balance_at)
  values (
    p_month,
    p_opening_balance_cents,
    p_bank_balance_cents,
    case when p_bank_balance_cents is not null then coalesce(p_bank_balance_at, now()) end
  )
  on conflict (owner_id, month) do update
  set opening_balance_cents = excluded.opening_balance_cents,
      bank_balance_cents = excluded.bank_balance_cents,
      bank_balance_at = excluded.bank_balance_at;
end;
$$;

-- -----------------------------------------------------------------------------
-- month_entries passa a devolver o mês de competência, para o Lançar editar
-- sem trocar a competência de um lançamento com data em outro mês.
-- -----------------------------------------------------------------------------

drop function public.month_entries(public.month_key, uuid, public.transaction_status);

create function public.month_entries(
  p_month public.month_key,
  p_person uuid default null,
  p_status public.transaction_status default null
)
returns table (
  id uuid,
  date date,
  competence_month public.month_key,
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
    e.id, e.date, p_month, e.description, e.kind, e.status, e.payment_method, e.category_id, c.name,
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
-- Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.savings_box_balance(uuid) from public, anon;
revoke execute on function public.lock_savings_box(uuid) from public, anon;
revoke execute on function public.savings_boxes_overview() from public, anon;
revoke execute on function public.savings_box_history(uuid) from public, anon;
revoke execute on function public.savings_deposit(uuid, bigint, date, public.month_key) from public, anon;
revoke execute on function public.savings_withdraw(uuid, bigint, date, public.month_key) from public, anon;
revoke execute on function public.delete_savings_box(uuid) from public, anon;
revoke execute on function public.account_lines(public.month_key) from public, anon;
revoke execute on function public.account_calculated_balance(public.month_key) from public, anon;
revoke execute on function public.reconciliation(public.month_key) from public, anon;
revoke execute on function public.save_reconciliation(public.month_key, bigint, bigint, timestamptz) from public, anon;
revoke execute on function public.month_entries(public.month_key, uuid, public.transaction_status) from public, anon;

grant execute on function public.savings_box_balance(uuid) to authenticated;
-- Chamada por savings_deposit, savings_withdraw e delete_savings_box (security invoker).
grant execute on function public.lock_savings_box(uuid) to authenticated;
grant execute on function public.savings_boxes_overview() to authenticated;
grant execute on function public.savings_box_history(uuid) to authenticated;
grant execute on function public.savings_deposit(uuid, bigint, date, public.month_key) to authenticated;
grant execute on function public.savings_withdraw(uuid, bigint, date, public.month_key) to authenticated;
grant execute on function public.delete_savings_box(uuid) to authenticated;
grant execute on function public.account_lines(public.month_key) to authenticated;
grant execute on function public.account_calculated_balance(public.month_key) to authenticated;
grant execute on function public.reconciliation(public.month_key) to authenticated;
grant execute on function public.save_reconciliation(public.month_key, bigint, bigint, timestamptz) to authenticated;
grant execute on function public.month_entries(public.month_key, uuid, public.transaction_status) to authenticated;
