/** INR / IST formatting helpers. */

export const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function inr(v: unknown, dp = 0): string {
  const n = num(v);
  const s = Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  return `${n < 0 ? '-' : ''}₹${s}`;
}

export const pct = (v: unknown, dp = 1): string =>
  v === null || v === undefined || v === '' ? '—' : `${num(v).toFixed(dp)}%`;

/** Today's date in IST as YYYY-MM-DD. */
export const istToday = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export const monthStart = (isoDate: string): string => `${isoDate.slice(0, 7)}-01`;

export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) =>
  new Date(`${iso.slice(0, 10)}T12:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', ...opts });

export const fmtMonth = (iso: string) => fmtDate(iso, { month: 'short', year: 'numeric' });

export const isIsoDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const STATION_LABELS: Record<string, string> = {
  halwai_fry: 'Halwai & Fry',
  chaat_bhunja: 'Chaat & Bhunja',
  express_chai: 'Express Chai',
  wok_counter: 'Wok Counter',
};
