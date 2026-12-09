import 'server-only';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { adminAuth } from './firebase-admin';
import { SESSION_COOKIE } from './session-cookie';

/**
 * Returns the verified session claims, or null.
 * `checkRevoked` asks Firebase Auth whether the session was revoked (logout, role change, blocked user):
 * one extra call, so the proxy skips it and server components use it.
 */
export async function getSession({ checkRevoked = true } = {}) {
  const value = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!value) return null;

  try {
    return await adminAuth().verifySessionCookie(value, checkRevoked);
  } catch {
    return null;
  }
}

export { isStaff, isSuperadmin } from './roles';

/** For server components: sends visitors without a session to /login and those without the role home. */
export async function requireSession(hasAccess = () => true, nextPath = '/') {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  if (!hasAccess(session)) redirect('/');
  return session;
}
