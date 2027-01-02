'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  LayoutDashboard,
  Pencil,
  QrCode,
  Search,
  ShoppingBag,
  Sparkles,
  Tv,
  Zap,
} from 'lucide-react';
import { STATION_LABELS, inr } from '@/lib/format';
import DishVisual from '@/components/dish-visual';

export type HomeMenuItem = {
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

type FilterKey = 'ALL' | 'EXPRESS' | 'LIVE' | 'chaat_bhunja' | 'halwai_fry' | 'express_chai' | 'wok_counter';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'ALL', label: 'All Dishes' },
  { key: 'EXPRESS', label: '⚡ Express' },
  { key: 'LIVE', label: '🔥 Live Counter' },
  { key: 'chaat_bhunja', label: 'Chaat & Bhunja' },
  { key: 'halwai_fry', label: 'Halwai & Fry' },
  { key: 'express_chai', label: 'Chai & Sweets' },
  { key: 'wok_counter', label: 'Evening Wok' },
];

export default function HomeShowcase(props: {
  items: HomeMenuItem[];
  shopName: string;
  eveningStart: string;
  eveningEnd: string;
  nowHHMM: string;
  isOwner: boolean;
}) {
  const { items, shopName, eveningStart, eveningEnd, nowHHMM, isOwner } = props;
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [query, setQuery] = useState('');

  const isEveningOpen = nowHHMM >= eveningStart && nowHHMM <= eveningEnd;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      const matchTab =
        filter === 'ALL'
          ? true
          : filter === 'EXPRESS' || filter === 'LIVE'
            ? it.service_type === filter
            : it.station === filter;
      if (!matchTab) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.description ?? '').toLowerCase().includes(q) ||
        it.portion.toLowerCase().includes(q)
      );
    });
  }, [items, filter, query]);

  const expressCount = items.filter((i) => i.service_type === 'EXPRESS').length;

  return (
    <div className="min-h-dvh bg-[#FFFDF9] text-[#331207]">
      {/* Sticky Branded Header */}
      <header className="sticky top-0 z-30 border-b border-[#EADFD2] bg-[#FFFDF9]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto shrink-0 object-contain sm:h-10" />
            <div className="min-w-0">
              <p className="truncate font-display text-lg leading-tight font-extrabold text-[#331207]">
                {shopName}
              </p>
              <p className="hidden truncate text-xs font-medium text-[#6E4F40] sm:block">
                Fresh, hot, zero-wait street cafe
              </p>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/display"
              className="hidden items-center gap-1.5 rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60 sm:inline-flex"
            >
              <Tv className="size-3.5 text-[#E84A0C]" /> Live Tokens
            </Link>
            <Link
              href="/admin/recipes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-3 py-2 text-xs font-bold text-[#331207] transition-colors duration-150 hover:bg-[#EADFD2]/60"
              title="Manage menu cards, photos & prices in Dashboard"
            >
              <LayoutDashboard className="size-3.5 text-[#E84A0C]" />
              <span>{isOwner ? 'Edit Cards' : 'Dashboard'}</span>
            </Link>
            <Link
              href="/menu"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#E84A0C] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] sm:px-4 sm:text-sm"
            >
              <ShoppingBag className="size-4" /> Order Now
            </Link>
          </div>
        </div>
      </header>

      {/* Owner Quick-Edit Banner when logged in as Owner */}
      {isOwner && (
        <div className="border-b border-[#E84A0C]/20 bg-[#FAF4EC]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
            <span className="font-semibold text-[#331207]">
              <b className="text-[#E84A0C]">Owner Mode:</b> Tap <b>Edit</b> on any card below to change its image,
              name, description, or ₹ price.
            </span>
            <Link
              href="/admin/recipes"
              className="font-extrabold text-[#E84A0C] underline hover:text-[#CC3D06]"
            >
              Open Full Menu Editor →
            </Link>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-4 pb-24 sm:space-y-8 sm:px-6 sm:pt-6 sm:pb-16">
        {/* Appetizing Mobile-First Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl border border-[#220C05] bg-[#331207] px-5 py-7 text-[#FFFDF9] shadow-sm sm:px-10 sm:py-10">
          <div
            className="pointer-events-none absolute -top-20 -right-16 size-72 rounded-full bg-[#E84A0C]/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 -left-16 size-64 rounded-full bg-[#F57C1F]/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative grid items-center gap-6 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="space-y-4">
              <div className="inline-flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F57C1F] px-3 py-1 text-[11px] font-extrabold tracking-wider text-white uppercase">
                  <Zap className="size-3.5" /> Fresh · Hot · Zero-Wait
                </span>
                <span className="rounded-full border border-[#6E4F40]/60 bg-[#220C05]/80 px-3 py-1 text-[11px] font-bold text-[#EADFD2] tabular-nums">
                  {items.length} Signature Items · {expressCount} Express Ready
                </span>
              </div>

              <h1 className="font-display text-3xl leading-[1.12] font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                Crisp Chaat, Piping Hot Samosas &amp; Kadak Kulhad Chai.
              </h1>

              <p className="max-w-xl text-sm leading-relaxed text-[#EADFD2] sm:text-base">
                Order straight from your phone, pay via instant zero-fee UPI or cash at the counter, and track your
                live token without standing in line.
              </p>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link
                  href="/menu"
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#E84A0C] px-5 py-3 text-sm font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] sm:flex-none"
                >
                  <QrCode className="size-4" /> Start Mobile Order <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="/display"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#6E4F40]/60 bg-[#220C05] px-4 py-3 text-sm font-bold text-[#FFFDF9] transition-colors duration-150 hover:border-[#F57C1F]"
                >
                  <Tv className="size-4 text-[#F57C1F]" /> Token Board
                </Link>
              </div>
            </div>

            {/* Right Highlight Card on Desktop / Compact Strip on Mobile */}
            <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-[#6E4F40]/40 bg-[#220C05]/85 p-3.5 text-center sm:p-4 lg:grid-cols-1 lg:text-left">
              <div className="rounded-xl bg-[#331207]/90 p-2.5 sm:p-3">
                <p className="text-[11px] font-bold tracking-wider text-[#F57C1F] uppercase">Starting At</p>
                <p className="mt-0.5 font-display text-xl font-extrabold text-white tabular-nums sm:text-2xl">
                  {items.length ? inr(Math.min(...items.map((x) => Number(x.price)))) : inr(15)}
                </p>
              </div>
              <div className="rounded-xl bg-[#331207]/90 p-2.5 sm:p-3">
                <p className="text-[11px] font-bold tracking-wider text-[#22C55E] uppercase">Express Lane</p>
                <p className="mt-0.5 font-display text-sm font-extrabold text-white sm:text-base">
                  Under 2 Mins
                </p>
              </div>
              <div className="rounded-xl bg-[#331207]/90 p-2.5 sm:p-3">
                <p className="text-[11px] font-bold tracking-wider text-[#EADFD2] uppercase">Evening Wok</p>
                <p className="mt-0.5 font-display text-xs font-extrabold text-white tabular-nums sm:text-sm">
                  {eveningStart}–{eveningEnd} IST
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Search + Touch-Friendly Category Filter Pills */}
        <section className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">
                Our Fresh Menu
              </h2>
              <p className="text-xs font-medium text-[#6E4F40]">
                Tap any dish card to add it straight to your mobile order
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#6E4F40]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chaat, samosa, chai…"
                className="min-h-11 w-full rounded-xl border border-[#EADFD2] bg-[#FAF4EC] pr-3.5 pl-10 text-sm font-medium text-[#331207] placeholder:text-[#6E4F40]/70 focus:border-[#E84A0C] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {FILTERS.map((t) => {
              const active = filter === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setFilter(t.key)}
                  className={`min-h-10 shrink-0 rounded-full px-4 py-2 text-xs font-extrabold transition-colors duration-150 ${
                    active
                      ? 'bg-[#331207] text-white shadow-sm'
                      : 'border border-[#EADFD2] bg-[#FAF4EC] text-[#6E4F40] hover:text-[#331207]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Responsive Dish Cards Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#EADFD2] bg-[#FAF4EC] px-6 py-16 text-center">
            <p className="font-display text-lg font-extrabold text-[#331207]">No matching dishes found</p>
            <p className="mt-1 text-sm text-[#6E4F40]">Try clearing your search or switching category tabs.</p>
            <button
              onClick={() => {
                setFilter('ALL');
                setQuery('');
              }}
              className="mt-4 rounded-xl bg-[#E84A0C] px-4 py-2.5 text-xs font-extrabold text-white hover:bg-[#CC3D06]"
            >
              Show All Dishes
            </button>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
            {filtered.map((it) => {
              const eveningLocked = it.evening_only && !isEveningOpen;
              const disabled = !it.is_available || eveningLocked;

              return (
                <article
                  key={it.id}
                  className={`group flex flex-col overflow-hidden rounded-2xl border border-[#EADFD2] bg-white shadow-sm transition-colors duration-150 hover:border-[#E84A0C]/50 ${
                    disabled ? 'opacity-80' : ''
                  }`}
                >
                  {/* Card Visual / Photo Header */}
                  <div className="relative">
                    <DishVisual
                      name={it.name}
                      code={it.code}
                      station={it.station}
                      imageUrl={it.image_url}
                      className="h-48 w-full sm:h-52"
                    />

                    {/* Top-left service badge */}
                    <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                      {it.service_type === 'EXPRESS' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F57C1F] px-3 py-1 text-[10px] font-extrabold tracking-wider text-white uppercase shadow-sm">
                          ⚡ EXPRESS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#331207]/90 px-3 py-1 text-[10px] font-extrabold tracking-wider text-white uppercase shadow-sm backdrop-blur">
                          🔥 LIVE COUNTER
                        </span>
                      )}
                    </div>

                    {/* Top-right status + Owner quick-edit pill */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      {!it.is_available ? (
                        <span className="rounded-full bg-[#FEE2E2] px-2.5 py-1 text-[10px] font-extrabold text-[#DC2626] uppercase shadow-sm">
                          Sold Out
                        </span>
                      ) : it.evening_only ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[10px] font-extrabold text-[#D97706] shadow-sm tabular-nums">
                          <Clock className="size-3" /> {eveningStart}–{eveningEnd}
                        </span>
                      ) : null}

                      <Link
                        href={`/admin/recipes?edit=${it.id}`}
                        className={`inline-flex items-center gap-1 rounded-full border border-[#EADFD2] bg-[#FFFDF9]/95 px-2.5 py-1 text-[11px] font-extrabold text-[#331207] shadow-sm backdrop-blur transition-colors duration-150 hover:border-[#E84A0C] hover:text-[#E84A0C] ${
                          isOwner ? '' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                        }`}
                        title="Edit card image, price, name & description in Dashboard"
                      >
                        <Pencil className="size-3" /> Edit
                      </Link>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold tracking-wider text-[#F57C1F] uppercase">
                          {STATION_LABELS[it.station] ?? it.station}
                        </span>
                        <span className="shrink-0 rounded-full border border-[#EADFD2] bg-[#FAF4EC] px-2.5 py-0.5 text-xs font-bold text-[#6E4F40]">
                          {it.portion}
                        </span>
                      </div>

                      <h3 className="mt-1 font-display text-xl leading-snug font-extrabold text-[#331207]">
                        {it.name}
                      </h3>

                      <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#6E4F40]">
                        {it.description ||
                          `Freshly prepared ${it.name.toLowerCase()} (${it.portion}) served hot from our ${(STATION_LABELS[it.station] ?? 'kiosk').toLowerCase()} counter.`}
                      </p>
                    </div>

                    {/* Price & Order CTA */}
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#EADFD2]/80 pt-3.5">
                      <div>
                        <span className="block text-[10px] font-bold tracking-wider text-[#6E4F40] uppercase">
                          Price
                        </span>
                        <span className="font-display text-2xl font-extrabold text-[#E84A0C] tabular-nums">
                          {inr(it.price)}
                        </span>
                      </div>

                      {!it.is_available ? (
                        <span className="inline-flex min-h-11 items-center rounded-xl border border-[#EADFD2] bg-[#FAF4EC] px-4 py-2 text-xs font-bold text-[#6E4F40]">
                          Sold Out
                        </span>
                      ) : eveningLocked ? (
                        <span className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] px-3.5 py-2 text-xs font-bold text-[#D97706] tabular-nums">
                          <Clock className="size-3.5" /> Opens {eveningStart}
                        </span>
                      ) : (
                        <Link
                          href={`/menu?add=${it.id}`}
                          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#E84A0C] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] sm:text-sm"
                        >
                          <Sparkles className="size-3.5" /> + Order
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {/* Mobile Floating Quick-Order Pill */}
      <div className="fixed inset-x-4 bottom-4 z-20 sm:hidden">
        <Link
          href="/menu"
          className="flex min-h-12 w-full items-center justify-between rounded-2xl bg-[#E84A0C] px-4 py-3.5 text-sm font-extrabold text-white shadow-md transition-colors duration-150 hover:bg-[#CC3D06]"
        >
          <span className="inline-flex items-center gap-2">
            <ShoppingBag className="size-4" /> Open QR Menu &amp; Cart
          </span>
          <span className="inline-flex items-center gap-1">
            Order Now <ArrowRight className="size-4" />
          </span>
        </Link>
      </div>

      {/* Footer with Direct Dashboard Management Links */}
      <footer className="border-t border-[#EADFD2] bg-[#FAF4EC] px-4 py-8 pb-24 sm:px-6 sm:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt={shopName} className="h-9 w-auto object-contain" />
            <div>
              <p className="font-display text-base font-extrabold text-[#331207]">{shopName}</p>
              <p className="text-xs text-[#6E4F40]">Fresh Indian street food, chaat &amp; kulhad chai</p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <Link
              href="/menu"
              className="rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-[#331207] transition-colors duration-150 hover:border-[#E84A0C]"
            >
              QR Menu
            </Link>
            <Link
              href="/display"
              className="rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-[#331207] transition-colors duration-150 hover:border-[#E84A0C]"
            >
              Live Token Board
            </Link>
            <Link
              href="/pos"
              className="rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-[#331207] transition-colors duration-150 hover:border-[#E84A0C]"
            >
              Counter POS
            </Link>
            <Link
              href="/kitchen"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#EADFD2] bg-white px-3 py-2 text-[#331207] transition-colors duration-150 hover:border-[#E84A0C]"
            >
              Kitchen KDS
            </Link>
            <Link
              href="/admin/recipes"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#331207] px-3.5 py-2 text-white transition-colors duration-150 hover:bg-[#220C05]"
            >
              <LayoutDashboard className="size-3.5 text-[#F57C1F]" /> Edit Menu Cards in Dashboard
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
