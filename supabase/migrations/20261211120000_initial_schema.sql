-- =============================================================================
-- Finanças a Dois: schema inicial
--
-- Regras de domínio refletidas aqui:
-- - Dinheiro em centavos (bigint). Nunca float.
-- - Mês de competência como texto YYYY-MM (domínio month_key).
-- - Datas no fuso America/Sao_Paulo.
-- - Totais NÃO são armazenados: saem de query/view sobre os lançamentos.
-- - Toda tabela tem household_id e RLS por is_household_member().
--   monthly_reconciliations: só o próprio dono.
-- - Chaves estrangeiras compostas (household_id, x) garantem que categoria,
--   terceiro, cartão, compra e membros referenciados são da MESMA casa.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------

create domain public.month_key as text
  check (value ~ '^\d{4}-(0[1-9]|1[0-2])$');

create type public.profile_color as enum ('terracotta', 'forest');
create type public.household_role as enum ('owner', 'member');
create type public.category_kind as enum ('income', 'expense');
create type public.transaction_kind as enum ('income', 'expense', 'savings_in', 'savings_out', 'settlement');
create type public.payment_method as enum ('debit', 'credit', 'pix', 'cash', 'savings');
create type public.transaction_status as enum ('done', 'planned');
create type public.transaction_scope as enum ('personal', 'shared');
create type public.card_responsible as enum ('owner', 'shared', 'third_party');
create type public.debt_status as enum ('active', 'paid');
create type public.attachment_kind as enum ('receipt', 'invoice', 'payslip', 'bank_statement', 'card_bill', 'other');

-- -----------------------------------------------------------------------------
-- Funções utilitárias
-- -----------------------------------------------------------------------------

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

-- Data de hoje em São Paulo.
create function public.today_sp()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Soma meses a um month_key: add_months('2026-12', 1) = '2027-01'.
create function public.add_months(p_month public.month_key, p_delta integer)
returns public.month_key
language sql
immutable
set search_path = ''
as $$
  select to_char(to_date(p_month, 'YYYY-MM') + make_interval(months => p_delta), 'YYYY-MM')::public.month_key;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  nickname text check (nickname is null or length(trim(nickname)) between 1 and 30),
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
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(coalesce(new.email, 'Usuário'), '@', 1)
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Contas criadas antes desta migration também ganham profile.
insert into public.profiles (id, display_name)
select
  u.id,
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(u.email, 'Usuário'), '@', 1))
from auth.users u
on conflict (id) do nothing;

-- -----------------------------------------------------------------------------
-- households e household_members
-- -----------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  invite_code text not null unique check (invite_code ~ '^[A-Z0-9]{6}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger households_set_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  -- Cada pessoa participa de uma única casa.
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  role public.household_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- Máximo de 2 membros por casa. O lock na linha da casa evita corrida entre
-- dois join_household simultâneos.
create function public.enforce_household_member_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform 1 from public.households where id = new.household_id for update;
  select count(*) into v_count from public.household_members where household_id = new.household_id;
  if v_count >= 2 then
    raise exception 'HOUSEHOLD_FULL' using errcode = 'P0001', detail = 'A casa já tem 2 membros.';
  end if;
  return new;
end;
$$;

create trigger household_members_limit
  before insert on public.household_members
  for each row execute function public.enforce_household_member_limit();

-- -----------------------------------------------------------------------------
-- Funções de acesso (usadas nas policies e nos defaults)
-- security definer: leem household_members sem passar pela RLS da própria tabela.
-- -----------------------------------------------------------------------------

create function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = p_household_id
      and user_id = (select auth.uid())
  );
$$;

-- Casa do usuário logado (cada pessoa tem no máximo uma). Usada como default
-- de household_id, então o app não precisa enviar esse campo nos inserts.
create function public.current_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select household_id
  from public.household_members
  where user_id = (select auth.uid());
$$;

-- true se o usuário logado e p_user_id estão na mesma casa (ou são a mesma pessoa).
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
      where me.user_id = (select auth.uid())
        and other.user_id = p_user_id
    );
$$;

-- -----------------------------------------------------------------------------
-- categories
-- -----------------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  kind public.category_kind not null,
  icon text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  -- Palavras-chave para categorizar importações. Guardadas em minúsculas e sem
  -- acento; o app normaliza a descrição do extrato do mesmo jeito antes de comparar.
  match_keywords text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, kind, name),
  unique (household_id, id)
);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- third_parties
-- -----------------------------------------------------------------------------

