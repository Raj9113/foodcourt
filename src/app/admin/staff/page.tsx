'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCheck, Plus, RotateCcw, Save, Sparkles, Trash2, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { STATION_LABELS, fmtMonth, inr, istToday, num } from '@/lib/format';

type Staff = {
  id: number;
  name: string;
  role_title: string;
  station: string | null;
  monthly_salary: number;
  phone: string | null;
  join_date: string;
  is_active: boolean;
};

type AttStatus = 'P' | 'H' | 'L' | 'A';

type Attendance = {
  id: number;
  staff_id: number;
  att_date: string;
  status: AttStatus;
  advance_amount: number;
  notes: string | null;
};

type Tab = 'Daily Attendance' | 'Monthly Payroll' | 'Staff Roster';
const TABS: readonly Tab[] = ['Daily Attendance', 'Monthly Payroll', 'Staff Roster'];

const STATUS_META: Record<AttStatus, { label: string; weight: number; activeCls: string }> = {
  P: { label: 'Present', weight: 1, activeCls: 'bg-[#16A34A] text-white border-[#16A34A]' },
  H: { label: 'Half Day', weight: 0.5, activeCls: 'bg-[#D97706] text-white border-[#D97706]' },
  L: { label: 'Paid Leave', weight: 1, activeCls: 'bg-[#331207] text-white border-[#331207]' },
  A: { label: 'Absent', weight: 0, activeCls: 'bg-[#DC2626] text-white border-[#DC2626]' },
};

const SPEC_STAFF_DEFAULTS = [
  { name: 'Head Halwai', role_title: 'Head Halwai', station: 'halwai_fry', monthly_salary: 20000 },
  { name: 'Fry & Wok Assistant', role_title: 'Fry & Wok Assistant', station: 'wok_counter', monthly_salary: 15000 },
  { name: 'Chaat & Bhunja Master', role_title: 'Chaat & Bhunja Master', station: 'chaat_bhunja', monthly_salary: 15000 },
  { name: 'Chai Master', role_title: 'Chai Master', station: 'express_chai', monthly_salary: 13000 },
  { name: 'Evening Rush Helper', role_title: 'Evening Rush Helper', station: null, monthly_salary: 7000 },
];

const inputCls =
  'w-full min-w-0 rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-sm text-[#331207] tabular-nums transition-colors duration-150 focus:border-[#E84A0C] focus:outline-none';

