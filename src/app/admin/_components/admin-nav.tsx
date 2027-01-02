'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChefHat, Database, ExternalLink, LayoutDashboard, ShoppingBag, Users, Wallet } from 'lucide-react';

const LINKS = [
  { href: '/admin', label: 'P&L Dashboard', icon: LayoutDashboard },
  { href: '/admin/recipes', label: 'Menu Cards & Recipes', icon: ChefHat },
  { href: '/admin/master', label: 'Master Data', icon: Database },
  { href: '/admin/purchases', label: 'Bazaar Purchases', icon: ShoppingBag },
  { href: '/admin/staff', label: 'Staff & Payroll', icon: Users },
  { href: '/admin/cash-closing', label: 'Cash Closing', icon: Wallet },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1.5 overflow-x-auto px-3 pb-3 md:flex-col md:px-3 md:pb-4">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = href === '/admin' ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors duration-150 ${
              active
                ? 'bg-[#E84A0C] text-white shadow-sm'
                : 'text-[#EADFD2] hover:bg-[#220C05] hover:text-white'
            }`}
          >
            <Icon className="size-4 shrink-0" /> {label}
          </Link>
        );
      })}
      <Link
        href="/kitchen"
        target="_blank"
        rel="noopener noreferrer"
        className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#6E4F40]/40 bg-[#220C05]/60 px-3 py-2 text-xs font-bold text-[#EADFD2] transition-colors duration-150 hover:bg-[#220C05] hover:text-white md:mt-2"
      >
        <span className="inline-flex items-center gap-2.5">
          <ChefHat className="size-3.5 shrink-0 text-[#F57C1F]" /> Kitchen KDS
        </span>
        <ExternalLink className="size-3 shrink-0 opacity-70" />
      </Link>
      <Link
        href="/"
        target="_blank"
        rel="noopener noreferrer"
        className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-[#6E4F40]/40 bg-[#220C05]/60 px-3 py-2 text-xs font-bold text-[#F57C1F] transition-colors duration-150 hover:bg-[#220C05] hover:text-white"
      >
        <span className="inline-flex items-center gap-2.5">
          <ExternalLink className="size-3.5 shrink-0" /> Live Home Page
        </span>
      </Link>
    </nav>
  );
}
