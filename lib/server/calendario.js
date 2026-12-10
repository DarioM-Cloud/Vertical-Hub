import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { DIAS_PASADOS_FEED, eventoPublico, gymParaIcs, porFecha } from '@/lib/server/evento';

// Personal calendar (docs/design.md §4): the events a climber saves, and the secret link a calendar
// app subscribes to. Private to the climber: their saved events say where they will be and when.
//
//   usuarios/{uid}/eventosGuardados/{gymId}__{eventoId}  { gymId, eventoId, guardadoEn }
//   usuarios/{uid}/privado/calendario                     { hash, creadoEn }
//   calendariosPrivados/{hash}                            { uid, creadoEn }
//
// Only a reference is saved, never a copy: a moved or cancelled event shows as the gym left it.
// The link's token is shown once and only its SHA-256 is stored, like a password: a leaked
// database does not give away the feeds, and a new link switches the old one off.

export const LIMITE_GUARDADOS = 200;
const SEPARADOR = '__';
const TOKEN = /^[A-Za-z0-9_-]{43}$/; // 32 random bytes in base64url

export const refGuardados = (db, uid) => db.collection('usuarios').doc(uid).collection('eventosGuardados');
export const refEnlace = (db, uid) => db.collection('usuarios').doc(uid).collection('privado').doc('calendario');
export const refCalendarioPrivado = (db, hash) => db.collection('calendariosPrivados').doc(hash);
export const idGuardado = (gymId, eventoId) => `${gymId}${SEPARADOR}${eventoId}`;

export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const nuevoToken = () => randomBytes(32).toString('base64url');

const iso = (value) => value?.toDate?.().toISOString() ?? null;

/**
 * The saved events that are still public, sorted by date, each with its gym for the place;
 * `perdidos` counts the saved ones a gym has since removed or unpublished.
 * One read for the list, then one per gym and one per event in a single batch (getAll).
 */
export async function leerEventosGuardados(db, uid, ahora = new Date(), { soloRecientes = false } = {}) {
  const guardados = await refGuardados(db, uid).limit(LIMITE_GUARDADOS).get();
  if (guardados.empty) return { eventos: [], perdidos: 0 };

  const refs = guardados.docs.map((d) => ({ gymId: d.get('gymId'), eventoId: d.get('eventoId') }));
  const gymIds = [...new Set(refs.map((r) => r.gymId))];
  const gymsRef = gymIds.map((g) => db.collection('rocodromos').doc(g));
  const eventosRef = refs.map((r) => db.collection('rocodromos').doc(r.gymId).collection('avisos').doc(r.eventoId));
  const leidos = await db.getAll(...gymsRef, ...eventosRef);
  const gyms = new Map(leidos.slice(0, gymIds.length).map((g) => [g.id, g]));
  const docs = leidos.slice(gymIds.length);

  const desde = new Date(ahora.getTime() - DIAS_PASADOS_FEED * 24 * 60 * 60 * 1000).toISOString();
  const eventos = [];
  let perdidos = 0;
  docs.forEach((doc, i) => {
    const gym = gyms.get(refs[i].gymId);
    const publico = gym?.exists && gym.get('estado') === 'publicado' && doc.exists ? eventoPublico(gym, doc, ahora) : null;
    if (!publico) {
      perdidos += 1;
      return;
    }
    if (soloRecientes && publico.fechaEvento < desde) return;
    eventos.push({ ...publico, lugar: gymParaIcs(gym) });
  });
  return { eventos: eventos.sort(porFecha), perdidos };
}

/** When the climber's feed link was made, or null if there is none. */
export async function leerEnlace(db, uid) {
  const doc = await refEnlace(db, uid).get();
  return doc.exists ? { creadoEn: iso(doc.get('creadoEn')) } : null;
}

/** The climber a feed token belongs to, or null for a malformed, unknown or switched-off token. */
export async function uidDeToken(db, token) {
  if (!TOKEN.test(String(token))) return null;
  const doc = await refCalendarioPrivado(db, hashToken(token)).get();
  return doc.exists ? doc.get('uid') : null;
}
