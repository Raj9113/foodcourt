'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calculator, CircleCheck, RefreshCw, Save, TriangleAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { fmtDate, inr, istToday, num } from '@/lib/format';

type ClosingRow = {
  business_date: string;
  opening_cash: number;
  cash_sales: number;
  cash_spend: number;
  bank_deposit: number;
  counted_cash: number;
  expected_cash: number;
  variance: number;
  notes: string | null;
  closed_at: string;
};

const DENOMS = [500, 200, 100, 50, 20, 10] as const;
const inputCls =
  'w-full min-w-0 rounded-xl border border-[#EADFD2] bg-[#FAF4EC]/60 px-3 py-2 text-base font-bold text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:bg-[#FFFFFF] focus:outline-none';

export default function CashClosingPage() {
  const supabase = createClient();
  const [date, setDate] = useState(istToday);

  const [opening, setOpening] = useState('0');
  const [cashSales, setCashSales] = useState('0');
  const [cashSpend, setCashSpend] = useState('0');
  const [bankDeposit, setBankDeposit] = useState('0');
  const [counted, setCounted] = useState('0');
  const [notes, setNotes] = useState('');

  const [liveSales, setLiveSales] = useState(0);
  const [liveSpend, setLiveSpend] = useState(0);
  const [prevCounted, setPrevCounted] = useState<number | null>(null);
  const [existing, setExisting] = useState<ClosingRow | null>(null);
  const [history, setHistory] = useState<ClosingRow[]>([]);

  const [showCounter, setShowCounter] = useState(false);
  const [notesCount, setNotesCount] = useState<Record<number, string>>({});
  const [coins, setCoins] = useState('');

  const [busy, setBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setSavedMsg(null);
    const [curRes, prevRes, pnlRes, spendRes, histRes] = await Promise.all([
      supabase.from('daily_cash_closing').select('*').eq('business_date', date).maybeSingle(),
      supabase
        .from('daily_cash_closing')
        .select('business_date,counted_cash')
        .lt('business_date', date)
        .order('business_date', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase.from('v_daily_pnl').select('cash_revenue').eq('business_date', date).maybeSingle(),
      supabase.from('purchase_logs').select('amount').eq('purchase_date', date).eq('payment_method', 'CASH'),
      supabase.from('daily_cash_closing').select('*').order('business_date', { ascending: false }).limit(30),
    ]);

    const e = curRes.error ?? prevRes.error ?? pnlRes.error ?? spendRes.error ?? histRes.error;
    if (e) return setError(e.message);

    const posCash = Math.round(num(pnlRes.data?.cash_revenue) * 100) / 100;
    const bazaarCash = Math.round((spendRes.data ?? []).reduce((s, r) => s + num(r.amount), 0) * 100) / 100;
    const prior = prevRes.data ? num(prevRes.data.counted_cash) : null;

    setLiveSales(posCash);
    setLiveSpend(bazaarCash);
    setPrevCounted(prior);
    setHistory((histRes.data ?? []) as ClosingRow[]);

    const row = (curRes.data ?? null) as ClosingRow | null;
    setExisting(row);
    if (row) {
      setOpening(String(row.opening_cash));
      setCashSales(String(row.cash_sales));
      setCashSpend(String(row.cash_spend));
      setBankDeposit(String(row.bank_deposit));
      setCounted(String(row.counted_cash));
      setNotes(row.notes ?? '');
    } else {
      setOpening(String(prior ?? 0));
      setCashSales(String(posCash));
      setCashSpend(String(bazaarCash));
      setBankDeposit('0');
      setCounted('0');
      setNotes('');
    }
  }, [supabase, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const expected = useMemo(
    () => Math.round((num(opening) + num(cashSales) - num(cashSpend) - num(bankDeposit)) * 100) / 100,
    [opening, cashSales, cashSpend, bankDeposit],
  );
  const variance = useMemo(() => Math.round((num(counted) - expected) * 100) / 100, [counted, expected]);

  const denomTotal = useMemo(
    () => DENOMS.reduce((s, d) => s + d * Math.max(0, Math.trunc(num(notesCount[d]))), 0) + Math.max(0, num(coins)),
    [notesCount, coins],
  );

  const saveClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setBusy(true);
    const { error: upErr } = await supabase.from('daily_cash_closing').upsert(
      {
        business_date: date,
        opening_cash: Math.round(num(opening) * 100) / 100,
        cash_sales: Math.round(num(cashSales) * 100) / 100,
        cash_spend: Math.round(num(cashSpend) * 100) / 100,
        bank_deposit: Math.round(num(bankDeposit) * 100) / 100,
        counted_cash: Math.round(num(counted) * 100) / 100,
        notes: notes.trim() || null,
        closed_at: new Date().toISOString(),
      },
      { onConflict: 'business_date' },
    );
    setBusy(false);
    if (upErr) return setError(upErr.message);
    await load();
    setSavedMsg(`Cash drawer closed for ${fmtDate(date, { day: '2-digit', month: 'short', year: 'numeric' })}`);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Daily Cash Drawer Closing</h1>
          <p className="text-sm text-[#6E4F40]">Opening + Cash Sales − Cash Bazaar Spend − Bank Deposit vs Counted Cash.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3 py-1.5 text-sm font-semibold text-[#331207] focus:border-[#E84A0C] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3 py-1.5 text-sm font-semibold text-[#331207] transition-colors duration-150 hover:bg-[#FAF4EC]"
            title="Refresh live POS & purchase totals"
          >
            <RefreshCw className="size-4" /> Refresh
          </button>
        </div>
      </header>

      {error && <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2 text-sm font-medium text-[#DC2626]">{error}</p>}
      {savedMsg && <p className="rounded-xl border border-[#16A34A]/25 bg-[#DCFCE7] px-3.5 py-2 text-sm font-semibold text-[#16A34A]">{savedMsg}</p>}

      <form onSubmit={saveClosing} className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4 rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#331207]">
              Drawer Reconciliation · {fmtDate(date, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
            </h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                existing ? 'bg-[#DCFCE7] text-[#16A34A]' : 'bg-[#FEF3C7] text-[#D97706]'
              }`}
            >
              {existing ? 'Closed' : 'Open / Draft'}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#6E4F40] tabular-nums">
                <span>+ Opening Cash ₹</span>
                {prevCounted !== null && num(opening) !== prevCounted && (
                  <button type="button" onClick={() => setOpening(String(prevCounted))} className="font-bold text-[#E84A0C] hover:underline">
                    Prev close: {inr(prevCounted)}
                  </button>
                )}
              </div>
              <input type="number" inputMode="decimal" step="any" value={opening} onChange={(e) => setOpening(e.target.value)} className={inputCls} />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#6E4F40] tabular-nums">
                <span>+ Cash Sales (POS/QR) ₹</span>
                {num(cashSales) !== liveSales && (
                  <button type="button" onClick={() => setCashSales(String(liveSales))} className="font-bold text-[#E84A0C] hover:underline">
                    Use live: {inr(liveSales)}
                  </button>
                )}
              </div>
              <input type="number" inputMode="decimal" step="any" value={cashSales} onChange={(e) => setCashSales(e.target.value)} className={inputCls} />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#6E4F40] tabular-nums">
                <span>− Cash Bazaar Spend ₹</span>
                {num(cashSpend) !== liveSpend && (
                  <button type="button" onClick={() => setCashSpend(String(liveSpend))} className="font-bold text-[#E84A0C] hover:underline">
                    Use live: {inr(liveSpend)}
                  </button>
                )}
              </div>
              <input type="number" inputMode="decimal" step="any" value={cashSpend} onChange={(e) => setCashSpend(e.target.value)} className={inputCls} />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-medium text-[#6E4F40]">
                <span>− Bank Deposit / Owner Handover ₹</span>
              </div>
              <input type="number" inputMode="decimal" step="any" value={bankDeposit} onChange={(e) => setBankDeposit(e.target.value)} className={inputCls} />
            </div>
          </div>

          <div className="border-t border-[#EADFD2] pt-3.5">
            <div className="mb-1 flex items-center justify-between text-xs text-[#6E4F40]">
              <span className="font-bold text-[#331207]">Physical Counted Cash in Drawer ₹</span>
              <button
                type="button"
                onClick={() => setShowCounter((v) => !v)}
                className="inline-flex items-center gap-1 font-bold text-[#E84A0C] hover:underline"
              >
                <Calculator className="size-3.5" /> {showCounter ? 'Hide note counter' : 'Count notes'}
              </button>
            </div>
            <input type="number" inputMode="decimal" step="any" value={counted} onChange={(e) => setCounted(e.target.value)} className={inputCls} />
          </div>

          {showCounter && (
            <div className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] p-3.5">
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-7">
                {DENOMS.map((d) => (
                  <label key={d} className="block text-xs tabular-nums">
                    <span className="font-bold text-[#331207]">₹{d} ×</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      placeholder="0"
                      value={notesCount[d] ?? ''}
                      onChange={(e) => setNotesCount((p) => ({ ...p, [d]: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#EADFD2] bg-[#FFFFFF] px-2 py-1 text-sm text-[#331207] tabular-nums focus:border-[#E84A0C] focus:outline-none"
                    />
                  </label>
                ))}
                <label className="block text-xs tabular-nums">
                  <span className="font-bold text-[#331207]">Coins ₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    placeholder="0"
                    value={coins}
                    onChange={(e) => setCoins(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#EADFD2] bg-[#FFFFFF] px-2 py-1 text-sm text-[#331207] tabular-nums focus:border-[#E84A0C] focus:outline-none"
                  />
                </label>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#6E4F40]">
                  Note total: <b className="text-[#331207]">{inr(denomTotal)}</b>
                </span>
                <button
                  type="button"
                  onClick={() => setCounted(String(denomTotal))}
                  className="rounded-xl bg-[#E84A0C] px-3 py-1.5 font-bold text-white transition-colors duration-150 hover:bg-[#CC3D06]"
                >
                  Apply {inr(denomTotal)} to Counted
                </button>
              </div>
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[#6E4F40]">Closing Notes (variance reason / deposit slip ref)</span>
            <input
              type="text"
              placeholder="Optional note"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3 py-2 text-sm text-[#331207] transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none"
            />
          </label>
        </div>

        {/* Summary & Save card */}
        <aside className="flex flex-col justify-between rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
          <div className="space-y-3">
            <p className="text-xs font-bold tracking-wide text-[#6E4F40] uppercase">Cash Summary</p>
            <dl className="space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#6E4F40]">Opening cash</dt>
                <dd className="font-medium text-[#331207]">{inr(opening, 2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6E4F40]">+ Cash sales</dt>
                <dd className="font-semibold text-[#16A34A]">+{inr(cashSales, 2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6E4F40]">− Cash bazaar spend</dt>
                <dd className="font-semibold text-[#DC2626]">−{inr(cashSpend, 2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6E4F40]">− Bank deposit</dt>
                <dd className="font-medium text-[#331207]">−{inr(bankDeposit, 2)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#EADFD2] pt-2 text-base font-bold text-[#331207]">
                <dt>Expected in drawer</dt>
                <dd>{inr(expected, 2)}</dd>
              </div>
              <div className="flex justify-between text-base font-bold text-[#331207]">
                <dt>Counted cash</dt>
                <dd>{inr(counted, 2)}</dd>
              </div>
            </dl>

            <div
              className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                variance === 0
                  ? 'border-[#16A34A]/25 bg-[#DCFCE7] text-[#16A34A]'
                  : variance < 0
                    ? 'border-[#DC2626]/25 bg-[#FEE2E2] text-[#DC2626]'
                    : 'border-[#D97706]/30 bg-[#FEF3C7] text-[#D97706]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {variance === 0 ? <CircleCheck className="size-5 shrink-0" /> : <TriangleAlert className="size-5 shrink-0" />}
                <div>
                  <p className="text-xs font-bold uppercase">
                    {variance === 0 ? 'Exact Match' : variance < 0 ? 'Cash Shortage' : 'Cash Excess'}
                  </p>
                  <p className="font-display text-xl font-extrabold tabular-nums">
                    {variance > 0 ? '+' : ''}
                    {inr(variance, 2)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E84A0C] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
          >
            <Save className="size-4" /> {busy ? 'Saving…' : existing ? 'Update Cash Closing' : 'Save Cash Closing'}
          </button>
        </aside>
      </form>

      {/* History */}
      <section className="rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-4 shadow-sm sm:p-5">
        <h2 className="mb-3 font-display text-base font-bold text-[#331207]">Recent Closings</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap tabular-nums">
            <thead className="border-b border-[#EADFD2] text-right text-xs text-[#6E4F40] uppercase">
              <tr>
                <th className="py-2 text-left font-semibold">Date</th>
                <th className="px-2 py-2 font-semibold">Opening</th>
                <th className="px-2 py-2 font-semibold">Cash Sales</th>
                <th className="px-2 py-2 font-semibold">Cash Spend</th>
                <th className="px-2 py-2 font-semibold">Deposit</th>
                <th className="px-2 py-2 font-semibold">Expected</th>
                <th className="px-2 py-2 font-semibold">Counted</th>
                <th className="px-2 py-2 font-semibold">Variance</th>
                <th className="px-3 py-2 text-left font-semibold">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EADFD2]/60 text-right">
              {history.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-[#6E4F40]">
                    No cash closings recorded yet.
                  </td>
                </tr>
              )}
              {history.map((h) => {
                const v = num(h.variance);
                return (
                  <tr
                    key={h.business_date}
                    onClick={() => setDate(h.business_date)}
                    className={`cursor-pointer transition-colors duration-150 hover:bg-[#FAF4EC]/70 ${
                      h.business_date === date ? 'bg-[#FAF4EC]' : ''
                    }`}
                  >
                    <td className="py-2.5 text-left font-semibold text-[#331207]">
                      {fmtDate(h.business_date, { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-2">{inr(h.opening_cash)}</td>
                    <td className="px-2 font-medium text-[#16A34A]">{inr(h.cash_sales)}</td>
                    <td className="px-2 font-medium text-[#DC2626]">{inr(h.cash_spend)}</td>
                    <td className="px-2">{inr(h.bank_deposit)}</td>
                    <td className="px-2 font-medium text-[#331207]">{inr(h.expected_cash)}</td>
                    <td className="px-2 font-bold text-[#331207]">{inr(h.counted_cash)}</td>
                    <td className={`px-2 font-bold ${v === 0 ? 'text-[#16A34A]' : v < 0 ? 'text-[#DC2626]' : 'text-[#D97706]'}`}>
                      {v > 0 ? '+' : ''}
                      {inr(v)}
                    </td>
                    <td className="px-3 text-left text-xs text-[#6E4F40]">{h.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
