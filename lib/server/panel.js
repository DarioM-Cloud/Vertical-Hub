import 'server-only';
import { adminDb } from '@/lib/firebase-admin';
import { enZona, nivelOcupacion, ultimoDentro } from '@/lib/aforo';
import { rangoGrados } from '@/lib/grados';
import { calcularResumen, refResumen } from '@/lib/server/resumen';

// Data of the staff panel, read on the server with the Admin SDK (docs/design.md §6).
// Dates leave as ISO strings so they can cross into client components.

const iso = (value) => value?.toDate?.().toISOString() ?? null;

export async function leerPanel(rocodromoId) {
  const db = adminDb();
  const gymRef = db.collection('rocodromos').doc(rocodromoId);
  // Walls and routes come from the same summary document as the public page (lib/resumen-muros.js),
  // drafts included: one read instead of one per wall and route.
  const [gym, guardado, avisos, hoy] = await Promise.all([
    gymRef.get(),
    refResumen(gymRef).get(),
    gymRef.collection('avisos').get(),
    gymRef.collection('aforoDias').doc(enZona(new Date()).dia).get(),
  ]);
  if (!gym.exists) return null;
  if (!guardado.exists) console.warn(`[panel] ${rocodromoId} has no wall summary: reading every route.`);
  const { muros: todos } = guardado.exists ? guardado.data() : await calcularResumen(gymRef);

  const muros = todos.map((m) => ({
    id: m.id,
    nombre: m.nombre,
    zona: m.zona,
    modalidad: m.modalidad,
    situacion: m.situacion,
    diasRenovacion: m.diasRenovacion,
    ultimaRenovacion: m.ultimaRenovacion,
    vias: m.vias.length,
    rango: rangoGrados(m.vias.map((v) => v.grado), m.modalidad),
    colores: [...new Set(m.vias.map((v) => v.colorHex).filter(Boolean))].slice(0, 12),
  }));

  const eventos = avisos.docs
    .map((a) => ({
      id: a.id,
      titulo: a.get('titulo'),
      mensaje: a.get('mensaje'),
      tipo: a.get('tipo'),
      fechaEvento: iso(a.get('fechaEvento')),
      publicarDesde: iso(a.get('publicarDesde')),
      categoria: a.get('categoria') ?? null,
      horaInicio: a.get('horaInicio') ?? null,
    }))
    .sort((a, b) => (b.fechaEvento ?? b.publicarDesde ?? '').localeCompare(a.fechaEvento ?? a.publicarDesde ?? ''));

  const capacidad = gym.get('aforoCapacidad');
  const actual = hoy.exists ? ultimoDentro(hoy.get('horas')) : null;
  const aforo = gym.get('tipo') === 'demo' && capacidad
    ? {
      capacidad,
      dentro: actual?.dentro ?? 0,
      hora: actual?.hora ?? null,
      nivel: nivelOcupacion(actual?.dentro ?? 0, capacidad),
    }
    : null;

  return {
    gym: {
      id: gym.id,
      nombre: gym.get('nombre'),
      ciudad: gym.get('ciudad'),
      tipo: gym.get('tipo'),
      modalidades: gym.get('modalidades') ?? [],
    },
    muros,
    eventos,
    aforo,
  };
}
