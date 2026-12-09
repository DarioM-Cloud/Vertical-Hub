import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';
import { isSameOrigin } from '@/lib/same-origin';
import { SESSION_COOKIE } from '@/lib/session-cookie';

// Clears the cookie and revokes the user's refresh tokens, so a copied cookie stops working too.
export async function POST(request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const value = request.cookies.get(SESSION_COOKIE)?.value;
  if (value) {
    try {
      const { sub } = await adminAuth().verifySessionCookie(value);
      await adminAuth().revokeRefreshTokens(sub);
    } catch {
      // An expired or forged cookie is simply removed.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
