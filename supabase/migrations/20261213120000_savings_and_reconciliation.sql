-- =====================================================================
-- Caixinha e Conferência com o banco.
--
-- Caixinha
-- - Guardar = lançamento savings_in (sai do dinheiro do mês, como na
--   planilha). Resgatar = savings_out com a categoria de entrada "Resgate".
-- - Saldo de cada caixinha = guardados - resgates realizados, todos os
--   meses. Nunca é coluna: sai dos lançamentos.
-- - Resgate maior que o saldo é recusado (insufficient_balance).
-- - Caixinha com saldo não pode ser excluída (box_has_balance).
--
-- Conferência (privada: sempre a de quem está logado)
-- - Conta de uma pessoa = lançamentos que passam pela conta dela:
--   paid_by = ela (entradas somam, saídas, guardados e acertos pagos
--   subtraem) + acertos que ela recebeu (settlements.to_user).
--   Compra no crédito conta no mês da fatura, que é quando sai da conta.
-- - Tudo pelo mês de competência. Lançamentos com data em outro mês
--   aparecem numa lista própria para explicar diferenças com o extrato.
-- - Saldo calculado = inicial + entradas realizadas - saídas realizadas.
-- - Projeção = saldo calculado + entradas previstas - saídas previstas.
-- - Conferido = saldo do banco informado e diferença zero.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Caixinha
-- ---------------------------------------------------------------------

-- Saldo realizado de uma caixinha, em centavos.
create function public.savings_box_balance(p_box_id uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(case when t.kind = 'savings_in' then t.amount_cents else -t.amount_cents end), 0)::bigint
  from public.transactions t
  where t.savings_box_id = p_box_id
    and t.kind in ('savings_in', 'savings_out')
    and t.status = 'done';
$$;

-- Caixinha da casa do usuário, travada para a operação. Erro se não existir.
create function public.lock_my_savings_box(p_box_id uuid)
returns public.savings_boxes
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes;
begin
  select * into v_box from public.savings_boxes
  where id = p_box_id and household_id = public.my_household_id()
  for update;
  if not found then
    raise exception 'invalid_savings_box' using errcode = 'P0001';
  end if;
  return v_box;
end;
$$;

-- Todas as caixinhas da casa com saldo e progresso da meta.
-- goal_bp em pontos-base (10000 = 100%), nulo sem meta.
-- unassigned_cents: guardados lançados sem caixinha (antes de existir uma).
create function public.savings_overview()
returns jsonb
language sql
stable
set search_path = ''
as $$
  with boxes as (
    select
      b.id, b.owner_id, b.name, b.institution, b.goal_cents, b.created_at,
      coalesce(sum(t.amount_cents) filter (where t.kind = 'savings_in'), 0)::bigint as saved_cents,
      coalesce(sum(t.amount_cents) filter (where t.kind = 'savings_out'), 0)::bigint as withdrawn_cents
    from public.savings_boxes b
    left join public.transactions t
      on t.savings_box_id = b.id
     and t.kind in ('savings_in', 'savings_out')
     and t.status = 'done'
    where b.household_id = public.my_household_id()
    group by b.id
  ),
  unassigned as (
    select coalesce(sum(case when t.kind = 'savings_in' then t.amount_cents else -t.amount_cents end), 0)::bigint as cents
    from public.transactions t
    where t.household_id = public.my_household_id()
      and t.savings_box_id is null
      and t.kind in ('savings_in', 'savings_out')
      and t.status = 'done'
  )
  select jsonb_build_object(
    'total_cents', coalesce((select sum(saved_cents - withdrawn_cents) from boxes), 0) + (select cents from unassigned),
    'unassigned_cents', (select cents from unassigned),
    'boxes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id,
        'owner_id', owner_id,
        'name', name,
        'institution', institution,
        'goal_cents', goal_cents,
        'saved_cents', saved_cents,
        'withdrawn_cents', withdrawn_cents,
        'balance_cents', saved_cents - withdrawn_cents,
        'goal_bp', case when goal_cents > 0 then greatest(saved_cents - withdrawn_cents, 0) * 10000 / goal_cents end
      ) order by created_at, name)
      from boxes
    ), '[]'::jsonb)
  );
