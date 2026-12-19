-- ============================================================================
-- Control Monetario - Esquema PostgreSQL endurecido para Supabase
-- Ciclos mensuales del día 19 al 18 del mes siguiente (America/Santiago, CLP)
-- ============================================================================

create extension if not exists pgcrypto;

-- Esquema privado no expuesto al Data API para triggers internos
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 1. Tabla de ciclos mensuales de pago (del 19 al 18)
-- ----------------------------------------------------------------------------
create table if not exists public.cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  income_clp integer not null default 0 check (income_clp >= 0),
  savings_goal_clp integer not null default 0 check (savings_goal_clp >= 0),
  savings_transferred boolean not null default false,
  ant_threshold_clp integer not null default 7000 check (ant_threshold_clp >= 1000),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cycles_valid_dates check (end_date >= start_date),
  constraint cycles_unique_user_start unique (user_id, start_date)
);

-- ----------------------------------------------------------------------------
-- 2. Tabla de gastos fijos comprometidos por ciclo
-- ----------------------------------------------------------------------------
create table if not exists public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_id uuid not null references public.cycles(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  amount_clp integer not null check (amount_clp > 0),
  is_paid boolean not null default false,
  is_recurring boolean not null default true,
  due_day smallint check (due_day is null or (due_day between 1 and 31)),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Tabla de categorías de gastos variables
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  slug text not null,
  icon text not null default 'tag',
  color text not null default '#10b981',
  is_ant_prone boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint categories_unique_user_slug unique (user_id, slug)
);

-- ----------------------------------------------------------------------------
-- 4. Tabla de gastos variables diarios
-- ----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  cycle_id uuid not null references public.cycles(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  amount_clp integer not null check (amount_clp > 0),
  note text,
  spent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 5. Índices para consultas rápidas y claves foráneas
-- ----------------------------------------------------------------------------
create index if not exists idx_cycles_user_start on public.cycles (user_id, start_date desc);
create index if not exists idx_fixed_expenses_user on public.fixed_expenses (user_id);
create index if not exists idx_fixed_expenses_cycle on public.fixed_expenses (cycle_id, is_paid);
create index if not exists idx_categories_user_order on public.categories (user_id, sort_order);
create index if not exists idx_expenses_cycle_spent on public.expenses (cycle_id, spent_at desc);
create index if not exists idx_expenses_user_spent on public.expenses (user_id, spent_at desc);
create index if not exists idx_expenses_category on public.expenses (category_id);

-- ----------------------------------------------------------------------------
-- 6. Trigger para updated_at en cycles (search_path fijo)
-- ----------------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_cycles_updated_at on public.cycles;
create trigger trg_cycles_updated_at
  before update on public.cycles
  for each row
  execute function private.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Semilla automática de categorías por defecto al crear usuario
-- ----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.categories (user_id, name, slug, icon, color, is_ant_prone, sort_order)
  values
    (new.id, 'Delivery / Comida', 'delivery', 'utensils', '#f97316', true, 1),
    (new.id, 'Antojos / Hormiga', 'antojos', 'coffee', '#ec4899', true, 2),
    (new.id, 'Supermercado', 'supermercado', 'shopping-cart', '#10b981', false, 3),
    (new.id, 'Transporte', 'transporte', 'car', '#3b82f6', false, 4),
    (new.id, 'Salidas / Panorama', 'salidas', 'beer', '#a855f7', true, 5),
    (new.id, 'Salud / Farmacia', 'salud', 'heart-pulse', '#ef4444', false, 6),
    (new.id, 'Hogar / Compras', 'hogar', 'home', '#06b6d4', false, 7),
    (new.id, 'Otros', 'otros', 'tag', '#64748b', false, 8)
  on conflict (user_id, slug) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

-- ----------------------------------------------------------------------------
-- 8. Permisos explícitos para Data API y Row Level Security (RLS)
-- ----------------------------------------------------------------------------
revoke all on public.cycles, public.fixed_expenses, public.categories, public.expenses from anon;
grant select, insert, update, delete on public.cycles, public.fixed_expenses, public.categories, public.expenses to authenticated;

alter table public.cycles enable row level security;
alter table public.fixed_expenses enable row level security;
alter table public.categories enable row level security;
alter table public.expenses enable row level security;

-- Policies para cycles
drop policy if exists "cycles_select_own" on public.cycles;
create policy "cycles_select_own" on public.cycles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "cycles_insert_own" on public.cycles;
create policy "cycles_insert_own" on public.cycles
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "cycles_update_own" on public.cycles;
create policy "cycles_update_own" on public.cycles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "cycles_delete_own" on public.cycles;
create policy "cycles_delete_own" on public.cycles
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Policies para fixed_expenses
drop policy if exists "fixed_expenses_select_own" on public.fixed_expenses;
create policy "fixed_expenses_select_own" on public.fixed_expenses
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "fixed_expenses_insert_own" on public.fixed_expenses;
create policy "fixed_expenses_insert_own" on public.fixed_expenses
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.cycles c
      where c.id = cycle_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "fixed_expenses_update_own" on public.fixed_expenses;
create policy "fixed_expenses_update_own" on public.fixed_expenses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.cycles c
      where c.id = cycle_id and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "fixed_expenses_delete_own" on public.fixed_expenses;
create policy "fixed_expenses_delete_own" on public.fixed_expenses
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Policies para categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own" on public.categories
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own" on public.categories
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own" on public.categories
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own" on public.categories
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Policies para expenses
drop policy if exists "expenses_select_own" on public.expenses;
create policy "expenses_select_own" on public.expenses
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "expenses_insert_own" on public.expenses;
create policy "expenses_insert_own" on public.expenses
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.cycles c
      where c.id = cycle_id and c.user_id = (select auth.uid())
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories cat
        where cat.id = category_id and cat.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "expenses_update_own" on public.expenses;
create policy "expenses_update_own" on public.expenses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.cycles c
      where c.id = cycle_id and c.user_id = (select auth.uid())
    )
    and (
      category_id is null
      or exists (
        select 1 from public.categories cat
        where cat.id = category_id and cat.user_id = (select auth.uid())
      )
    )
  );

drop policy if exists "expenses_delete_own" on public.expenses;
create policy "expenses_delete_own" on public.expenses
  for delete to authenticated
  using ((select auth.uid()) = user_id);
