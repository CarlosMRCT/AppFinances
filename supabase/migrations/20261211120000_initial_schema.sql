-- =====================================================================
-- Finanças a Dois: schema inicial
--
-- Regras:
-- - Dinheiro em centavos (bigint), nunca float.
-- - Mês de competência em texto 'YYYY-MM'. Datas no fuso America/Sao_Paulo.
-- - Totais NÃO são colunas: são calculados a partir dos lançamentos.
-- - RLS em todas as tabelas. Acesso só para membros da casa (household).
--   monthly_reconciliations: só o próprio dono.
-- - Cada usuário pertence a no máximo 1 casa; cada casa tem no máximo 2 membros.
-- - Tabelas com dono (owner_id) também têm household_id, com FK composta para
--   household_members: o banco garante que o dono é membro da casa.
-- - Referências a categorias e terceiros usam FK composta (id, household_id):
--   não dá para usar a categoria de outra casa.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------
create type public.profile_color as enum ('terracotta', 'forest');
create type public.member_role as enum ('owner', 'member');
create type public.category_kind as enum ('income', 'expense');
create type public.transaction_kind as enum ('income', 'expense', 'savings_in', 'savings_out', 'settlement');
create type public.payment_method as enum ('debit', 'credit', 'pix', 'cash', 'savings');
create type public.transaction_status as enum ('done', 'planned');
create type public.expense_scope as enum ('personal', 'shared');
create type public.card_responsible as enum ('owner', 'shared', 'third_party');
create type public.debt_status as enum ('active', 'paid');
create type public.attachment_kind as enum ('receipt', 'invoice', 'payslip', 'bank_statement', 'card_bill', 'other');

-- Mês de competência: 'YYYY-MM'
create domain public.month_key as text
  check (value ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');

-- ---------------------------------------------------------------------
-- Funções utilitárias
-- ---------------------------------------------------------------------

-- Hoje em São Paulo (default de datas de lançamento).
create function public.today_sao_paulo()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Soma meses a um 'YYYY-MM'.
create function public.add_months(p_month public.month_key, p_delta integer)
returns public.month_key
language sql
immutable
set search_path = ''
as $$
  select to_char((p_month || '-01')::date + make_interval(months => p_delta), 'YYYY-MM')::public.month_key;
$$;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  nickname text check (char_length(nickname) between 1 and 30),
  color public.profile_color,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o profile no cadastro. O app envia display_name em options.data do signUp.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(trim(new.raw_user_meta_data ->> 'display_name'), ''), 80));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Contas criadas antes desta migration (testes do login) também ganham profile.
insert into public.profiles (id, display_name)
select u.id, left(coalesce(trim(u.raw_user_meta_data ->> 'display_name'), ''), 80)
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- households e household_members
-- ---------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id),
  -- Um usuário pertence a no máximo uma casa.
  unique (user_id)
);

-- Máximo de 2 membros por casa. Trava a linha da casa para evitar corrida
-- entre dois "entrar com código" simultâneos.
create function public.enforce_household_member_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.households where id = new.household_id for update;
  if (select count(*) from public.household_members where household_id = new.household_id) >= 2 then
    raise exception 'household_full' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger household_members_limit
  before insert on public.household_members
  for each row execute function public.enforce_household_member_limit();

-- Usada nas policies. security definer para não recursar na RLS de household_members.
create function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members
    where household_id = p_household_id and user_id = (select auth.uid())
  );
$$;

-- true se o usuário informado é o próprio usuário ou divide a casa com ele.
create function public.shares_household_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id = (select auth.uid())
    or exists (
      select 1
      from public.household_members me
      join public.household_members other on other.household_id = me.household_id
      where me.user_id = (select auth.uid()) and other.user_id = p_user_id
    );
$$;

-- ---------------------------------------------------------------------
-- categories e third_parties
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 40),
  kind public.category_kind not null,
  icon text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  -- Palavras para categorizar importações. Gravar em minúsculas e sem acento;
  -- o app normaliza a descrição do mesmo jeito e escolhe a palavra mais longa
  -- que casar (assim "99food" vence "99").
  match_keywords text[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (household_id, kind, name),
  unique (id, household_id)
);