create table public.third_parties (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  pix_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, name),
  unique (household_id, id)
);

create trigger third_parties_set_updated_at
  before update on public.third_parties
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- recurring_items (fixos)
-- -----------------------------------------------------------------------------

create table public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  description text not null check (length(trim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  category_id uuid,
  payment_method public.payment_method not null,
  day_of_month smallint not null check (day_of_month between 1 and 31),
  scope public.transaction_scope not null default 'personal',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id),
  foreign key (household_id, category_id) references public.categories (household_id, id)
);

create trigger recurring_items_set_updated_at
  before update on public.recurring_items
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- credit_cards, card_purchases, card_installments
-- -----------------------------------------------------------------------------

create table public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 40),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id)
);

create trigger credit_cards_set_updated_at
  before update on public.credit_cards
  for each row execute function public.set_updated_at();

create table public.card_purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  card_id uuid not null,
  description text not null check (length(trim(description)) between 1 and 120),
  installment_cents bigint not null check (installment_cents > 0),
  installments smallint not null default 1 check (installments between 1 and 72),
  first_bill_month public.month_key not null,
  category_id uuid,
  responsible public.card_responsible not null default 'owner',
  third_party_id uuid,
  purchase_date date not null default public.today_sp(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check ((responsible = 'third_party') = (third_party_id is not null)),
  foreign key (household_id, card_id) references public.credit_cards (household_id, id) on delete cascade,
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, third_party_id) references public.third_parties (household_id, id)
);

create trigger card_purchases_set_updated_at
  before update on public.card_purchases
  for each row execute function public.set_updated_at();

create table public.card_installments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  purchase_id uuid not null,
  number smallint not null check (number >= 1),
  bill_month public.month_key not null,
  amount_cents bigint not null check (amount_cents > 0),
  created_at timestamptz not null default now(),
  unique (purchase_id, number),
  unique (household_id, id),
  foreign key (household_id, purchase_id) references public.card_purchases (household_id, id) on delete cascade
);

create index card_installments_bill_month_idx on public.card_installments (household_id, bill_month);

-- As parcelas são geradas a partir da compra, nunca digitadas: parcela N cai em
-- first_bill_month + (N - 1). Se a compra mudar valor, quantidade ou mês, as
-- parcelas são refeitas (lançamentos ligados a elas perdem o vínculo).
create function public.sync_card_installments()
returns trigger
language plpgsql
security definer -- card_installments não aceita escrita direta do app
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE'
     and new.installment_cents = old.installment_cents
     and new.installments = old.installments
     and new.first_bill_month = old.first_bill_month then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    delete from public.card_installments where purchase_id = new.id;
  end if;

  insert into public.card_installments (household_id, purchase_id, number, bill_month, amount_cents)
  select new.household_id, new.id, n, public.add_months(new.first_bill_month, n - 1), new.installment_cents
  from generate_series(1, new.installments) as n;

  return new;
end;
$$;

create trigger card_purchases_sync_installments
  after insert or update on public.card_purchases
  for each row execute function public.sync_card_installments();

-- -----------------------------------------------------------------------------
-- savings_boxes (caixinhas)
-- -----------------------------------------------------------------------------

create table public.savings_boxes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 60),
  institution text,
  goal_cents bigint check (goal_cents is null or goal_cents > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id)
);

create trigger savings_boxes_set_updated_at
  before update on public.savings_boxes
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- transactions
-- -----------------------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  -- Quem pagou. Se vier nulo, o trigger preenche com owner_id.
  paid_by uuid,
  kind public.transaction_kind not null,
  description text not null check (length(trim(description)) between 1 and 120),
  amount_cents bigint not null check (amount_cents > 0),
  date date not null default public.today_sp(),
  -- Se vier nulo, o trigger preenche com o mês de date.
  competence_month public.month_key not null,
  category_id uuid,
  payment_method public.payment_method not null,
  status public.transaction_status not null default 'done',
  scope public.transaction_scope not null default 'personal',
  -- % do dono em lançamentos da casa. Nulo em lançamentos pessoais (o trigger zera).
  owner_share_pct smallint default 50,
  third_party_id uuid,
  is_refund boolean not null default false,
  recurring_id uuid,
  card_installment_id uuid,
  -- Caixinha movimentada (savings_in / savings_out).
  savings_box_id uuid,
  reconciled boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (
    (scope = 'shared' and owner_share_pct between 0 and 100)
    or (scope = 'personal' and owner_share_pct is null)
  ),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id),
  foreign key (household_id, paid_by) references public.household_members (household_id, user_id),
  foreign key (household_id, category_id) references public.categories (household_id, id),
  foreign key (household_id, third_party_id) references public.third_parties (household_id, id),
  foreign key (household_id, recurring_id) references public.recurring_items (household_id, id)
    on delete set null (recurring_id),
  foreign key (household_id, card_installment_id) references public.card_installments (household_id, id)
    on delete set null (card_installment_id),
  foreign key (household_id, savings_box_id) references public.savings_boxes (household_id, id)
);

