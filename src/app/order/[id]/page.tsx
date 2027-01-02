'use client';

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { BellRing, CheckCircle2, ChefHat, Clock, Smartphone, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { inr } from '@/lib/format';
import { buildUpiUri, shortOrderId } from '@/lib/upi';

type OrderRow = {
  id: string;
  token_no: number | null;
  status: 'PENDING' | 'ACCEPTED' | 'READY' | 'SERVED' | 'CANCELLED';
  payment_method: 'CASH' | 'UPI' | null;
  total_amount: number;
  note: string | null;
};

type OrderItemRow = {
  id: number;
  qty: number;
  menu_items: { name: string; portion: string } | null;
};

function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // AudioContext may be blocked before user gesture.
  }
}

export default function OrderTrackerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const supabase = createClient();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [items, setItems] = useState<OrderItemRow[]>([]);
  const [shopName, setShopName] = useState('Chaat Corner Kiosk');
  const [vpa, setVpa] = useState('merchant@upi');
  const [error, setError] = useState<string | null>(null);
  const prevStatus = useRef<string | null>(null);

  const load = useCallback(async () => {
    const [o, oi, s] = await Promise.all([
      supabase.from('orders').select('id,token_no,status,payment_method,total_amount,note').eq('id', id).maybeSingle(),
      supabase.from('order_items').select('id,qty,menu_items(name,portion)').eq('order_id', id),
      supabase.from('app_settings').select('key,value').eq('is_public', true),
    ]);
    if (o.error) return setError(o.error.message);
    if (!o.data) return setError('Order not found (or expired).');
    const row = o.data as OrderRow;
    if (prevStatus.current && prevStatus.current !== row.status && (row.status === 'ACCEPTED' || row.status === 'READY')) {
      playChime();
    }
    prevStatus.current = row.status;
    setOrder(row);
    setItems((oi.data ?? []) as unknown as OrderItemRow[]);
    for (const r of s.data ?? []) {
      if (r.key === 'shop_name') setShopName(r.value);
      if (r.key === 'merchant_vpa') setVpa(r.value);
    }
  }, [supabase, id]);

  useEffect(() => {
    void load();
    const ch = supabase
      .channel(`order-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${id}` }, () => {
        void load();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [supabase, id, load]);

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center bg-[#FFFDF9] p-4 text-center text-[#331207]">
        <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] px-4 py-3 text-sm font-semibold text-[#DC2626]">
          {error}
        </p>
        <Link href="/menu" className="mt-4 text-sm font-bold text-[#E84A0C] hover:text-[#CC3D06]">
          ← Back to Menu
        </Link>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#FFFDF9] text-sm font-medium text-[#6E4F40]">
        Loading order…
      </main>
    );
  }

  const upiUri = buildUpiUri({ vpa, shopName, amount: Number(order.total_amount), orderId: order.id });

  const statusMeta = {
    PENDING: {
      badge: 'PENDING',
      label: 'Waiting for Counter Acceptance',
      icon: Clock,
      pillCls: 'border border-[#D97706]/35 bg-[#FEF3C7] text-[#D97706]',
    },
    ACCEPTED: {
      badge: 'PREPARING',
      label: 'Preparing Your Order',
      icon: ChefHat,
      pillCls: 'border border-[#E84A0C]/35 bg-[#F57C1F]/20 text-[#E84A0C]',
    },
    READY: {
      badge: 'READY',
      label: 'Ready! Please Collect at Counter',
      icon: BellRing,
      pillCls: 'animate-pulse border border-[#16A34A]/40 bg-[#DCFCE7] text-[#16A34A]',
    },
    SERVED: {
      badge: 'SERVED',
      label: 'Served — Thank You!',
      icon: CheckCircle2,
      pillCls: 'border border-[#EADFD2] bg-white text-[#6E4F40]',
    },
    CANCELLED: {
      badge: 'CANCELLED',
      label: 'Order Cancelled',
      icon: XCircle,
      pillCls: 'border border-[#DC2626]/35 bg-[#FEE2E2] text-[#DC2626]',
    },
  }[order.status];
  const Icon = statusMeta.icon;

  return (
    <main className="min-h-dvh bg-[#FFFDF9] text-[#331207]">
      <header className="sticky top-0 z-10 border-b border-[#EADFD2] bg-[#FFFDF9]/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#6E4F40]">{shopName}</p>
              <h1 className="truncate font-display text-base font-extrabold text-[#331207]">
                Order #{shortOrderId(order.id)}
              </h1>
            </div>
          </div>
          <Link
            href="/menu"
            className="shrink-0 rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
          >
            + New Order
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-md space-y-4 p-4">
        <section className="rounded-2xl border-2 border-[#E84A0C] bg-[#FAF4EC] p-6 text-center shadow-sm">
          <div className="flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-extrabold tracking-wider uppercase ${statusMeta.pillCls}`}
            >
              <Icon className="size-4" />
              {statusMeta.badge}
            </span>
          </div>

          {order.token_no !== null ? (
            <div className="mt-4">
              <p className="text-xs font-bold tracking-widest text-[#6E4F40] uppercase">Your Token Number</p>
              <p
                className={`mt-1 font-display text-6xl font-extrabold tracking-tight text-[#331207] tabular-nums sm:text-7xl ${
                  order.status === 'READY' ? 'animate-pulse text-[#16A34A]' : ''
                }`}
              >
                #{String(order.token_no).padStart(2, '0')}
              </p>
            </div>
          ) : (
            <div className="mt-4 py-2">
              <p className="font-display text-3xl font-extrabold text-[#331207]">Token Pending</p>
              <p className="mt-1 text-xs font-medium text-[#6E4F40]">
                Your token number appears automatically once payment is confirmed at the counter.
              </p>
            </div>
          )}

          <p className="mt-3 text-base font-bold text-[#331207]">{statusMeta.label}</p>
        </section>

        {order.status === 'PENDING' && (
          <section className="space-y-3 rounded-2xl border border-[#EADFD2] bg-white p-5 text-center shadow-sm">
            <p className="font-display text-base font-extrabold text-[#331207] tabular-nums">
              Pay {inr(order.total_amount)} via UPI
            </p>
            <div className="mx-auto inline-block rounded-2xl border border-[#EADFD2] bg-[#FAF4EC] p-3">
              <div className="rounded-xl bg-white p-2">
                <QRCodeSVG value={upiUri} size={176} level="M" />
              </div>
            </div>
            <a
              href={upiUri}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E84A0C] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06]"
            >
              <Smartphone className="size-4" /> Open UPI App
            </a>
          </section>
        )}

        <section className="rounded-2xl border border-[#EADFD2] bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-xs font-extrabold tracking-wider text-[#6E4F40] uppercase">Order Summary</h2>
          <ul className="divide-y divide-[#EADFD2]/70 text-sm">
            {items.map((it) => (
              <li key={it.id} className="flex items-center justify-between gap-2 py-2.5">
                <span className="font-medium text-[#331207]">
                  <b className="font-extrabold text-[#E84A0C] tabular-nums">{it.qty}×</b>{' '}
                  {it.menu_items?.name ?? 'Item'}
                </span>
                <span className="text-xs font-medium text-[#6E4F40]">{it.menu_items?.portion}</span>
              </li>
            ))}
          </ul>
          {order.note && (
            <p className="mt-2.5 rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-medium text-[#6E4F40]">
              Note: {order.note}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-[#EADFD2] pt-3 text-base font-extrabold text-[#331207]">
            <span>Total {order.payment_method ? `(${order.payment_method})` : ''}</span>
            <span className="text-[#E84A0C] tabular-nums">{inr(order.total_amount)}</span>
          </div>
        </section>
      </div>
    </main>
  );
}
