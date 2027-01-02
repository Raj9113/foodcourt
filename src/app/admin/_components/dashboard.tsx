'use client';

import { useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CircleCheck, Download, TriangleAlert } from 'lucide-react';
import { STATION_LABELS, fmtDate, fmtMonth, inr, monthStart, num, pct } from '@/lib/format';

export type DailyRow = {
  business_date: string;
  orders_count: number;
  revenue: number;
  cash_revenue: number;
  upi_revenue: number;
  variable_cost: number;
  contribution_margin: number;
  cm_pct: number | null;
  daily_fixed_cost: number;
  net_profit: number;
  break_even_revenue: number | null;
  is_break_even: boolean;
};

export type MonthlyRow = {
  month: string;
  orders_count: number;
  trading_days: number;
  revenue: number;
  cash_revenue: number;
  upi_revenue: number;
  theoretical_cogs: number;
  actual_bazaar_spend: number;
  cogs_variance: number;
  fixed_cost: number;
  net_profit_theoretical: number;
  net_profit: number;
  cumulative_profit: number;
  setup_cost: number;
  payback_pct: number | null;
  is_paid_back: boolean;
};

export type StationRow = {
  business_date: string;
  station: string;
  units: number;
  revenue: number;
  variable_cost: number;
  contribution_margin: number;
  cm_pct: number | null;
};

export type MarginRow = {
  menu_item_id: number;
  code: string;
  name: string;
  portion: string;
  station: string;
  is_active: boolean;
  price: number;
  raw_food_cost: number;
  lpg_cost: number;
  packaging_cost: number;
  wastage_cost: number;
  var_cost: number;
  food_gm_pct: number | null;
  contribution_margin: number;
  cm_pct: number | null;
};

type Props = {
  from: string;
  to: string;
  today: string;
  shopName: string;
  targetCm: number;
  dailyFixed: number;
  daily: DailyRow[];
  todayRow: DailyRow | null;
  monthly: MonthlyRow[];
  stations: StationRow[];
  margins: MarginRow[];
  errors: string[];
};

type Alert = { level: 'warn' | 'ok'; text: string };

