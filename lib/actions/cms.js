'use server';

import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase-admin';
import { COLORES } from '@/lib/catalogo';
import { esCanonico, rangoGrados } from '@/lib/grados';
import { conRenovacion, conSituacion } from '@/lib/resumen-muros';
import { getSession, isStaff } from '@/lib/session';
import { reconstruirResumen, refResumen } from '@/lib/server/resumen';
import { CATEGORIAS_EVENTO, NIVELES_EVENTO, aviso, renovacion, via } from '@/lib/schemas';

// CMS writes of the staff panel (docs/design.md §6.1). Each action checks the session and the
// claim, validates, writes in one batch with its audit entry and refreshes the panel.
// They return { ok: true } or { ok: false, error } with a short code the panel turns into text.

const PANEL = '/admin-roco';
const id = z.string().min(1).max(128).regex(/^[A-Za-z0-9_-]+$/);

/** The gym the caller manages: staff only manage their own, taken from the signed claim. */
async function contexto() {
  const session = await getSession();
  if (!isStaff(session)) return null;
  const db = adminDb();
  return { session, db, gymRef: db.collection('rocodromos').doc(session.rocodromoId) };
}

/** The public pages that show a gym's events, so a change shows now and not in five minutes. */
function refrescarEventos(gymId, avisoId) {
  revalidatePath('/');
  revalidatePath(`/rocodromos/${gymId}`);
  if (avisoId) revalidatePath(`/rocodromos/${gymId}/eventos/${avisoId}`);
}

/**
 * Keeps the wall summary of the public page (lib/resumen-muros.js) in step with a wall change.
 * With a summary, the new one goes in the same batch as the change: one extra read, no drift.
 * Without one (never built), it is rebuilt from the collections after the commit.
 */
function actualizarResumen(batch, guardado, cambiar) {
  if (!guardado.exists) return false;
  batch.set(guardado.ref, { ...cambiar(guardado.data()), actualizadoEn: FieldValue.serverTimestamp() });
  return true;
}

async function tras(gymRef, resumenEnLote) {
  if (!resumenEnLote) await reconstruirResumen(gymRef);
  revalidatePath(PANEL);
  revalidatePath(`/rocodromos/${gymRef.id}`);
}

function auditoria(db, batch, session, accion, ruta, despues) {
  batch.set(db.collection('auditoria').doc(), {
    accion,
    actorUid: session.uid,
    ruta,
    despues,
    fecha: FieldValue.serverTimestamp(),
  });
}

/** Marks a wall as being reset. Its routes stay listed until the new ones are published. */
export async function empezarRenovacion(sectorId) {
  const ctx = await contexto();
  if (!ctx) return { ok: false, error: 'forbidden' };
  if (!id.safeParse(sectorId).success) return { ok: false, error: 'bad_request' };

  const ref = ctx.gymRef.collection('sectores').doc(sectorId);
  const [sector, guardado] = await Promise.all([ref.get(), refResumen(ctx.gymRef).get()]);
  if (!sector.exists) return { ok: false, error: 'not_found' };
  if (sector.get('situacion') === 'equipando') return { ok: true };

  const batch = ctx.db.batch();
  batch.update(ref, { situacion: 'equipando' });
  const enLote = actualizarResumen(batch, guardado, (r) => conSituacion(r, sectorId, 'equipando'));
  auditoria(ctx.db, batch, ctx.session, 'empezarRenovacion', ref.path, { situacion: 'equipando' });
  await batch.commit();
  await tras(ctx.gymRef, enLote);
  return { ok: true };
}