create table public.third_parties (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  pix_key text,
  created_at timestamptz not null default now(),
  unique (household_id, name),
  unique (id, household_id)
);

-- ---------------------------------------------------------------------
-- savings_boxes (caixinhas)
-- ---------------------------------------------------------------------
create table public.savings_boxes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  owner_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 60),
  institution text,
  goal_cents bigint check (goal_cents > 0),
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  unique (id, household_id)
);

-- ---------------------------------------------------------------------
-- recurring_items (fixos)
-- ---------------------------------------------------------------------
create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  owner_id uuid not null,
  description text not null check (char_length(trim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  category_id uuid,
  payment_method public.payment_method not null,
  day_of_month smallint not null check (day_of_month between 1 and 31),
  scope public.expense_scope not null default 'personal',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  foreign key (category_id, household_id) references public.categories (id, household_id),
  unique (id, household_id)
);

-- ---------------------------------------------------------------------
-- credit_cards, card_purchases, card_installments
-- ---------------------------------------------------------------------
create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  owner_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 60),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  unique (id, household_id)
);

-- household_id é copiado do cartão (FK composta), para RLS e FKs de categoria/terceiro.
create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  card_id uuid not null,
  description text not null check (char_length(trim(description)) between 1 and 120),
  installment_cents bigint not null check (installment_cents > 0),
  installments smallint not null default 1 check (installments between 1 and 72),
  first_bill_month public.month_key not null,
  category_id uuid,
  responsible public.card_responsible not null default 'owner',
  third_party_id uuid,
  purchase_date date not null default public.today_sao_paulo(),
  created_at timestamptz not null default now(),
  foreign key (card_id, household_id) references public.credit_cards (id, household_id) on delete cascade,
  foreign key (category_id, household_id) references public.categories (id, household_id),
  foreign key (third_party_id, household_id) references public.third_parties (id, household_id),
  check ((responsible = 'third_party') = (third_party_id is not null))
);

create table public.card_installments (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.card_purchases (id) on delete cascade,
  number smallint not null check (number >= 1),
  bill_month public.month_key not null,
  amount_cents bigint not null check (amount_cents > 0),
  unique (purchase_id, number)
);

-- Gera as parcelas ao cadastrar a compra: parcela N cai em first_bill_month + (N-1).
create function public.generate_card_installments()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.card_installments (purchase_id, number, bill_month, amount_cents)
  select new.id, n, public.add_months(new.first_bill_month, n - 1), new.installment_cents
  from generate_series(1, new.installments) as n;
  return new;
end;
$$;

create trigger card_purchases_generate_installments
  after insert on public.card_purchases
  for each row execute function public.generate_card_installments();

-- ---------------------------------------------------------------------
-- transactions (lançamentos)
-- ---------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid not null,
  paid_by uuid,
  kind public.transaction_kind not null,
  description text not null check (char_length(trim(description)) between 1 and 200),
  amount_cents bigint not null check (amount_cents > 0),
  date date not null default public.today_sao_paulo(),
  competence_month public.month_key not null,
  category_id uuid,
  payment_method public.payment_method not null,
  status public.transaction_status not null default 'done',
  scope public.expense_scope not null default 'personal',
  -- % do valor que é do owner. Só existe em lançamentos 'shared' (default 50).
  owner_share_pct smallint check (owner_share_pct between 0 and 100),
  third_party_id uuid,
  is_refund boolean not null default false,
  recurring_id uuid,
  card_installment_id uuid references public.card_installments (id) on delete set null,
  savings_box_id uuid,
  reconciled boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id),
  foreign key (household_id, paid_by) references public.household_members (household_id, user_id),
  foreign key (category_id, household_id) references public.categories (id, household_id),
  foreign key (third_party_id, household_id) references public.third_parties (id, household_id),
  foreign key (recurring_id, household_id) references public.recurring_items (id, household_id) on delete set null (recurring_id),
  foreign key (savings_box_id, household_id) references public.savings_boxes (id, household_id) on delete set null (savings_box_id),
  check ((scope = 'shared') = (owner_share_pct is not null))
);

