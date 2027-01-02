import { redirect } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { createClient, getAppRole } from '@/lib/supabase/server';
import AdminNav from './_components/admin-nav';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Defence in depth: proxy.ts already gates /admin; RLS gates the data.
  const role = await getAppRole();
  if (role !== 'owner') redirect(role ? '/pos' : '/login?next=/admin');

  async function signOut() {
    'use server';
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect('/login');
  }

  return (
    <div className="min-h-dvh bg-[#FFFDF9] text-[#331207] md:flex">
      <aside className="border-b border-[#220C05] bg-[#331207] text-[#EADFD2] md:sticky md:top-0 md:flex md:h-dvh md:w-60 md:shrink-0 md:flex-col md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:block md:px-4 md:pt-5 md:pb-4">
          <div className="flex items-center gap-2.5 md:block">
            <div className="inline-flex items-center rounded-xl bg-[#FFFDF9] px-3 py-1.5 shadow-sm">
              <img src="/logo.png" alt="Bite Rushh Cafe" className="h-8 w-auto object-contain" />
            </div>
            <div className="md:mt-3">
              <p className="text-[11px] font-bold tracking-wider text-[#F57C1F] uppercase">Owner Portal</p>
              <p className="font-display text-base font-extrabold text-white">Bite Rushh Cafe</p>
            </div>
          </div>
          <form action={signOut} className="md:hidden">
            <button className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#EADFD2] transition-colors duration-150 hover:bg-[#220C05] hover:text-white">
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
        <div className="md:flex-1">
          <AdminNav />
        </div>
        <form action={signOut} className="hidden border-t border-[#220C05] p-3 md:block">
          <button className="inline-flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-[#EADFD2] transition-colors duration-150 hover:bg-[#220C05] hover:text-white">
            <LogOut className="size-4" /> Sign out
          </button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 bg-[#FFFDF9] p-4 md:p-6">{children}</main>
    </div>
  );
}
