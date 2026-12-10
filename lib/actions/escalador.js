'use server';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase-admin';
import { enZona } from '@/lib/aforo';
import { estadoInicial, nombreBusqueda } from '@/lib/conexiones';
import { canonico } from '@/lib/grados';
import { ascensionEntrada, perfilEntrada } from '@/lib/schemas';
import { getSession } from '@/lib/session';
import {
  asegurarPerfil, recalcularNivel, refAscensiones, refPerfil, refSeguidores, refSiguiendo, refUsuario,
} from '@/lib/server/escaladores';

// Climber writes (docs/design.md §4): logbook, profile and follows. They run on the server so the
// level in the public profile can never drift from the logbook, and so one climber can never
// write in another's documents. Each returns { ok: true } or { ok: false, error } with a short code.

const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);

async function quien() {
  const session = await getSession();
  return session?.uid ? { uid: session.uid, db: adminDb() } : null;
}

function refrescar(...uids) {
  revalidatePath('/perfil');
  revalidatePath('/escaladores');
  for (const uid of uids) revalidatePath(`/escaladores/${uid}`);
}

/**
 * Validates a climb and returns the document to store. A climb on a gym route takes the route's
 * name, grade and modality from Firestore, so the logbook matches what the gym published.
 */
async function prepararAscension(db, entrada) {
  const parsed = ascensionEntrada.safeParse(entrada);
  if (!parsed.success) return { error: 'bad_request' };
  const a = parsed.data;
  if (a.dia > enZona(new Date()).dia) return { error: 'future_date' };

  let { viaNombre, grado, modalidad } = a;
  let rocodromoNombre = null;
  if (a.viaId) {
    if (!a.rocodromoId) return { error: 'bad_request' };
    const gymRef = db.collection('rocodromos').doc(a.rocodromoId);
    const [gym, via] = await Promise.all([gymRef.get(), gymRef.collection('vias').doc(a.viaId).get()]);
    if (!gym.exists || !via.exists || via.get('estado') !== 'publicado') return { error: 'not_found' };
    grado = via.get('grado');
    modalidad = via.get('modalidad');
    const color = via.get('colorNombre');
    viaNombre = via.get('nombre') || (color ? `${color} ${grado}` : grado);
    rocodromoNombre = gym.get('nombre');
  } else {
    grado = canonico(grado, modalidad);
    if (!grado) return { error: 'bad_grade' };
  }

  return {
    datos: {
      rocodromoId: a.viaId ? a.rocodromoId : null,
      rocodromoNombre,
      viaId: a.viaId,
      viaNombre,
      grado,
      modalidad,
      estilo: a.estilo,
      intentos: a.estilo === 'flash' || a.estilo === 'a_vista' ? 1 : a.intentos,
      fecha: Timestamp.fromDate(new Date(`${a.dia}T12:00:00Z`)),
    },
  };
}

/** Logs a climb in the caller's logbook and updates their level. */
export async function apuntarAscension(entrada) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!(await asegurarPerfil(ctx.db, ctx.uid))) return { ok: false, error: 'no_profile' };
  const { datos, error } = await prepararAscension(ctx.db, entrada);
  if (error) return { ok: false, error };
  await refAscensiones(ctx.db, ctx.uid).add({ ...datos, creadoEn: FieldValue.serverTimestamp() });
  await recalcularNivel(ctx.db, ctx.uid);
  refrescar(ctx.uid);
  return { ok: true };
}

/** Changes one of the caller's climbs. */
export async function editarAscension(ascensionId, entrada) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(ascensionId).success) return { ok: false, error: 'bad_request' };
  const ref = refAscensiones(ctx.db, ctx.uid).doc(ascensionId);
  if (!(await ref.get()).exists) return { ok: false, error: 'not_found' };
  const { datos, error } = await prepararAscension(ctx.db, entrada);
  if (error) return { ok: false, error };
  await ref.set(datos, { merge: true });
  await recalcularNivel(ctx.db, ctx.uid);
  refrescar(ctx.uid);
  return { ok: true };
}

/** Deletes one of the caller's climbs. */
export async function borrarAscension(ascensionId) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(ascensionId).success) return { ok: false, error: 'bad_request' };
  await refAscensiones(ctx.db, ctx.uid).doc(ascensionId).delete();
  await recalcularNivel(ctx.db, ctx.uid);
  refrescar(ctx.uid);
  return { ok: true };
}

/** Accepts every pending request to follow `uid`, 250 per batch (two writes each, 500 max). */
async function aceptarPendientes(db, uid) {
  const aceptados = [];
  for (;;) {
    const pendientes = await refSeguidores(db, uid).where('estado', '==', 'pendiente').limit(250).get();
    if (pendientes.empty) return aceptados;
    const batch = db.batch();
    for (const doc of pendientes.docs) {
      batch.update(doc.ref, { estado: 'aceptado' });
      batch.set(refSiguiendo(db, doc.id).doc(uid), { estado: 'aceptado' }, { merge: true });
      aceptados.push(doc.id);
    }
    await batch.commit();
  }
}

