import 'server-only';
import { cache } from 'react';
import { adminDb } from '@/lib/firebase-admin';
import { enZona, nivelOcupacion, ultimoDentro } from '@/lib/aforo';
import { GIMNASIOS_DEMO } from '@/lib/aforo-simulador';
import { rangoGrados } from '@/lib/grados';
import { masRepetidas, repeticionesSimuladas } from '@/lib/repeticiones';
import { esProximo, eventoPublico, porFecha } from '@/lib/server/evento';
import { soloPublicado } from '@/lib/resumen-muros';
import { calcularResumen, refResumen } from '@/lib/server/resumen';

// Public gym page, read on the server with the Admin SDK and cached by the page (revalidate).
// Only published content leaves this file, as plain values a client component can receive.

const ID = /^[a-z0-9-]{1,80}$/;
const iso = (value) => value?.toDate?.().toISOString() ?? null;
const publicado = (doc) => doc.get('estado') === 'publicado';

function datosBase(gym) {
  return {
    id: gym.id,
    tipo: gym.get('tipo'),
    nombre: gym.get('nombre'),
    ciudad: gym.get('ciudad'),
    provincia: gym.get('provincia') ?? null,
    direccion: gym.get('direccion') ?? null,
    lat: gym.get('lat'),
    lng: gym.get('lng'),
    web: gym.get('web') ?? null,
    modalidades: gym.get('modalidades') ?? [],
    fuente: gym.get('fuente') ?? null,
    verificadoEn: iso(gym.get('verificadoEn')),
    servicios: gym.get('servicios') ?? [],
    horario: gym.get('horario') ?? null,
    // Set in phase 4: { url, autor, licencia, licenciaUrl, fuenteUrl, ilustrativa }.
    foto: gym.get('foto') ?? null,
  };
}

/** Opening hours today and whether the gym is open now. Demo gyms only: real hours are not stored. */
function horarioHoy(gymId, ahora) {
  const sim = GIMNASIOS_DEMO[gymId];
  if (!sim) return null;
  const { hora, diaSemana } = enZona(ahora);
  const [desde, hasta] = diaSemana >= 6 ? sim.finde : sim.laborable;
  const h = Number(hora);
  return { desde, hasta, abierto: h >= desde && h < hasta };
}

/** Estimated people inside now, and how many there usually are at this hour. Shared with the home page. */
export function aforoAhora(gym, hoy, resumen, ahora) {
  const capacidad = gym.get('aforoCapacidad');
  if (!capacidad) return null;
  const actual = hoy.exists ? ultimoDentro(hoy.get('horas')) : null;
  const { hora, diaSemana } = enZona(ahora);
  const habitual = resumen.exists ? resumen.get('media')?.[`${diaSemana}-${hora}`] ?? null : null;
  const dentro = actual?.dentro ?? 0;
  return {
    capacidad,
    dentro,
    hora: actual?.hora ?? null,
    nivel: nivelOcupacion(dentro, capacidad),
    habitual: habitual == null ? null : Math.round(habitual),
  };
}

/** Everything the page shows for one gym, or null if it does not exist or is not published. */
async function leerFichaSinCache(id, ahora = new Date()) {
  if (!ID.test(String(id))) return null;
  const db = adminDb();
  const gymRef = db.collection('rocodromos').doc(id);
  const gym = await gymRef.get();
  if (!gym.exists || !publicado(gym)) return null;

  const base = datosBase(gym);
  if (base.tipo !== 'demo') return { gym: base };

  // Walls and routes come from one summary document (lib/resumen-muros.js): one read instead of
  // one per route. Announcements are few, so they are still read and filtered here.
  const [guardado, avisos, hoy, resumen] = await Promise.all([
    refResumen(gymRef).get(),
    gymRef.collection('avisos').get(),
    gymRef.collection('aforoDias').doc(enZona(ahora).dia).get(),
    gymRef.collection('aforoResumen').doc('semanal').get(),
  ]);
  // No summary yet (before scripts/resumen-muros.mjs runs): the old, expensive way, without writing.
  if (!guardado.exists) console.warn(`[ficha] ${id} has no wall summary: reading every route.`);
  const publicados = soloPublicado(guardado.exists ? guardado.data() : await calcularResumen(gymRef));

  const muros = publicados.map(({ estado: _estado, ...m }) => ({
    ...m,
    vias: m.vias.map(({ id: viaId, grado, colorNombre }) => ({ id: viaId, grado, colorNombre })),
    rango: rangoGrados(m.vias.map((v) => v.grado), m.modalidad),
  }));
  const porId = new Map(muros.map((m) => [m.id, m]));
  const listaVias = publicados.flatMap((m) => m.vias.map(({ id: viaId, grado, modalidad, colorNombre, fechaApertura }) => (
    { id: viaId, grado, modalidad, colorNombre, fechaApertura, sectorId: m.id })));

  // Routes on walls being reset are about to go, so they do not compete for this week's ranking.
  const abiertas = listaVias.filter((v) => porId.get(v.sectorId).situacion === 'abierto');
  const repetidas = masRepetidas(abiertas, repeticionesSimuladas(id, abiertas, ahora), 10).map((v) => ({
    ...v,
    muro: porId.get(v.sectorId).nombre,
    // Only the last three days: a badge on every card would stop meaning anything.
    nueva: v.fechaApertura ? ahora.getTime() - Date.parse(v.fechaApertura) < 3 * 24 * 60 * 60 * 1000 : false,
  }));

  const avisosVivos = avisos.docs
    .filter(publicado)
    .map((a) => ({
      id: a.id,
      titulo: a.get('titulo'),
      mensaje: a.get('mensaje'),
      tipo: a.get('tipo'),
      fechaEvento: iso(a.get('fechaEvento')),
      publicarDesde: iso(a.get('publicarDesde')),
      caducaEn: iso(a.get('caducaEn')),
    }))
    .filter((a) => (!a.publicarDesde || a.publicarDesde <= ahora.toISOString())
      && (!a.caducaEn || a.caducaEn > ahora.toISOString()));
  const eventos = avisos.docs
    .map((a) => eventoPublico(gym, a, ahora))
    .filter((e) => e && esProximo(e, ahora))
    .sort(porFecha);
  const anuncios = avisosVivos.filter((a) => a.tipo !== 'evento');

  const ultima = muros
    .filter((m) => m.situacion === 'abierto' && m.ultimaRenovacion)
    .sort((a, b) => b.ultimaRenovacion.localeCompare(a.ultimaRenovacion))[0] ?? null;

  return {
    gym: base,
    ahora: {
      aforo: aforoAhora(gym, hoy, resumen, ahora),
      horario: horarioHoy(id, ahora),
      ultimaRenovacion: ultima ? { muro: ultima.nombre, fecha: ultima.ultimaRenovacion } : null,
    },
    // The gym's day, for the events calendar: from the server so the page and the browser agree.
    hoy: enZona(ahora).dia,
    repetidas,
    muros,
    eventos,
    anuncios,
  };
}

// generateMetadata and the page both ask for the same data: React's cache makes it one set of
// Firestore reads per request instead of two.
export const leerFicha = cache((...args) => leerFichaSinCache(...args));
