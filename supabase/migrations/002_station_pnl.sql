-- =====================================================================
-- 002_station_pnl.sql — Per-station daily P&L from snapshotted order lines.
-- Used by the /admin dashboard "Station margins" panel. Owner / trusted only.
-- =====================================================================

create or replace view public.v_station_pnl with (security_invoker = true) as
select o.business_date,
       oi.station,
       sum(oi.qty)::integer                                                   as units,
       round(sum(oi.qty * oi.unit_price), 2)                                  as revenue,
       round(sum(oi.qty * oi.unit_var_cost), 2)                               as variable_cost,
       round(sum(oi.qty * (oi.unit_price - oi.unit_var_cost)), 2)             as contribution_margin,
       round(sum(oi.qty * (oi.unit_price - oi.unit_var_cost))
             / nullif(sum(oi.qty * oi.unit_price), 0) * 100, 1)               as cm_pct
from public.orders o
join public.order_items oi on oi.order_id = o.id
where o.status in ('ACCEPTED', 'READY', 'SERVED')
  and public.is_trusted()
group by o.business_date, oi.station;

revoke all on public.v_station_pnl from anon;