create index transactions_month_idx on public.transactions (household_id, competence_month);
create index transactions_owner_month_idx on public.transactions (owner_id, competence_month);

create function public.normalize_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.paid_by := coalesce(new.paid_by, new.owner_id);
  new.competence_month := coalesce(new.competence_month, to_char(new.date, 'YYYY-MM'));
  if new.scope = 'personal' then
    new.owner_share_pct := null;
  elsif new.owner_share_pct is null then
    new.owner_share_pct := 50;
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

-- -----------------------------------------------------------------------------
-- debts
-- -----------------------------------------------------------------------------

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  name text not null check (length(trim(name)) between 1 and 60),
  total_cents bigint not null check (total_cents > 0),
  installment_cents bigint not null check (installment_cents > 0),
  installments smallint not null check (installments >= 1),
  first_month public.month_key not null,
  status public.debt_status not null default 'active',
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'paid' or paid_at is null),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id)
);

create trigger debts_set_updated_at
  before update on public.debts
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- budgets (owner_id nulo = orçamento do casal)
-- -----------------------------------------------------------------------------

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid,
  category_id uuid not null,
  month public.month_key not null,
  -- 0 é permitido: a interface mostra "sem orçamento" em vez de dividir por zero.
  expected_cents bigint not null check (expected_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (household_id, owner_id, category_id, month),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id),
  foreign key (household_id, category_id) references public.categories (household_id, id) on delete cascade
);

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- monthly_reconciliations (conferência com o extrato; só o dono acessa)
-- -----------------------------------------------------------------------------

create table public.monthly_reconciliations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  month public.month_key not null,
  opening_balance_cents bigint not null default 0,
  -- Saldo informado pelo banco (pode ser negativo).
  bank_balance_cents bigint,
  bank_balance_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, month),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id)
);

create trigger monthly_reconciliations_set_updated_at
  before update on public.monthly_reconciliations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- settlements (acerto do casal quitado)
-- -----------------------------------------------------------------------------

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  month public.month_key not null,
  from_user uuid not null,
  to_user uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  settled_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (from_user <> to_user),
  foreign key (household_id, from_user) references public.household_members (household_id, user_id),
  foreign key (household_id, to_user) references public.household_members (household_id, user_id)
);

-- -----------------------------------------------------------------------------
-- simulations
-- -----------------------------------------------------------------------------

create table public.simulations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger simulations_set_updated_at
  before update on public.simulations
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- attachments (metadados; o arquivo fica no Supabase Storage)
-- -----------------------------------------------------------------------------

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.current_household_id()
    references public.households (id) on delete cascade,
  owner_id uuid not null default auth.uid(),
  transaction_id uuid,
  kind public.attachment_kind not null default 'other',
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now(),
  foreign key (household_id, owner_id) references public.household_members (household_id, user_id),
  foreign key (household_id, transaction_id) references public.transactions (household_id, id)
    on delete set null (transaction_id)
);

-- -----------------------------------------------------------------------------
-- Seed de categorias da casa
-- -----------------------------------------------------------------------------

