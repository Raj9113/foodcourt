'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  BellRing,
  Bluetooth,
  BluetoothOff,
  Check,
  CloudOff,
  Inbox,
  Minus,
  PackageX,
  Plus,
  Printer,
  RefreshCw,
  ShoppingCart,
  Trash2,
  Wifi,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { STATION_LABELS, inr, istToday, num } from '@/lib/format';
import { shortOrderId } from '@/lib/upi';
import { chime, unlockAudio } from '@/lib/chime';
import {
  buildReceipt,
  connectPrinter,
  isAndroid,
  isPrinterConnected,
  printBytes,
  printerName,
  supportsWebBluetooth,
  type PrintOrder,
} from '@/lib/printer/escpos';
import {
  enqueue,
  isNetworkError,
  listQueue,
  removeQueued,
  submitWalkIn,
  syncQueue,
  type QueuedOrder,
} from '@/lib/offline-queue';

type MenuItem = {
  id: number;
  name: string;
  portion: string;
  price: number;
  station: string;
  service_type: 'EXPRESS' | 'LIVE';
  is_available: boolean;
  evening_only: boolean;
};

type OItem = {
  id: number;
  qty: number;
  station: string;
  is_ready: boolean;
  unit_price: number | null;
  menu_item_id: number;
  menu_items: { name: string } | null;
};

type Order = {
  id: string;
  token_no: number | null;
  status: 'PENDING' | 'ACCEPTED' | 'READY' | 'SERVED' | 'CANCELLED';
  source: 'QR' | 'POS';
  payment_method: 'CASH' | 'UPI' | null;
  total_amount: number;
  note: string | null;
  created_at: string;
  order_items: OItem[];
};

type Tab = 'counter' | 'inbox' | 'active';
type Pay = 'CASH' | 'UPI';

const ORDER_SELECT =
  'id,token_no,status,source,payment_method,total_amount,note,created_at,order_items(id,qty,station,is_ready,unit_price,menu_item_id,menu_items(name))';

const STATION_TOP_ACCENT: Record<string, string> = {
  halwai_fry: 'border-t-[#E84A0C]',
  chaat_bhunja: 'border-t-[#F57C1F]',
  express_chai: 'border-t-[#331207]',
  wok_counter: 'border-t-[#16A34A]',
};

const tok = (n: number | null) => (n === null ? '—' : `#${String(n).padStart(2, '0')}`);
const minsAgo = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
const errText = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);