-- paid_by = owner quando não informado; owner_share_pct = 50 em 'shared' e nulo em 'personal'.
create function public.normalize_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.paid_by := coalesce(new.paid_by, new.owner_id);
  if new.scope = 'personal' then
    new.owner_share_pct := null;
  else
    new.owner_share_pct := coalesce(new.owner_share_pct, 50);
  end if;
  return new;
end;
$$;

create trigger transactions_normalize
  before insert or update on public.transactions
  for each row execute function public.normalize_transaction();

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

create index transactions_household_month_idx on public.transactions (household_id, competence_month);
create index transactions_owner_month_idx on public.transactions (owner_id, competence_month);
create index transactions_category_idx on public.transactions (category_id);
create index card_installments_bill_month_idx on public.card_installments (bill_month);
create index card_purchases_card_idx on public.card_purchases (card_id);

-- ---------------------------------------------------------------------
-- debts (dívidas, ex.: empréstimo pessoal)
-- ---------------------------------------------------------------------
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  owner_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  total_cents bigint not null check (total_cents > 0),
  installment_cents bigint not null check (installment_cents > 0),
  installments smallint not null check (installments >= 1),
  first_month public.month_key not null,
  status public.debt_status not null default 'active',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  check ((status = 'paid') = (paid_at is not null))
);

-- ---------------------------------------------------------------------
-- budgets (orçamento por categoria). owner_id nulo = orçamento do casal.
-- expected_cents = 0 significa "sem orçamento" (o app não divide por zero).
-- ---------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid,
  category_id uuid not null,
  month public.month_key not null,
  expected_cents bigint not null default 0 check (expected_cents >= 0),
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  foreign key (category_id, household_id) references public.categories (id, household_id) on delete cascade,
  unique nulls not distinct (household_id, owner_id, category_id, month)
);

-- ---------------------------------------------------------------------
-- monthly_reconciliations (conferência com o extrato). Só o dono acessa.
-- ---------------------------------------------------------------------
create table public.monthly_reconciliations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  owner_id uuid not null,
  month public.month_key not null,
  opening_balance_cents bigint not null default 0,
  bank_balance_cents bigint,
  bank_balance_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id) on delete cascade,
  unique (owner_id, month)
);

-- ---------------------------------------------------------------------
-- settlements (acerto do casal quitado)
-- ---------------------------------------------------------------------
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month public.month_key not null,
  from_user uuid not null,
  to_user uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  settled_at timestamptz not null default now(),
  foreign key (household_id, from_user) references public.household_members (household_id, user_id),
  foreign key (household_id, to_user) references public.household_members (household_id, user_id),
  check (from_user <> to_user)
);

-- ---------------------------------------------------------------------
-- simulations (ex.: custos de morar juntos)
-- ---------------------------------------------------------------------
create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger simulations_set_updated_at
  before update on public.simulations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- attachments (comprovantes, extratos, faturas)
-- ---------------------------------------------------------------------
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid not null,
  transaction_id uuid references public.transactions (id) on delete set null,
  kind public.attachment_kind not null default 'other',
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id)
);

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.categories enable row level security;
alter table public.third_parties enable row level security;
alter table public.savings_boxes enable row level security;
alter table public.recurring_items enable row level security;
alter table public.credit_cards enable row level security;
alter table public.card_purchases enable row level security;
alter table public.card_installments enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;
alter table public.budgets enable row level security;
alter table public.monthly_reconciliations enable row level security;
alter table public.settlements enable row level security;
alter table public.simulations enable row level security;
alter table public.attachments enable row level security;

-- profiles: vejo o meu e o do parceiro; altero só o meu. Insert só pelo trigger.
create policy "profiles_select_self_or_partner" on public.profiles
  for select to authenticated
  using (public.shares_household_with(id));

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- households: membros leem e renomeiam. Criação só via create_household().
create policy "households_select_member" on public.households
  for select to authenticated
  using (public.is_household_member(id));

