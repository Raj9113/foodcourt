-- =====================================================================
-- 001_schema.sql — Fast Food & Chaat Kiosk
-- Tables, P&L views, atomic daily-token RPC, strict RLS.
-- Timezone: Asia/Kolkata (IST). Currency: INR.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.station_code as enum ('halwai_fry', 'chaat_bhunja', 'express_chai', 'wok_counter');
create type public.service_type as enum ('EXPRESS', 'LIVE');
create type public.order_status as enum ('PENDING', 'ACCEPTED', 'READY', 'SERVED', 'CANCELLED');

-- ---------------------------------------------------------------------
-- Roles / allowlist
-- ---------------------------------------------------------------------
create table public.app_users (
  email        text primary key check (email = lower(email)),
  role         text not null check (role in ('owner', 'pos', 'kitchen')),
  display_name text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

create or replace function public.ist_today()
returns date language sql stable
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public
as $$
  select role from public.app_users
  where email = lower(auth.jwt() ->> 'email') and is_active
  limit 1
$$;

create or replace function public.is_owner()
returns boolean language sql stable
as $$ select coalesce(public.current_app_role() = 'owner', false) $$;

create or replace function public.is_staff()
returns boolean language sql stable
as $$ select coalesce(public.current_app_role() in ('owner', 'pos', 'kitchen'), false) $$;

-- Owner, or a privileged DB role (SQL editor, service_role, SECURITY DEFINER RPCs).
create or replace function public.is_trusted()
returns boolean language sql stable
as $$ select current_user in ('postgres', 'supabase_admin', 'service_role') or public.is_owner() $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql
as $$ begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------------
create table public.app_settings (
  key         text primary key,
  value       text not null,
  is_public   boolean not null default false,
  description text,
  updated_at  timestamptz not null default now()
);

create or replace function public.setting_num(p_key text)
returns numeric language sql stable
as $$ select value::numeric from public.app_settings where key = p_key $$;

create table public.assets_capex (
  id            bigint generated always as identity primary key,
  name          text not null unique,
  category      text not null,
  qty           integer not null default 1 check (qty > 0),
  unit_cost     numeric(12,2) not null check (unit_cost >= 0),
  total_cost    numeric(12,2) generated always as (qty * unit_cost) stored,
  purchase_date date,
  notes         text,
  created_at    timestamptz not null default now()
);

create table public.materials_master (
  id                 bigint generated always as identity primary key,
  code               text not null unique,
  name               text not null,
  category           text not null check (category in ('grocery', 'lpg', 'packaging')),
  purchase_unit      text not null,
  purchase_qty       numeric(12,3) not null check (purchase_qty > 0),   -- in base units
  purchase_price     numeric(12,2) not null check (purchase_price >= 0),
  base_unit          text not null check (base_unit in ('g', 'ml', 'pc')),
  cost_per_base_unit numeric(14,6) generated always as (purchase_price / purchase_qty) stored,
  updated_at         timestamptz not null default now()
);

create table public.fixed_costs (
  id             bigint generated always as identity primary key,
  name           text not null unique,
  monthly_amount numeric(12,2) not null check (monthly_amount >= 0),
  is_active      boolean not null default true
);

create table public.menu_items (
  id           bigint generated always as identity primary key,
  code         text not null unique,
  name         text not null,
  portion      text not null,
  price        numeric(10,2) not null check (price > 0),
  station      public.station_code not null,
  service_type public.service_type not null,
  is_active    boolean not null default true,     -- owner: listed on menu
  is_available boolean not null default true,     -- staff: sold-out toggle
  evening_only boolean not null default false,    -- 5 PM–10 PM IST window
  wastage_pct  numeric(5,2) not null default 3 check (wastage_pct between 0 and 100),
  sort_order   integer not null default 0,
  image_url    text,
  updated_at   timestamptz not null default now()
);

create table public.recipe_bom (
  id           bigint generated always as identity primary key,
  menu_item_id bigint not null references public.menu_items(id) on delete cascade,
  material_id  bigint not null references public.materials_master(id) on delete restrict,
  qty_per_unit numeric(12,3) not null check (qty_per_unit > 0),        -- base units per serving
  unique (menu_item_id, material_id)
);
create index on public.recipe_bom (material_id);

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create table public.daily_token_seq (
  business_date date primary key,
  last_token    integer not null default 0
);

create table public.orders (
  id             uuid primary key default gen_random_uuid(),
  business_date  date not null default public.ist_today(),
  token_no       integer,
  source         text not null default 'QR' check (source in ('QR', 'POS')),
  status         public.order_status not null default 'PENDING',
  payment_method text check (payment_method in ('CASH', 'UPI')),
  total_amount   numeric(10,2) not null default 0 check (total_amount >= 0),
  client_ref     text unique,                                       -- offline queue idempotency key
  note           text check (char_length(note) <= 200),
  created_at     timestamptz not null default now(),
  accepted_at    timestamptz,
  ready_at       timestamptz,
  served_at      timestamptz,
  cancelled_at   timestamptz,
  accepted_by    uuid references auth.users(id),
  unique (business_date, token_no)
);
create index on public.orders (business_date, status);

create table public.order_items (
  id            bigint generated always as identity primary key,
  order_id      uuid not null references public.orders(id) on delete cascade,
  menu_item_id  bigint not null references public.menu_items(id) on delete restrict,
  qty           integer not null check (qty between 1 and 50),
  station       public.station_code,                 -- filled by trigger
  unit_price    numeric(10,2),                       -- snapshot at accept
  unit_var_cost numeric(12,4),                       -- snapshot at accept
  is_ready      boolean not null default false,
  created_at    timestamptz not null default now()
);
create index on public.order_items (order_id);

-- ---------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------
create table public.purchase_logs (
  id                 bigint generated always as identity primary key,
  purchase_date      date not null default public.ist_today(),
  material_id        bigint not null references public.materials_master(id) on delete restrict,
  qty_base           numeric(12,3) not null check (qty_base > 0),
  amount             numeric(12,2) not null check (amount >= 0),
  rate_per_base_unit numeric(14,6) generated always as (amount / qty_base) stored,
  payment_method     text not null default 'CASH' check (payment_method in ('CASH', 'UPI')),
  vendor             text,
  notes              text,
  created_by         uuid default auth.uid(),
  created_at         timestamptz not null default now()
);
create index on public.purchase_logs (purchase_date);

create table public.staff_members (
  id             bigint generated always as identity primary key,
  name           text not null,
  role_title     text not null,
  station        public.station_code,
  monthly_salary numeric(12,2) not null default 0 check (monthly_salary >= 0),
  phone          text,
  join_date      date not null default public.ist_today(),
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table public.staff_attendance (
  id             bigint generated always as identity primary key,
  staff_id       bigint not null references public.staff_members(id) on delete cascade,
  att_date       date not null default public.ist_today(),
  status         text not null check (status in ('P', 'H', 'L', 'A')),
  advance_amount numeric(12,2) not null default 0 check (advance_amount >= 0),
  notes          text,
  unique (staff_id, att_date)
);

create table public.daily_cash_closing (
  business_date date primary key default public.ist_today(),
  opening_cash  numeric(12,2) not null default 0,
  cash_sales    numeric(12,2) not null default 0,
  cash_spend    numeric(12,2) not null default 0,
  bank_deposit  numeric(12,2) not null default 0,
  counted_cash  numeric(12,2) not null default 0,
  expected_cash numeric(12,2) generated always as (opening_cash + cash_sales - cash_spend - bank_deposit) stored,
  variance      numeric(12,2) generated always as (counted_cash - (opening_cash + cash_sales - cash_spend - bank_deposit)) stored,
  notes         text,
  closed_by     uuid default auth.uid(),
  closed_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Guard triggers
-- ---------------------------------------------------------------------
create trigger trg_app_settings_updated before update on public.app_settings
  for each row execute function public.set_updated_at();
create trigger trg_materials_updated before update on public.materials_master
  for each row execute function public.set_updated_at();
create trigger trg_menu_items_updated before update on public.menu_items
  for each row execute function public.set_updated_at();

-- Staff may only flip menu_items.is_available.
create or replace function public.menu_items_guard()
returns trigger language plpgsql
as $$
begin
  if not public.is_trusted() and
     row(new.code, new.name, new.portion, new.price, new.station, new.service_type, new.is_active,
         new.evening_only, new.wastage_pct, new.sort_order, new.image_url)
     is distinct from
     row(old.code, old.name, old.portion, old.price, old.station, old.service_type, old.is_active,
         old.evening_only, old.wastage_pct, old.sort_order, old.image_url) then
    raise exception 'Only the owner can edit menu items (staff may toggle availability)' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_menu_items_guard before update on public.menu_items
  for each row execute function public.menu_items_guard();

-- Order lifecycle: PENDING -> ACCEPTED -> READY -> SERVED (or CANCELLED).
create or replace function public.orders_guard()
returns trigger language plpgsql
as $$
declare v_trusted boolean := public.is_trusted();
begin
  if tg_op = 'INSERT' then
    if not v_trusted then
      new.status := 'PENDING'; new.token_no := null; new.payment_method := null;
      new.accepted_at := null; new.accepted_by := null; new.ready_at := null;
      new.served_at := null; new.cancelled_at := null;
      new.business_date := public.ist_today(); new.created_at := now();
    end if;
    return new;
  end if;

  if not v_trusted then
    -- financial / identity fields are only set by accept_order()
    new.token_no := old.token_no; new.total_amount := old.total_amount;
    new.business_date := old.business_date; new.payment_method := old.payment_method;
    new.accepted_at := old.accepted_at; new.accepted_by := old.accepted_by;
    new.source := old.source; new.created_at := old.created_at; new.client_ref := old.client_ref;

    if new.status is distinct from old.status and not (
         (old.status = 'ACCEPTED' and new.status in ('READY', 'CANCELLED')) or
         (old.status = 'READY'    and new.status in ('SERVED', 'CANCELLED')) or
         (old.status = 'PENDING'  and new.status = 'CANCELLED')) then
      raise exception 'Invalid status change % -> % (use accept_order to accept)', old.status, new.status
        using errcode = '42501';
    end if;
  end if;

  if new.status is distinct from old.status then
    case new.status
      when 'READY'     then new.ready_at := coalesce(new.ready_at, now());
      when 'SERVED'    then new.served_at := coalesce(new.served_at, now());
      when 'CANCELLED' then new.cancelled_at := coalesce(new.cancelled_at, now());
      else null;
    end case;
  end if;
  return new;
end $$;
create trigger trg_orders_guard before insert or update on public.orders
  for each row execute function public.orders_guard();

-- Items: station from menu; prices only snapshotted by accept_order().
create or replace function public.order_items_guard()
returns trigger language plpgsql
as $$
declare v_trusted boolean := public.is_trusted();
begin
  if tg_op = 'INSERT' then
    select mi.station into new.station
    from public.menu_items mi
    where mi.id = new.menu_item_id and mi.is_active and mi.is_available;
    if new.station is null then
      raise exception 'Menu item % is not available', new.menu_item_id;
    end if;
    if not v_trusted then
      new.unit_price := null; new.unit_var_cost := null; new.is_ready := false;
    end if;
  elsif not v_trusted then
    new.order_id := old.order_id; new.menu_item_id := old.menu_item_id; new.qty := old.qty;
    new.station := old.station; new.unit_price := old.unit_price; new.unit_var_cost := old.unit_var_cost;
  end if;
  return new;
end $$;
create trigger trg_order_items_guard before insert or update on public.order_items
  for each row execute function public.order_items_guard();

-- ---------------------------------------------------------------------
-- P&L views (computed in Postgres; owner / trusted only)
-- ---------------------------------------------------------------------
create view public.v_menu_margins with (security_invoker = true) as
with c as (
  select b.menu_item_id,
         coalesce(sum(b.qty_per_unit * m.cost_per_base_unit) filter (where m.category = 'grocery'), 0)   as raw_food,
         coalesce(sum(b.qty_per_unit * m.cost_per_base_unit) filter (where m.category = 'lpg'), 0)       as lpg,
         coalesce(sum(b.qty_per_unit * m.cost_per_base_unit) filter (where m.category = 'packaging'), 0) as packaging
  from public.recipe_bom b
  join public.materials_master m on m.id = b.material_id
  group by b.menu_item_id
), x as (
  select mi.*,
         coalesce(c.raw_food, 0)  as raw_food,
         coalesce(c.lpg, 0)       as lpg,
         coalesce(c.packaging, 0) as packaging,
         coalesce(c.raw_food, 0) * mi.wastage_pct / 100 as wastage,
         coalesce(c.raw_food, 0) * (1 + mi.wastage_pct / 100) + coalesce(c.lpg, 0) + coalesce(c.packaging, 0) as var_cost
  from public.menu_items mi
  left join c on c.menu_item_id = mi.id
)
select id as menu_item_id, code, name, portion, station, service_type, is_active, is_available, evening_only, sort_order,
       price,
       round(raw_food, 2)                              as raw_food_cost,
       round(lpg, 2)                                   as lpg_cost,
       round(packaging, 2)                             as packaging_cost,
       round(wastage, 2)                               as wastage_cost,
       round(var_cost, 4)                              as var_cost,
       round((price - raw_food) / price * 100, 1)      as food_gm_pct,
       round(price - var_cost, 2)                      as contribution_margin,
       round((price - var_cost) / price * 100, 1)      as cm_pct
from x
where public.is_trusted();

create view public.v_daily_pnl with (security_invoker = true) as
with s as (
  select o.business_date,
         count(distinct o.id)                                                          as orders_count,
         coalesce(sum(oi.qty * oi.unit_price), 0)                                      as revenue,
         coalesce(sum(oi.qty * oi.unit_price) filter (where o.payment_method = 'CASH'), 0) as cash_revenue,
         coalesce(sum(oi.qty * oi.unit_price) filter (where o.payment_method = 'UPI'), 0)  as upi_revenue,
         coalesce(sum(oi.qty * oi.unit_var_cost), 0)                                   as variable_cost
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.status in ('ACCEPTED', 'READY', 'SERVED')
  group by o.business_date
), f as (
  select coalesce(sum(monthly_amount), 0) / nullif(public.setting_num('operating_days_per_month'), 0) as daily_fixed
  from public.fixed_costs where is_active
)
select s.business_date,
       s.orders_count,
       round(s.revenue, 2)                                                     as revenue,
       round(s.cash_revenue, 2)                                                as cash_revenue,
       round(s.upi_revenue, 2)                                                 as upi_revenue,
       round(s.variable_cost, 2)                                               as variable_cost,
       round(s.revenue - s.variable_cost, 2)                                   as contribution_margin,
       round((s.revenue - s.variable_cost) / nullif(s.revenue, 0) * 100, 1)    as cm_pct,
       round(f.daily_fixed, 2)                                                 as daily_fixed_cost,
       round(s.revenue - s.variable_cost - f.daily_fixed, 2)                   as net_profit,
       round(f.daily_fixed / nullif((s.revenue - s.variable_cost) / nullif(s.revenue, 0), 0), 2) as break_even_revenue,
       (s.revenue - s.variable_cost) >= f.daily_fixed                          as is_break_even
from s cross join f
where public.is_trusted();

create view public.v_monthly_pnl with (security_invoker = true) as
with sales as (
  select date_trunc('month', business_date)::date as month,
         sum(orders_count) as orders_count, sum(revenue) as revenue,
         sum(cash_revenue) as cash_revenue, sum(upi_revenue) as upi_revenue,
         sum(variable_cost) as theoretical_cogs, count(*) as trading_days
  from public.v_daily_pnl group by 1
), spend as (
  select date_trunc('month', purchase_date)::date as month, sum(amount) as bazaar_spend
  from public.purchase_logs group by 1
), months as (
  select month from sales union select month from spend
), fx as (
  select coalesce(sum(monthly_amount), 0) as monthly_fixed from public.fixed_costs where is_active
), capex as (
  select coalesce(sum(total_cost), 0) as setup_cost from public.assets_capex
), m as (
  select mo.month,
         coalesce(s.orders_count, 0)     as orders_count,
         coalesce(s.trading_days, 0)     as trading_days,
         coalesce(s.revenue, 0)          as revenue,
         coalesce(s.cash_revenue, 0)     as cash_revenue,
         coalesce(s.upi_revenue, 0)      as upi_revenue,
         coalesce(s.theoretical_cogs, 0) as theoretical_cogs,
         coalesce(sp.bazaar_spend, 0)    as actual_bazaar_spend,
         fx.monthly_fixed
  from months mo
  left join sales s  on s.month = mo.month
  left join spend sp on sp.month = mo.month
  cross join fx
)
select m.month, m.orders_count, m.trading_days,
       round(m.revenue, 2)                                              as revenue,
       round(m.cash_revenue, 2)                                         as cash_revenue,
       round(m.upi_revenue, 2)                                          as upi_revenue,
       round(m.theoretical_cogs, 2)                                     as theoretical_cogs,
       round(m.actual_bazaar_spend, 2)                                  as actual_bazaar_spend,
       round(m.actual_bazaar_spend - m.theoretical_cogs, 2)             as cogs_variance,
       round(m.monthly_fixed, 2)                                        as fixed_cost,
       round(m.revenue - m.theoretical_cogs - m.monthly_fixed, 2)       as net_profit_theoretical,
       round(m.revenue - m.actual_bazaar_spend - m.monthly_fixed, 2)    as net_profit,
       round(sum(m.revenue - m.actual_bazaar_spend - m.monthly_fixed) over (order by m.month), 2) as cumulative_profit,
       capex.setup_cost,
       round(sum(m.revenue - m.actual_bazaar_spend - m.monthly_fixed) over (order by m.month)
             / nullif(capex.setup_cost, 0) * 100, 1)                    as payback_pct,
       sum(m.revenue - m.actual_bazaar_spend - m.monthly_fixed) over (order by m.month) >= capex.setup_cost as is_paid_back
from m cross join capex
where public.is_trusted();

revoke all on public.v_menu_margins, public.v_daily_pnl, public.v_monthly_pnl from anon;

-- ---------------------------------------------------------------------
-- Atomic accept: daily token (IST) + price/cost snapshot
-- ---------------------------------------------------------------------
create or replace function public.accept_order(p_order_id uuid, p_payment_method text)
returns public.orders
language plpgsql security definer set search_path = public
as $$
declare
  v_order public.orders;
  v_date  date := public.ist_today();
  v_token integer;
  v_total numeric;
begin
  if not public.is_staff() then
    raise exception 'Not authorized' using errcode = '42501';
  end if;
  if p_payment_method not in ('CASH', 'UPI') then
    raise exception 'Invalid payment method %', p_payment_method;
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status <> 'PENDING' then raise exception 'Order already %', v_order.status; end if;
  if not exists (select 1 from public.order_items where order_id = p_order_id) then
    raise exception 'Order has no items';
  end if;

  update public.order_items oi
     set unit_price = vm.price, unit_var_cost = vm.var_cost
    from public.v_menu_margins vm
   where oi.order_id = p_order_id and vm.menu_item_id = oi.menu_item_id;

  select coalesce(sum(qty * unit_price), 0) into v_total
  from public.order_items where order_id = p_order_id;

  insert into public.daily_token_seq as s (business_date, last_token)
  values (v_date, 1)
  on conflict (business_date) do update set last_token = s.last_token + 1
  returning last_token into v_token;

  update public.orders
     set status = 'ACCEPTED', token_no = v_token, business_date = v_date,
         payment_method = p_payment_method, total_amount = v_total,
         accepted_at = now(), accepted_by = auth.uid()
   where id = p_order_id
  returning * into v_order;

  return v_order;
end $$;

revoke all on function public.accept_order(uuid, text) from public, anon;
grant execute on function public.accept_order(uuid, text) to authenticated;
revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated;

-- ---------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'app_users', 'app_settings', 'assets_capex', 'materials_master', 'fixed_costs', 'menu_items',
    'recipe_bom', 'daily_token_seq', 'orders', 'order_items', 'purchase_logs', 'staff_members',
    'staff_attendance', 'daily_cash_closing'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy owner_all on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
  end loop;
end $$;

-- app_users: each user can read own role
create policy self_read on public.app_users for select to authenticated
  using (email = lower(auth.jwt() ->> 'email'));

-- app_settings: public keys only (shop name, VPA, evening window)
create policy public_read on public.app_settings for select to anon, authenticated
  using (is_public);

-- menu_items: public sees active; staff sees all and toggles availability
create policy public_read_active on public.menu_items for select to anon, authenticated
  using (is_active);
create policy staff_read on public.menu_items for select to authenticated
  using (public.is_staff());
create policy staff_update on public.menu_items for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- orders: anon places PENDING QR orders and tracks today's/yesterday's tokens (display board)
create policy anon_insert_pending on public.orders for insert to anon
  with check (status = 'PENDING' and token_no is null and source = 'QR');
create policy anon_read_recent on public.orders for select to anon
  using (business_date >= public.ist_today() - 1);
create policy staff_read on public.orders for select to authenticated
  using (public.is_staff());
create policy staff_insert on public.orders for insert to authenticated
  with check (public.is_staff() and status = 'PENDING' and token_no is null);
create policy staff_update on public.orders for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- order_items
create policy anon_insert_pending on public.order_items for insert to anon
  with check (exists (
    select 1 from public.orders o
    where o.id = order_id and o.status = 'PENDING' and o.created_at > now() - interval '30 minutes'));
create policy anon_read_recent on public.order_items for select to anon
  using (exists (
    select 1 from public.orders o
    where o.id = order_id and o.business_date >= public.ist_today() - 1));
create policy staff_read on public.order_items for select to authenticated
  using (public.is_staff());
create policy staff_insert on public.order_items for insert to authenticated
  with check (public.is_staff() and exists (
    select 1 from public.orders o where o.id = order_id and o.status = 'PENDING'));
create policy staff_update on public.order_items for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- All other tables (capex, materials, fixed costs, BOM, token seq, purchases, staff,
-- attendance, cash closing) are owner-only via owner_all.

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.orders, public.order_items;
  end if;
end $$;
