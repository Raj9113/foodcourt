-- =====================================================================
-- 003_data_api_grants_and_owner.sql
-- Hardens helper search_path & current_app_role(), applies least-privilege
-- Data API grants for anon/authenticated/service_role, and allowlists owner.
-- =====================================================================

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = public
as $$
  select case
    when auth.uid() is null then null
    else (
      select role from public.app_users
      where email = lower(auth.jwt() ->> 'email') and is_active
      limit 1
    )
  end
$$;

create or replace function public.is_owner()
returns boolean language plpgsql stable set search_path = public
as $$
begin
  if current_user = 'anon' or auth.uid() is null then
    return false;
  end if;
  return coalesce(public.current_app_role() = 'owner', false);
end
$$;

create or replace function public.is_staff()
returns boolean language plpgsql stable set search_path = public
as $$
begin
  if current_user = 'anon' or auth.uid() is null then
    return false;
  end if;
  return coalesce(public.current_app_role() in ('owner', 'pos', 'kitchen'), false);
end
$$;

alter function public.is_trusted() set search_path = public;
alter function public.ist_today() set search_path = public;
alter function public.setting_num(text) set search_path = public;
alter function public.set_updated_at() set search_path = public;
alter function public.menu_items_guard() set search_path = public;
alter function public.orders_guard() set search_path = public;
alter function public.order_items_guard() set search_path = public;

grant usage on schema public to anon, authenticated, service_role;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Public (anon): QR menu, live order tracker, and token display board (RLS-enforced)
grant select on table public.app_settings, public.menu_items to anon;
grant select, insert on table public.orders, public.order_items to anon;
grant usage, select on sequence public.order_items_id_seq to anon;

-- Authenticated (owner, pos, kitchen): tables & P&L views (RLS & security_invoker enforced)
grant select, insert, update, delete on table
  public.app_users,
  public.app_settings,
  public.assets_capex,
  public.materials_master,
  public.fixed_costs,
  public.menu_items,
  public.recipe_bom,
  public.daily_token_seq,
  public.orders,
  public.order_items,
  public.purchase_logs,
  public.staff_members,
  public.staff_attendance,
  public.daily_cash_closing
to authenticated;

grant select on table
  public.v_menu_margins,
  public.v_daily_pnl,
  public.v_monthly_pnl,
  public.v_station_pnl
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

revoke all on function public.current_app_role() from public, anon;
grant execute on function public.current_app_role() to authenticated, service_role;
grant execute on function public.is_owner() to anon, authenticated, service_role;
grant execute on function public.is_staff() to anon, authenticated, service_role;
grant execute on function public.is_trusted() to anon, authenticated, service_role;
grant execute on function public.ist_today() to anon, authenticated, service_role;
grant execute on function public.setting_num(text) to authenticated, service_role;
revoke all on function public.accept_order(uuid, text) from public, anon;
grant execute on function public.accept_order(uuid, text) to authenticated, service_role;

insert into public.app_users (email, role, display_name, is_active)
values ('biterushh@gmail.com', 'owner', 'Bite Rushh Owner', true)
on conflict (email) do update
  set role = 'owner',
      is_active = true;

notify pgrst, 'reload schema';
