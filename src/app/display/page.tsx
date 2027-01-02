'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { istToday } from '@/lib/format';

type DisplayOrder = {
  id: string;
  token_no: number;
  status: 'ACCEPTED' | 'READY';
  order_items: { menu_items: { service_type: 'EXPRESS' | 'LIVE' } | null }[];
};

function speakToken(tokenNo: number) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`Token number ${tokenNo} is ready`);
    u.lang = 'en-IN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers.
  }
}

export default function DisplayBoardPage() {
  const supabase = createClient();
  const [orders, setOrders] = useState<DisplayOrder[]>([]);
  const [shopName, setShopName] = useState('Chaat Corner Kiosk');
  const [voiceOn, setVoiceOn] = useState(true);
  const announcedRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    const today = istToday();
    const [o, s] = await Promise.all([
      supabase
        .from('orders')
        .select('id,token_no,status,order_items(menu_items(service_type))')
        .eq('business_date', today)
        .in('status', ['ACCEPTED', 'READY'])
        .not('token_no', 'is', null)
        .order('token_no'),
      supabase.from('app_settings').select('value').eq('key', 'shop_name').eq('is_public', true).maybeSingle(),
    ]);
    if (s.data?.value) setShopName(s.data.value);
    const list = (o.data ?? []) as unknown as DisplayOrder[];
    for (const row of list) {
      if (row.status === 'READY' && !announcedRef.current.has(row.id)) {
        announcedRef.current.add(row.id);
        if (voiceOn) speakToken(row.token_no);
      }
    }
    setOrders(list);
  }, [supabase, voiceOn]);

  useEffect(() => {
    void load();
    const ch = supabase
      .channel('display-board')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [supabase, load]);

  const isLive = (o: DisplayOrder) => o.order_items.some((i) => i.menu_items?.service_type === 'LIVE');
  const ready = orders.filter((o) => o.status === 'READY');
  const preparing = orders.filter((o) => o.status === 'ACCEPTED');
  const expressPrep = preparing.filter((o) => !isLive(o));
  const livePrep = preparing.filter((o) => isLive(o));

  const fmtToken = (n: number) => `#${String(n).padStart(2, '0')}`;

  return (
    <main className="flex min-h-dvh flex-col bg-[#220C05] p-4 text-[#FFFDF9] md:p-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#331207] pb-4">
        <div className="flex items-center gap-3.5">
          <div className="inline-flex items-center rounded-full bg-[#FFFDF9] px-4 py-1.5 shadow-sm">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto object-contain" />
          </div>
          <div>
            <p className="text-xs font-extrabold tracking-widest text-[#F57C1F] uppercase">Live Token Board</p>
            <h1 className="font-display text-2xl font-extrabold text-[#FFFDF9] md:text-3xl">{shopName}</h1>
          </div>
        </div>

        <button
          onClick={() => setVoiceOn((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-extrabold transition-colors duration-150 ${
            voiceOn
              ? 'bg-[#16A34A] text-white'
              : 'border border-[#6E4F40]/50 bg-[#331207] text-[#EADFD2]'
          }`}
        >
          {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          {voiceOn ? 'Voice On' : 'Muted'}
        </button>
      </header>

      <div className="grid flex-1 gap-5 lg:grid-cols-2">
        <section className="flex flex-col rounded-2xl border-2 border-[#22C55E]/40 bg-[#331207]/90 p-6">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-wider text-[#22C55E] uppercase md:text-2xl">
              <span className="size-3 animate-pulse rounded-full bg-[#22C55E]" />
              Now Serving
            </h2>
            <span className="rounded-full bg-[#22C55E]/15 px-3 py-1 text-xs font-extrabold text-[#22C55E] uppercase tabular-nums">
              {ready.length} Ready
            </span>
          </div>

          {ready.length === 0 ? (
            <p className="my-auto text-center text-base font-medium text-[#EADFD2]/60">No tokens ready yet</p>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {ready.map((o) => (
                <div
                  key={o.id}
                  className="animate-pulse rounded-2xl border-2 border-[#22C55E]/60 bg-[#220C05] py-6 text-center font-display text-5xl font-extrabold tracking-tight text-[#22C55E] shadow-sm tabular-nums sm:text-6xl xl:text-7xl"
                >
                  {fmtToken(o.token_no)}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-5">
          <div className="flex flex-1 flex-col rounded-2xl border border-[#F57C1F]/35 bg-[#331207]/85 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold tracking-wider text-[#F57C1F] uppercase md:text-xl">
                ⚡ Express Preparing
              </h2>
              <span className="rounded-full bg-[#F57C1F]/15 px-3 py-1 text-xs font-extrabold text-[#F57C1F] tabular-nums">
                {expressPrep.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              {expressPrep.length === 0 ? (
                <p className="text-sm font-medium text-[#EADFD2]/60">None preparing</p>
              ) : (
                expressPrep.map((o) => (
                  <span
                    key={o.id}
                    className="rounded-2xl border border-[#F57C1F]/40 bg-[#220C05] px-5 py-3 font-display text-4xl font-extrabold text-[#F57C1F] tabular-nums sm:text-5xl"
                  >
                    {fmtToken(o.token_no)}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-1 flex-col rounded-2xl border border-[#F57C1F]/35 bg-[#331207]/85 p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold tracking-wider text-[#F57C1F] uppercase md:text-xl">
                🔥 Live Counter Preparing
              </h2>
              <span className="rounded-full bg-[#F57C1F]/15 px-3 py-1 text-xs font-extrabold text-[#F57C1F] tabular-nums">
                {livePrep.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              {livePrep.length === 0 ? (
                <p className="text-sm font-medium text-[#EADFD2]/60">None preparing</p>
              ) : (
                livePrep.map((o) => (
                  <span
                    key={o.id}
                    className="rounded-2xl border border-[#F57C1F]/40 bg-[#220C05] px-5 py-3 font-display text-4xl font-extrabold text-[#F57C1F] tabular-nums sm:text-5xl"
                  >
                    {fmtToken(o.token_no)}
                  </span>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