/** Reopens a wall without publishing anything, for a reset started by mistake. */
export async function cancelarRenovacion(sectorId) {
  const ctx = await contexto();
  if (!ctx) return { ok: false, error: 'forbidden' };
  if (!id.safeParse(sectorId).success) return { ok: false, error: 'bad_request' };

  const ref = ctx.gymRef.collection('sectores').doc(sectorId);
  const [sector, guardado] = await Promise.all([ref.get(), refResumen(ctx.gymRef).get()]);
  if (!sector.exists) return { ok: false, error: 'not_found' };

  const batch = ctx.db.batch();
  batch.update(ref, { situacion: 'abierto' });
  const enLote = actualizarResumen(batch, guardado, (r) => conSituacion(r, sectorId, 'abierto'));
  auditoria(ctx.db, batch, ctx.session, 'cancelarRenovacion', ref.path, { situacion: 'abierto' });
  await batch.commit();
  await tras(ctx.gymRef, enLote);
  return { ok: true };
}

const nuevasVias = z
  // The grade must be canonical for the wall (Font on boulder walls, French on rope walls);
  // that is checked once the wall is read. A V grade is converted by the form, never stored.
  .array(z.object({ grado: z.string().max(10), color: z.enum(COLORES.map((c) => c.id)) }))
  .min(1)
  .max(60);

/**
 * Publishes a reset: the wall's old routes are replaced by the new ones, the wall opens again
 * and the reset is appended to `renovaciones`, the history the Radar reads. One batch.
 */
export async function publicarRenovacion(sectorId, entrada) {
  const ctx = await contexto();
  if (!ctx) return { ok: false, error: 'forbidden' };
  const lista = nuevasVias.safeParse(entrada);
  if (!id.safeParse(sectorId).success || !lista.success) return { ok: false, error: 'bad_request' };

  const sectorRef = ctx.gymRef.collection('sectores').doc(sectorId);
  const [gym, sector, viejas, guardado] = await Promise.all([
    ctx.gymRef.get(),
    sectorRef.get(),
    ctx.gymRef.collection('vias').where('sectorId', '==', sectorId).select().get(),
    refResumen(ctx.gymRef).get(),
  ]);
  if (!gym.exists || !sector.exists) return { ok: false, error: 'not_found' };
  if (sector.get('situacion') !== 'equipando') return { ok: false, error: 'not_resetting' };
  const modalidad = sector.get('modalidad');
  if (!lista.data.every(({ grado }) => esCanonico(grado, modalidad))) return { ok: false, error: 'bad_grade' };

  const ahora = Timestamp.now();
  const docs = lista.data.map(({ grado, color }) => {
    const c = COLORES.find((x) => x.id === color);
    return {
      nombre: `${c.nombre} ${grado}`,
      grado,
      modalidad,
      colorNombre: c.nombre,
      colorHex: c.hex,
      sectorId,
      fechaApertura: ahora,
      estado: 'publicado',
    };
  });
  const entradaRenovacion = {
    sectorId,
    sectorNombre: sector.get('nombre'),
    rocodromoNombre: gym.get('nombre'),
    ciudad: gym.get('ciudad'),
    modalidad,
    fecha: ahora,
    viasNuevas: docs.length,
    ...rangoGrados(docs.map((d) => d.grado), modalidad),
    colores: [...new Set(docs.map((d) => d.colorHex))],
    publicadaPor: ctx.session.uid,
  };
  if (!docs.every((d) => via.safeParse(d).success) || !renovacion.safeParse(entradaRenovacion).success) {
    return { ok: false, error: 'bad_request' };
  }

  const batch = ctx.db.batch();
  for (const vieja of viejas.docs) batch.delete(vieja.ref);
  const nuevas = docs.map((d) => {
    const ref = ctx.gymRef.collection('vias').doc();
    batch.set(ref, d);
    return {
      id: ref.id,
      grado: d.grado,
      modalidad: d.modalidad,
      colorNombre: d.colorNombre,
      colorHex: d.colorHex,
      fechaApertura: ahora.toDate().toISOString(),
      estado: d.estado,
    };
  });
  batch.update(sectorRef, { situacion: 'abierto', ultimaRenovacion: ahora });
  const enLote = actualizarResumen(batch, guardado,
    (r) => conRenovacion(r, sectorId, nuevas, ahora.toDate().toISOString()));
  const renovacionRef = ctx.gymRef.collection('renovaciones').doc();
  batch.set(renovacionRef, entradaRenovacion);
  auditoria(ctx.db, batch, ctx.session, 'publicarRenovacion', renovacionRef.path, {
    viasNuevas: docs.length,
    viasRetiradas: viejas.size,
  });
  await batch.commit();
  await tras(ctx.gymRef, enLote);
  return { ok: true };
}

