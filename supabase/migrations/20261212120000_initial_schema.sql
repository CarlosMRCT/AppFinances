-- Schema inicial: casa (household), membros, categorias, lançamentos, caixinhas e simulações.
-- Dinheiro sempre em centavos (integer). Mês de competência em YYYY-MM (fuso America/Sao_Paulo).

-- Casa ---------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Nossa casa',
  -- Combinado do casal exibido na simulação "Morar juntos".
  agreement_note text not null default
    'Mercado, gás e limpeza são divididos. Quem pagar uma compra maior lança Casal e entra no acerto do mês.',
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id),
  -- Cada pessoa pertence a uma única casa.
  unique (user_id)
);

-- Casa do usuário logado. security definer evita recursão nas policies de household_members.
create function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;

-- Categorias ---------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('income', 'expense')),
  -- Identifica categorias usadas por cálculos (ex.: simulação), para que renomear não quebre nada.
  system_key text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (household_id, name),
  unique (household_id, system_key)
);

-- Lançamentos --------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Dono do gasto. null = Casal (entra no acerto do mês).
  member_id uuid references auth.users (id) on delete set null,
  category_id uuid not null references public.categories (id) on delete restrict,
  description text not null default '',
  amount_cents integer not null check (amount_cents > 0),
  occurred_on date not null,
  competence_month text not null check (competence_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  payment_method text,
  created_by uuid not null default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);

create index transactions_household_month_idx on public.transactions (household_id, competence_month);
create index transactions_category_idx on public.transactions (category_id);
create index transactions_member_idx on public.transactions (member_id);

-- Caixinhas ----------------------------------------------------------------

create table public.savings_boxes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid references auth.users (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  monthly_target_cents integer not null default 0 check (monthly_target_cents >= 0),
  goal_cents integer check (goal_cents is null or goal_cents >= 0),
  created_at timestamptz not null default now()
);

create index savings_boxes_household_idx on public.savings_boxes (household_id);

-- Simulações ---------------------------------------------------------------

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('living_together')),
  params jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  unique (user_id, kind)
);

-- RLS ----------------------------------------------------------------------

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.savings_boxes enable row level security;
alter table public.simulations enable row level security;

create policy "membros leem a casa" on public.households
  for select to authenticated using (id = (select public.my_household_id()));
create policy "membros editam a casa" on public.households
  for update to authenticated
  using (id = (select public.my_household_id()))
  with check (id = (select public.my_household_id()));

create policy "membros veem os membros da casa" on public.household_members
  for select to authenticated using (household_id = (select public.my_household_id()));
create policy "cada um edita o próprio nome" on public.household_members
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "categorias da casa" on public.categories
  for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

create policy "lançamentos da casa" on public.transactions
  for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

create policy "caixinhas da casa" on public.savings_boxes
  for all to authenticated
  using (household_id = (select public.my_household_id()))
  with check (household_id = (select public.my_household_id()));

create policy "cada um mexe nas próprias simulações" on public.simulations
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and household_id = (select public.my_household_id()));

-- Onboarding ---------------------------------------------------------------

-- Garante que o usuário logado tem uma casa, criando uma com categorias padrão se preciso.
create function public.ensure_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household uuid;
begin
  if auth.uid() is null then
    raise exception 'não autenticado';
  end if;

  select household_id into v_household from public.household_members where user_id = auth.uid();
  if v_household is not null then
    return v_household;
  end if;

  insert into public.households default values returning id into v_household;
  insert into public.household_members (household_id, user_id) values (v_household, auth.uid());

  insert into public.categories (household_id, name, kind, system_key, sort_order) values
    (v_household, 'Salário', 'income', 'salary', 0),
    (v_household, 'Mercado', 'expense', 'groceries', 10),
    (v_household, 'Comida fora', 'expense', 'dining_out', 20),
    (v_household, 'Casa', 'expense', 'home', 30),
    (v_household, 'Transporte', 'expense', null, 40),
    (v_household, 'Lazer', 'expense', null, 50),
    (v_household, 'Saúde', 'expense', null, 60),
    (v_household, 'Outros', 'expense', null, 70);

  return v_household;
end;
$$;

revoke execute on function public.ensure_household() from public, anon;
grant execute on function public.ensure_household() to authenticated;
revoke execute on function public.my_household_id() from public, anon;
grant execute on function public.my_household_id() to authenticated;

-- Consultas ----------------------------------------------------------------

-- Média mensal dos gastos do usuário logado (só os dele, sem Casal) nas categorias pedidas,
-- considerando os p_months meses fechados antes de p_current_month. Meses sem gasto contam como zero.
create function public.my_category_monthly_average(
  p_system_keys text[],
  p_current_month text,
  p_months integer default 3
)
returns table (system_key text, average_cents integer, months integer)
language sql
stable
security invoker
set search_path = ''
as $$
  with bounds as (
    select
      to_char(to_date(p_current_month, 'YYYY-MM') - make_interval(months => p_months), 'YYYY-MM') as first_month,
      to_char(to_date(p_current_month, 'YYYY-MM') - interval '1 month', 'YYYY-MM') as last_month
  )
  select
    c.system_key,
    round(coalesce(sum(t.amount_cents), 0)::numeric / greatest(p_months, 1))::integer as average_cents,
    p_months as months
  from public.categories c
  cross join bounds b
  left join public.transactions t
    on t.category_id = c.id
   and t.member_id = auth.uid()
   and t.competence_month between b.first_month and b.last_month
  where c.household_id = public.my_household_id()
    and c.system_key = any (p_system_keys)
  group by c.system_key
$$;

grant execute on function public.my_category_monthly_average(text[], text, integer) to authenticated;