$$;

-- Histórico de uma caixinha, do mais recente para o mais antigo.
create function public.savings_box_history(p_box_id uuid)
returns table (
  id uuid,
  date date,
  competence_month public.month_key,
  kind public.transaction_kind,
  status public.transaction_status,
  description text,
  amount_cents bigint,
  signed_cents bigint
)
language sql
stable
set search_path = ''
as $$
  select
    t.id, t.date, t.competence_month, t.kind, t.status, t.description, t.amount_cents,
    case when t.kind = 'savings_in' then t.amount_cents else -t.amount_cents end
  from public.transactions t
  join public.savings_boxes b on b.id = t.savings_box_id
  where b.id = p_box_id
    and b.household_id = public.my_household_id()
    and t.kind in ('savings_in', 'savings_out')
  order by t.date desc, t.created_at desc;
$$;

-- Guardar: savings_in no nome do dono da caixinha.
-- p_competence_month nulo = mês da data (ex.: guardar hoje o que sobrou de
-- novembro passa novembro aqui).
create function public.savings_deposit(
  p_box_id uuid,
  p_amount_cents bigint,
  p_date date default null,
  p_competence_month public.month_key default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes := public.lock_my_savings_box(p_box_id);
  v_date date := coalesce(p_date, public.today_sao_paulo());
  v_id uuid;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;

  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    payment_method, status, scope, savings_box_id
  )
  values (
    v_box.household_id, v_box.owner_id, v_box.owner_id, 'savings_in', 'Guardado em ' || v_box.name,
    p_amount_cents, v_date, coalesce(p_competence_month, to_char(v_date, 'YYYY-MM')::public.month_key),
    'savings', 'done', 'personal', v_box.id
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Resgatar: savings_out (entrada "Resgate"). Não deixa o saldo ficar negativo.
create function public.savings_withdraw(
  p_box_id uuid,
  p_amount_cents bigint,
  p_date date default null,
  p_competence_month public.month_key default null
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  -- A trava na caixinha serializa dois resgates simultâneos.
  v_box public.savings_boxes := public.lock_my_savings_box(p_box_id);
  v_date date := coalesce(p_date, public.today_sao_paulo());
  v_category uuid;
  v_id uuid;
begin
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  if p_amount_cents > public.savings_box_balance(v_box.id) then
    raise exception 'insufficient_balance' using errcode = 'P0001';
  end if;

  select id into v_category from public.categories
  where household_id = v_box.household_id and kind = 'income' and name = 'Resgate';

  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, savings_box_id
  )
  values (
    v_box.household_id, v_box.owner_id, v_box.owner_id, 'savings_out', 'Resgate ' || v_box.name,
    p_amount_cents, v_date, coalesce(p_competence_month, to_char(v_date, 'YYYY-MM')::public.month_key),
    v_category, 'savings', 'done', 'personal', v_box.id
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Exclui uma caixinha zerada. O histórico fica nos lançamentos (sem caixinha).
create function public.delete_savings_box(p_box_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_box public.savings_boxes := public.lock_my_savings_box(p_box_id);
begin
  if public.savings_box_balance(v_box.id) <> 0 then
    raise exception 'box_has_balance' using errcode = 'P0001';
  end if;
  delete from public.savings_boxes where id = v_box.id;
end;
$$;

-- ---------------------------------------------------------------------
-- Conferência com o banco
-- ---------------------------------------------------------------------

-- Lançamentos que passam pela conta de quem está logado, com o efeito no
-- saldo (signed_cents: entra = positivo). Acerto do casal fica fora do
-- resumo do mês, mas mexe na conta: sai de quem pagou e entra em quem recebeu.
create function public.my_account_lines()
returns table (
  id uuid,
  date date,
  created_at timestamptz,
  competence_month public.month_key,
  description text,
  kind public.transaction_kind,
  status public.transaction_status,
  payment_method public.payment_method,
  amount_cents bigint,
  signed_cents bigint,
  reconciled boolean
)
language sql
stable
set search_path = ''
as $$
  select
    t.id, t.date, t.created_at, t.competence_month, t.description, t.kind, t.status, t.payment_method,
    t.amount_cents,
    case
      when t.kind = 'settlement' and s.to_user = (select auth.uid()) then t.amount_cents
      when t.kind in ('income', 'savings_out') then t.amount_cents
      else -t.amount_cents
    end,
    t.reconciled
  from public.transactions t
  left join public.settlements s on s.transaction_id = t.id
  where t.household_id = public.my_household_id()
    and (
      coalesce(t.paid_by, t.owner_id) = (select auth.uid())
      or (t.kind = 'settlement' and s.to_user = (select auth.uid()))
    );
$$;

-- Saldo calculado no fim de um mês. Nulo se o saldo inicial do mês não foi informado.
create function public.my_calculated_balance(p_month public.month_key)
returns bigint
language sql
stable
set search_path = ''
as $$
  select r.opening_balance_cents + coalesce((
    select sum(l.signed_cents)
    from public.my_account_lines() l
    where l.competence_month = p_month and l.status = 'done'
  ), 0)::bigint
  from public.monthly_reconciliations r
  where r.owner_id = (select auth.uid()) and r.month = p_month;
$$;

-- Tudo da conferência do mês, para o bottom sheet do Início.
create function public.reconciliation(p_month public.month_key)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rec public.monthly_reconciliations;
  v_previous public.month_key := public.add_months(p_month, -1);
  v_in bigint;
  v_out bigint;
  v_planned_in bigint;
  v_planned_out bigint;
  v_calculated bigint;
  v_difference bigint;
  v_lines jsonb;
  v_other jsonb;
begin
  perform public.my_household_id();

  select * into v_rec from public.monthly_reconciliations
  where owner_id = v_uid and month = p_month;

  select
    coalesce(sum(signed_cents) filter (where status = 'done' and signed_cents > 0), 0),
    coalesce(-sum(signed_cents) filter (where status = 'done' and signed_cents < 0), 0),
    coalesce(sum(signed_cents) filter (where status = 'planned' and signed_cents > 0), 0),
    coalesce(-sum(signed_cents) filter (where status = 'planned' and signed_cents < 0), 0),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', id,
      'date', date,
      'description', description,
      'kind', kind,
      'payment_method', payment_method,
      'signed_cents', signed_cents,
      'reconciled', reconciled
    ) order by date, created_at) filter (where status = 'done'), '[]'::jsonb)
  into v_in, v_out, v_planned_in, v_planned_out, v_lines
  from public.my_account_lines()
  where competence_month = p_month;

  -- Competência diferente da data: contam no mês de competência.
  -- counts_here: são deste mês, mas a data é de outro (ex.: recebido em novembro, de dezembro).
  -- counts_elsewhere: a data é deste mês, mas contam em outro.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'date', date,
    'competence_month', competence_month,
    'description', description,
    'status', status,
    'signed_cents', signed_cents,
    'counts_here', competence_month = p_month
  ) order by date, created_at), '[]'::jsonb)
  into v_other
  from public.my_account_lines()
  where to_char(date, 'YYYY-MM') <> competence_month
    and (competence_month = p_month or to_char(date, 'YYYY-MM') = p_month);

  v_calculated := coalesce(v_rec.opening_balance_cents, 0) + v_in - v_out;
  v_difference := case when v_rec.bank_balance_cents is not null then v_rec.bank_balance_cents - v_calculated end;

  return jsonb_build_object(
    'month', p_month,
    'opening_informed', v_rec.id is not null,
    'opening_cents', v_rec.opening_balance_cents,
    'suggested_opening_cents', public.my_calculated_balance(v_previous),
    'income_cents', v_in,
    'outflow_cents', v_out,
    'calculated_cents', v_calculated,
    'bank_balance_cents', v_rec.bank_balance_cents,
    'bank_balance_at', v_rec.bank_balance_at,
    'difference_cents', v_difference,
    'checked', coalesce(v_difference = 0, false),
    'planned_in_cents', v_planned_in,
    'planned_out_cents', v_planned_out,
    'projection_cents', v_calculated + v_planned_in - v_planned_out,
    'lines', v_lines,
    'other_competence', v_other
  );
