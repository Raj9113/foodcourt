import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Next.js 16 "proxy" (formerly middleware): refreshes the Supabase session
// and enforces role-based access to staff/owner routes.
const OWNER_PREFIXES = ['/admin'];
const STAFF_PREFIXES = ['/pos', '/kitchen'];

const matches = (path: string, prefixes: string[]) =>
  prefixes.some((p) => path === p || path.startsWith(`${p}/`));

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Must run before any auth decision: validates & refreshes the session.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const needsOwner = matches(path, OWNER_PREFIXES);
  const needsStaff = needsOwner || matches(path, STAFF_PREFIXES);

  if (!needsStaff) return response;

  const redirectTo = (target: string, withNext = false) => {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = withNext ? `?next=${encodeURIComponent(path + request.nextUrl.search)}` : '';
    const res = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!user) return redirectTo('/login', true);

  const { data: role } = await supabase.rpc('current_app_role');

  if (!role) return redirectTo('/login', true);
  if (needsOwner && role !== 'owner') return redirectTo('/pos');

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|icons/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|mp3|wav)$).*)',
  ],
};