export default function Dashboard(p: Props) {
  const [exporting, setExporting] = useState(false);

  // --- Today ---
  const t = p.todayRow;
  const todayCm = num(t?.contribution_margin);
  const beProgress = p.dailyFixed > 0 ? Math.min(todayCm / p.dailyFixed, 1) : 0;
  const beRevenue = t?.break_even_revenue ?? (p.targetCm ? p.dailyFixed / (p.targetCm / 100) : 0);

  // --- Selected period (sums of Postgres-computed daily rows) ---
  const sum = (k: keyof DailyRow) => p.daily.reduce((s, d) => s + num(d[k]), 0);
  const period = {
    orders: sum('orders_count'),
    revenue: sum('revenue'),
    cash: sum('cash_revenue'),
    upi: sum('upi_revenue'),
    varCost: sum('variable_cost'),
    cm: sum('contribution_margin'),
    fixed: sum('daily_fixed_cost'),
    net: sum('net_profit'),
    beDays: p.daily.filter((d) => d.is_break_even).length,
  };
  const periodCmPct = period.revenue ? (period.cm / period.revenue) * 100 : null;

  // --- Month & payback ---
  const mtd = p.monthly.find((m) => m.month.slice(0, 10) === monthStart(p.today));
  const latest = p.monthly.at(-1);

  // --- Stations (range) ---
  const stationAgg = Object.keys(STATION_LABELS).map((code) => {
    const rows = p.stations.filter((s) => s.station === code);
    const revenue = rows.reduce((s, r) => s + num(r.revenue), 0);
    const cm = rows.reduce((s, r) => s + num(r.contribution_margin), 0);
    return { code, units: rows.reduce((s, r) => s + num(r.units), 0), revenue, cm, cmPct: revenue ? (cm / revenue) * 100 : null };
  });
  const stationRevenue = stationAgg.reduce((s, r) => s + r.revenue, 0);

  // --- Alerts ---
  const alerts: Alert[] = [];
  for (const m of p.margins.filter((x) => x.is_active)) {
    if (num(m.var_cost) === 0) alerts.push({ level: 'warn', text: `${m.name}: no recipe BOM — margin overstated.` });
    else if (num(m.cm_pct) < p.targetCm)
      alerts.push({ level: 'warn', text: `${m.name}: CM ${pct(m.cm_pct)} below ${pct(p.targetCm, 0)} target.` });
  }
  if (periodCmPct !== null && periodCmPct < p.targetCm)
    alerts.push({ level: 'warn', text: `Period blended CM ${pct(periodCmPct)} is below ${pct(p.targetCm, 0)} target.` });
  if (mtd && num(mtd.theoretical_cogs) > 0 && num(mtd.cogs_variance) > 0.05 * num(mtd.theoretical_cogs))
    alerts.push({
      level: 'warn',
      text: `Bazaar spend this month exceeds theoretical COGS by ${inr(mtd.cogs_variance)} (${pct((num(mtd.cogs_variance) / num(mtd.theoretical_cogs)) * 100)}) — check wastage/pilferage.`,
    });
  if (t?.is_break_even) alerts.push({ level: 'ok', text: `Today has crossed break-even (${inr(t.net_profit)} net).` });
  else alerts.push({ level: 'warn', text: `Today needs ${inr(Math.max(p.dailyFixed - todayCm, 0))} more contribution to break even.` });

  const chartData = p.daily.map((d) => ({
    date: fmtDate(d.business_date),
    Revenue: num(d.revenue),
    Contribution: num(d.contribution_margin),
    'Daily fixed': num(d.daily_fixed_cost),
  }));

  const exportExcel = async () => {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const wb = XLSX.utils.book_new();
      const add = (name: string, rows: Record<string, unknown>[]) =>
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No data for this period' }]), name);

      add('Summary', [
        { Metric: 'Shop', Value: p.shopName },
        { Metric: 'Period', Value: `${p.from} to ${p.to}` },
        { Metric: 'Trading days', Value: p.daily.length },
        { Metric: 'Orders', Value: period.orders },
        { Metric: 'Revenue (INR)', Value: period.revenue },
        { Metric: 'Cash (INR)', Value: period.cash },
        { Metric: 'UPI (INR)', Value: period.upi },
        { Metric: 'Variable cost (INR)', Value: period.varCost },
        { Metric: 'Contribution margin (INR)', Value: period.cm },
        { Metric: 'CM %', Value: periodCmPct === null ? '' : Number(periodCmPct.toFixed(1)) },
        { Metric: 'Target CM %', Value: p.targetCm },
        { Metric: 'Fixed cost (INR)', Value: period.fixed },
        { Metric: 'Net profit (INR)', Value: period.net },
        { Metric: 'Break-even days', Value: `${period.beDays} / ${p.daily.length}` },
      ]);
      add(
        'Daily P&L',
        p.daily.map((d) => ({
          Date: d.business_date,
          Orders: num(d.orders_count),
          Revenue: num(d.revenue),
          Cash: num(d.cash_revenue),
          UPI: num(d.upi_revenue),
          'Variable cost': num(d.variable_cost),
          Contribution: num(d.contribution_margin),
          'CM %': d.cm_pct === null ? '' : num(d.cm_pct),
          'Daily fixed': num(d.daily_fixed_cost),
          'Net profit': num(d.net_profit),
          'Break-even revenue': d.break_even_revenue === null ? '' : num(d.break_even_revenue),
          'Break-even?': d.is_break_even ? 'Yes' : 'No',
        })),
      );
      add(
        'Station P&L',
        [...p.stations]
          .sort((a, b) => a.business_date.localeCompare(b.business_date) || a.station.localeCompare(b.station))
          .map((s) => ({
            Date: s.business_date,
            Station: STATION_LABELS[s.station] ?? s.station,
            Units: num(s.units),
            Revenue: num(s.revenue),
            'Variable cost': num(s.variable_cost),
            Contribution: num(s.contribution_margin),
            'CM %': s.cm_pct === null ? '' : num(s.cm_pct),
          })),
      );
      add(
        'Menu Margins',
        p.margins.map((m) => ({
          Item: m.name,
          Portion: m.portion,
          Station: STATION_LABELS[m.station] ?? m.station,
          Active: m.is_active ? 'Yes' : 'No',
          Price: num(m.price),
          'Raw food': num(m.raw_food_cost),
          LPG: num(m.lpg_cost),
          Packaging: num(m.packaging_cost),
          Wastage: num(m.wastage_cost),
          'Variable cost': num(m.var_cost),
          'Food GM %': m.food_gm_pct === null ? '' : num(m.food_gm_pct),
          Contribution: num(m.contribution_margin),
          'CM %': m.cm_pct === null ? '' : num(m.cm_pct),
        })),
      );
      add(
        'Monthly P&L',
        p.monthly.map((m) => ({
          Month: m.month.slice(0, 7),
          Orders: num(m.orders_count),
          'Trading days': num(m.trading_days),
          Revenue: num(m.revenue),
          Cash: num(m.cash_revenue),
          UPI: num(m.upi_revenue),
          'Theoretical COGS': num(m.theoretical_cogs),
          'Actual bazaar spend': num(m.actual_bazaar_spend),
          'COGS variance': num(m.cogs_variance),
          'Fixed cost': num(m.fixed_cost),
          'Net profit (theoretical)': num(m.net_profit_theoretical),
          'Net profit': num(m.net_profit),
          'Cumulative profit': num(m.cumulative_profit),
          'Setup cost': num(m.setup_cost),
          'Payback %': m.payback_pct === null ? '' : num(m.payback_pct),
          'Paid back?': m.is_paid_back ? 'Yes' : 'No',
        })),
      );
      XLSX.writeFile(wb, `PnL_${p.from}_to_${p.to}.xlsx`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Executive P&amp;L</h1>
          <p className="text-sm text-[#6E4F40]">
            {p.shopName} · today {fmtDate(p.today, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} (IST)
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <form className="flex items-end gap-2 text-sm" method="get">
            <label>
              <span className="mb-0.5 block text-xs font-medium text-[#6E4F40]">From</span>
              <input
                type="date"
                name="from"
                defaultValue={p.from}
                className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] focus:border-[#E84A0C] focus:outline-none"
              />
            </label>
            <label>
              <span className="mb-0.5 block text-xs font-medium text-[#6E4F40]">To</span>
              <input
                type="date"
                name="to"
                defaultValue={p.to}
                className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] focus:border-[#E84A0C] focus:outline-none"
              />
            </label>
            <button className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3.5 py-1.5 font-semibold text-[#331207] transition-colors duration-150 hover:bg-[#FAF4EC]">
              Apply
            </button>
          </form>
          <button
            onClick={exportExcel}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E84A0C] px-3.5 py-1.5 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
          >
            <Download className="size-4" /> {exporting ? 'Exporting…' : 'Excel'}
          </button>
        </div>
      </header>

      {p.errors.length > 0 && (
        <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#DC2626]">
          {Array.from(new Set(p.errors)).map((e, i) => (
            <p key={`${i}-${e}`}>{e}</p>
          ))}
        </div>
      )}

      {/* Today KPIs + break-even bar */}
      <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Kpi label="Today revenue" value={inr(t?.revenue)} sub={`${num(t?.orders_count)} orders`} />
          <Kpi label="Cash / UPI" value={`${inr(t?.cash_revenue)} / ${inr(t?.upi_revenue)}`} />
          <Kpi label="Contribution" value={inr(todayCm)} sub={pct(t?.cm_pct)} tone={num(t?.cm_pct) >= p.targetCm ? 'good' : undefined} />
          <Kpi label="Net profit" value={inr(t ? t.net_profit : -p.dailyFixed)} tone={t?.is_break_even ? 'good' : 'bad'} />
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs font-medium text-[#6E4F40] tabular-nums">
            <span>Break-even: contribution vs daily fixed {inr(p.dailyFixed, 0)}</span>
            <span>{Math.round(beProgress * 100)}% · BE sales ≈ {inr(beRevenue)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-[#FAF4EC] ring-1 ring-[#EADFD2] ring-inset">
            <div
              className={`h-full rounded-full transition-colors duration-150 ${beProgress >= 1 ? 'bg-[#16A34A]' : 'bg-[#E84A0C]'}`}
              style={{ width: `${beProgress * 100}%` }}
            />
          </div>
        </div>
      </section>

      {/* Period + month KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Kpi card label="Period revenue" value={inr(period.revenue)} sub={`${p.daily.length} trading days`} />
        <Kpi card label="Period CM" value={pct(periodCmPct)} sub={`target ${pct(p.targetCm, 0)}`} tone={periodCmPct !== null && periodCmPct >= p.targetCm ? 'good' : 'bad'} />
        <Kpi card label="Period net" value={inr(period.net)} sub={`${period.beDays}/${p.daily.length} BE days`} tone={period.net >= 0 ? 'good' : 'bad'} />
        <Kpi card label="MTD net (actual spend)" value={inr(mtd?.net_profit)} sub={mtd ? `bazaar ${inr(mtd.actual_bazaar_spend)}` : 'no data'} tone={num(mtd?.net_profit) >= 0 ? 'good' : 'bad'} />
        <Kpi card label="Cumulative profit" value={inr(latest?.cumulative_profit)} tone={num(latest?.cumulative_profit) >= 0 ? 'good' : 'bad'} />
        <Kpi card label="Setup payback" value={pct(latest?.payback_pct)} sub={latest?.is_paid_back ? 'Paid back ✓' : `of ${inr(latest?.setup_cost)}`} tone={latest?.is_paid_back ? 'good' : undefined} />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5 lg:col-span-2">
          <h2 className="mb-3 font-display text-base font-bold text-[#331207]">Daily revenue vs break-even</h2>
          {chartData.length ? (
            <div className="h-64 tabular-nums">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ left: 0, right: 8, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADFD2" />
                  <XAxis dataKey="date" fontSize={11} stroke="#6E4F40" />
                  <YAxis fontSize={11} stroke="#6E4F40" tickFormatter={(v: number) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                  <Tooltip
                    formatter={(v) => inr(v)}
                    contentStyle={{ backgroundColor: '#FFFDF9', borderColor: '#EADFD2', borderRadius: '0.75rem', color: '#331207' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Revenue" fill="#331207" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Contribution" fill="#E84A0C" radius={[4, 4, 0, 0]} />
                  <Line dataKey="Daily fixed" stroke="#16A34A" strokeDasharray="5 4" dot={false} strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-16 text-center text-sm text-[#6E4F40]">No accepted orders in this period.</p>
          )}
        </section>

        <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 font-display text-base font-bold text-[#331207]">Alerts</h2>
          <ul className="max-h-64 space-y-2 overflow-y-auto text-sm tabular-nums">
            {alerts.map((a) => (
              <li
                key={a.text}
                className={`flex gap-2 rounded-xl px-3 py-2 ${
                  a.level === 'ok' ? 'bg-[#DCFCE7]/70 text-[#331207]' : 'bg-[#FEF3C7]/70 text-[#331207]'
                }`}
              >
                {a.level === 'ok' ? (
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-[#16A34A]" />
                ) : (
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#D97706]" />
                )}
                <span>{a.text}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        <h2 className="mb-3 font-display text-base font-bold text-[#331207]">Station margins (period)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead className="border-b border-[#EADFD2] text-right text-xs text-[#6E4F40] uppercase">
              <tr>
                <th className="py-2 text-left">Station</th>
                <th className="py-2">Units</th>
                <th className="py-2">Revenue</th>
                <th className="w-1/4 py-2 pl-3 text-left">Share</th>
                <th className="py-2">Contribution</th>
                <th className="py-2">CM %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EADFD2]/60 text-right">
              {stationAgg.map((s) => {
                const share = stationRevenue ? (s.revenue / stationRevenue) * 100 : 0;
                return (
                  <tr key={s.code} className="transition-colors duration-150 hover:bg-[#FAF4EC]/50">
                    <td className="py-2.5 text-left font-semibold text-[#331207]">{STATION_LABELS[s.code]}</td>
                    <td>{s.units}</td>
                    <td className="font-medium">{inr(s.revenue)}</td>
                    <td className="pl-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-[#FAF4EC] ring-1 ring-[#EADFD2] ring-inset">
                          <div className="h-full rounded-full bg-[#E84A0C]" style={{ width: `${share}%` }} />
                        </div>
                        <span className="w-10 text-xs text-[#6E4F40]">{share.toFixed(0)}%</span>
                      </div>
                    </td>
                    <td>{inr(s.cm)}</td>
                    <td className={`font-semibold ${s.cmPct === null ? '' : s.cmPct >= p.targetCm ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{pct(s.cmPct)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        <h2 className="mb-3 font-display text-base font-bold text-[#331207]">Monthly P&amp;L</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap tabular-nums">
            <thead className="border-b border-[#EADFD2] text-right text-xs text-[#6E4F40] uppercase">
              <tr>
                <th className="py-2 text-left">Month</th>
                <th className="px-2 py-2">Revenue</th>
                <th className="px-2 py-2">Theor. COGS</th>
                <th className="px-2 py-2">Bazaar spend</th>
                <th className="px-2 py-2">Variance</th>
                <th className="px-2 py-2">Fixed</th>
                <th className="px-2 py-2">Net profit</th>
                <th className="px-2 py-2">Cumulative</th>
                <th className="px-2 py-2">Payback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EADFD2]/60 text-right">
              {p.monthly.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-[#6E4F40]">
                    No monthly data yet.
                  </td>
                </tr>
              )}
              {[...p.monthly].reverse().map((m) => (
                <tr key={m.month} className="transition-colors duration-150 hover:bg-[#FAF4EC]/50">
                  <td className="py-2.5 text-left font-semibold text-[#331207]">{fmtMonth(m.month)}</td>
                  <td className="px-2">{inr(m.revenue)}</td>
                  <td className="px-2">{inr(m.theoretical_cogs)}</td>
                  <td className="px-2">{inr(m.actual_bazaar_spend)}</td>
                  <td className={`px-2 font-medium ${num(m.cogs_variance) > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>{inr(m.cogs_variance)}</td>
                  <td className="px-2">{inr(m.fixed_cost)}</td>
                  <td className={`px-2 font-bold ${num(m.net_profit) >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{inr(m.net_profit)}</td>
                  <td className="px-2">{inr(m.cumulative_profit)}</td>
                  <td className="px-2">{m.is_paid_back ? '✓' : pct(m.payback_pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Kpi({ label, value, sub, tone, card }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad'; card?: boolean }) {
  return (
    <div className={card ? 'rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm' : undefined}>
      <p className="text-xs font-medium text-[#6E4F40]">{label}</p>
      <p
        className={`mt-0.5 font-display text-lg font-extrabold tabular-nums ${
          tone === 'good' ? 'text-[#16A34A]' : tone === 'bad' ? 'text-[#DC2626]' : 'text-[#331207]'
        }`}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-[#6E4F40]/80 tabular-nums">{sub}</p>}
    </div>
  );
}
