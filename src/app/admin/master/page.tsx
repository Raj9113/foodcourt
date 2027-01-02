'use client';

import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { inr, num, pct } from '@/lib/format';
import CrudTable, { type Column, type Row } from '../_components/crud-table';

const TABS = ['Capital', 'Assets', 'Materials', 'Fixed Costs'] as const;
type Tab = (typeof TABS)[number];

const ASSET_COLS: Column[] = [
  { key: 'name', label: 'Asset', required: true, width: '14rem' },
  { key: 'category', label: 'Category', required: true, width: '9rem' },
  { key: 'qty', label: 'Qty', type: 'number', step: '1', required: true, width: '4.5rem' },
  { key: 'unit_cost', label: 'Unit ₹', type: 'number', required: true, width: '6.5rem' },
  { key: 'total_cost', label: 'Total', readOnly: true, render: (r) => <span className="font-semibold text-[#331207] tabular-nums">{inr(r.total_cost)}</span> },
  { key: 'purchase_date', label: 'Bought', type: 'date', width: '8.5rem' },
  { key: 'notes', label: 'Notes', width: '10rem' },
];

const MATERIAL_COLS: Column[] = [
  { key: 'code', label: 'Code', required: true, width: '7rem' },
  { key: 'name', label: 'Material', required: true, width: '11rem' },
  { key: 'category', label: 'Type', type: 'select', options: ['grocery', 'lpg', 'packaging'], required: true, width: '7.5rem' },
  { key: 'purchase_unit', label: 'Buy unit', required: true, width: '6.5rem' },
  { key: 'purchase_qty', label: 'Qty (base)', type: 'number', required: true, width: '6.5rem' },
  { key: 'base_unit', label: 'Base', type: 'select', options: ['g', 'ml', 'pc'], required: true, width: '4.5rem' },
  { key: 'purchase_price', label: 'Price ₹', type: 'number', required: true, width: '6.5rem' },
  {
    key: 'cost_per_base_unit',
    label: 'Cost / base',
    readOnly: true,
    render: (r) => (
      <span className="whitespace-nowrap text-[#331207] tabular-nums">
        {inr(r.cost_per_base_unit, 4)}/{String(r.base_unit)}
      </span>
    ),
  },
];

const FIXED_COLS: Column[] = [
  { key: 'name', label: 'Cost head', required: true, width: '14rem' },
  { key: 'monthly_amount', label: 'Monthly ₹', type: 'number', required: true, width: '8rem' },
  { key: 'is_active', label: 'Active', type: 'bool' },
];

export default function MasterPage() {
  const [tab, setTab] = useState<Tab>('Capital');
  const [days, setDays] = useState(30);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Master Data</h1>
        <p className="text-sm text-[#6E4F40]">Capital, setup assets, material prices and fixed costs driving every P&amp;L view.</p>
      </header>

      <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-[#EADFD2] bg-[#FAF4EC] p-1">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors duration-150 ${
              tab === t ? 'bg-[#E84A0C] text-white shadow-sm' : 'text-[#6E4F40] hover:text-[#331207]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Capital' && <CapitalPanel onDays={setDays} />}
      {tab === 'Assets' && (
        <CrudTable
          table="assets_capex"
          columns={ASSET_COLS}
          orderBy="id"
          defaults={{ qty: 1 }}
          footer={(rows) => (
            <>
              {rows.length} assets · Setup total <b className="text-[#331207] tabular-nums">{inr(rows.reduce((s, r) => s + num(r.total_cost), 0))}</b>
            </>
          )}
        />
      )}
      {tab === 'Materials' && (
        <>
          <p className="text-xs text-[#6E4F40]">
            Enter pack size in base units (e.g. 5 kg bag → 5000 g, 14.2 kg LPG → 14200 g). Cost per base unit is computed in Postgres and
            flows into recipe margins instantly.
          </p>
          <CrudTable
            table="materials_master"
            columns={MATERIAL_COLS}
            orderBy="category"
            defaults={{ category: 'grocery', base_unit: 'g' }}
            footer={(rows) => <>{rows.length} materials</>}
          />
        </>
      )}
      {tab === 'Fixed Costs' && (
        <CrudTable
          table="fixed_costs"
          columns={FIXED_COLS}
          orderBy="id"
          defaults={{ is_active: true }}
          footer={(rows) => {
            const total = rows.filter((r) => r.is_active).reduce((s, r) => s + num(r.monthly_amount), 0);
            return (
              <>
                Active monthly total <b className="text-[#331207] tabular-nums">{inr(total)}</b> · Per operating day ({days}){' '}
                <b className="text-[#331207] tabular-nums">{inr(total / (days || 30), 2)}</b>
              </>
            );
          }}
        />
      )}
    </div>
  );
}

