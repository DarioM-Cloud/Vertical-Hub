'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from '@/lib/firebase-admin';
import { getSession, isSuperadmin } from '@/lib/session';

// Role names in the UI → custom claims (docs/design.md §5.2). Climbers have no claim.
const ROLES = new Set(['user', 'rocoadmin', 'superadmin']);

function claimsFor(rol, rocodromoId) {
  if (rol === 'superadmin') return { rol: 'superadmin' };
  if (rol === 'rocoadmin') return { rol: 'staff', rocodromoId };
  return null;
}

/**
 * Sets a user's role. Only a superadmin may call it, and never on their own account,
 * so the last superadmin cannot lock everyone out by mistake.
 * Returns { ok: true } or { ok: false, error } with a short code the UI can show.
 */
export async function setUserRole(uid, rol, rocodromoId = null) {
  const session = await getSession();
  if (!isSuperadmin(session)) return { ok: false, error: 'forbidden' };

  if (typeof uid !== 'string' || uid.length === 0 || !ROLES.has(rol)) {
    return { ok: false, error: 'bad_request' };
  }
  if (uid === session.uid) return { ok: false, error: 'own_account' };

  const gymId = rol === 'rocoadmin' ? rocodromoId : null;
  if (rol === 'rocoadmin') {
    if (typeof gymId !== 'string' || gymId.length === 0) return { ok: false, error: 'gym_required' };
    const gym = await adminDb().collection('rocodromos').doc(gymId).get();
    if (!gym.exists) return { ok: false, error: 'gym_not_found' };
  }

  const auth = adminAuth();
  let before;
  try {
    before = (await auth.getUser(uid)).customClaims ?? null;
  } catch {
    return { ok: false, error: 'user_not_found' };
  }
  const after = claimsFor(rol, gymId);

  await auth.setCustomUserClaims(uid, after);
  // The old role travels inside the user's current session cookie and tokens: revoking them
  // makes the change take effect now. The user signs in again with the new role.
  await auth.revokeRefreshTokens(uid);

  const db = adminDb();
  const batch = db.batch();
  // Mirror for display and filters only; rules and the server read the claim, never this field.
  batch.set(db.collection('usuarios').doc(uid), { rol, adminRocoId: gymId }, { merge: true });
  batch.set(db.collection('auditoria').doc(), {
    accion: 'setUserRole',
    actorUid: session.uid,
    objetivoUid: uid,
    antes: before,
    despues: after,
    fecha: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  return { ok: true };
}

/**
 * Blocks or unblocks a user. Blocking disables the account in Firebase Auth and revokes its sessions,
 * so the server refuses it (new sessions in /api/session, revocation checks in admin layouts) and the
 * browser loses access when its token next refreshes. The `bloqueado` field is only a mirror for the UI.
 */
export async function setUserBlocked(uid, blocked) {
  const session = await getSession();
  if (!isSuperadmin(session)) return { ok: false, error: 'forbidden' };

  if (typeof uid !== 'string' || uid.length === 0 || typeof blocked !== 'boolean') {
    return { ok: false, error: 'bad_request' };
  }
  if (uid === session.uid) return { ok: false, error: 'own_account' };

  const auth = adminAuth();
  try {
    await auth.updateUser(uid, { disabled: blocked });
  } catch {
    return { ok: false, error: 'user_not_found' };
  }
  if (blocked) await auth.revokeRefreshTokens(uid);

  const db = adminDb();
  const batch = db.batch();
  batch.set(db.collection('usuarios').doc(uid), { bloqueado: blocked }, { merge: true });
  batch.set(db.collection('auditoria').doc(), {
    accion: blocked ? 'blockUser' : 'unblockUser',
    actorUid: session.uid,
    objetivoUid: uid,
    fecha: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  return { ok: true };
}
