'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Clock, Minus, Plus, ShoppingBag, Smartphone, Sparkles } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { inr, num } from '@/lib/format';
import { buildUpiUri, shortOrderId } from '@/lib/upi';
import DishVisual from '@/components/dish-visual';

type MenuItem = {
  id: number;
  code: string;
  name: string;
  portion: string;
  description: string | null;
  image_url: string | null;
  price: number;
  station: string;
  service_type: 'EXPRESS' | 'LIVE';
  is_available: boolean;
  evening_only: boolean;
  sort_order: number;
};

type PlacedOrder = {
  id: string;
  total: number;
};

function currentIstHHMM(): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export default function MenuPage() {
  const supabase = createClient();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [shopName, setShopName] = useState('Bite Rushh Cafe');
  const [vpa, setVpa] = useState('merchant@upi');
  const [eveningStart, setEveningStart] = useState('17:00');
  const [eveningEnd, setEveningEnd] = useState('22:00');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [note, setNote] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'EXPRESS' | 'LIVE'>('ALL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const [nowHHMM, setNowHHMM] = useState(currentIstHHMM);
  const preAddedRef = useRef(false);

  const load = useCallback(async () => {
    const [m, s] = await Promise.all([
      supabase
        .from('menu_items')
        .select(
          'id,code,name,portion,description,image_url,price,station,service_type,is_available,evening_only,sort_order',
        )
        .eq('is_active', true)
        .order('sort_order')
        .order('id'),
      supabase.from('app_settings').select('key,value').eq('is_public', true),
    ]);
    if (m.error) return setError(m.error.message);
    setItems((m.data ?? []) as MenuItem[]);
    for (const row of s.data ?? []) {
      if (row.key === 'shop_name') setShopName(row.value);
      if (row.key === 'merchant_vpa') setVpa(row.value);
      if (row.key === 'evening_start') setEveningStart(row.value);
      if (row.key === 'evening_end') setEveningEnd(row.value);
    }
  }, [supabase]);

  useEffect(() => {
    void load();
    const t = setInterval(() => setNowHHMM(currentIstHHMM()), 60_000);
    return () => clearInterval(t);
  }, [load]);

  const isEveningOpen = nowHHMM >= eveningStart && nowHHMM <= eveningEnd;

  useEffect(() => {
    if (preAddedRef.current || !items.length || typeof window === 'undefined') return;
    const addId = Number(new URLSearchParams(window.location.search).get('add'));
    if (!addId) return;
    const target = items.find((it) => it.id === addId);
    preAddedRef.current = true;
    if (target && target.is_available && !(target.evening_only && !isEveningOpen)) {
      setCart((prev) => ({ ...prev, [target.id]: Math.max(1, prev[target.id] ?? 0) }));
    }
  }, [items, isEveningOpen]);

  const setQty = (id: number, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, Math.min(50, (prev[id] ?? 0) + delta));
      if (next === 0) {
        const { [id]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [id]: next };
    });
  };

  const cartLines = useMemo(
    () =>
      items
        .filter((it) => (cart[it.id] ?? 0) > 0)
        .map((it) => ({ item: it, qty: cart[it.id], lineTotal: num(it.price) * cart[it.id] })),
    [items, cart],
  );

  const totalUnits = cartLines.reduce((s, l) => s + l.qty, 0);
  const totalAmount = cartLines.reduce((s, l) => s + l.lineTotal, 0);

  const filtered = items.filter((it) => filter === 'ALL' || it.service_type === filter);

  const placeOrder = async () => {
    if (cartLines.length === 0 || busy) return;
    setBusy(true);
    setError(null);

    const { data: order, error: oe } = await supabase
      .from('orders')
      .insert({
        source: 'QR',
        status: 'PENDING',
        total_amount: totalAmount,
        note: note.trim() ? note.trim().slice(0, 200) : null,
      })
      .select('id')
      .single();

    if (oe || !order) {
      setBusy(false);
      return setError(oe?.message ?? 'Could not create order');
    }

    const { error: ie } = await supabase.from('order_items').insert(
      cartLines.map((l) => ({
        order_id: order.id,
        menu_item_id: l.item.id,
        qty: l.qty,
      })),
    );

    setBusy(false);
    if (ie) return setError(ie.message);

    setPlaced({ id: order.id, total: totalAmount });
    setCart({});
    setNote('');
  };

  if (placed) {
    const upiUri = buildUpiUri({ vpa, shopName, amount: placed.total, orderId: placed.id });
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center bg-[#FFFDF9] p-4 text-[#331207]">
        <div className="space-y-4 rounded-2xl border border-[#EADFD2] bg-white p-5 text-center shadow-sm">
          <div className="flex items-center justify-center gap-2">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto object-contain" />
          </div>
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-[#DCFCE7] text-[#16A34A]">
            <CheckCircle2 className="size-7" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wider text-[#6E4F40] uppercase">
              Order #{shortOrderId(placed.id)}
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-extrabold text-[#331207] tabular-nums">
              Pay {inr(placed.total)} to get Token
            </h1>
            <p className="mt-1 text-sm text-[#6E4F40]">
              Scan with any UPI app or pay cash at the counter. Your token appears once accepted.
            </p>
          </div>

          <div className="mx-auto inline-block rounded-2xl border border-[#EADFD2] bg-[#FAF4EC] p-3.5">
            <div className="rounded-xl bg-white p-2.5">
              <QRCodeSVG value={upiUri} size={200} level="M" />
            </div>
          </div>

          <p className="text-xs text-[#6E4F40]">
            UPI ID: <span className="font-mono font-semibold text-[#331207]">{vpa}</span>
          </p>

          <div className="grid gap-2.5 pt-1">
            <a
              href={upiUri}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#E84A0C] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] tabular-nums"
            >
              <Smartphone className="size-4" /> Open UPI App ({inr(placed.total)})
            </a>
            <Link
              href={`/order/${placed.id}`}
              className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-4 py-3 text-sm font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
            >
              Track Live Token &amp; Status →
            </Link>
            <button
              onClick={() => setPlaced(null)}
              className="py-2 text-xs font-semibold text-[#6E4F40] transition-colors duration-150 hover:text-[#331207]"
            >
              Place another order
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#FFFDF9] pb-40 text-[#331207]">
      <header className="sticky top-0 z-10 border-b border-[#EADFD2] bg-[#FFFDF9]/95 backdrop-blur">
        <div className="mx-auto max-w-lg px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="flex min-w-0 items-center gap-2.5">
              <img src="/logo.png" alt={shopName} className="h-9 w-auto shrink-0 object-contain" />
              <div className="min-w-0">
                <h1 className="truncate font-display text-lg leading-tight font-extrabold text-[#331207]">
                  {shopName}
                </h1>
                <p className="truncate text-xs text-[#6E4F40]">Fresh, hot, zero-wait · UPI or Cash</p>
              </div>
            </Link>
            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href="/"
                className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-1.5 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
              >
                Home
              </Link>
              <Link
                href="/display"
                className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-1.5 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
              >
                Tokens
              </Link>
            </div>
          </div>

          <div className="mt-3 flex gap-2 overflow-x-auto">
            {(['ALL', 'EXPRESS', 'LIVE'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors duration-150 ${
                  filter === tab
                    ? 'bg-[#331207] text-white shadow-sm'
                    : 'border border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40] hover:text-[#331207]'
                }`}
              >
                {tab === 'ALL' ? 'All Items' : tab === 'EXPRESS' ? '⚡ Express' : '🔥 Live Counter'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-lg space-y-3 p-4">
        {error && (
          <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#DC2626]">
            {error}
          </p>
        )}

        {filtered.map((it) => {
          const qty = cart[it.id] ?? 0;
          const eveningLocked = it.evening_only && !isEveningOpen;
          const disabled = !it.is_available || eveningLocked;

          return (
            <div
              key={it.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border border-[#EADFD2] bg-white p-3.5 shadow-sm transition-colors duration-150 ${
                disabled ? 'opacity-60' : ''
              }`}
            >
              <DishVisual
                name={it.name}
                code={it.code}
                station={it.station}
                imageUrl={it.image_url}
                compact
                className="size-16 shrink-0 rounded-xl border border-[#EADFD2]"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-display text-base font-extrabold text-[#331207]">{it.name}</h2>
                  {it.service_type === 'EXPRESS' ? (
                    <span className="inline-flex items-center rounded-full bg-[#F57C1F] px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white uppercase">
                      ⚡ EXPRESS
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#6E4F40] uppercase">
                      LIVE
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#6E4F40]">{it.portion}</p>
                {it.description && (
                  <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-[#6E4F40]/85">{it.description}</p>
                )}
                <p className="mt-1.5 text-base font-extrabold text-[#E84A0C] tabular-nums">{inr(it.price)}</p>
                {!it.is_available && <p className="mt-1 text-xs font-bold text-[#DC2626]">Sold out</p>}
                {eveningLocked && it.is_available && (
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#D97706]">
                    <Clock className="size-3" /> Available {eveningStart}–{eveningEnd}
                  </p>
                )}
              </div>

              {disabled ? (
                <span className="inline-flex min-h-12 shrink-0 items-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#6E4F40]">
                  Unavailable
                </span>
              ) : qty === 0 ? (
                <button
                  onClick={() => setQty(it.id, 1)}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1 rounded-xl border-2 border-[#E84A0C] bg-[#FFFDF9] px-3.5 py-2 text-sm font-extrabold text-[#E84A0C] transition-colors duration-150 hover:bg-[#E84A0C] hover:text-white"
                >
                  <Plus className="size-4 stroke-[2.5]" /> ADD
                </button>
              ) : (
                <div className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-xl bg-[#E84A0C] px-2 py-1 text-white shadow-sm">
                  <button
                    onClick={() => setQty(it.id, -1)}
                    className="flex size-9 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[#CC3D06]"
                    aria-label="Decrease"
                  >
                    <Minus className="size-4 stroke-[2.5]" />
                  </button>
                  <span className="min-w-6 text-center text-sm font-extrabold tabular-nums">{qty}</span>
                  <button
                    onClick={() => setQty(it.id, 1)}
                    className="flex size-9 items-center justify-center rounded-lg transition-colors duration-150 hover:bg-[#CC3D06]"
                    aria-label="Increase"
                  >
                    <Plus className="size-4 stroke-[2.5]" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {totalUnits > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#EADFD2] bg-[#FFFDF9]/95 backdrop-blur">
          <div className="mx-auto max-w-lg p-3">
            <input
              type="text"
              maxLength={200}
              placeholder="Optional note (e.g. less spicy, no onion)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mb-2 w-full rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3.5 py-2 text-sm text-[#331207] placeholder:text-[#6E4F40]/75 focus:border-[#E84A0C] focus:bg-white focus:outline-none"
            />
            <button
              disabled={busy}
              onClick={placeOrder}
              className="flex min-h-12 w-full items-center justify-between rounded-xl bg-[#E84A0C] px-4 py-3.5 text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2 text-sm font-extrabold tabular-nums">
                <ShoppingBag className="size-4" />
                {totalUnits} {totalUnits === 1 ? 'item' : 'items'} · {inr(totalAmount)}
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold">
                <Sparkles className="size-4" /> {busy ? 'Placing…' : 'Place Order & Pay'}
              </span>
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