function monthBounds(ym: string): [string, string] {
  const [y, m] = ym.split('-').map(Number);
  const start = `${ym}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return [start, next];
}

export default function StaffPage() {
  const supabase = createClient();
  const today = istToday();

  const [tab, setTab] = useState<Tab>('Daily Attendance');
  const [attDate, setAttDate] = useState(today);
  const [month, setMonth] = useState(() => today.slice(0, 7));

  const [staff, setStaff] = useState<Staff[]>([]);
  const [monthAtt, setMonthAtt] = useState<Attendance[]>([]);
  const [opDays, setOpDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync month selector when attDate moves to a different YYYY-MM so Daily Attendance always has data loaded
  const activeMonth = tab === 'Daily Attendance' ? attDate.slice(0, 7) : month;

  const load = useCallback(async () => {
    const [mStart, mNext] = monthBounds(activeMonth);
    const [sRes, aRes, setRes] = await Promise.all([
      supabase.from('staff_members').select('*').order('is_active', { ascending: false }).order('id'),
      supabase.from('staff_attendance').select('*').gte('att_date', mStart).lt('att_date', mNext),
      supabase.from('app_settings').select('value').eq('key', 'operating_days_per_month').maybeSingle(),
    ]);
    const e = sRes.error ?? aRes.error ?? setRes.error;
    if (e) return setError(e.message);
    setStaff((sRes.data ?? []) as Staff[]);
    setMonthAtt((aRes.data ?? []) as Attendance[]);
    if (setRes.data?.value) setOpDays(num(setRes.data.value) || 30);
  }, [supabase, activeMonth]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeStaff = useMemo(() => staff.filter((s) => s.is_active), [staff]);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Staff Attendance &amp; Payroll</h1>
          <p className="text-sm text-[#6E4F40] tabular-nums">
            Daily roll call (P/H/L/A), salary advances and monthly Net Payable ({opDays}-day cycle).
          </p>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-[#EADFD2] bg-[#FAF4EC] p-1">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                if (t === 'Monthly Payroll') setMonth(attDate.slice(0, 7));
                setTab(t);
              }}
              className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors duration-150 ${
                tab === t ? 'bg-[#E84A0C] text-white shadow-sm' : 'text-[#6E4F40] hover:text-[#331207]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      {error && <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2 text-sm font-medium text-[#DC2626]">{error}</p>}

      {staff.length === 0 && tab !== 'Staff Roster' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D97706]/30 bg-[#FEF3C7] p-4 text-sm text-[#331207]">
          <span>No staff members added yet. Load the 5 kiosk roles from the project spec or add your team in Staff Roster.</span>
          <div className="flex gap-2">
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                const { error: e } = await supabase.from('staff_members').insert(SPEC_STAFF_DEFAULTS);
                setBusy(false);
                if (e) setError(e.message);
                else await load();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#E84A0C] px-3.5 py-1.5 font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06]"
            >
              <Sparkles className="size-4" /> Load 5 Spec Roles
            </button>
            <button
              onClick={() => setTab('Staff Roster')}
              className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-3.5 py-1.5 font-semibold text-[#331207] transition-colors duration-150 hover:bg-[#FFFDF9]"
            >
              Open Roster
            </button>
          </div>
        </div>
      )}

      {tab === 'Daily Attendance' && (
        <DailyAttendancePanel
          attDate={attDate}
          onDate={setAttDate}
          staff={activeStaff}
          records={monthAtt.filter((a) => a.att_date === attDate)}
          opDays={opDays}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onSaved={load}
        />
      )}

      {tab === 'Monthly Payroll' && (
        <MonthlyPayrollPanel
          month={month}
          onMonth={setMonth}
          staff={staff}
          records={monthAtt}
          opDays={opDays}
        />
      )}

      {tab === 'Staff Roster' && (
        <RosterPanel
          staff={staff}
          today={today}
          busy={busy}
          setBusy={setBusy}
          setError={setError}
          onSaved={load}
        />
      )}
    </div>
  );
}

function DailyAttendancePanel(props: {
  attDate: string;
  onDate: (d: string) => void;
  staff: Staff[];
  records: Attendance[];
  opDays: number;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onSaved: () => Promise<void>;
}) {
  const supabase = createClient();
  const byStaff = useMemo(() => new Map(props.records.map((r) => [r.staff_id, r])), [props.records]);
  const [drafts, setDrafts] = useState<Record<number, { advance: string; notes: string }>>({});

  useEffect(() => {
    setDrafts({});
  }, [props.attDate, props.records]);

  const upsertEntry = async (staffId: number, status: AttStatus, advanceOverride?: string, notesOverride?: string) => {
    const existing = byStaff.get(staffId);
    const d = drafts[staffId];
    const advStr = advanceOverride ?? d?.advance ?? String(existing?.advance_amount ?? 0);
    const adv = num(advStr);
    if (adv < 0) return props.setError('Advance cannot be negative');
    const noteVal = (notesOverride ?? d?.notes ?? existing?.notes ?? '').trim() || null;

    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase.from('staff_attendance').upsert(
      {
        staff_id: staffId,
        att_date: props.attDate,
        status,
        advance_amount: Math.round(adv * 100) / 100,
        notes: noteVal,
      },
      { onConflict: 'staff_id,att_date' },
    );
    props.setBusy(false);
    if (error) return props.setError(error.message);
    await props.onSaved();
  };

  const clearEntry = async (staffObj: Staff) => {
    const existing = byStaff.get(staffObj.id);
    if (!existing) return;
    if (
      (num(existing.advance_amount) > 0 || (existing.notes ?? '').trim()) &&
      !confirm(`Clear attendance and advance/note (${inr(existing.advance_amount)}) for "${staffObj.name}" on ${props.attDate}?`)
    ) {
      return;
    }

    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase
      .from('staff_attendance')
      .delete()
      .eq('staff_id', staffObj.id)
      .eq('att_date', props.attDate);
    props.setBusy(false);
    if (error) return props.setError(error.message);
    setDrafts(({ [staffObj.id]: _, ...rest }) => rest);
    await props.onSaved();
  };

  const markUnmarkedPresent = async () => {
    const unmarked = props.staff.filter((s) => !byStaff.has(s.id));
    if (!unmarked.length) return;
    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase.from('staff_attendance').upsert(
      unmarked.map((s) => ({
        staff_id: s.id,
        att_date: props.attDate,
        status: 'P' as const,
        advance_amount: 0,
      })),
      { onConflict: 'staff_id,att_date' },
    );
    props.setBusy(false);
    if (error) return props.setError(error.message);
    await props.onSaved();
  };

  const dayAdvances = props.records.reduce((s, r) => s + num(r.advance_amount), 0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold text-[#331207]">
            <span className="text-[#6E4F40]">Attendance Date</span>
            <input
              type="date"
              value={props.attDate}
              onChange={(e) => props.onDate(e.target.value)}
              className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-1 text-[#331207] focus:border-[#E84A0C] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </label>
          <span className="text-xs text-[#6E4F40] tabular-nums">
            Marked {props.records.length}/{props.staff.length} · Advances today <b className="text-[#331207]">{inr(dayAdvances)}</b>
          </span>
        </div>
        {props.staff.some((s) => !byStaff.has(s.id)) && (
          <button
            disabled={props.busy}
            onClick={() => void markUnmarkedPresent()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm transition-colors duration-150 hover:opacity-90 disabled:opacity-50"
          >
            <CheckCheck className="size-4" /> Mark Unmarked Present (P)
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm tabular-nums">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-left text-xs text-[#6E4F40] uppercase">
            <tr>
              <th className="px-3.5 py-2.5 font-semibold">Staff</th>
              <th className="px-2 py-2.5 text-right font-semibold">Daily Rate</th>
              <th className="px-3.5 py-2.5 font-semibold">Status (tap again to clear)</th>
              <th className="w-32 px-2 py-2.5 font-semibold">Advance ₹</th>
              <th className="px-2 py-2.5 font-semibold">Notes</th>
              <th className="w-16 px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60">
            {props.staff.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-[#6E4F40]">
                  No active staff members.
                </td>
              </tr>
            )}
            {props.staff.map((s) => {
              const rec = byStaff.get(s.id);
              const d = drafts[s.id];
              const advVal = d?.advance ?? String(rec?.advance_amount ?? 0);
              const noteVal = d?.notes ?? rec?.notes ?? '';
              const dirty =
                d !== undefined &&
                (num(d.advance) !== num(rec?.advance_amount ?? 0) || d.notes.trim() !== (rec?.notes ?? '').trim());

              return (
                <tr key={s.id} className="transition-colors duration-150 hover:bg-[#FAF4EC]/40">
                  <td className="px-3.5 py-2.5">
                    <p className="font-semibold text-[#331207]">{s.name}</p>
                    <p className="text-xs text-[#6E4F40]">
                      {s.role_title}
                      {s.station ? ` · ${STATION_LABELS[s.station] ?? s.station}` : ''} · {inr(s.monthly_salary)}/mo
                    </p>
                  </td>
                  <td className="px-2 py-2.5 text-right text-[#6E4F40] tabular-nums">
                    {inr(num(s.monthly_salary) / props.opDays, 0)}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="inline-flex items-center gap-1.5">
                      {(['P', 'H', 'L', 'A'] as const).map((code) => {
                        const active = rec?.status === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            disabled={props.busy}
                            title={active ? `${STATUS_META[code].label} — tap again to clear` : STATUS_META[code].label}
                            onClick={() => (active ? void clearEntry(s) : void upsertEntry(s.id, code))}
                            className={`size-9 rounded-xl border text-xs font-bold transition-colors duration-150 ${
                              active
                                ? STATUS_META[code].activeCls
                                : 'border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40] hover:border-[#331207] hover:text-[#331207]'
                            }`}
                          >
                            {code}
                          </button>
                        );
                      })}
                      {rec && (
                        <button
                          type="button"
                          disabled={props.busy}
                          title="Clear attendance entry"
                          onClick={() => void clearEntry(s)}
                          className="inline-flex size-9 items-center justify-center rounded-xl border border-[#EADFD2] bg-[#FFFDF9] text-[#6E4F40] transition-colors duration-150 hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-50"
                        >
                          <X className="size-4" />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-2 py-2.5">
                    <input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="50"
                      value={advVal}
                      onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { advance: e.target.value, notes: noteVal } }))}
                      className={inputCls}
                    />
                  </td>
                  <td className="px-2 py-2.5">
                    <input
                      type="text"
                      placeholder="Advance / leave note"
                      value={noteVal}
                      onChange={(e) => setDrafts((p) => ({ ...p, [s.id]: { advance: advVal, notes: e.target.value } }))}
                      className={inputCls}
                    />
                  </td>
                  <td className="px-2 py-2.5">
                    {dirty && (
                      <button
                        type="button"
                        disabled={props.busy}
                        title="Save advance & note"
                        onClick={() => void upsertEntry(s.id, rec?.status ?? 'P', advVal, noteVal)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#E84A0C] px-2.5 py-1.5 text-xs font-bold text-white transition-colors duration-150 hover:bg-[#CC3D06]"
                      >
                        <Save className="size-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MonthlyPayrollPanel(props: {
  month: string;
  onMonth: (m: string) => void;
  staff: Staff[];
  records: Attendance[];
  opDays: number;
}) {
  const rows = useMemo(() => {
    const withActivity = new Set(props.records.map((r) => r.staff_id));
    const relevant = props.staff.filter((s) => s.is_active || withActivity.has(s.id));

    return relevant.map((s) => {
      const att = props.records.filter((r) => r.staff_id === s.id);
      const counts = { P: 0, H: 0, L: 0, A: 0 };
      let advances = 0;
      for (const r of att) {
        counts[r.status]++;
        advances += num(r.advance_amount);
      }
      const paidDays = counts.P + counts.L + counts.H * 0.5;
      const dailyRate = num(s.monthly_salary) / props.opDays;
      const grossEarned = Math.round(paidDays * dailyRate);
      const netPayable = grossEarned - advances;
      return { staff: s, counts, paidDays, dailyRate, grossEarned, advances, netPayable };
    });
  }, [props.staff, props.records, props.opDays]);

  const totals = useMemo(
    () => ({
      base: rows.reduce((s, r) => s + num(r.staff.monthly_salary), 0),
      gross: rows.reduce((s, r) => s + r.grossEarned, 0),
      advances: rows.reduce((s, r) => s + r.advances, 0),
      net: rows.reduce((s, r) => s + r.netPayable, 0),
    }),
    [rows],
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-[#331207]">
          <span className="text-[#6E4F40]">Payroll Month</span>
          <input
            type="month"
            value={props.month}
            onChange={(e) => e.target.value && props.onMonth(e.target.value)}
            className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] px-2.5 py-1.5 text-[#331207] focus:border-[#E84A0C] focus:outline-none"
          />
        </label>
        <p className="text-xs text-[#6E4F40] tabular-nums">
          {fmtMonth(`${props.month}-01`)} · Paid days = P + L + 0.5×H · Daily rate = Monthly ÷ {props.opDays}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Monthly salary base</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{inr(totals.base)}</p>
          <p className="text-xs text-[#6E4F40]/80 tabular-nums">{rows.length} staff</p>
        </div>
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Gross earned (attendance)</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#331207] tabular-nums">{inr(totals.gross)}</p>
        </div>
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Salary advances</p>
          <p className="mt-0.5 font-display text-lg font-extrabold text-[#D97706] tabular-nums">{inr(totals.advances)}</p>
        </div>
        <div className="rounded-xl border border-[#EADFD2] bg-[#FFFFFF] p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[#6E4F40]">Net payable</p>
          <p className={`mt-0.5 font-display text-lg font-extrabold tabular-nums ${totals.net >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{inr(totals.net)}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
        <table className="w-full text-sm tabular-nums">
          <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-right text-xs text-[#6E4F40] uppercase">
            <tr>
              <th className="px-3.5 py-2.5 text-left font-semibold">Staff</th>
              <th className="px-2 py-2.5 font-semibold">Monthly</th>
              <th className="px-2 py-2.5 font-semibold text-[#16A34A]">P</th>
              <th className="px-2 py-2.5 font-semibold text-[#D97706]">H</th>
              <th className="px-2 py-2.5 font-semibold text-[#331207]">L</th>
              <th className="px-2 py-2.5 font-semibold text-[#DC2626]">A</th>
              <th className="px-2 py-2.5 font-semibold">Paid Days</th>
              <th className="px-2 py-2.5 font-semibold">Gross Earned</th>
              <th className="px-2 py-2.5 font-semibold">Advances</th>
              <th className="px-3.5 py-2.5 font-semibold">Net Payable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EADFD2]/60 text-right">
            {rows.length === 0 && (
              <tr>
                <td colSpan={10} className="py-8 text-center text-[#6E4F40]">
                  No staff payroll records for this month.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.staff.id} className={`transition-colors duration-150 hover:bg-[#FAF4EC]/40 ${r.staff.is_active ? '' : 'opacity-60'}`}>
                <td className="px-3.5 py-2.5 text-left">
                  <p className="font-semibold text-[#331207]">{r.staff.name}</p>
                  <p className="text-xs text-[#6E4F40]">
                    {r.staff.role_title} · {inr(r.dailyRate, 0)}/day
                  </p>
                </td>
                <td className="px-2 py-2.5">{inr(r.staff.monthly_salary)}</td>
                <td className="px-2 py-2.5">{r.counts.P}</td>
                <td className="px-2 py-2.5">{r.counts.H}</td>
                <td className="px-2 py-2.5">{r.counts.L}</td>
                <td className="px-2 py-2.5">{r.counts.A}</td>
                <td className="px-2 py-2.5 font-semibold">{r.paidDays}</td>
                <td className="px-2 py-2.5">{inr(r.grossEarned)}</td>
                <td className="px-2 py-2.5 text-[#D97706]">{inr(r.advances)}</td>
                <td className={`px-3.5 py-2.5 font-bold ${r.netPayable >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                  {inr(r.netPayable)}
                </td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot className="border-t border-[#EADFD2] bg-[#FAF4EC] text-right font-bold text-[#331207]">
              <tr>
                <td className="px-3.5 py-2.5 text-left">Total</td>
                <td className="px-2 py-2.5">{inr(totals.base)}</td>
                <td colSpan={5} />
                <td className="px-2 py-2.5">{inr(totals.gross)}</td>
                <td className="px-2 py-2.5 text-[#D97706]">{inr(totals.advances)}</td>
                <td className="px-3.5 py-2.5 text-[#16A34A]">{inr(totals.net)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </section>
  );
}

type RosterDraft = {
  name?: string;
  role_title?: string;
  station?: string;
  monthly_salary?: string;
  phone?: string;
  join_date?: string;
  is_active?: boolean;
};

function RosterPanel(props: {
  staff: Staff[];
  today: string;
  busy: boolean;
  setBusy: (b: boolean) => void;
  setError: (e: string | null) => void;
  onSaved: () => Promise<void>;
}) {
  const supabase = createClient();
  const [drafts, setDrafts] = useState<Record<number, RosterDraft>>({});
  const [newStaff, setNewStaff] = useState({
    name: '',
    role_title: '',
    station: '',
    monthly_salary: '',
    phone: '',
    join_date: props.today,
  });

  const saveRow = async (s: Staff) => {
    const d = drafts[s.id];
    if (!d) return;
    const name = (d.name ?? s.name).trim();
    const role = (d.role_title ?? s.role_title).trim();
    const salary = Number(d.monthly_salary ?? s.monthly_salary);
    if (!name || !role) return props.setError('Name and role are required');
    if (Number.isNaN(salary) || salary < 0) return props.setError('Valid monthly salary required');

    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase
      .from('staff_members')
      .update({
        name,
        role_title: role,
        station: (d.station ?? s.station ?? '') || null,
        monthly_salary: salary,
        phone: (d.phone ?? s.phone ?? '').trim() || null,
        join_date: d.join_date ?? s.join_date,
        is_active: d.is_active ?? s.is_active,
      })
      .eq('id', s.id);
    props.setBusy(false);
    if (error) return props.setError(error.message);
    setDrafts(({ [s.id]: _, ...rest }) => rest);
    await props.onSaved();
  };

  const addRow = async () => {
    const name = newStaff.name.trim();
    const role = newStaff.role_title.trim();
    const salary = Number(newStaff.monthly_salary);
    if (!name || !role) return props.setError('Name and role are required');
    if (newStaff.monthly_salary === '' || Number.isNaN(salary) || salary < 0)
      return props.setError('Valid monthly salary required');

    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase.from('staff_members').insert({
      name,
      role_title: role,
      station: newStaff.station || null,
      monthly_salary: salary,
      phone: newStaff.phone.trim() || null,
      join_date: newStaff.join_date || props.today,
      is_active: true,
    });
    props.setBusy(false);
    if (error) return props.setError(error.message);
    setNewStaff({ name: '', role_title: '', station: '', monthly_salary: '', phone: '', join_date: props.today });
    await props.onSaved();
  };

  const removeRow = async (s: Staff) => {
    if (!confirm(`Delete "${s.name}" and all their attendance records?`)) return;
    props.setBusy(true);
    props.setError(null);
    const { error } = await supabase.from('staff_members').delete().eq('id', s.id);
    props.setBusy(false);
    if (error) return props.setError(error.message);
    await props.onSaved();
  };

  const patch = (id: number, p: RosterDraft) => setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }));

  return (
    <div className="overflow-x-auto rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] shadow-sm">
      <table className="w-full text-sm tabular-nums">
        <thead className="border-b border-[#EADFD2] bg-[#FAF4EC] text-left text-xs text-[#6E4F40] uppercase">
          <tr>
            <th className="min-w-36 px-2.5 py-2.5 font-semibold">Name</th>
            <th className="min-w-36 px-2.5 py-2.5 font-semibold">Role</th>
            <th className="min-w-36 px-2.5 py-2.5 font-semibold">Station</th>
            <th className="min-w-28 px-2.5 py-2.5 font-semibold">Salary ₹</th>
            <th className="min-w-28 px-2.5 py-2.5 font-semibold">Phone</th>
            <th className="min-w-32 px-2.5 py-2.5 font-semibold">Joined</th>
            <th className="px-2.5 py-2.5 text-center font-semibold">Active</th>
            <th className="w-24 px-2.5 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EADFD2]/60">
          {props.staff.map((s) => {
            const d = drafts[s.id];
            return (
              <tr key={s.id} className={d ? 'bg-[#FEF3C7]/60' : 'transition-colors duration-150 hover:bg-[#FAF4EC]/40'}>
                <td className="px-2.5 py-1.5">
                  <input className={inputCls} value={d?.name ?? s.name} onChange={(e) => patch(s.id, { name: e.target.value })} />
                </td>
                <td className="px-2.5 py-1.5">
                  <input className={inputCls} value={d?.role_title ?? s.role_title} onChange={(e) => patch(s.id, { role_title: e.target.value })} />
                </td>
                <td className="px-2.5 py-1.5">
                  <select className={inputCls} value={d?.station ?? s.station ?? ''} onChange={(e) => patch(s.id, { station: e.target.value })}>
                    <option value="">All / Helper</option>
                    {Object.entries(STATION_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2.5 py-1.5">
                  <input
                    className={inputCls}
                    type="number"
                    inputMode="decimal"
                    value={d?.monthly_salary ?? String(s.monthly_salary)}
                    onChange={(e) => patch(s.id, { monthly_salary: e.target.value })}
                  />
                </td>
                <td className="px-2.5 py-1.5">
                  <input className={inputCls} value={d?.phone ?? s.phone ?? ''} onChange={(e) => patch(s.id, { phone: e.target.value })} />
                </td>
                <td className="px-2.5 py-1.5">
                  <input className={inputCls} type="date" value={d?.join_date ?? s.join_date} onChange={(e) => patch(s.id, { join_date: e.target.value })} />
                </td>
                <td className="px-2.5 py-1.5 text-center">
                  <input
                    type="checkbox"
                    className="size-4 accent-[#E84A0C]"
                    checked={d?.is_active ?? s.is_active}
                    onChange={(e) => patch(s.id, { is_active: e.target.checked })}
                  />
                </td>
                <td className="px-2.5 py-1.5 whitespace-nowrap">
                  {d ? (
                    <>
                      <button title="Save" disabled={props.busy} onClick={() => void saveRow(s)} className="rounded-lg p-1.5 text-[#16A34A] transition-colors duration-150 hover:bg-[#DCFCE7]">
                        <Save className="size-4" />
                      </button>
                      <button title="Undo" onClick={() => setDrafts(({ [s.id]: _, ...rest }) => rest)} className="rounded-lg p-1.5 text-[#6E4F40] transition-colors duration-150 hover:bg-[#FAF4EC]">
                        <RotateCcw className="size-4" />
                      </button>
                    </>
                  ) : (
                    <button title="Delete" disabled={props.busy} onClick={() => void removeRow(s)} className="rounded-lg p-1.5 text-[#6E4F40]/60 transition-colors duration-150 hover:bg-[#FEE2E2] hover:text-[#DC2626]">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
          <tr className="bg-[#FAF4EC]/70">
            <td className="px-2.5 py-2">
              <input className={inputCls} placeholder="Full name" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} />
            </td>
            <td className="px-2.5 py-2">
              <input className={inputCls} placeholder="Role title" value={newStaff.role_title} onChange={(e) => setNewStaff({ ...newStaff, role_title: e.target.value })} />
            </td>
            <td className="px-2.5 py-2">
              <select className={inputCls} value={newStaff.station} onChange={(e) => setNewStaff({ ...newStaff, station: e.target.value })}>
                <option value="">All / Helper</option>
                {Object.entries(STATION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </td>
            <td className="px-2.5 py-2">
              <input
                className={inputCls}
                type="number"
                inputMode="decimal"
                placeholder="15000"
                value={newStaff.monthly_salary}
                onChange={(e) => setNewStaff({ ...newStaff, monthly_salary: e.target.value })}
              />
            </td>
            <td className="px-2.5 py-2">
              <input className={inputCls} placeholder="Phone" value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} />
            </td>
            <td className="px-2.5 py-2">
              <input className={inputCls} type="date" value={newStaff.join_date} onChange={(e) => setNewStaff({ ...newStaff, join_date: e.target.value })} />
            </td>
            <td />
            <td className="px-2.5 py-2">
              <button
                disabled={props.busy}
                onClick={() => void addRow()}
                className="inline-flex items-center gap-1 rounded-xl bg-[#E84A0C] px-3 py-1.5 text-xs font-bold text-white transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
              >
                <Plus className="size-3.5" /> Add
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
