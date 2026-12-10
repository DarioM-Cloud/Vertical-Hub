'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { CONFIRMACION_BORRADO } from '@/lib/cuenta';
import { getSession } from '@/lib/session';
import { RECENT_SIGN_IN_SECONDS, SESSION_COOKIE } from '@/lib/session-cookie';
import { ROLES_SIN_AUTOBORRADO, borrarDatos } from '@/lib/server/cuenta';
import { refUsuario } from '@/lib/server/escaladores';

/**
 * Deletes the signed-in climber's account (docs/design.md §8). Returns { ok: true } or
 * { ok: false, error } with: unauthenticated, bad_request, recent_sign_in_required, staff_account.
 *
 * The order matters. Sessions are revoked first, so no new request of this account gets through.
 * Firestore goes before Auth: if it fails half-way, the climber can still sign in and try again
 * (/perfil shows "Tu cuenta" even without a profile); the other way round would leave data
 * nobody can reach. Requests already past their session check when the sessions were revoked can
 * still write (a climb logged in another tab recreates the public profile), so the data is
 * deleted a second time once the Auth user is gone and no new request can start.
 */
export async function borrarCuenta(confirmacion) {
  const session = await getSession();
  if (!session?.uid) return { ok: false, error: 'unauthenticated' };
  if (confirmacion !== CONFIRMACION_BORRADO) return { ok: false, error: 'bad_request' };

  // The session cookie lasts days; deleting needs a sign-in from the last few minutes, so a phone
  // left unlocked is not enough.
  const segundos = Date.now() / 1000 - Number(session.auth_time ?? 0);
  if (!(segundos >= 0 && segundos <= RECENT_SIGN_IN_SECONDS)) {
    return { ok: false, error: 'recent_sign_in_required' };
  }

  // Staff accounts would leave a gym, or the whole site, without anyone to run it.
  const db = adminDb();
  const usuario = await refUsuario(db, session.uid).get();
  if (ROLES_SIN_AUTOBORRADO.includes(session.rol) || ROLES_SIN_AUTOBORRADO.includes(usuario.get('rol'))) {
    return { ok: false, error: 'staff_account' };
  }

  const auth = adminAuth();
  await auth.revokeRefreshTokens(session.uid);
  await borrarDatos(db, session.uid);
  try {
    await auth.deleteUser(session.uid);
  } catch (error) {
    if (error?.code !== 'auth/user-not-found') throw error;
  }
  // The account is gone by now, so a failure here is logged rather than shown to the climber.
  try {
    await borrarDatos(db, session.uid);
  } catch (error) {
    console.error('[borrarCuenta] second pass failed:', error?.code ?? error?.name ?? 'unknown');
  }

  (await cookies()).delete(SESSION_COOKIE);
  revalidatePath('/escaladores');
  revalidatePath(`/escaladores/${session.uid}`);
  return { ok: true };
}
