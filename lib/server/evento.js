import 'server-only';
import { cache } from 'react';
import { adminDb } from '@/lib/firebase-admin';
import { enZona } from '@/lib/aforo';
import { plazasOcupadas } from '@/lib/eventos';

// Events as the public pages show them: one mapper for the home page, the gym page and the
// event page, so the three agree on what is published, upcoming and how many places are left.

const ID = /^[a-z0-9-]{1,80}$/;
const ID_DOC = /^[A-Za-z0-9_-]{1,120}$/;
const iso = (value) => value?.toDate?.().toISOString() ?? null;

/** A published event as plain values, or null for notices, drafts and posts not out yet. */
export function eventoPublico(gym, doc, ahora = new Date()) {
  if (doc.get('tipo') !== 'evento' || doc.get('estado') !== 'publicado') return null;
  const fechaEvento = iso(doc.get('fechaEvento'));
  const publicarDesde = iso(doc.get('publicarDesde'));
  if (!fechaEvento || (publicarDesde && publicarDesde > ahora.toISOString())) return null;
  const plazas = doc.get('plazas') ?? null;
  return {
    id: doc.id,
    gymId: gym.id,
    gym: gym.get('nombre'),
    ciudad: gym.get('ciudad'),
    ejemplo: gym.get('tipo') === 'demo',
    titulo: doc.get('titulo'),
    mensaje: doc.get('mensaje'),
    categoria: doc.get('categoria') ?? null,
    fechaEvento,
    caducaEn: iso(doc.get('caducaEn')),
    horaInicio: doc.get('horaInicio') ?? null,
    horaFin: doc.get('horaFin') ?? null,
    nivel: doc.get('nivel') ?? null,
    precio: doc.get('precio') ?? null,
    plazas,
    // Only example events fill up: a real gym's count would have to come from the gym.
    plazasOcupadas: plazas && gym.get('tipo') === 'demo'
      ? plazasOcupadas({ gymId: gym.id, eventoId: doc.id, plazas, fechaEventoIso: fechaEvento }, ahora)
      : null,
    inscripcion: doc.get('inscripcion') ?? null,
  };
}

/** Whether the event is today or later, in the gym's time zone. */
export function esProximo(evento, ahora = new Date()) {
  return enZona(new Date(evento.fechaEvento)).dia >= enZona(ahora).dia;
}

/** Sorted by day, then by start time. */
export function porFecha(a, b) {
  return a.fechaEvento.localeCompare(b.fechaEvento) || (a.horaInicio ?? '').localeCompare(b.horaInicio ?? '');
}

/** One event and up to three other upcoming events of the same gym; null if not public. */
async function leerEventoSinCache(gymId, eventoId, ahora = new Date()) {
  if (!ID.test(String(gymId)) || !ID_DOC.test(String(eventoId))) return null;
  const gymRef = adminDb().collection('rocodromos').doc(gymId);
  const [gym, doc] = await Promise.all([gymRef.get(), gymRef.collection('avisos').doc(eventoId).get()]);
  if (!gym.exists || gym.get('estado') !== 'publicado' || !doc.exists) return null;
  const evento = eventoPublico(gym, doc, ahora);
  if (!evento) return null;

  const todos = await gymRef.collection('avisos').where('tipo', '==', 'evento').get();
  const otros = todos.docs
    .filter((d) => d.id !== eventoId)
    .map((d) => eventoPublico(gym, d, ahora))
    .filter((e) => e && esProximo(e, ahora))
    .sort(porFecha)
    .slice(0, 3);

  return {
    evento: { ...evento, pasado: !esProximo(evento, ahora) },
    gym: {
      id: gym.id,
      tipo: gym.get('tipo'),
      nombre: gym.get('nombre'),
      ciudad: gym.get('ciudad'),
      direccion: gym.get('direccion') ?? null,
      lat: gym.get('lat'),
      lng: gym.get('lng'),
    },
    otros,
  };
}

/** How far back a calendar feed keeps past events, so last week's ones do not vanish at once. */
export const DIAS_PASADOS_FEED = 60;

/** Gym details an .ics file needs for the place of each event. */
export function gymParaIcs(gym) {
  return { id: gym.id, nombre: gym.get('nombre'), ciudad: gym.get('ciudad'), direccion: gym.get('direccion') ?? null };
}

/**
 * Every public event of a gym from DIAS_PASADOS_FEED days ago on, for its calendar feed; null if
 * the gym is not published.
 */
export async function leerEventosDelRocodromo(gymId, ahora = new Date()) {
  if (!ID.test(String(gymId))) return null;
  const gymRef = adminDb().collection('rocodromos').doc(gymId);
  const [gym, avisos] = await Promise.all([gymRef.get(), gymRef.collection('avisos').where('tipo', '==', 'evento').get()]);
  if (!gym.exists || gym.get('estado') !== 'publicado') return null;
  const desde = new Date(ahora.getTime() - DIAS_PASADOS_FEED * 24 * 60 * 60 * 1000).toISOString();
  const eventos = avisos.docs
    .map((d) => eventoPublico(gym, d, ahora))
    .filter((e) => e && e.fechaEvento >= desde)
    .sort(porFecha);
  return { gym: gymParaIcs(gym), eventos };
}

// generateMetadata and the page both ask for the same data: React's cache makes it one set of
// Firestore reads per request instead of two.
export const leerEvento = cache((...args) => leerEventoSinCache(...args));
