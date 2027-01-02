'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Check, ChefHat } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { STATION_LABELS, istToday } from '@/lib/format';
import { chime, unlockAudio } from '@/lib/chime';

type Ticket = {
  id: string;
  token_no: number | null;
  note: string | null;
  accepted_at: string | null;
  order_items: { id: number; qty: number; menu_items: { name: string; service_type: 'EXPRESS' | 'LIVE' } | null }[];
};

export default function KitchenStationPage() {
  const params = useParams<{ station: string }>();
  const station = typeof params?.station === 'string' ? params.station : '';
  const valid = station in STATION_LABELS;
  const supabase = createClient();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<Set<string> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase
      .from('orders')
      .select('id,token_no,note,accepted_at,order_items!inner(id,qty,menu_items(name,service_type))')
      .eq('business_date', istToday())
      .eq('status', 'ACCEPTED')
      .eq('order_items.station', station)
      .eq('order_items.is_ready', false)
      .order('accepted_at');
    setLoading(false);
    if (e) return setError(e.message);
    setError(null);
    const list = (data ?? []) as unknown as Ticket[];
    if (seen.current === null) seen.current = new Set(list.map((t) => t.id));
    else if (list.some((t) => !seen.current!.has(t.id))) {
      list.forEach((t) => seen.current!.add(t.id));
      chime('order');
    }
    setTickets(list);
  }, [supabase, station]);

  useEffect(() => {
    if (!valid) return;
    setLoading(true);
    void load();
    const reload = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void load(), 300);
    };
    const ch = supabase
      .channel(`kds-${station}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, reload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, reload)
      .subscribe();
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    return () => {
      void supabase.removeChannel(ch);
      clearInterval(tick);
      window.removeEventListener('pointerdown', unlock);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [supabase, station, valid, load]);

  const markReady = async (t: Ticket) => {
    setBusy(t.id);
    setError(null);
    const upd = await supabase.from('order_items').update({ is_ready: true }).eq('order_id', t.id).eq('station', station);
    if (upd.error) {
      setBusy(null);
      return setError(upd.error.message);
    }
    // Whole order ready once every station has finished its lines.
    const rest = await supabase
      .from('order_items')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', t.id)
      .eq('is_ready', false);
    if (!rest.error && rest.count === 0) {
      const o = await supabase.from('orders').update({ status: 'READY' }).eq('id', t.id).eq('status', 'ACCEPTED');
      if (o.error) setError(o.error.message);
    }
    setTickets((list) => list.filter((x) => x.id !== t.id));
    setBusy(null);
  };

  if (!valid) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[#FFFDF9] p-6 text-center text-[#331207]">
        <img src="/logo.png" alt="Bite Rushh Cafe" className="h-10 w-auto object-contain" />
        <p className="font-display text-xl font-extrabold">Unknown station “{station}”</p>
        <StationLinks current="" light />
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#FFFDF9] text-[#331207]">
      <header className="sticky top-0 z-10 border-b border-[#220C05] bg-[#331207] px-4 py-3 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/kitchen" className="inline-flex items-center rounded-full bg-[#FFFDF9] px-3 py-1">
              <img src="/logo.png" alt="Bite Rushh Cafe" className="h-7 w-auto object-contain" />
            </Link>
            <h1 className="flex items-center gap-2 font-display text-xl font-extrabold text-white">
              <ChefHat className="size-6 text-[#F57C1F]" /> {STATION_LABELS[station]}
              <span className="rounded-full bg-[#E84A0C] px-3 py-0.5 text-sm font-extrabold text-white tabular-nums">
                {tickets.length}
              </span>
            </h1>
          </div>
          <StationLinks current={station} />
        </div>
      </header>

      <div className="p-4">
        {error && (
          <p className="mb-4 rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-bold text-[#DC2626]">
            {error}
          </p>
        )}

        {loading ? (
          <div className="rounded-2xl border border-[#EADFD2] bg-[#FAF4EC] py-20 text-center text-sm font-semibold text-[#6E4F40]">
            Loading station tickets…
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#EADFD2] bg-[#FAF4EC] py-24 text-center">
            <p className="font-display text-lg font-extrabold text-[#331207]">All clear — zero pending tickets</p>
            <p className="mt-1 text-sm font-medium text-[#6E4F40]">New orders for {STATION_LABELS[station]} appear live</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tickets.map((t) => {
              const age = t.accepted_at ? Math.floor((now - new Date(t.accepted_at).getTime()) / 60000) : 0;
              const ageCls =
                age >= 15
                  ? 'border border-[#DC2626]/35 bg-[#FEE2E2] text-[#DC2626]'
                  : age >= 8
                    ? 'border border-[#D97706]/35 bg-[#FEF3C7] text-[#D97706]'
                    : 'border border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40]';

              return (
                <article
                  key={t.id}
                  className="flex flex-col rounded-2xl border-2 border-[#EADFD2] bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-[#EADFD2] pb-3">
                    <span className="font-display text-4xl font-extrabold tracking-tight text-[#331207] tabular-nums">
                      #{String(t.token_no ?? 0).padStart(2, '0')}
                    </span>
                    <span className={`rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${ageCls}`}>
                      {age}m
                    </span>
                  </div>

                  <ul className="my-3.5 flex-1 space-y-2">
                    {t.order_items.map((i) => (
                      <li key={i.id} className="flex items-start justify-between gap-2 text-lg leading-snug font-bold text-[#331207]">
                        <span>
                          <span className="font-extrabold text-[#E84A0C] tabular-nums">{i.qty}×</span>{' '}
                          {i.menu_items?.name}
                        </span>
                        {i.menu_items?.service_type === 'EXPRESS' && (
                          <span className="mt-0.5 shrink-0 rounded-full bg-[#F57C1F] px-2 py-0.5 text-[10px] font-extrabold text-white uppercase">
                            EXPRESS
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {t.note && (
                    <p className="mb-3 rounded-xl border border-[#D97706]/35 bg-[#FEF3C7] px-3 py-2 text-sm font-bold text-[#331207]">
                      Note: {t.note}
                    </p>
                  )}

                  <button
                    disabled={busy === t.id}
                    onClick={() => void markReady(t)}
                    className="flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] py-3.5 text-lg font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#15803D] disabled:opacity-50"
                  >
                    <Check className="size-6 stroke-[2.5]" /> Mark Ready
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

function StationLinks({ current, light = false }: { current: string; light?: boolean }) {
  const inactiveCls = light
    ? 'border border-[#EADFD2] bg-[#FAF4EC] text-[#331207] hover:bg-[#EADFD2]/60'
    : 'bg-[#220C05] text-[#EADFD2] hover:text-white';

  return (
    <nav className="flex flex-wrap gap-1.5 text-xs font-bold">
      <Link href="/kitchen" className={`rounded-full px-3 py-1.5 transition-colors duration-150 ${inactiveCls}`}>
        All Stations
      </Link>
      {Object.entries(STATION_LABELS).map(([k, v]) => (
        <Link
          key={k}
          href={`/kitchen/${k}`}
          className={`rounded-full px-3 py-1.5 transition-colors duration-150 ${
            k === current ? 'bg-[#E84A0C] text-white' : inactiveCls
          }`}
        >
          {v}
        </Link>
      ))}
      <Link href="/pos" className={`rounded-full px-3 py-1.5 transition-colors duration-150 ${inactiveCls}`}>
        POS
      </Link>
    </nav>
  );
}
