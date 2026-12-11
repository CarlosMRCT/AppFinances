-- =============================================================================
-- Fixos (recurring_items) viram previstos ao abrir o mês.
--
-- - generate_recurring(mês): para cada fixo ativo, cria um lançamento previsto
--   no mês. Idempotente: recurring_generations guarda (fixo, mês) já gerados.
--   Rodar de novo, em dois celulares ao mesmo tempo ou depois de apagar o
--   previsto nunca duplica. O índice único (recurring_id, competence_month) é
--   a última trava.
-- - Um fixo só gera a partir do mês em que foi cadastrado: voltar para meses
--   antigos não cria previstos retroativos.
-- - Alterar, pausar ou excluir um fixo atualiza os previstos ainda não
--   realizados do mês atual em diante. Realizados e meses passados ficam.
-- =============================================================================

-- Data de um dia do mês, limitada ao último dia (31 em fevereiro = 28 ou 29).
create function public.month_day(p_month public.month_key, p_day integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select least(
    to_date(p_month, 'YYYY-MM') + (greatest(p_day, 1) - 1),
    (to_date(p_month, 'YYYY-MM') + interval '1 month')::date - 1
  );
$$;

-- Mês de competência de hoje em São Paulo.
create function public.current_month_key()
returns public.month_key
language sql
stable
set search_path = ''
as $$
  select to_char(public.today_sp(), 'YYYY-MM')::public.month_key;
$$;

create table public.recurring_generations (
  household_id uuid not null references public.households (id) on delete cascade,
  recurring_id uuid not null,
  month public.month_key not null,
  generated_at timestamptz not null default now(),
  primary key (recurring_id, month),
  foreign key (household_id, recurring_id) references public.recurring_items (household_id, id) on delete cascade
);

alter table public.recurring_generations enable row level security;

create policy "recurring_generations: membros da casa"
  on public.recurring_generations for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

grant select, insert, delete on public.recurring_generations to authenticated;

create unique index transactions_recurring_month_uidx
  on public.transactions (recurring_id, competence_month)
  where recurring_id is not null;

-- -----------------------------------------------------------------------------
-- Gera os previstos do mês. Devolve quantos lançamentos foram criados.
-- -----------------------------------------------------------------------------

create function public.generate_recurring(p_month public.month_key)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_household uuid := public.current_household_id();
  v_count integer;
begin
  if v_household is null then
    return 0;
  end if;

  with
  eligible as (
    select r.*
    from public.recurring_items r
    where r.household_id = v_household
      and r.is_active
      and to_char(r.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM') <= p_month
      and not exists (
        select 1 from public.recurring_generations g
        where g.recurring_id = r.id and g.month = p_month
      )
  ),
  -- Marca antes de gerar. Em chamadas simultâneas, só uma marca cada fixo.
  marked as (
    insert into public.recurring_generations (household_id, recurring_id, month)
    select e.household_id, e.id, p_month from eligible e
    on conflict do nothing
    returning recurring_id
  )
  insert into public.transactions (
    household_id, owner_id, paid_by, kind, description, amount_cents, date, competence_month,
    category_id, payment_method, status, scope, owner_share_pct, recurring_id
  )
  select
    e.household_id, e.owner_id, e.owner_id, 'expense', e.description, e.amount_cents,
    public.month_day(p_month, e.day_of_month), p_month,
    e.category_id, e.payment_method, 'planned', e.scope,
    case when e.scope = 'shared' then 50 end, e.id
  from eligible e
  join marked m on m.recurring_id = e.id
  on conflict (recurring_id, competence_month) where recurring_id is not null do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Mantém os previstos em dia com o fixo (do mês atual em diante).
-- -----------------------------------------------------------------------------

create function public.sync_recurring_planned()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_from public.month_key := public.current_month_key();
  v_id uuid := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  if tg_op = 'DELETE' or not new.is_active then
    delete from public.transactions
    where recurring_id = v_id and status = 'planned' and competence_month >= v_from;

    -- Pausado: libera os meses sem lançamento para gerar de novo se voltar a ficar ativo.
    if tg_op = 'UPDATE' then
      delete from public.recurring_generations g
      where g.recurring_id = v_id
        and g.month >= v_from
        and not exists (
          select 1 from public.transactions t
          where t.recurring_id = v_id and t.competence_month = g.month
        );
    end if;
  else
    update public.transactions t
    set owner_id = new.owner_id,
        paid_by = new.owner_id,
        description = new.description,
        amount_cents = new.amount_cents,
        category_id = new.category_id,
        payment_method = new.payment_method,
        scope = new.scope,
        owner_share_pct = case when new.scope = 'shared' then coalesce(t.owner_share_pct, 50) end,
        date = public.month_day(t.competence_month, new.day_of_month)
    where t.recurring_id = new.id
      and t.status = 'planned'
      and t.competence_month >= v_from;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- before delete: apaga os previstos antes de a FK soltar o recurring_id deles.
create trigger recurring_items_sync_planned_delete
  before delete on public.recurring_items
  for each row execute function public.sync_recurring_planned();

create trigger recurring_items_sync_planned_update
  after update on public.recurring_items
  for each row execute function public.sync_recurring_planned();

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------

revoke execute on function public.sync_recurring_planned() from public, anon, authenticated;
revoke execute on function public.month_day(public.month_key, integer) from public, anon;
revoke execute on function public.current_month_key() from public, anon;
revoke execute on function public.generate_recurring(public.month_key) from public, anon;
grant execute on function public.month_day(public.month_key, integer) to authenticated;
grant execute on function public.current_month_key() to authenticated;
grant execute on function public.generate_recurring(public.month_key) to authenticated;