type Setting = { key: string; value: string; is_public: boolean; description: string | null };

function CapitalPanel({ onDays }: { onDays: (d: number) => void }) {
  const supabase = createClient();
  const [settings, setSettings] = useState<Setting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [setup, setSetup] = useState({ total: 0, count: 0 });
  const [fixed, setFixed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [s, a, f] = await Promise.all([
      supabase.from('app_settings').select('key,value,is_public,description').order('is_public').order('key'),
      supabase.from('assets_capex').select('total_cost'),
      supabase.from('fixed_costs').select('monthly_amount').eq('is_active', true),
    ]);
    const e = s.error ?? a.error ?? f.error;
    if (e) return setError(e.message);
    setSettings((s.data ?? []) as Setting[]);
    setSetup({ total: (a.data ?? []).reduce((t, r) => t + num(r.total_cost), 0), count: a.data?.length ?? 0 });
    setFixed((f.data ?? []).reduce((t, r) => t + num(r.monthly_amount), 0));
  }, [supabase]);

  useEffect(() => {
    void load();
  }, [load]);

  const val = (k: string) => num(settings.find((s) => s.key === k)?.value);
  const budget = val('startup_budget');
  const wc = val('working_capital');
  const days = val('operating_days_per_month') || 30;
  const target = val('target_cm_pct');
  const dailyFixed = fixed / days;

  useEffect(() => onDays(days), [days, onDays]);

  const save = async (key: string) => {
    setError(null);
    const { error: e } = await supabase.from('app_settings').update({ value: drafts[key].trim() }).eq('key', key);
    if (e) return setError(e.message);
    setDrafts(({ [key]: _, ...rest }) => rest);
    await load();
  };

  const cards: [string, string, string?][] = [
    ['Startup budget', inr(budget)],
    ['Setup assets', inr(setup.total), `${setup.count} rows`],
    ['Working capital', inr(wc)],
    ['Unallocated', inr(budget - setup.total - wc), budget - setup.total - wc < 0 ? 'Over budget' : undefined],
    ['Monthly fixed', inr(fixed)],
    ['Daily fixed', inr(dailyFixed, 2), `${days} operating days`],
    ['Target CM', pct(target)],
    ['Break-even sales / day', target ? inr(dailyFixed / (target / 100)) : '—', 'at target CM'],
  ];

  return (
    <div className="space-y-4">
      {error && <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2 text-sm font-medium text-[#DC2626]">{error}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(([label, value, sub]) => (
          <div key={label} className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
            <p className="text-xs font-medium text-[#6E4F40]">{label}</p>
            <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{value}</p>
            {sub && <p className={`text-xs tabular-nums ${sub === 'Over budget' ? 'font-semibold text-[#DC2626]' : 'text-[#6E4F40]/80'}`}>{sub}</p>}
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-left text-xs text-[#6E4F40] uppercase">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold">Setting</th>
              <th className="px-3.5 py-2.5 font-semibold">Value</th>
              <th className="px-3.5 py-2.5 font-semibold">Visibility</th>
              <th className="w-12" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60">
            {settings.map((s) => (
              <tr key={s.key} className="transition-colors duration-150 hover:bg-[#FAF4EC]/40">
                <td className="px-3.5 py-2.5">
                  <p className="font-semibold text-[#331207]">{s.key}</p>
                  <p className="text-xs text-[#6E4F40]">{s.description}</p>
                </td>
                <td className="px-3.5 py-2.5">
                  <input
                    className="w-full min-w-40 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none"
                    value={drafts[s.key] ?? s.value}
                    onChange={(e) => setDrafts((p) => ({ ...p, [s.key]: e.target.value }))}
                  />
                </td>
                <td className="px-3.5 py-2.5 text-xs font-medium text-[#6E4F40]">{s.is_public ? 'Public' : 'Owner only'}</td>
                <td className="px-2">
                  {s.key in drafts && (
                    <button title="Save" onClick={() => save(s.key)} className="rounded-lg p-1.5 text-[#16A34A] transition-colors duration-150 hover:bg-[#DCFCE7]">
                      <Save className="size-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
