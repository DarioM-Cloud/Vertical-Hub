import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';
import { canOpen } from '@/lib/roles';
import { SESSION_COOKIE } from '@/lib/session-cookie';

// First gate for signed-in pages (docs/design.md §5.1). It checks the cookie's signature, expiry and,
// for admin routes, the role claim, and answers with a real HTTP redirect before anything renders.
// Admin layouts check the role and revocation again on the server, so this is not the only gate.
export async function proxy(request) {
  const { pathname, search, searchParams } = request.nextUrl;

  // Other people's profiles (/perfil?id=…) stay public until they move to /escaladores/[id] (§7.1).
  if (pathname === '/perfil' && searchParams.has('id')) {
    return NextResponse.next();
  }

  const value = request.cookies.get(SESSION_COOKIE)?.value;
  if (value) {
    let session = null;
    try {
      session = await adminAuth().verifySessionCookie(value);
    } catch {
      // Expired or invalid: fall through to the login redirect.
    }
    if (session) {
      return canOpen(pathname, session)
        ? NextResponse.next()
        : NextResponse.redirect(new URL('/', request.url));
    }
  }

  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('next', `${pathname}${search}`);
  const response = NextResponse.redirect(loginUrl);
  if (value) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  matcher: [
    '/admin',
    '/admin/:path*',
    '/admin-roco',
    '/admin-roles',
    '/admin-fotos',
    '/seed',
    '/perfil',
    '/ajustes',
  ],
};
