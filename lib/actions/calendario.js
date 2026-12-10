'use server';

import { FieldValue } from 'firebase-admin/firestore';
import { revalidatePath } from 'next/cache';
import { adminDb } from '@/lib/firebase-admin';
import { getSession } from '@/lib/session';
import {
  LIMITE_GUARDADOS, hashToken, idGuardado, nuevoToken, refCalendarioPrivado, refEnlace, refGuardados,
} from '@/lib/server/calendario';
import { eventoPublico } from '@/lib/server/evento';

// Personal calendar writes (lib/server/calendario.js). Server only, like the logbook: the rules
// deny the browser any access to these documents. Each returns { ok: true, … } or
// { ok: false, error } with a short code.

const GYM = /^[a-z0-9-]{1,80}$/;
const EVENTO = /^[A-Za-z0-9_-]{1,120}$/;

async function quien() {
  const session = await getSession();
  return session?.uid ? { uid: session.uid, db: adminDb() } : null;
}

const valido = (gymId, eventoId) => GYM.test(String(gymId)) && EVENTO.test(String(eventoId));

/** Whether the signed-in climber has saved this event. A visitor gets { ok: true, guardado: false }. */
export async function estadoEventoGuardado(gymId, eventoId) {
  if (!valido(gymId, eventoId)) return { ok: false, error: 'bad_request' };
  const yo = await quien();
  if (!yo) return { ok: true, guardado: false };
  const doc = await refGuardados(yo.db, yo.uid).doc(idGuardado(gymId, eventoId)).get();
  return { ok: true, guardado: doc.exists };
}

/** Saves a published event in the climber's calendar. Saving it twice changes nothing. */
export async function guardarEvento(gymId, eventoId) {
  if (!valido(gymId, eventoId)) return { ok: false, error: 'bad_request' };
  const yo = await quien();
  if (!yo) return { ok: false, error: 'unauthenticated' };

  const gymRef = yo.db.collection('rocodromos').doc(gymId);
  const [gym, doc] = await Promise.all([gymRef.get(), gymRef.collection('avisos').doc(eventoId).get()]);
  if (!gym.exists || gym.get('estado') !== 'publicado' || !doc.exists || !eventoPublico(gym, doc)) {
    return { ok: false, error: 'not_found' };
  }

  const ref = refGuardados(yo.db, yo.uid).doc(idGuardado(gymId, eventoId));
  if ((await ref.get()).exists) return { ok: true };
  const total = (await refGuardados(yo.db, yo.uid).count().get()).data().count;
  if (total >= LIMITE_GUARDADOS) return { ok: false, error: 'limit' };

  await ref.set({ gymId, eventoId, guardadoEn: FieldValue.serverTimestamp() });
  revalidatePath('/perfil');
  return { ok: true };
}

/** Removes an event from the climber's calendar; also one a gym has since deleted. */
export async function quitarEvento(gymId, eventoId) {
  if (!valido(gymId, eventoId)) return { ok: false, error: 'bad_request' };
  const yo = await quien();
  if (!yo) return { ok: false, error: 'unauthenticated' };
  await refGuardados(yo.db, yo.uid).doc(idGuardado(gymId, eventoId)).delete();
  revalidatePath('/perfil');
  return { ok: true };
}

/**
 * Makes a new secret link for the climber's calendar feed and switches the old one off.
 * The token is returned only here: the database keeps its hash.
 */
export async function crearEnlaceCalendario() {
  const yo = await quien();
  if (!yo) return { ok: false, error: 'unauthenticated' };
  const token = nuevoToken();
  const hash = hashToken(token);
  await yo.db.runTransaction(async (tx) => {
    const enlace = await tx.get(refEnlace(yo.db, yo.uid));
    const anterior = enlace.exists ? enlace.get('hash') : null;
    if (anterior) tx.delete(refCalendarioPrivado(yo.db, anterior));
    tx.set(refCalendarioPrivado(yo.db, hash), { uid: yo.uid, creadoEn: FieldValue.serverTimestamp() });
    tx.set(refEnlace(yo.db, yo.uid), { hash, creadoEn: FieldValue.serverTimestamp() });
  });
  revalidatePath('/perfil');
  return { ok: true, token };
}

/** Switches the climber's feed link off: calendar apps stop receiving updates. */
export async function desactivarEnlaceCalendario() {
  const yo = await quien();
  if (!yo) return { ok: false, error: 'unauthenticated' };
  await yo.db.runTransaction(async (tx) => {
    const enlace = await tx.get(refEnlace(yo.db, yo.uid));
    if (!enlace.exists) return;
    tx.delete(refCalendarioPrivado(yo.db, enlace.get('hash')));
    tx.delete(refEnlace(yo.db, yo.uid));
  });
  revalidatePath('/perfil');
  return { ok: true };
}