create function public.seed_default_categories(p_household_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.categories (household_id, kind, name, icon, sort_order, match_keywords)
  values
    -- Saídas
    (p_household_id, 'expense', 'Mercado',            'cart-outline',                 10, array['zaffari', 'vida viva', 'colonial', 'unisuper', 'supermercado', 'carrefour', 'atacadao', 'assai']),
    (p_household_id, 'expense', 'Alimentação',        'restaurant-outline',           20, array['ifood', '99food', 'rappi', 'restaurante', 'lancheria', 'padaria']),
    (p_household_id, 'expense', 'Besteira-comida',    'ice-cream-outline',            30, array['mcdonalds', 'burger king', 'cacau show', 'kopenhagen', 'sorveteria']),
    (p_household_id, 'expense', 'Transporte',         'bus-outline',                  40, array['uber', '99', 'trem', 'onibus', 'passagem', 'estacionamento', 'combustivel']),
    (p_household_id, 'expense', 'Compras online',     'bag-handle-outline',           50, array['mercado livre', 'mercadolivre', 'amazon', 'shopee', 'shein', 'aliexpress', 'magalu']),
    (p_household_id, 'expense', 'Lazer',              'game-controller-outline',      60, array['cinema', 'cinemark', 'ingresso', 'sympla', 'steam', 'playstation']),
    (p_household_id, 'expense', 'Despesas eventuais', 'alert-circle-outline',         70, array[]::text[]),
    (p_household_id, 'expense', 'Necessidades',       'checkmark-circle-outline',     80, array[]::text[]),
    (p_household_id, 'expense', 'Roupas',             'shirt-outline',                90, array['renner', 'riachuelo', 'zara', 'hering', 'c&a']),
    (p_household_id, 'expense', 'Saúde',              'medkit-outline',              100, array['farmacia', 'panvel', 'drogasil', 'droga raia', 'sao joao', 'laboratorio', 'consulta']),
    (p_household_id, 'expense', 'Beleza',             'sparkles-outline',            110, array['barbearia', 'salao', 'cabeleireiro', 'boticario', 'natura', 'sephora']),
    (p_household_id, 'expense', 'Desenvolvimento',    'school-outline',              120, array['udemy', 'alura', 'coursera', 'curso', 'livraria']),
    (p_household_id, 'expense', 'Contas',             'receipt-outline',             130, array['energia', 'conta de luz', 'internet', 'telefone', 'celular']),
    (p_household_id, 'expense', 'Assinaturas',        'repeat-outline',              140, array['netflix', 'spotify', 'disney', 'hbo', 'prime video', 'youtube', 'globoplay', 'deezer', 'icloud', 'google one']),
    (p_household_id, 'expense', 'Casa',               'home-outline',                150, array['aluguel', 'condominio', 'leroy merlin', 'tok&stok', 'camicado']),
    (p_household_id, 'expense', 'Outros',             'ellipsis-horizontal-outline', 160, array[]::text[]),
    -- Entradas
    (p_household_id, 'income',  'Salário',            'wallet-outline',               10, array['salario', 'folha de pagamento']),
    (p_household_id, 'income',  'Vales',              'ticket-outline',               20, array['vale alimentacao', 'vale refeicao', 'alelo', 'sodexo', 'pluxee', 'ticket', 'vr beneficios']),
    (p_household_id, 'income',  'Auxílio flexível',   'options-outline',              30, array['flash', 'caju', 'swile']),
    (p_household_id, 'income',  'Pai',                'man-outline',                  40, array[]::text[]),
    (p_household_id, 'income',  'Mãe',                'woman-outline',                50, array[]::text[]),
    (p_household_id, 'income',  'Reembolso',          'return-down-back-outline',     60, array['reembolso', 'estorno']),
    (p_household_id, 'income',  'Resgate',            'arrow-up-circle-outline',      70, array['resgate']),
    (p_household_id, 'income',  'Outros',             'ellipsis-horizontal-outline',  80, array[]::text[]);
$$;

-- -----------------------------------------------------------------------------
-- RPCs: criar e entrar em uma casa
-- Erros: HOUSEHOLD_ALREADY_MEMBER, HOUSEHOLD_NOT_FOUND, HOUSEHOLD_FULL,
-- NOT_AUTHENTICATED, INVALID_NAME. O app traduz para português.
-- -----------------------------------------------------------------------------

create function public.create_household(name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_name text := trim(create_household.name);
  -- Sem 0/O e 1/I para não confundir ao digitar o código.
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_household public.households;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if v_name is null or length(v_name) not between 1 and 60 then
    raise exception 'INVALID_NAME' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.household_members where user_id = v_user) then
    raise exception 'HOUSEHOLD_ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  loop
    select string_agg(substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1), '')
      into v_code
      from generate_series(1, 6);
    exit when not exists (select 1 from public.households where invite_code = v_code);
  end loop;

  insert into public.households (name, invite_code, created_by)
  values (v_name, v_code, v_user)
  returning * into v_household;

  insert into public.household_members (household_id, user_id, role)
  values (v_household.id, v_user, 'owner');

  perform public.seed_default_categories(v_household.id);

  return v_household;
end;
$$;