create policy "households_update_member" on public.households
  for update to authenticated
  using (public.is_household_member(id))
  with check (public.is_household_member(id));

-- household_members: membros leem. Entrada só via create_household()/join_household().
create policy "household_members_select_member" on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

-- Tabelas da casa: todos os membros leem e escrevem.
create policy "categories_all_member" on public.categories
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "third_parties_all_member" on public.third_parties
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "savings_boxes_all_member" on public.savings_boxes
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "recurring_items_all_member" on public.recurring_items
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "credit_cards_all_member" on public.credit_cards
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "card_purchases_all_member" on public.card_purchases
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "card_installments_all_member" on public.card_installments
  for all to authenticated
  using (exists (
    select 1 from public.card_purchases p
    where p.id = purchase_id and public.is_household_member(p.household_id)
  ))
  with check (exists (
    select 1 from public.card_purchases p
    where p.id = purchase_id and public.is_household_member(p.household_id)
  ));

create policy "transactions_all_member" on public.transactions
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "debts_all_member" on public.debts
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "budgets_all_member" on public.budgets
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "settlements_all_member" on public.settlements
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "simulations_all_member" on public.simulations
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy "attachments_all_member" on public.attachments
  for all to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- Conferência com o extrato: só o próprio dono.
create policy "monthly_reconciliations_all_owner" on public.monthly_reconciliations
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));

-- =====================================================================
-- Seed de categorias e RPCs
-- =====================================================================

-- Categorias padrão de uma casa nova. Interna: chamada só por create_household().
create function public.seed_default_categories(p_household_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.categories (household_id, kind, sort_order, name, icon, match_keywords)
  values
    (p_household_id, 'expense', 1, 'Mercado', 'cart-outline',
      array['zaffari', 'vida viva', 'colonial', 'unisuper', 'supermercado', 'atacadao', 'carrefour', 'asun']),
    (p_household_id, 'expense', 2, 'Alimentação', 'restaurant-outline',
      array['ifood', '99food', 'restaurante', 'lanchonete', 'padaria', 'pizzaria']),
    (p_household_id, 'expense', 3, 'Besteira-comida', 'fast-food-outline',
      array['mcdonald', 'burger king', 'cacau show', 'kopenhagen', 'sorveteria', 'doceria']),
    (p_household_id, 'expense', 4, 'Transporte', 'bus-outline',
      array['uber', '99', 'trem', 'trensurb', 'onibus', 'combustivel', 'posto', 'estacionamento']),
    (p_household_id, 'expense', 5, 'Compras online', 'bag-handle-outline',
      array['mercado livre', 'mercadolivre', 'amazon', 'shopee', 'aliexpress', 'shein', 'magalu']),
    (p_household_id, 'expense', 6, 'Lazer', 'game-controller-outline',
      array['cinema', 'ingresso', 'sympla', 'steam', 'playstation']),
    (p_household_id, 'expense', 7, 'Despesas eventuais', 'alert-circle-outline', '{}'),
    (p_household_id, 'expense', 8, 'Necessidades', 'basket-outline', '{}'),
    (p_household_id, 'expense', 9, 'Roupas', 'shirt-outline',
      array['renner', 'riachuelo', 'c&a', 'zara', 'hering']),
    (p_household_id, 'expense', 10, 'Saúde', 'medkit-outline',
      array['farmacia', 'panvel', 'drogasil', 'droga raia', 'sao joao', 'unimed', 'consulta', 'exame']),
    (p_household_id, 'expense', 11, 'Beleza', 'sparkles-outline',
      array['salao', 'barbearia', 'boticario', 'natura', 'sephora']),
    (p_household_id, 'expense', 12, 'Desenvolvimento', 'school-outline',
      array['udemy', 'alura', 'curso', 'livraria']),
    (p_household_id, 'expense', 13, 'Contas', 'receipt-outline',
      array['equatorial', 'rge sul', 'corsan', 'dmae', 'conta de luz', 'conta de agua', 'internet']),
    (p_household_id, 'expense', 14, 'Assinaturas', 'repeat-outline',
      array['netflix', 'spotify', 'disney', 'prime video', 'amazon prime', 'hbo', 'youtube premium', 'icloud', 'google one']),
    (p_household_id, 'expense', 15, 'Casa', 'home-outline',
      array['aluguel', 'condominio', 'leroy merlin', 'tok stok', 'camicado']),
    (p_household_id, 'expense', 16, 'Outros', 'ellipsis-horizontal-circle-outline', '{}'),
    (p_household_id, 'income', 1, 'Salário', 'wallet-outline',
      array['salario', 'folha de pagamento']),
    (p_household_id, 'income', 2, 'Vales', 'ticket-outline',
      array['vale alimentacao', 'vale refeicao', 'alelo', 'sodexo', 'pluxee', 'ticket']),
    (p_household_id, 'income', 3, 'Auxílio flexível', 'gift-outline',
      array['flexivel', 'caju', 'flash', 'swile']),
    (p_household_id, 'income', 4, 'Pai', 'man-outline', '{}'),
    (p_household_id, 'income', 5, 'Mãe', 'woman-outline', '{}'),
    (p_household_id, 'income', 6, 'Reembolso', 'return-down-back-outline',
      array['reembolso', 'estorno']),
    (p_household_id, 'income', 7, 'Resgate', 'arrow-up-circle-outline',
      array['resgate']),
    (p_household_id, 'income', 8, 'Outros', 'ellipsis-horizontal-circle-outline', '{}');
$$;

-- Código de convite: 6 caracteres, sem os ambíguos (0/O, 1/I/L).
create function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.households where invite_code = code);
  end loop;
  return code;