end;
$$;

-- Grava saldo inicial e saldo do banco (nulo apaga o saldo do banco).
create function public.save_reconciliation(
  p_month public.month_key,
  p_opening_cents bigint,
  p_bank_balance_cents bigint default null,
  p_bank_balance_at timestamptz default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.my_household_id();
begin
  if p_opening_cents is null then
    raise exception 'invalid_amount' using errcode = 'P0001';
  end if;
  if (p_bank_balance_cents is null) <> (p_bank_balance_at is null) then
    raise exception 'invalid_bank_balance' using errcode = 'P0001';
  end if;

  insert into public.monthly_reconciliations (household_id, owner_id, month, opening_balance_cents, bank_balance_cents, bank_balance_at)
  values (v_household, (select auth.uid()), p_month, p_opening_cents, p_bank_balance_cents, p_bank_balance_at)
  on conflict (owner_id, month) do update
  set opening_balance_cents = excluded.opening_balance_cents,
      bank_balance_cents = excluded.bank_balance_cents,
      bank_balance_at = excluded.bank_balance_at;
end;
$$;

-- Marca/desmarca um lançamento da própria conta como conferido no extrato.
create function public.set_transaction_reconciled(p_transaction_id uuid, p_reconciled boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.my_account_lines() l where l.id = p_transaction_id) then
    raise exception 'invalid_transaction' using errcode = 'P0001';
  end if;
  update public.transactions set reconciled = coalesce(p_reconciled, false) where id = p_transaction_id;
end;
$$;

-- ---------------------------------------------------------------------
-- home_summary: igual à versão de 20261212140000, mas "conferido" passa a
-- ser diferença zero com o banco (antes bastava informar o saldo).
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
    'checked', coalesce(r.bank_balance_cents = public.my_calculated_balance(p_month), false),
    'informed', r.bank_balance_cents is not null,
    'difference_cents', r.bank_balance_cents - public.my_calculated_balance(p_month),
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
    'reconciliation', coalesce(
      v_reconciliation,
      jsonb_build_object('checked', false, 'informed', false, 'difference_cents', null, 'checked_at', null)
    )
  );
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke execute on function public.savings_box_balance(uuid) from public, anon;
revoke execute on function public.lock_my_savings_box(uuid) from public, anon;
revoke execute on function public.savings_overview() from public, anon;
revoke execute on function public.savings_box_history(uuid) from public, anon;
revoke execute on function public.savings_deposit(uuid, bigint, date, public.month_key) from public, anon;
revoke execute on function public.savings_withdraw(uuid, bigint, date, public.month_key) from public, anon;
revoke execute on function public.delete_savings_box(uuid) from public, anon;
revoke execute on function public.my_account_lines() from public, anon;
revoke execute on function public.my_calculated_balance(public.month_key) from public, anon;
revoke execute on function public.reconciliation(public.month_key) from public, anon;
revoke execute on function public.save_reconciliation(public.month_key, bigint, bigint, timestamptz) from public, anon;
revoke execute on function public.set_transaction_reconciled(uuid, boolean) from public, anon;

grant execute on function public.savings_box_balance(uuid) to authenticated;
grant execute on function public.lock_my_savings_box(uuid) to authenticated;
grant execute on function public.savings_overview() to authenticated;
grant execute on function public.savings_box_history(uuid) to authenticated;
grant execute on function public.savings_deposit(uuid, bigint, date, public.month_key) to authenticated;
grant execute on function public.savings_withdraw(uuid, bigint, date, public.month_key) to authenticated;
grant execute on function public.delete_savings_box(uuid) to authenticated;
grant execute on function public.my_account_lines() to authenticated;
grant execute on function public.my_calculated_balance(public.month_key) to authenticated;
grant execute on function public.reconciliation(public.month_key) to authenticated;
grant execute on function public.save_reconciliation(public.month_key, bigint, bigint, timestamptz) to authenticated;
grant execute on function public.set_transaction_reconciled(uuid, boolean) to authenticated;
