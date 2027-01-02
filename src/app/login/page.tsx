'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, Mail } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

function LoginForm() {
  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);

    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (signInErr) {
      setBusy(false);
      return setError(signInErr.message);
    }

    const { data: role, error: roleErr } = await supabase.rpc('current_app_role');
    if (roleErr || !role) {
      await supabase.auth.signOut();
      setBusy(false);
      return setError('This account is not on the staff allowlist (app_users).');
    }

    const fallback = role === 'owner' ? '/admin' : '/pos';
    const target = nextPath && nextPath.startsWith('/') ? nextPath : fallback;
    router.replace(target);
    router.refresh();
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <p className="rounded-xl border border-[#DC2626]/20 bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#DC2626]">
          {error}
        </p>
      )}

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[#6E4F40] uppercase">Email</span>
        <div className="relative">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#6E4F40]" />
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="biterushh@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-12 w-full rounded-xl border border-[#EADFD2] bg-[#FAF4EC] pr-3.5 pl-10 text-sm font-medium text-[#331207] placeholder:text-[#6E4F40]/60 focus:border-[#E84A0C] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>
      </label>

      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold tracking-wide text-[#6E4F40] uppercase">Password</span>
        <div className="relative">
          <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#6E4F40]" />
          <input
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="min-h-12 w-full rounded-xl border border-[#EADFD2] bg-[#FAF4EC] pr-3.5 pl-10 text-sm font-medium text-[#331207] placeholder:text-[#6E4F40]/60 focus:border-[#E84A0C] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>
      </label>

      <button
        type="submit"
        disabled={busy}
        className="min-h-12 w-full rounded-xl bg-[#E84A0C] px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors duration-150 hover:bg-[#CC3D06] disabled:opacity-50"
      >
        {busy ? 'Signing in…' : 'Sign In to Counter & Admin'}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FFFDF9] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-[#EADFD2] bg-[#FFFFFF] p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 inline-flex items-center justify-center rounded-2xl border border-[#EADFD2] bg-[#FAF4EC] px-4 py-2.5">
            <img src="/logo.png" alt="Bite Rushh Cafe" className="h-12 w-auto object-contain" />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#331207]">Staff &amp; Owner Login</h1>
          <p className="mt-1 text-sm text-[#6E4F40]">Bite Rushh Cafe · POS, Kitchen &amp; P&amp;L</p>
        </div>

        <Suspense fallback={<div className="py-6 text-center text-sm text-[#6E4F40]">Loading…</div>}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
