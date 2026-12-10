// Climbing level from the logbook (docs/design.md §4). Pure functions: the server actions call
// them after every logbook change and store the result in the public profile.
//
// Rules, so the number means "what you climb now" and not "how much you log":
// - Boulder (Fontainebleau) and rope (French) are separate: two scales cannot be averaged.
// - Only sends count (on sight, flash, redpoint). Attempts with falls ("pegues") do not.
// - Only the last 12 months, and only the 10 hardest sends: warm-ups do not pull it down.
import { FONT, FRANCESA, canonico } from './grados.js';

export const ESTILOS_ENCADENE = ['a_vista', 'flash', 'encadenada'];
export const NIVEL_MEJORES = 10;
export const NIVEL_DIAS = 365;
export const MODALIDADES_NIVEL = ['boulder', 'deportiva'];
/** Logbook entries a profile page shows; the level has its own query and is never cut. */
export const LIMITE_CUADERNILLO = 200;

const DIA_MS = 24 * 60 * 60 * 1000;

const escala = (modalidad) => (modalidad === 'boulder' ? FONT : FRANCESA);

/** Date of an ascent as a Date, whatever wrote it (Date, Firestore Timestamp or ISO text). */
export function aFecha(valor) {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  if (valor && typeof valor.toDate === 'function') return valor.toDate();
  if (typeof valor === 'string') {
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Position of each counted send in its scale, by modality, for the window ending at `ahora`. */
function encadenesPorModalidad(ascensiones, ahora, dias) {
  const fin = ahora.getTime();
  const inicio = fin - dias * DIA_MS;
  const porModalidad = { boulder: [], deportiva: [] };
  for (const a of ascensiones) {
    if (!porModalidad[a.modalidad] || !ESTILOS_ENCADENE.includes(a.estilo)) continue;
    const t = aFecha(a.fecha)?.getTime();
    if (t == null || t < inicio || t > fin) continue;
    const grado = canonico(a.grado, a.modalidad);
    if (!grado) continue;
    porModalidad[a.modalidad].push(escala(a.modalidad).indexOf(grado));
  }
  return porModalidad;
}

function resumir(posiciones, modalidad) {
  if (posiciones.length === 0) return null;
  const lista = escala(modalidad);
  const mejores = [...posiciones].sort((a, b) => b - a).slice(0, NIVEL_MEJORES);
  const media = mejores.reduce((suma, i) => suma + i, 0) / mejores.length;
  return {
    grado: lista[Math.round(media)],
    // Position in the scale with one decimal: 12.4 is "6b, a bit closer to 6b+". Lets the profile
    // show progress inside a grade without inventing half grades.
    media: Math.round(media * 10) / 10,
    mejor: lista[mejores[0]],
    contadas: mejores.length,
    encadenes: posiciones.length,
  };
}

/**
 * Level per modality: { boulder, deportiva }, each null or
 * { grado, media, mejor, contadas, encadenes }.
 * `ascensiones`: [{ grado, modalidad, estilo, fecha }].
 */
export function calcularNivel(ascensiones, ahora = new Date(), dias = NIVEL_DIAS) {
  const porModalidad = encadenesPorModalidad(ascensiones, ahora, dias);
  return {
    boulder: resumir(porModalidad.boulder, 'boulder'),
    deportiva: resumir(porModalidad.deportiva, 'deportiva'),
  };
}

/** Share of the way from the level grade to the next one, 0 to 1, for a progress bar. */
export function avanceEnGrado(nivel) {
  if (!nivel) return 0;
  const base = Math.round(nivel.media);
  return Math.min(1, Math.max(0, nivel.media - base + 0.5));
}

/**
 * Month by month, oldest first: sends and the hardest send of each modality, for the last `meses`
 * months including the current one. Months with nothing logged come back with zeros, so a gap
 * shows as a gap. Months are calendar months in UTC (AAAA-MM).
 */
export function evolucionMensual(ascensiones, ahora = new Date(), meses = 6) {
  const claves = [];
  for (let i = meses - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth() - i, 1));
    claves.push(d.toISOString().slice(0, 7));
  }
  const porMes = new Map(claves.map((mes) => [mes, { mes, encadenes: 0, boulder: -1, deportiva: -1 }]));
  for (const a of ascensiones) {
    if (!MODALIDADES_NIVEL.includes(a.modalidad) || !ESTILOS_ENCADENE.includes(a.estilo)) continue;
    const fecha = aFecha(a.fecha);
    const fila = fecha && porMes.get(fecha.toISOString().slice(0, 7));
    const grado = fila && canonico(a.grado, a.modalidad);
    if (!grado) continue;
    fila.encadenes += 1;
    fila[a.modalidad] = Math.max(fila[a.modalidad], escala(a.modalidad).indexOf(grado));
  }
  return [...porMes.values()].map((fila) => ({
    mes: fila.mes,
    encadenes: fila.encadenes,
    boulder: fila.boulder === -1 ? null : FONT[fila.boulder],
    deportiva: fila.deportiva === -1 ? null : FRANCESA[fila.deportiva],
  }));
}
