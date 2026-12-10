import { NextResponse } from 'next/server';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { asegurarPerfil } from '@/lib/server/escaladores';
import { isSameOrigin } from '@/lib/same-origin';
import {
  RECENT_SIGN_IN_SECONDS,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  sessionCookieOptions,
} from '@/lib/session-cookie';

// Exchanges a fresh Firebase ID token for an httpOnly session cookie (docs/design.md §5.1).
export async function POST(request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let idToken;
  try {
    ({ idToken } = await request.json());
  } catch {
    // Handled below.
  }
  if (typeof idToken !== 'string' || idToken.length === 0) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }

  try {
    const decoded = await adminAuth().verifyIdToken(idToken, true);
    const secondsSinceSignIn = Date.now() / 1000 - decoded.auth_time;
    if (secondsSinceSignIn > RECENT_SIGN_IN_SECONDS) {
      return NextResponse.json({ error: 'recent_sign_in_required' }, { status: 401 });
    }

    const sessionCookie = await adminAuth().createSessionCookie(idToken, {
      expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
    });

    // The public profile, so a new climber can be found from the first sign-in. It never blocks
    // the sign-in: without it the profile page creates it on the first visit.
    try {
      await asegurarPerfil(adminDb(), decoded.uid);
    } catch (error) {
      console.error('[api/session] public profile not created:', error?.code ?? error?.name ?? 'unknown');
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, sessionCookie, sessionCookieOptions);
    return response;
  } catch (error) {
    // Only the error code, never the token: enough to tell a bad token from a server set-up problem.
    console.error('[api/session] session not created:', error?.code ?? error?.name ?? 'unknown');
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
}