create function public.join_household(invite_code text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(join_household.invite_code, ''), '\s', '', 'g'));
  v_household public.households;
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.household_members where user_id = v_user) then
    raise exception 'HOUSEHOLD_ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  select * into v_household from public.households h where h.invite_code = v_code;
  if not found then
    raise exception 'HOUSEHOLD_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- O trigger household_members_limit barra o 3º membro (HOUSEHOLD_FULL).
  insert into public.household_members (household_id, user_id, role)
  values (v_household.id, v_user, 'member');

  return v_household;
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões de execução
-- Funções internas não ficam expostas na API; RPCs só para usuários logados.
-- -----------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.seed_default_categories(uuid) from public, anon, authenticated;
revoke execute on function public.enforce_household_member_limit() from public, anon, authenticated;
revoke execute on function public.sync_card_installments() from public, anon, authenticated;
revoke execute on function public.normalize_transaction() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

revoke execute on function public.create_household(text) from public, anon;
revoke execute on function public.join_household(text) from public, anon;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;

revoke execute on function public.is_household_member(uuid) from public, anon;
revoke execute on function public.current_household_id() from public, anon;
revoke execute on function public.shares_household_with(uuid) from public, anon;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.current_household_id() to authenticated;
grant execute on function public.shares_household_with(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Privilégios de tabela: nada para anon; authenticated sujeito à RLS.
-- -----------------------------------------------------------------------------

-- O Supabase concede tudo a anon/authenticated por default privileges; zeramos
-- e concedemos só o necessário (inclusive por coluna, onde faz diferença).
revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, nickname, color) on public.profiles to authenticated;
grant select on public.households to authenticated;
-- Só o nome da casa é editável pela API (código de convite e criador, não).
grant update (name) on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on
  public.categories,
  public.third_parties,
  public.recurring_items,
  public.credit_cards,
  public.card_purchases,
  public.savings_boxes,
  public.transactions,
  public.debts,
  public.budgets,
  public.monthly_reconciliations,
  public.settlements,
  public.simulations,
  public.attachments
to authenticated;
-- Parcelas são geradas pelo trigger da compra; o app só lê.
grant select on public.card_installments to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.categories enable row level security;
alter table public.third_parties enable row level security;
alter table public.recurring_items enable row level security;
alter table public.credit_cards enable row level security;
alter table public.card_purchases enable row level security;
alter table public.card_installments enable row level security;
alter table public.savings_boxes enable row level security;
alter table public.transactions enable row level security;
alter table public.debts enable row level security;
alter table public.budgets enable row level security;
alter table public.monthly_reconciliations enable row level security;
alter table public.settlements enable row level security;
alter table public.simulations enable row level security;
alter table public.attachments enable row level security;

-- profiles: cada um vê o seu e o do parceiro; só edita o próprio.
create policy "profiles: ver o próprio e o do parceiro"
  on public.profiles for select to authenticated
  using (public.shares_household_with(id));

create policy "profiles: editar o próprio"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- households: membros veem e renomeiam. Criação só pela RPC create_household.
create policy "households: membros veem"
  on public.households for select to authenticated
  using (public.is_household_member(id));

create policy "households: membros editam"
  on public.households for update to authenticated
  using (public.is_household_member(id))
  with check (public.is_household_member(id));

-- household_members: membros veem a composição da casa. Entrada só pelas RPCs.
create policy "household_members: membros veem"
  on public.household_members for select to authenticated
  using (public.is_household_member(household_id));

-- card_installments: só leitura (escrita pelo trigger).
create policy "card_installments: membros veem"
  on public.card_installments for select to authenticated
  using (public.is_household_member(household_id));

-- monthly_reconciliations: só o próprio dono.
create policy "monthly_reconciliations: só o dono"
  on public.monthly_reconciliations for all to authenticated
  using (owner_id = (select auth.uid()) and public.is_household_member(household_id))
  with check (owner_id = (select auth.uid()) and public.is_household_member(household_id));

-- Demais tabelas: acesso total para membros da casa.
do $$
declare
  t text;
begin
  foreach t in array array[
    'categories', 'third_parties', 'recurring_items', 'credit_cards', 'card_purchases',
    'savings_boxes', 'transactions', 'debts', 'budgets', 'settlements', 'simulations', 'attachments'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.is_household_member(household_id))
         with check (public.is_household_member(household_id))',
      t || ': membros da casa', t
    );
  end loop;
end;
$$;
