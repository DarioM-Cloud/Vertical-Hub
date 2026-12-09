// Pure transforms of the migration (docs/design.md §9): old documents in, new documents out.
// Dates are plain Date objects; the runner turns them into Firestore Timestamps.
import { recalcularDia, resumenSemanal, enZona } from '../../lib/aforo.js';
import { GIMNASIOS_DEMO, lecturaSimulada } from '../../lib/aforo-simulador.js';
import { canonico, modalidadPorGrados, rangoGrados } from '../../lib/grados.js';

const DIA_MS = 24 * 60 * 60 * 1000;

export function diasAntes(hoy, dias) {
  return new Date(hoy.getTime() - dias * DIA_MS);
}

function texto(value, max) {
  if (typeof value !== 'string') return null;
  const limpio = value.trim();
  return limpio ? limpio.slice(0, max) : null;
}

// ---------- Gyms ----------

/** Old free-text modalities to the three the new model knows. */
export function normalizarModalidades(lista) {
  const salida = new Set();
  for (const valor of lista ?? []) {
    const v = String(valor).toLowerCase();
    if (v.includes('boulder') || v.includes('bloque')) salida.add('boulder');
    if (/depor|cuerda|v[ií]a|lead|top/.test(v)) salida.add('deportiva');
    if (v.includes('auto')) salida.add('autobelay');
  }
  return ['boulder', 'deportiva', 'autobelay'].filter((m) => salida.has(m));
}

/** A verified real gym (scratchpad gyms-verified.json entry) as a directory gym. */
export function gimnasioDirectorio(verificado, hoy) {
  return {
    tipo: 'directorio',
    nombre: texto(verificado.nombreOficial, 60),
    slug: verificado.id,
    ciudad: texto(verificado.ciudad, 80),
    provincia: texto(verificado.provincia, 80),
    direccion: texto(verificado.direccion, 160),
    lat: Number(verificado.lat),
    lng: Number(verificado.lng),
    web: verificado.web ?? null,
    modalidades: normalizarModalidades(verificado.modalidades),
    fuente: verificado.fuentes?.[0] ?? null,
    verificadoEn: hoy,
    servicios: [],
    horario: null,
    imagenUrl: null,
    aforoCapacidad: null,
    estado: 'publicado',
    actualizadoPor: 'migracion',
    actualizadoEn: hoy,
  };
}

/**
 * Whether a verified entry is good enough to publish as a real gym: confirmed on its own
 * website and with evidence that it operates. Anything less is left out, not guessed.
 */
export function publicable(verificado) {
  return verificado.abierto === true
    && verificado.confianza === 'alta'
    && Number.isFinite(Number(verificado.lat))
    && Number.isFinite(Number(verificado.lng))
    && Boolean(verificado.fuentes?.length);
}

function horarioTexto({ laborable, finde }) {
  return `L-V ${laborable[0]}:00-${laborable[1]}:00 · S-D ${finde[0]}:00-${finde[1]}:00`;
}

/** The two fictional demo gyms. Coordinates are city centres, not any business. */
export const DEMO = {
  'demo-norte': {
    nombre: 'Demo Norte Boulder',
    ciudad: 'Valladolid',
    provincia: 'Valladolid',
    lat: 41.65230,
    lng: -4.72450,
    servicios: ['Zona de entrenamiento', 'Vestuarios', 'Alquiler de pies de gato'],
  },
  'demo-sur': {
    nombre: 'Demo Sur Climbing',
    ciudad: 'Málaga',
    provincia: 'Málaga',
    lat: 36.72130,
    lng: -4.42140,
    servicios: ['Zona de entrenamiento', 'Vestuarios', 'Cafetería', 'Cursos de iniciación'],
  },
};

export function gimnasioDemo(id, modalidadesOrigen, hoy) {
  const base = DEMO[id];
  const sim = GIMNASIOS_DEMO[id];
  const modalidades = normalizarModalidades(modalidadesOrigen);
  return {
    tipo: 'demo',
    nombre: base.nombre,
    slug: id,
    ciudad: base.ciudad,
    provincia: base.provincia,
    direccion: null,
    lat: base.lat,
    lng: base.lng,
    web: null,
    modalidades: modalidades.length ? modalidades : ['boulder'],
    fuente: null,
    verificadoEn: null,
    servicios: base.servicios,
    horario: horarioTexto(sim),
    imagenUrl: null,
    aforoCapacidad: sim.capacidad,
    estado: 'publicado',
    actualizadoPor: 'migracion',
    actualizadoEn: hoy,
  };
}

