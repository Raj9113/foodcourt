import { createClient } from '@/lib/supabase/server';
import { isIsoDate, istToday, monthStart, num } from '@/lib/format';
import Dashboard, { type DailyRow, type MarginRow, type MonthlyRow, type StationRow } from './_components/dashboard';

export const dynamic = 'force-dynamic';

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function AdminDashboardPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const today = istToday();
  let from = isIsoDate(sp.from) ? sp.from : monthStart(today);
  let to = isIsoDate(sp.to) ? sp.to : today;
  if (from > to) [from, to] = [to, from];

  const supabase = await createClient();
  const [daily, todayRow, monthly, stations, margins, fixed, settings] = await Promise.all([
    supabase.from('v_daily_pnl').select('*').gte('business_date', from).lte('business_date', to).order('business_date'),
    supabase.from('v_daily_pnl').select('*').eq('business_date', today).maybeSingle(),
    supabase.from('v_monthly_pnl').select('*').order('month'),
    supabase.from('v_station_pnl').select('*').gte('business_date', from).lte('business_date', to),
    supabase.from('v_menu_margins').select('*').order('sort_order'),
    supabase.from('fixed_costs').select('monthly_amount').eq('is_active', true),
    supabase.from('app_settings').select('key,value').in('key', ['operating_days_per_month', 'target_cm_pct', 'shop_name']),
  ]);

  const errors = Array.from(
    new Set(
      [daily, todayRow, monthly, stations, margins, fixed, settings]
        .map((r) => r.error?.message)
        .filter(Boolean) as string[],
    ),
  );

  const setting = (k: string) => settings.data?.find((s) => s.key === k)?.value;
  const days = num(setting('operating_days_per_month')) || 30;
  const monthlyFixed = (fixed.data ?? []).reduce((s, r) => s + num(r.monthly_amount), 0);

  return (
    <Dashboard
      from={from}
      to={to}
      today={today}
      shopName={setting('shop_name') ?? 'Kiosk'}
      targetCm={num(setting('target_cm_pct')) || 58}
      dailyFixed={monthlyFixed / days}
      daily={(daily.data ?? []) as DailyRow[]}
      todayRow={(todayRow.data ?? null) as DailyRow | null}
      monthly={(monthly.data ?? []) as MonthlyRow[]}
      stations={(stations.data ?? []) as StationRow[]}
      margins={(margins.data ?? []) as MarginRow[]}
      errors={errors}
    />
  );
}