end;
$$;

-- Cria a casa, coloca o usuário como owner e semeia as categorias.
-- Erros (mensagem): not_authenticated, already_in_household, invalid_name.
create function public.create_household(name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean_name text := trim(create_household.name);
  h public.households;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if clean_name is null or char_length(clean_name) not between 1 and 60 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'already_in_household' using errcode = 'P0001';
  end if;

  insert into public.households (name, invite_code, created_by)
  values (clean_name, public.generate_invite_code(), uid)
  returning * into h;

  insert into public.household_members (household_id, user_id, role)
  values (h.id, uid, 'owner');

  perform public.seed_default_categories(h.id);

  return h;
end;
$$;

-- Entra numa casa pelo código. Erros (mensagem): not_authenticated,
-- already_in_household, invalid_invite_code, household_full.
create function public.join_household(invite_code text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  code text := upper(regexp_replace(coalesce(join_household.invite_code, ''), '\s', '', 'g'));
  h public.households;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'already_in_household' using errcode = 'P0001';
  end if;

  select * into h from public.households where households.invite_code = code for update;
  if not found then
    raise exception 'invalid_invite_code' using errcode = 'P0001';
  end if;
  if (select count(*) from public.household_members where household_id = h.id) >= 2 then
    raise exception 'household_full' using errcode = 'P0001';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (h.id, uid, 'member');

  return h;
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões de execução
-- ---------------------------------------------------------------------
-- Funções internas: ninguém chama pela API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_household_member_limit() from public, anon, authenticated;
revoke execute on function public.seed_default_categories(uuid) from public, anon, authenticated;
revoke execute on function public.generate_invite_code() from public, anon, authenticated;
revoke execute on function public.generate_card_installments() from public, anon, authenticated;
revoke execute on function public.normalize_transaction() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Usadas pelas policies e RPCs do app: só usuários logados.
revoke execute on function public.is_household_member(uuid) from public, anon;
revoke execute on function public.shares_household_with(uuid) from public, anon;
revoke execute on function public.create_household(text) from public, anon;
revoke execute on function public.join_household(text) from public, anon;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.shares_household_with(uuid) to authenticated;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