// ---------- Walls, routes and resets of a demo gym ----------

function rangoDeVias(vias, modalidad) {
  return rangoGrados(vias.map((v) => v.grado), modalidad) ?? { gradoMin: '?', gradoMax: '?' };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

// Walls with no routes to judge by: caves, overhangs and competition walls read as boulder,
// slabs and dihedrals as rope, when the gym offers both.
const ZONAS_CUERDA = /placa|diedro|vertical|cuerda|v[ií]a/i;

/**
 * Modality of one wall and the canonical grade of each of its routes (lib/grados.js).
 * Imported grades mix French, Font, V and Roman numerals; a grade that cannot be read in the
 * wall's scale comes back as null, and the caller drops that route rather than guess.
 */
export function normalizarMuro({ zona, grados, modalidadesGym }) {
  const ofrece = (modalidadesGym ?? []).filter((m) => m === 'boulder' || m === 'deportiva');
  let modalidad;
  if (ofrece.length === 1) modalidad = ofrece[0];
  else if (grados.some(Boolean)) modalidad = modalidadPorGrados(grados);
  else modalidad = ZONAS_CUERDA.test(zona ?? '') ? 'deportiva' : 'boulder';
  return { modalidad, grados: grados.map((g) => canonico(g, modalidad)) };
}

/**
 * Sectors, routes, resets and announcements of one demo gym from one old gym's content.
 * Reset dates are spread over each sector's cycle back from `hoy`, so some walls are fresh
 * this week and the Radar never looks stale.
 */
export function contenidoDemo({ demoId, gym, sectoresViejos, viasViejas, avisosViejos, hoy }) {
  const sectores = [];
  const vias = [];
  const renovaciones = [];
  const porNombre = new Map();

  // Old routes point at their wall by name; group them first, so each wall's modality can be
  // read from its routes' grades before any grade is converted.
  const viejasPorNombre = new Map();
  let descartadas = 0;
  const nombres = new Set(sectoresViejos.map(({ data }) => String(data.nombre ?? '').trim().toLowerCase()));
  for (const vieja of viasViejas) {
    const clave = String(vieja.data.sector ?? '').trim().toLowerCase();
    if (!nombres.has(clave)) {
      descartadas += 1;
      continue;
    }
    viejasPorNombre.set(clave, [...(viejasPorNombre.get(clave) ?? []), vieja]);
  }

  const ordenados = [...sectoresViejos].sort((a, b) => a.data.nombre.localeCompare(b.data.nombre, 'es'));
  ordenados.forEach(({ id, data }, i) => {
    const ciclo = Number.isInteger(data.diasRenovacion) && data.diasRenovacion > 0 ? data.diasRenovacion : 45;
    const haceDias = 1 + Math.round((i / Math.max(ordenados.length, 1)) * Math.min(ciclo, 60));
    const equipando = /equip|renov|cerr/i.test(String(data.estado ?? ''));
    const nombre = texto(data.nombre, 80);
    // Two old walls can share a name: the first one takes the routes, so none is written twice.
    const viejas = viejasPorNombre.get(nombre.toLowerCase()) ?? [];
    viejasPorNombre.delete(nombre.toLowerCase());
    const { modalidad, grados } = normalizarMuro({
      zona: data.zona,
      grados: viejas.map((v) => v.data.grado),
      modalidadesGym: gym.modalidades,
    });
    const sector = {
      nombre,
      zona: texto(data.zona, 80),
      modalidad,
      gradoPredominante: canonico(data.gradoPredominante, modalidad),
      diasRenovacion: Math.min(ciclo, 3650),
      situacion: equipando ? 'equipando' : 'abierto',
      ultimaRenovacion: diasAntes(hoy, haceDias),
      orden: i,
      estado: 'publicado',
    };
    sectores.push({ id, data: sector });
    const suyas = [];
    viejas.forEach((vieja, j) => {
      if (!grados[j]) {
        descartadas += 1;
        return;
      }
      const via = {
        nombre: texto(vieja.data.nombre, 80) ?? 'Sin nombre',
        grado: grados[j],
        modalidad,
        colorNombre: texto(vieja.data.colorNombre, 80),
        colorHex: HEX.test(vieja.data.colorHex ?? '') ? vieja.data.colorHex : null,
        sectorId: id,
        fechaApertura: sector.ultimaRenovacion,
        estado: 'publicado',
      };
      vias.push({ id: vieja.id, data: via });
      suyas.push(via);
    });
    porNombre.set(nombre.toLowerCase(), { id, sector, vias: suyas });
  });

  for (const { id, sector, vias: suyas } of porNombre.values()) {
    const { modalidad } = sector;
    if (suyas.length === 0) continue;
    const colores = [...new Set(suyas.map((v) => v.colorHex).filter(Boolean))].slice(0, 30);
    // The current reset plus earlier ones on the same cycle, up to about four months back.
    for (let k = 0; k < 4; k += 1) {
      const fecha = diasAntes(sector.ultimaRenovacion, k * sector.diasRenovacion);
      if (hoy.getTime() - fecha.getTime() > 120 * DIA_MS) break;
      renovaciones.push({
        id: `${id}-${k}`,
        data: {
          sectorId: id,
          sectorNombre: sector.nombre,
          rocodromoNombre: gym.nombre,
          ciudad: gym.ciudad,
          modalidad,
          fecha,
          viasNuevas: Math.min(suyas.length, 500),
          ...rangoDeVias(suyas, modalidad),
          colores,
          publicadaPor: 'migracion',
        },
      });
    }
  }

  const avisos = avisosViejos.map(({ id, data }) => ({
    id,
    data: {
      titulo: texto(data.titulo, 120) ?? 'Aviso',
      mensaje: texto(data.contenido, 1000) ?? '-',
      tipo: ['informativo', 'evento', 'alerta'].includes(data.tipo) ? data.tipo : 'informativo',
      fechaEvento: null,
      publicarDesde: diasAntes(hoy, 3),
      caducaEn: null,
      estado: 'publicado',
    },
  }));
  avisos.push({
    id: `${demoId}-liga`,
    data: {
      titulo: 'Liga de bloque: primera prueba',
      mensaje: 'Prueba abierta a todos los niveles. Inscripción en recepción. Evento de demostración.',
      tipo: 'evento',
      fechaEvento: diasAntes(hoy, -10),
      publicarDesde: diasAntes(hoy, 2),
      caducaEn: diasAntes(hoy, -11),
      estado: 'publicado',
    },
  });

  return { sectores, vias, renovaciones, avisos, descartadas };
}

// ---------- Occupancy history of a demo gym ----------

/** The last `dias` full days of simulated turnstile data, plus their weekly summary. */
export function historialAforo(demoId, hoy, dias) {
  const capacidad = GIMNASIOS_DEMO[demoId].capacidad;
  const porDia = new Map();
  const inicio = new Date(hoy);
  inicio.setUTCMinutes(0, 0, 0);
  for (let h = dias * 24; h >= 1; h -= 1) {
    const hora = new Date(inicio.getTime() - h * 60 * 60 * 1000);
    const lectura = lecturaSimulada(demoId, hora);
    if (!lectura) continue;
    const zona = enZona(hora);
    const horas = porDia.get(zona.dia) ?? {};
    horas[zona.hora] = { entradas: lectura.entradas, salidas: lectura.salidas };
    porDia.set(zona.dia, horas);
  }
  const diasDocs = [...porDia].map(([fecha, horas]) => ({
    fecha,
    capacidad,
    fuente: 'simulado',
    horas: recalcularDia(horas, capacidad),
  }));
  const ultimos = diasDocs.slice(-28);
  return {
    dias: diasDocs,
    resumen: { media: resumenSemanal(ultimos), diasMuestra: ultimos.length, fuente: 'simulado' },
  };
}