const horaOpcional = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable();

const nuevoEvento = z.object({
  titulo: z.string().trim().min(3).max(120),
  mensaje: z.string().trim().min(1).max(1000),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  categoria: z.enum(CATEGORIAS_EVENTO),
  horaInicio: horaOpcional,
  horaFin: horaOpcional,
  nivel: z.enum(NIVELES_EVENTO).nullable(),
  // Euros; 0 is free, null is "not said".
  precio: z.number().min(0).max(500).nullable(),
  // null is "no limit".
  plazas: z.number().int().min(1).max(1000).nullable(),
  inscripcion: z.string().trim().max(200),
});

/** Posts an event. It shows until the day after it happens. */
export async function crearEvento(entrada) {
  const ctx = await contexto();
  if (!ctx) return { ok: false, error: 'forbidden' };
  const datos = nuevoEvento.safeParse(entrada);
  if (!datos.success) return { ok: false, error: 'bad_request' };
  const { horaInicio, horaFin } = datos.data;
  if (horaFin && (!horaInicio || horaFin <= horaInicio)) return { ok: false, error: 'bad_hours' };

  // Midday in Spain, so the date reads the same in any time zone the page is rendered in.
  const dia = new Date(`${datos.data.fecha}T11:00:00Z`);
  const hoy = new Date();
  hoy.setUTCHours(0, 0, 0, 0);
  const enUnAno = new Date(hoy.getTime() + 366 * 24 * 60 * 60 * 1000);
  if (Number.isNaN(dia.getTime()) || dia < hoy || dia > enUnAno) return { ok: false, error: 'bad_date' };

  const doc = {
    titulo: datos.data.titulo,
    mensaje: datos.data.mensaje,
    tipo: 'evento',
    fechaEvento: Timestamp.fromDate(dia),
    publicarDesde: Timestamp.now(),
    caducaEn: Timestamp.fromDate(new Date(dia.getTime() + 24 * 60 * 60 * 1000)),
    estado: 'publicado',
    categoria: datos.data.categoria,
    horaInicio,
    horaFin,
    nivel: datos.data.nivel,
    precio: datos.data.precio,
    plazas: datos.data.plazas,
    inscripcion: datos.data.inscripcion || null,
  };
  if (!aviso.safeParse(doc).success) return { ok: false, error: 'bad_request' };

  const ref = ctx.gymRef.collection('avisos').doc();
  const batch = ctx.db.batch();
  batch.set(ref, doc);
  auditoria(ctx.db, batch, ctx.session, 'crearEvento', ref.path, { titulo: doc.titulo });
  await batch.commit();
  revalidatePath(PANEL);
  refrescarEventos(ctx.gymRef.id);
  return { ok: true };
}

export async function borrarAviso(avisoId) {
  const ctx = await contexto();
  if (!ctx) return { ok: false, error: 'forbidden' };
  if (!id.safeParse(avisoId).success) return { ok: false, error: 'bad_request' };

  const ref = ctx.gymRef.collection('avisos').doc(avisoId);
  const actual = await ref.get();
  if (!actual.exists) return { ok: false, error: 'not_found' };

  const batch = ctx.db.batch();
  batch.delete(ref);
  auditoria(ctx.db, batch, ctx.session, 'borrarAviso', ref.path, { titulo: actual.get('titulo') });
  await batch.commit();
  revalidatePath(PANEL);
  refrescarEventos(ctx.gymRef.id, avisoId);
  return { ok: true };
}