/**
 * Saves the caller's profile: the private document and its public copy, in one batch.
 * Turning a private profile public accepts the requests that were waiting: they asked to see
 * something that is now open to everyone.
 */
export async function guardarPerfil(entrada) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  const parsed = perfilEntrada.safeParse(entrada);
  if (!parsed.success) return { ok: false, error: 'bad_request' };
  const p = parsed.data;
  const antes = await asegurarPerfil(ctx.db, ctx.uid);
  if (!antes) return { ok: false, error: 'no_profile' };

  const campos = {
    nombre: p.nombre,
    bio: p.bio || null,
    ubicacion: p.ubicacion || null,
    rocodromoHabitual: p.rocodromoHabitual || null,
    modalidadFavorita: p.modalidadFavorita,
    esPrivado: p.esPrivado,
  };
  const batch = ctx.db.batch();
  batch.set(refUsuario(ctx.db, ctx.uid), campos, { merge: true });
  batch.set(refPerfil(ctx.db, ctx.uid), {
    ...campos,
    nombreBusqueda: nombreBusqueda(p.nombre),
    actualizadoEn: FieldValue.serverTimestamp(),
  }, { merge: true });

  await batch.commit();

  // Read after the commit: a request made while saving either saw the profile private and is
  // pending now, or saw it public and was accepted (seguir runs in a transaction).
  const aceptados = antes.esPrivado && !p.esPrivado ? await aceptarPendientes(ctx.db, ctx.uid) : [];
  refrescar(ctx.uid, ...aceptados);
  return { ok: true };
}

/** Follows a climber: at once if their profile is public, as a request if it is private. */
export async function seguir(uid) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(uid).success || uid === ctx.uid) return { ok: false, error: 'bad_request' };
  const [destino, propio] = await Promise.all([asegurarPerfil(ctx.db, uid), asegurarPerfil(ctx.db, ctx.uid)]);
  if (!destino || !propio) return { ok: false, error: 'not_found' };

  // A transaction, so a profile turned public while this runs cannot leave a request pending:
  // if the profile changes between the read and the write, Firestore runs it again.
  const ref = refSeguidores(ctx.db, uid).doc(ctx.uid);
  const estado = await ctx.db.runTransaction(async (tx) => {
    const [perfilDestino, actual] = await Promise.all([tx.get(refPerfil(ctx.db, uid)), tx.get(ref)]);
    // The account was deleted after the check above (lib/actions/cuenta.js): write nothing.
    if (!perfilDestino.exists) return null;
    if (actual.exists) return actual.get('estado');
    const nuevo = estadoInicial({ esPrivado: perfilDestino.get('esPrivado') });
    const doc = { estado: nuevo, desde: FieldValue.serverTimestamp() };
    tx.set(ref, doc);
    tx.set(refSiguiendo(ctx.db, ctx.uid).doc(uid), doc);
    return nuevo;
  });
  if (!estado) return { ok: false, error: 'not_found' };
  refrescar(uid, ctx.uid);
  return { ok: true, estado };
}

/** Removes the follow between `seguidor` and `seguido` from both sides. */
async function cortar(db, seguidor, seguido) {
  const batch = db.batch();
  batch.delete(refSeguidores(db, seguido).doc(seguidor));
  batch.delete(refSiguiendo(db, seguidor).doc(seguido));
  await batch.commit();
}

/** Stops following a climber, or withdraws a request not yet answered. */
export async function dejarDeSeguir(uid) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(uid).success) return { ok: false, error: 'bad_request' };
  await cortar(ctx.db, ctx.uid, uid);
  refrescar(uid, ctx.uid);
  return { ok: true };
}

/** Accepts or turns down a request to follow the caller. */
export async function responderSolicitud(uid, aceptar) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(uid).success || typeof aceptar !== 'boolean') return { ok: false, error: 'bad_request' };
  const ref = refSeguidores(ctx.db, ctx.uid).doc(uid);
  const solicitud = await ref.get();
  if (!solicitud.exists || solicitud.get('estado') !== 'pendiente') return { ok: false, error: 'not_found' };
  if (aceptar) {
    const batch = ctx.db.batch();
    batch.update(ref, { estado: 'aceptado' });
    batch.set(refSiguiendo(ctx.db, uid).doc(ctx.uid), { estado: 'aceptado' }, { merge: true });
    await batch.commit();
  } else {
    await cortar(ctx.db, uid, ctx.uid);
  }
  refrescar(uid, ctx.uid);
  return { ok: true };
}

/** Removes a follower: they stop seeing a private profile and can ask again. */
export async function quitarSeguidor(uid) {
  const ctx = await quien();
  if (!ctx) return { ok: false, error: 'unauthenticated' };
  if (!id.safeParse(uid).success) return { ok: false, error: 'bad_request' };
  await cortar(ctx.db, uid, ctx.uid);
  refrescar(uid, ctx.uid);
  return { ok: true };
}
