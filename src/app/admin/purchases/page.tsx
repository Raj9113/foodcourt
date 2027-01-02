'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CircleCheck, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { fmtDate, inr, istToday, monthStart, num, pct } from '@/lib/format';

type Material = {
  id: number;
  code: string;
  name: string;
  category: 'grocery' | 'lpg' | 'packaging';
  purchase_unit: string;
  purchase_qty: number;
  purchase_price: number;
  base_unit: 'g' | 'ml' | 'pc';
  cost_per_base_unit: number;
};

type PurchaseLog = {
  id: number;
  purchase_date: string;
  material_id: number;
  qty_base: number;
  amount: number;
  rate_per_base_unit: number;
  payment_method: 'CASH' | 'UPI';
  vendor: string | null;
  notes: string | null;
};

const CATS = ['grocery', 'lpg', 'packaging'] as const;
const HIKE_THRESHOLD_PCT = 5;
const inputCls =
  'w-full min-w-0 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none';

export default function PurchasesPage() {
  const supabase = createClient();
  const today = istToday();

  const [from, setFrom] = useState(() => monthStart(today));
  const [to, setTo] = useState(today);
  const [onlyHikes, setOnlyHikes] = useState(false);

  const [materials, setMaterials] = useState<Material[]>([]);
  const [logs, setLogs] = useState<PurchaseLog[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New purchase form state
  const [pDate, setPDate] = useState(today);
  const [matId, setMatId] = useState<number | ''>('');
  const [unitMode, setUnitMode] = useState<'packs' | 'base'>('packs');
  const [qtyInput, setQtyInput] = useState('1');
  const [amount, setAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'UPI'>('CASH');
  const [vendor, setVendor] = useState('');
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    const [rFrom, rTo] = from <= to ? [from, to] : [to, from];
    const [mRes, lRes] = await Promise.all([
      supabase
        .from('materials_master')
        .select('id,code,name,category,purchase_unit,purchase_qty,purchase_price,base_unit,cost_per_base_unit')
        .order('category')
        .order('name'),
      supabase
        .from('purchase_logs')
        .select('id,purchase_date,material_id,qty_base,amount,rate_per_base_unit,payment_method,vendor,notes')
        .gte('purchase_date', rFrom)
        .lte('purchase_date', rTo)
        .order('purchase_date', { ascending: false })
        .order('id', { ascending: false }),
    ]);
    const e = mRes.error ?? lRes.error;
    if (e) return setError(e.message);
    setMaterials((mRes.data ?? []) as Material[]);
    setLogs((lRes.data ?? []) as PurchaseLog[]);
  }, [supabase, from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  const matMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const selectedMat = matId === '' ? undefined : matMap.get(matId);

  const computedQtyBase = useMemo(() => {
    const q = num(qtyInput);
    if (!(q > 0) || !selectedMat) return 0;
    return unitMode === 'packs' ? q * num(selectedMat.purchase_qty) : q;
  }, [qtyInput, unitMode, selectedMat]);

  const draftPreview = useMemo(() => {
    if (!selectedMat || !(computedQtyBase > 0) || amount === '') return null;
    const amt = num(amount);
    if (amt < 0) return null;
    const rate = amt / computedQtyBase;
    const masterRate = num(selectedMat.cost_per_base_unit);
    const diffPct = masterRate > 0 ? ((rate - masterRate) / masterRate) * 100 : 0;
    const equivPackPrice = rate * num(selectedMat.purchase_qty);
    return {
      rate,
      masterRate,
      diffPct,
      equivPackPrice,
      isHike: masterRate > 0 && diffPct > HIKE_THRESHOLD_PCT,
    };
  }, [selectedMat, computedQtyBase, amount]);

  const enrichedLogs = useMemo(() => {
    return logs.map((l) => {
      const m = matMap.get(l.material_id);
      const masterRate = num(m?.cost_per_base_unit);
      const actualRate = num(l.rate_per_base_unit);
      const diffPct = masterRate > 0 ? ((actualRate - masterRate) / masterRate) * 100 : null;
      const isHike = diffPct !== null && diffPct > HIKE_THRESHOLD_PCT;
      const equivPackPrice = m ? actualRate * num(m.purchase_qty) : 0;
      return { log: l, mat: m, masterRate, actualRate, diffPct, isHike, equivPackPrice };
    });
  }, [logs, matMap]);

  const visibleLogs = onlyHikes ? enrichedLogs.filter((r) => r.isHike) : enrichedLogs;

  const summary = useMemo(() => {
    let total = 0;
    let cash = 0;
    let upi = 0;
    let hikes = 0;
    for (const r of enrichedLogs) {
      const a = num(r.log.amount);
      total += a;
      if (r.log.payment_method === 'CASH') cash += a;
      else upi += a;
      if (r.isHike) hikes++;
    }
    return { total, cash, upi, hikes };
  }, [enrichedLogs]);

  const onSelectMaterial = (val: string) => {
    if (!val) {
      setMatId('');
      return;
    }
    const id = Number(val);
    setMatId(id);
    const m = matMap.get(id);
    if (m && unitMode === 'packs' && num(qtyInput) > 0 && amount === '') {
      setAmount(String(Math.round(num(qtyInput) * num(m.purchase_price) * 100) / 100));
    }
  };

  const addLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (matId === '' || !selectedMat) return setError('Select a material');
    if (!(computedQtyBase > 0)) return setError('Quantity must be greater than 0');
    const amt = Number(amount);
    if (amount === '' || Number.isNaN(amt) || amt < 0) return setError('Enter a valid ₹ amount');

    setBusy(true);
    const { error: insErr } = await supabase.from('purchase_logs').insert({
      purchase_date: pDate,
      material_id: matId,
      qty_base: Math.round(computedQtyBase * 1000) / 1000,
      amount: Math.round(amt * 100) / 100,
      payment_method: payMethod,
      vendor: vendor.trim() || null,
      notes: notes.trim() || null,
    });
    setBusy(false);
    if (insErr) return setError(insErr.message);

    setAmount('');
    setNotes('');
    await load();
  };

  const deleteLog = async (id: number) => {
    if (!confirm('Delete this purchase entry?')) return;
    setBusy(true);
    setError(null);
    const { error: delErr } = await supabase.from('purchase_logs').delete().eq('id', id);
    setBusy(false);
    if (delErr) return setError(delErr.message);
    await load();
  };

  const syncMasterRate = async (mat: Material, newPackPrice: number) => {
    const rounded = Math.round(newPackPrice * 100) / 100;
    if (!confirm(`Update master price of "${mat.name}" (${mat.purchase_unit}) from ${inr(mat.purchase_price, 2)} to ${inr(rounded, 2)}?`))
      return;
    setBusy(true);
    setError(null);
    const { error: updErr } = await supabase.from('materials_master').update({ purchase_price: rounded }).eq('id', mat.id);
    setBusy(false);
    if (updErr) return setError(updErr.message);
    await load();
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Daily Bazaar Purchases</h1>
          <p className="text-sm text-[#6E4F40]">
            Track raw food, LPG and packaging spend · auto-flags &gt;{HIKE_THRESHOLD_PCT}% rate hikes vs master.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 text-sm">
          <label>
            <span className="mb-0.5 block text-xs font-medium text-[#6E4F40]">From</span>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] focus:border-[#E84A0C] focus:outline-none"
            />
          </label>
          <label>
            <span className="mb-0.5 block text-xs font-medium text-[#6E4F40]">To</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] focus:border-[#E84A0C] focus:outline-none"
            />
          </label>
        </div>
      </header>

      {error && <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2 text-sm font-medium text-[#DC2626]">{error}</p>}

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Period bazaar spend</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{inr(summary.total)}</p>
          <p className="text-xs text-[#6E4F40]/80 tabular-nums">{logs.length} entries</p>
        </div>
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Cash spend (drawer)</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{inr(summary.cash)}</p>
          <p className="text-xs text-[#6E4F40]/80">Flows to Cash Closing</p>
        </div>
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">UPI spend</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{inr(summary.upi)}</p>
        </div>
        <button
          type="button"
          onClick={() => setOnlyHikes((v) => !v)}
          className={`rounded-xl border p-3.5 text-left shadow-sm transition-colors duration-150 ${
            onlyHikes
              ? 'border-[#DC2626]/40 bg-[#FEE2E2]'
              : summary.hikes > 0
                ? 'border-[#D97706]/40 bg-[#FEF3C7]/60 hover:bg-[#FEF3C7]'
                : 'border-[#EADFD2] bg-[#FFFFFF]'
          }`}
        >
          <p className="text-xs font-medium text-[#6E4F40]">Rate-hike alerts (&gt;5%)</p>
          <p className={`mt-0.5 font-display text-lg font-extrabold tabular-nums ${summary.hikes > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {summary.hikes} {summary.hikes === 1 ? 'entry' : 'entries'}
          </p>
          <p className="text-xs text-[#6E4F40]">{onlyHikes ? 'Showing hikes only (tap to show all)' : 'Tap to filter hikes'}</p>
        </button>
      </section>

      {/* Log new purchase */}
      <form onSubmit={addLog} className="space-y-3.5 rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        <h2 className="font-display text-base font-bold text-[#331207]">Log Bazaar Purchase</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Date</span>
            <input type="date" required value={pDate} onChange={(e) => setPDate(e.target.value)} className={inputCls} />
          </label>

          <label className="col-span-2 block">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Material</span>
            <select required value={matId} onChange={(e) => onSelectMaterial(e.target.value)} className={inputCls}>
              <option value="">Select material…</option>
              {CATS.map((c) => (
                <optgroup key={c} label={c.toUpperCase()}>
                  {materials
                    .filter((m) => m.category === c)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.purchase_unit} · {inr(m.purchase_price)})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="block">
            <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#6E4F40]">
              <span>Qty</span>
              <button
                type="button"
                onClick={() => setUnitMode((u) => (u === 'packs' ? 'base' : 'packs'))}
                className="font-bold text-[#E84A0C] hover:underline"
              >
                {unitMode === 'packs'
                  ? selectedMat
                    ? `in ${selectedMat.purchase_unit}`
                    : 'in packs'
                  : `in ${selectedMat?.base_unit ?? 'base'}`}
              </button>
            </div>
            <input
              type="number"
              inputMode="decimal"
              min="0.001"
              step="any"
              required
              value={qtyInput}
              onChange={(e) => setQtyInput(e.target.value)}
              className={inputCls}
            />
            {selectedMat && computedQtyBase > 0 && (
              <span className="mt-0.5 block text-[11px] text-[#6E4F40] tabular-nums">
                = {computedQtyBase.toLocaleString('en-IN')} {selectedMat.base_unit}
              </span>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Total Paid ₹</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputCls}
            />
          </label>

          <div className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Payment</span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['CASH', 'UPI'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`rounded-xl border py-1.5 text-xs font-bold transition-colors duration-150 ${
                    payMethod === m
                      ? 'border-[#E84A0C] bg-[#E84A0C] text-white'
                      : 'border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40] hover:text-[#331207]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="min-w-40 flex-1">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Vendor (optional)</span>
            <input type="text" placeholder="e.g. Sabzi Mandi / HP Gas" value={vendor} onChange={(e) => setVendor(e.target.value)} className={inputCls} />
          </label>
          <label className="min-w-48 flex-[2]">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Notes (optional)</span>
            <input type="text" placeholder="Bill ref / quality note" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#E84A0C] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
          >
            <Plus className="size-4" /> {busy ? 'Saving…' : 'Add Spend'}
          </button>
        </div>

        {selectedMat && draftPreview && (
          <div
            className={`flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs tabular-nums ${
              draftPreview.isHike
                ? 'border-[#DC2626]/25 bg-[#FEE2E2] text-[#331207]'
                : 'border-[#EADFD2] bg-[#FAF4EC] text-[#331207]'
            }`}
          >
            {draftPreview.isHike ? (
              <TriangleAlert className="size-4 shrink-0 text-[#DC2626]" />
            ) : (
              <CircleCheck className="size-4 shrink-0 text-[#16A34A]" />
            )}
            <span>
              Implied rate: <b>{inr(draftPreview.equivPackPrice, 2)}</b> per {selectedMat.purchase_unit} (
              {inr(draftPreview.rate, 4)}/{selectedMat.base_unit}) vs Master{' '}
              <b>{inr(selectedMat.purchase_price, 2)}</b> ({inr(draftPreview.masterRate, 4)}/{selectedMat.base_unit}) ·{' '}
              <b className={draftPreview.isHike ? 'text-[#DC2626]' : draftPreview.diffPct <= 0 ? 'text-[#16A34A]' : ''}>
                {draftPreview.diffPct >= 0 ? '+' : ''}
                {pct(draftPreview.diffPct)}
                {draftPreview.isHike ? ' — RATE HIKE >5%' : ''}
              </b>
            </span>
          </div>
        )}
      </form>

      {/* Logs table */}
      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm tabular-nums">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-right text-xs text-[#6E4F40] uppercase">
            <tr>
              <th className="px-3.5 py-2.5 text-left font-semibold">Date</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">Material</th>
              <th className="px-2 py-2.5 font-semibold">Qty</th>
              <th className="px-2 py-2.5 font-semibold">Paid</th>
              <th className="px-2 py-2.5 text-center font-semibold">Mode</th>
              <th className="px-2 py-2.5 font-semibold">Pack Equiv.</th>
              <th className="px-2 py-2.5 font-semibold">vs Master</th>
              <th className="px-3.5 py-2.5 text-left font-semibold">Vendor / Notes</th>
              <th className="px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60 text-right">
            {visibleLogs.length === 0 && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-[#6E4F40]">
                  {onlyHikes ? 'No >5% rate hikes in this period.' : 'No bazaar purchases logged in this period.'}
                </td>
              </tr>
            )}
            {visibleLogs.map(({ log, mat, diffPct, isHike, equivPackPrice }) => (
              <tr key={log.id} className={isHike ? 'bg-[#FEE2E2]/45' : 'transition-colors duration-150 hover:bg-[#FAF4EC]/50'}>
                <td className="px-3.5 py-2.5 text-left whitespace-nowrap">{fmtDate(log.purchase_date, { day: '2-digit', month: 'short', year: '2-digit' })}</td>
                <td className="px-3.5 py-2.5 text-left">
                  <p className="font-semibold text-[#331207]">{mat?.name ?? `#${log.material_id}`}</p>
                  {mat && (
                    <p className="text-xs text-[#6E4F40]">
                      Master: {inr(mat.purchase_price)} / {mat.purchase_unit}
                    </p>
                  )}
                </td>
                <td className="px-2 py-2.5 whitespace-nowrap">
                  {num(log.qty_base).toLocaleString('en-IN')} {mat?.base_unit}
                  {mat && (
                    <span className="block text-xs text-[#6E4F40]">
                      {(num(log.qty_base) / num(mat.purchase_qty)).toFixed(2).replace(/\.00$/, '')} × {mat.purchase_unit}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2.5 font-bold whitespace-nowrap text-[#331207]">{inr(log.amount, 2)}</td>
                <td className="px-2 py-2.5 text-center">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      log.payment_method === 'CASH' ? 'bg-[#FEF3C7] text-[#D97706]' : 'bg-[#FAF4EC] text-[#331207] ring-1 ring-[#EADFD2]'
                    }`}
                  >
                    {log.payment_method}
                  </span>
                </td>
                <td className="px-2 py-2.5 whitespace-nowrap">{mat ? inr(equivPackPrice, 2) : inr(log.rate_per_base_unit, 4)}</td>
                <td className="px-2 py-2.5 whitespace-nowrap">
                  {diffPct === null ? (
                    '—'
                  ) : isHike ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-xs font-bold text-[#DC2626]">
                      <TriangleAlert className="size-3" /> +{pct(diffPct)}
                    </span>
                  ) : (
                    <span className={`text-xs font-semibold ${diffPct <= 0 ? 'text-[#16A34A]' : 'text-[#6E4F40]'}`}>
                      {diffPct > 0 ? '+' : ''}
                      {pct(diffPct)}
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-left text-xs text-[#6E4F40]">
                  {log.vendor && <span className="font-semibold text-[#331207]">{log.vendor}</span>}
                  {log.vendor && log.notes ? ' · ' : ''}
                  {log.notes}
                </td>
                <td className="px-2 py-2.5 whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    {isHike && mat && (
                      <button
                        type="button"
                        disabled={busy}
                        title="Update master price to this rate"
                        onClick={() => void syncMasterRate(mat, equivPackPrice)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-[#DC2626]/30 bg-[#FFFFFF] px-2 py-1 text-[11px] font-bold text-[#DC2626] transition-colors duration-150 hover:bg-[#FEE2E2]"
                      >
                        Sync <ArrowUpRight className="size-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      title="Delete"
                      onClick={() => void deleteLog(log.id)}
                      className="rounded-lg p-1.5 text-[#6E4F40]/60 transition-colors duration-150 hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