export default function PosPage() {
  const supabase = createClient();
  const [tab, setTab] = useState<Tab>('counter');
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [shopName, setShopName] = useState('Chaat Corner Kiosk');
  const [cart, setCart] = useState<Record<number, number>>({});
  const [pay, setPay] = useState<Pay>('CASH');
  const [stockMode, setStockMode] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<QueuedOrder[]>([]);
  const [printer, setPrinter] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const seenPending = useRef<Set<string> | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flash = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast((t) => (t?.text === text ? null : t)), kind === 'err' ? 7000 : 3500);
  }, []);

  const refreshQueue = useCallback(async () => {
    try {
      setQueue(await listQueue());
    } catch {
      /* IndexedDB unavailable */
    }
  }, []);

  const loadMenu = useCallback(async () => {
    const [m, s] = await Promise.all([
      supabase
        .from('menu_items')
        .select('id,name,portion,price,station,service_type,is_available,evening_only')
        .eq('is_active', true)
        .order('sort_order')
        .order('id'),
      supabase.from('app_settings').select('value').eq('key', 'shop_name').maybeSingle(),
    ]);
    if (m.data) setMenu(m.data as MenuItem[]);
    if (s.data?.value) setShopName(s.data.value);
  }, [supabase]);

  const loadOrders = useCallback(async () => {
    const { data, error } = await supabase
      .from('orders')
      .select(ORDER_SELECT)
      .eq('business_date', istToday())
      .in('status', ['PENDING', 'ACCEPTED', 'READY'])
      .order('created_at');
    if (error) return;
    const list = (data ?? []) as unknown as Order[];
    const pendingQr = list.filter((o) => o.status === 'PENDING' && o.source === 'QR' && o.order_items.length > 0);
    if (seenPending.current === null) {
      seenPending.current = new Set(pendingQr.map((o) => o.id));
    } else {
      const fresh = pendingQr.filter((o) => !seenPending.current!.has(o.id));
      if (fresh.length) {
        fresh.forEach((o) => seenPending.current!.add(o.id));
        chime('order');
      }
    }
    setOrders(list);
  }, [supabase]);

  const scheduleReload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => void loadOrders(), 300);
  }, [loadOrders]);

  const fetchOrder = useCallback(
    async (id: string) => {
      const { data } = await supabase.from('orders').select(ORDER_SELECT).eq('id', id).single();
      return (data ?? null) as unknown as Order | null;
    },
    [supabase],
  );

  const toPrint = useCallback(
    (o: Order): PrintOrder => ({
      shopName,
      token: o.token_no,
      ref: shortOrderId(o.id),
      createdAt: new Date(),
      payment: o.payment_method,
      total: num(o.total_amount),
      note: o.note,
      items: o.order_items.map((i) => ({
        name: i.menu_items?.name ?? `Item ${i.menu_item_id}`,
        qty: i.qty,
        price: i.unit_price,
        station: i.station,
      })),
    }),
    [shopName],
  );

  const doPrint = useCallback(
    async (po: PrintOrder, opts?: { customer?: boolean; kot?: boolean }) => {
      try {
        await printBytes(buildReceipt(po, opts));
        return true;
      } catch (e) {
        flash('err', `Print failed: ${errText(e)}`);
        return false;
      }
    },
    [flash],
  );

  const runSync = useCallback(async () => {
    if (!navigator.onLine) return;
    const r = await syncQueue(supabase, async (id) => {
      const o = await fetchOrder(id);
      // Kitchen already got a provisional KOT offline; print final customer token only.
      if (o) await doPrint(toPrint(o), { customer: true, kot: false });
    });
    await refreshQueue();
    if (r.synced) {
      flash('ok', `Synced ${r.synced} offline order${r.synced > 1 ? 's' : ''}`);
      scheduleReload();
    }
    if (r.failed) flash('err', `${r.failed} offline order(s) failed to sync — see queue`);
  }, [supabase, fetchOrder, doPrint, toPrint, refreshQueue, flash, scheduleReload]);

  // Initial load, realtime, connectivity, timers
  useEffect(() => {
    setOnline(navigator.onLine);
    void loadMenu();
    void loadOrders();
    void refreshQueue().then(() => runSync());

    const ch = supabase
      .channel('pos-orders')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, scheduleReload)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, scheduleReload)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'menu_items' }, () => void loadMenu())
      .subscribe();

    const goOnline = () => {
      setOnline(true);
      void runSync();
      void loadOrders();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);

    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const sync = setInterval(() => void runSync(), 30_000);

    return () => {
      void supabase.removeChannel(ch);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('pointerdown', unlock);
      clearInterval(tick);
      clearInterval(sync);
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supabase]);

  // ---------- derived ----------
  const menuById = useMemo(() => new Map(menu.map((m) => [m.id, m])), [menu]);
  const menuGroups = useMemo(() => {
    const keys = [...Object.keys(STATION_LABELS), ...menu.map((m) => m.station).filter((s) => !(s in STATION_LABELS))];
    const unique = Array.from(new Set(keys));
    return unique
      .map((st) => ({ station: st, label: STATION_LABELS[st] ?? st, items: menu.filter((m) => m.station === st) }))
      .filter((g) => g.items.length > 0);
  }, [menu]);
  const inbox = orders.filter((o) => o.status === 'PENDING' && o.source === 'QR' && o.order_items.length > 0);
  const active = orders.filter((o) => o.status === 'ACCEPTED' || o.status === 'READY');
  const cartLines = menu.filter((m) => cart[m.id]).map((m) => ({ item: m, qty: cart[m.id] }));
  const cartTotal = cartLines.reduce((s, l) => s + num(l.item.price) * l.qty, 0);
  const cartUnits = cartLines.reduce((s, l) => s + l.qty, 0);
  const pendingTotal = (o: Order) =>
    o.order_items.reduce((s, i) => s + i.qty * num(i.unit_price ?? menuById.get(i.menu_item_id)?.price), 0);

  // ---------- actions ----------
  const tapItem = async (m: MenuItem) => {
    if (stockMode) {
      const { error } = await supabase.from('menu_items').update({ is_available: !m.is_available }).eq('id', m.id);
      if (error) flash('err', error.message);
      else setMenu((list) => list.map((x) => (x.id === m.id ? { ...x, is_available: !x.is_available } : x)));
      return;
    }
    if (!m.is_available) return;
    setCart((c) => ({ ...c, [m.id]: Math.min((c[m.id] ?? 0) + 1, 50) }));
  };

  const bump = (id: number, d: number) =>
    setCart((c) => {
      const q = (c[id] ?? 0) + d;
      if (q <= 0) {
        const { [id]: _, ...rest } = c;
        return rest;
      }
      return { ...c, [id]: Math.min(q, 50) };
    });

  const queueOffline = async (q: QueuedOrder) => {
    try {
      await enqueue(q);
    } catch (e) {
      flash('err', `Could not save offline: ${errText(e)}`);
      return;
    }
    await refreshQueue();
    await doPrint({
      shopName,
      token: null,
      ref: q.client_ref.replace(/-/g, '').slice(0, 8).toUpperCase(),
      createdAt: new Date(q.created_at),
      payment: q.payment_method,
      total: q.total,
      note: q.note,
      items: q.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price, station: i.station })),
    });
    flash('ok', 'Offline: order saved & KOT printed. Token assigned on sync.');
  };

  const checkoutWalkIn = async () => {
    if (!cartLines.length || busy) return;
    const snapshot = cart;
    const q: QueuedOrder = {
      client_ref: crypto.randomUUID(),
      items: cartLines.map((l) => ({
        menu_item_id: l.item.id,
        qty: l.qty,
        name: l.item.name,
        price: num(l.item.price),
        station: l.item.station,
      })),
      payment_method: pay,
      total: cartTotal,
      note: null,
      created_at: new Date().toISOString(),
    };
    setBusy('walkin');
    setCart({});
    try {
      if (!navigator.onLine) {
        await queueOffline(q);
        return;
      }
      const id = await submitWalkIn(supabase, q);
      const o = await fetchOrder(id);
      if (o) {
        const printed = await doPrint(toPrint(o));
        if (printed) flash('ok', `Token ${tok(o.token_no)} accepted · ${inr(o.total_amount)} ${o.payment_method}`);
      }
      scheduleReload();
    } catch (e) {
      if (isNetworkError(e)) await queueOffline(q);
      else {
        setCart(snapshot);
        flash('err', errText(e));
      }
    } finally {
      setBusy(null);
    }
  };

  const acceptQr = async (o: Order, method: Pay) => {
    setBusy(o.id);
    const { error } = await supabase.rpc('accept_order', { p_order_id: o.id, p_payment_method: method });
    if (error) {
      setBusy(null);
      flash('err', error.message);
      scheduleReload();
      return;
    }
    const fresh = await fetchOrder(o.id);
    if (fresh) {
      const printed = await doPrint(toPrint(fresh));
      if (printed) flash('ok', `Token ${tok(fresh.token_no)} accepted · ${method}`);
    }
    setBusy(null);
    scheduleReload();
  };

  const setStatus = async (o: Order, status: 'READY' | 'SERVED' | 'CANCELLED') => {
    if (status === 'CANCELLED' && !confirm(`Cancel order ${o.token_no ? tok(o.token_no) : shortOrderId(o.id)}?`)) return;
    setBusy(o.id);
    const { error } = await supabase.from('orders').update({ status }).eq('id', o.id);
    if (!error && status === 'READY') await supabase.from('order_items').update({ is_ready: true }).eq('order_id', o.id);
    setBusy(null);
    if (error) flash('err', error.message);
    scheduleReload();
  };

  const reprint = async (o: Order) => {
    if (await doPrint(toPrint(o))) flash('ok', `Reprinted ${tok(o.token_no)}`);
  };

  const onConnectPrinter = async () => {
    try {
      setPrinter(await connectPrinter());
      flash('ok', 'Printer connected');
    } catch (e) {
      flash('err', errText(e));
    }
  };

  const discardQueued = async (q: QueuedOrder) => {
    if (!confirm('Discard this offline order permanently?')) return;
    await removeQueued(q.client_ref);
    await refreshQueue();
  };

  const printerReady = printer !== null && isPrinterConnected();

  const renderQrCard = (o: Order) => {
    const total = pendingTotal(o);
    const age = minsAgo(o.created_at, now);
    return (
      <article
        key={o.id}
        className="rounded-2xl border border-[#EADFD2] border-l-4 border-l-[#E84A0C] bg-[#FAF4EC] p-3.5 shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-sm font-extrabold text-[#331207]">#{shortOrderId(o.id)}</p>
            <p className={`text-xs font-semibold ${age >= 10 ? 'text-[#DC2626]' : 'text-[#6E4F40]'}`}>
              {age} min ago · QR Order
            </p>
          </div>
          <p className="font-display text-xl font-extrabold text-[#E84A0C] tabular-nums">{inr(total)}</p>
        </div>
        <ul className="my-2.5 space-y-1 text-sm text-[#331207]">
          {o.order_items.map((i) => (
            <li key={i.id}>
              <b className="font-extrabold text-[#E84A0C] tabular-nums">{i.qty}×</b>{' '}
              <span className="font-semibold">{i.menu_items?.name ?? i.menu_item_id}</span>
              <span className="text-xs text-[#6E4F40]"> · {STATION_LABELS[i.station]}</span>
            </li>
          ))}
        </ul>
        {o.note && (
          <p className="mb-2.5 rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] px-2.5 py-1.5 text-xs font-semibold text-[#331207]">
            Note: {o.note}
          </p>
        )}
        <div className="space-y-2">
          <button
            disabled={busy === o.id}
            onClick={() => void acceptQr(o, 'UPI')}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#E84A0C] px-3 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
          >
            <Printer className="size-4" /> Accept &amp; Print (UPI)
          </button>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button
              disabled={busy === o.id}
              onClick={() => void acceptQr(o, 'CASH')}
              className="min-h-11 rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-xs font-extrabold text-[#331207] transition-colors duration-150 hover:bg-[#FFFDF9] disabled:opacity-50"
            >
              Cash · Accept &amp; Print
            </button>
            <button
              disabled={busy === o.id}
              onClick={() => void setStatus(o, 'CANCELLED')}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#EADFD2] bg-white px-3 text-[#6E4F40] transition-colors duration-150 hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#DC2626] disabled:opacity-50"
              title="Cancel"
            >
              <Ban className="size-4" />
            </button>
          </div>
        </div>
      </article>
    );
  };

  // ---------- render ----------
  return (
    <div className="flex min-h-dvh flex-col bg-[#FFFDF9] text-[#331207]">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-[#EADFD2] bg-[#FFFDF9]/95 backdrop-blur">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto shrink-0 object-contain" />
            <div className="min-w-0">
              <p className="truncate font-display text-base leading-tight font-extrabold text-[#331207]">
                {shopName} · Counter POS
              </p>
              <p className="flex items-center gap-1.5 text-xs font-medium text-[#6E4F40]">
                {online ? (
                  <Wifi className="size-3.5 text-[#16A34A]" />
                ) : (
                  <CloudOff className="size-3.5 text-[#DC2626]" />
                )}
                <span className={online ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                  {online ? 'Online' : 'Offline'}
                </span>
                {queue.length > 0 && (
                  <span className="ml-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#D97706] tabular-nums">
                    {queue.length} queued
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60 sm:inline-flex"
            >
              Home
            </Link>
            <Link
              href="/kitchen"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
            >
              Kitchen
            </Link>
            {queue.length > 0 && (
              <button
                onClick={() => void runSync()}
                className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] p-2.5 text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
                title="Sync now"
              >
                <RefreshCw className="size-4" />
              </button>
            )}
            <button
              onClick={() => setStockMode((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors duration-150 ${
                stockMode
                  ? 'border-[#DC2626] bg-[#FEE2E2] text-[#DC2626]'
                  : 'border-[#EADFD2] bg-[#FAF4EC] text-[#331207] hover:bg-[#EADFD2]/60'
              }`}
              title="Sold-out mode"
            >
              <PackageX className="size-4" />
              <span className="hidden sm:inline">86 Stock</span>
            </button>
            {supportsWebBluetooth() ? (
              <button
                onClick={onConnectPrinter}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors duration-150 ${
                  printerReady
                    ? 'border-[#16A34A]/40 bg-[#DCFCE7] text-[#16A34A]'
                    : 'border-[#EADFD2] bg-[#FAF4EC] text-[#331207] hover:bg-[#EADFD2]/60'
                }`}
              >
                {printerReady ? <Bluetooth className="size-4" /> : <BluetoothOff className="size-4" />}
                <span className="hidden sm:inline">{printerReady ? printerName() : 'Printer'}</span>
              </button>
            ) : (
              <span className="rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-2 text-xs font-semibold text-[#6E4F40]">
                {isAndroid() ? 'RawBT' : 'No BT'}
              </span>
            )}
          </div>
        </div>

        <nav className="grid grid-cols-3 border-t border-[#EADFD2] bg-[#FAF4EC]/70 text-sm font-bold">
          {(
            [
              ['counter', 'Counter', ShoppingCart, cartUnits],
              ['inbox', 'QR Inbox', Inbox, inbox.length],
              ['active', 'Active', BellRing, active.length],
            ] as const
          ).map(([key, label, Icon, count]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex min-h-12 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 transition-colors duration-150 ${
                tab === key
                  ? 'border-[#E84A0C] bg-[#FFFDF9] text-[#E84A0C]'
                  : 'border-transparent text-[#6E4F40] hover:text-[#331207]'
              }`}
            >
              <Icon className="size-4" /> {label}
              {count > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-extrabold text-white tabular-nums ${
                    key === 'inbox' ? 'animate-pulse bg-[#E84A0C]' : 'bg-[#331207]'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {toast && (
        <div
          className={`fixed inset-x-3 top-28 z-30 mx-auto max-w-md rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-sm ${
            toast.kind === 'ok' ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
          }`}
          onClick={() => setToast(null)}
        >
          {toast.text}
        </div>
      )}

      {/* Counter */}
      {tab === 'counter' && (
        <div className="flex flex-1 flex-col lg:flex-row">
          <section className="min-w-0 flex-1 space-y-5 p-3 pb-60 sm:p-4 lg:pb-6">
            {stockMode && (
              <p className="rounded-xl border border-[#DC2626]/30 bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-bold text-[#DC2626]">
                Sold-out mode active: tap any item tile below to toggle availability.
              </p>
            )}

            {menuGroups.map((group) => {
              const accent = STATION_TOP_ACCENT[group.station] ?? 'border-t-[#E84A0C]';
              return (
                <div key={group.station} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xs font-extrabold tracking-wider text-[#6E4F40] uppercase">
                      {group.label}
                    </h2>
                    <span className="text-[11px] font-semibold text-[#6E4F40] tabular-nums">
                      {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                    {group.items.map((m) => {
                      const q = cart[m.id] ?? 0;
                      return (
                        <button
                          key={m.id}
                          onClick={() => void tapItem(m)}
                          className={`relative flex min-h-[88px] flex-col justify-between rounded-2xl border border-t-4 p-3 text-left shadow-sm transition-colors duration-150 ${accent} ${
                            !m.is_available
                              ? 'border-[#EADFD2] bg-[#FAF4EC] opacity-50'
                              : q > 0
                                ? 'border-[#E84A0C] bg-[#FAF4EC] ring-2 ring-[#E84A0C]'
                                : 'border-[#EADFD2] bg-white hover:bg-[#FAF4EC]/60'
                          }`}
                        >
                          <div className="pr-5">
                            <span className="block font-display text-sm leading-snug font-extrabold text-[#331207]">
                              {m.name}
                            </span>
                            <span className="mt-0.5 block text-[11px] font-medium text-[#6E4F40]">{m.portion}</span>
                          </div>
                          <div className="mt-2.5 flex items-end justify-between gap-1">
                            <span className="text-base font-extrabold text-[#E84A0C] tabular-nums">
                              {inr(m.price)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold tracking-wide uppercase ${
                                m.service_type === 'EXPRESS'
                                  ? 'bg-[#F57C1F] text-white'
                                  : 'border border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40]'
                              }`}
                            >
                              {m.evening_only ? '5PM ' : ''}
                              {m.service_type}
                            </span>
                          </div>
                          {!m.is_available && (
                            <span className="absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-lg bg-[#FEE2E2] py-0.5 text-center text-xs font-extrabold text-[#DC2626]">
                              SOLD OUT
                            </span>
                          )}
                          {q > 0 && (
                            <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-[#E84A0C] text-xs font-extrabold text-white shadow-sm tabular-nums">
                              {q}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {queue.length > 0 && (
              <details className="rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-3.5 text-sm">
                <summary className="cursor-pointer font-bold text-[#331207] tabular-nums">
                  Offline Queue ({queue.length})
                </summary>
                <ul className="mt-2.5 space-y-2">
                  {queue.map((q) => (
                    <li
                      key={q.client_ref}
                      className="flex items-start justify-between gap-2 rounded-xl border border-[#EADFD2] bg-white px-3 py-2"
                    >
                      <span className="text-xs text-[#331207]">
                        <b className="font-mono font-extrabold">{q.client_ref.slice(0, 8).toUpperCase()}</b> ·{' '}
                        <span className="font-bold text-[#E84A0C] tabular-nums">{inr(q.total)}</span>{' '}
                        {q.payment_method} · {q.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                        {q.last_error && <span className="mt-0.5 block text-xs text-[#DC2626]">{q.last_error}</span>}
                      </span>
                      <button
                        onClick={() => void discardQueued(q)}
                        className="p-1 text-[#6E4F40] transition-colors duration-150 hover:text-[#DC2626]"
                        title="Discard"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          {/* Desktop Incoming QR Sidebar */}
          <aside className="hidden xl:flex xl:h-[calc(100dvh-6.75rem)] xl:w-80 xl:shrink-0 xl:flex-col xl:border-l xl:border-[#EADFD2] xl:bg-[#FAF4EC] xl:p-3.5">
            <div className="mb-3 flex items-center justify-between rounded-xl border-l-4 border-l-[#E84A0C] bg-white px-3 py-2.5 shadow-sm">
              <div className="flex items-center gap-2">
                <Inbox className="size-4 text-[#E84A0C]" />
                <span className="font-display text-sm font-extrabold text-[#331207]">Incoming QR Orders</span>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-extrabold tabular-nums ${
                  inbox.length > 0 ? 'animate-pulse bg-[#E84A0C] text-white' : 'bg-[#FAF4EC] text-[#6E4F40]'
                }`}
              >
                {inbox.length}
              </span>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
              {inbox.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#EADFD2] bg-[#FFFDF9] px-4 py-10 text-center text-xs font-medium text-[#6E4F40]">
                  Listening for live customer QR orders…
                </div>
              ) : (
                inbox.map((o) => renderQrCard(o))
              )}
            </div>
          </aside>

          {/* Walk-in Cart & Checkout */}
          <aside className="fixed inset-x-0 bottom-0 z-10 border-t border-[#EADFD2] bg-white p-3 shadow-sm lg:sticky lg:top-[6.75rem] lg:h-[calc(100dvh-6.75rem)] lg:w-80 lg:shrink-0 lg:border-t-0 lg:border-l lg:p-3.5">
            <div className="flex h-full flex-col">
              <div className="mb-2 hidden items-center justify-between border-b border-[#EADFD2] pb-2 lg:flex">
                <span className="font-display text-sm font-extrabold text-[#331207]">Walk-In Ticket</span>
                <span className="text-xs font-bold text-[#6E4F40] tabular-nums">{cartUnits} items</span>
              </div>

              <ul className="max-h-28 space-y-1.5 overflow-y-auto text-sm lg:max-h-none lg:flex-1">
                {cartLines.length === 0 && (
                  <li className="py-3 text-center text-xs font-medium text-[#6E4F40]">
                    Tap station tiles to build a walk-in order
                  </li>
                )}
                {cartLines.map(({ item, qty }) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF4EC] px-2.5 py-1.5"
                  >
                    <span className="min-w-0 flex-1 truncate font-semibold text-[#331207]">{item.name}</span>
                    <span className="flex items-center gap-1">
                      <button
                        onClick={() => bump(item.id, -1)}
                        className="flex size-7 items-center justify-center rounded-lg border border-[#EADFD2] bg-white text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/50"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-6 text-center font-extrabold text-[#331207] tabular-nums">{qty}</span>
                      <button
                        onClick={() => bump(item.id, 1)}
                        className="flex size-7 items-center justify-center rounded-lg border border-[#EADFD2] bg-white text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/50"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </span>
                    <span className="w-14 text-right font-bold text-[#E84A0C] tabular-nums">
                      {inr(num(item.price) * qty)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {(['CASH', 'UPI'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setPay(m)}
                    className={`min-h-11 rounded-xl border-2 py-2 text-sm font-extrabold transition-colors duration-150 ${
                      pay === m
                        ? 'border-[#331207] bg-[#331207] text-white'
                        : 'border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40] hover:text-[#331207]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 flex gap-2">
                {cartLines.length > 0 && (
                  <button
                    onClick={() => setCart({})}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 text-[#6E4F40] transition-colors duration-150 hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                    title="Clear"
                  >
                    <Trash2 className="size-4" />
                  </button>
                )}
                <button
                  disabled={!cartLines.length || busy === 'walkin'}
                  onClick={() => void checkoutWalkIn()}
                  className="flex min-h-12 flex-1 items-center justify-between rounded-xl bg-[#E84A0C] px-4 py-3 font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-40"
                >
                  <span className="inline-flex items-center gap-2 text-sm">
                    <Printer className="size-5" /> {busy === 'walkin' ? 'Working…' : 'Accept & Print'}
                  </span>
                  <span className="text-base tabular-nums">{inr(cartTotal)}</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* QR Inbox */}
      {tab === 'inbox' && (
        <section className="grid gap-3.5 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
          {inbox.length === 0 && (
            <p className="col-span-full rounded-2xl border border-dashed border-[#EADFD2] bg-[#FAF4EC] py-16 text-center text-sm font-semibold text-[#6E4F40]">
              No incoming QR orders waiting
            </p>
          )}
          {inbox.map((o) => renderQrCard(o))}
        </section>
      )}

      {/* Active */}
      {tab === 'active' && (
        <section className="grid gap-3.5 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
          {active.length === 0 && (
            <p className="col-span-full rounded-2xl border border-dashed border-[#EADFD2] bg-[#FAF4EC] py-16 text-center text-sm font-semibold text-[#6E4F40]">
              No active orders right now
            </p>
          )}
          {active.map((o) => {
            const readyCount = o.order_items.filter((i) => i.is_ready).length;
            return (
              <article
                key={o.id}
                className={`rounded-2xl border-2 bg-white p-4 shadow-sm ${
                  o.status === 'READY' ? 'border-[#16A34A]' : 'border-[#EADFD2]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-display text-3xl font-extrabold text-[#331207] tabular-nums">{tok(o.token_no)}</p>
                  <div className="text-right text-xs text-[#6E4F40]">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                        o.status === 'READY'
                          ? 'bg-[#DCFCE7] text-[#16A34A]'
                          : 'bg-[#FEF3C7] text-[#D97706]'
                      }`}
                    >
                      {o.status}
                    </span>
                    <p className="mt-1 font-semibold tabular-nums">
                      {o.source} · {o.payment_method} · {inr(o.total_amount)}
                    </p>
                    <p className="tabular-nums">
                      {readyCount}/{o.order_items.length} lines ready · {minsAgo(o.created_at, now)}m
                    </p>
                  </div>
                </div>
                <ul className="my-3 space-y-1 text-sm text-[#331207]">
                  {o.order_items.map((i) => (
                    <li key={i.id} className={i.is_ready ? 'text-[#6E4F40]/60 line-through' : 'font-semibold'}>
                      <b className="font-extrabold text-[#E84A0C] tabular-nums">{i.qty}×</b>{' '}
                      {i.menu_items?.name ?? i.menu_item_id}
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  {o.status === 'ACCEPTED' ? (
                    <button
                      disabled={busy === o.id}
                      onClick={() => void setStatus(o, 'READY')}
                      className="min-h-12 flex-1 rounded-xl bg-[#16A34A] py-2.5 text-sm font-extrabold text-white transition-colors duration-150 hover:bg-[#15803D] disabled:opacity-50"
                    >
                      <Check className="mr-1 inline size-4" /> Mark Ready
                    </button>
                  ) : (
                    <button
                      disabled={busy === o.id}
                      onClick={() => void setStatus(o, 'SERVED')}
                      className="min-h-12 flex-1 rounded-xl bg-[#331207] py-2.5 text-sm font-extrabold text-white transition-colors duration-150 hover:bg-[#220C05] disabled:opacity-50"
                    >
                      Served
                    </button>
                  )}
                  <button
                    onClick={() => void reprint(o)}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3.5 text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
                    title="Reprint"
                  >
                    <Printer className="size-4" />
                  </button>
                  <button
                    disabled={busy === o.id}
                    onClick={() => void setStatus(o, 'CANCELLED')}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3.5 text-[#6E4F40] transition-colors duration-150 hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#DC2626]"
                    title="Cancel"
                  >
                    <Ban className="size-4" />
                  </button>
                </div>
              </article>
            );
          })}
          <p className="col-span-full pt-2 text-center text-xs font-medium text-[#6E4F40]">
            Kitchen screens:{' '}
            {Object.entries(STATION_LABELS).map(([k, v], i) => (
              <span key={k}>
                {i > 0 && ' · '}
                <Link
                  href={`/kitchen/${k}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#E84A0C] underline hover:text-[#CC3D06]"
                >
                  {v}
                </Link>
              </span>
            ))}
          </p>
        </section>
      )}
    </div>
  );
}
