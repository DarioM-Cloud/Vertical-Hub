// Simulated turnstile for the demo gyms (docs/concept.md §5). It produces the counts a real
// turnstile would send for one past hour. The numbers depend only on the gym and the hour,
// so a retried GitHub Actions run sends the same counts and the endpoint overwrites them.
import { enZona } from './aforo.js';

/** Demo gyms the simulator feeds: capacity and opening hours (from, to) by weekday type. */
export const GIMNASIOS_DEMO = {
  'demo-norte': { capacidad: 120, laborable: [10, 23], finde: [9, 21], escala: 1 },
  'demo-sur': { capacidad: 180, laborable: [9, 23], finde: [10, 20], escala: 1.3 },
};

// Expected arrivals per hour for a gym of scale 1. Weekday evenings after work are the peak;
// weekends peak late morning. Hours not listed get a small base.
const LLEGADAS_LABORABLE = { 10: 6, 11: 7, 12: 8, 13: 9, 14: 8, 15: 7, 16: 12, 17: 22, 18: 34, 19: 38, 20: 28, 21: 14, 22: 5 };
const LLEGADAS_FINDE = { 9: 10, 10: 20, 11: 26, 12: 24, 13: 14, 14: 8, 15: 10, 16: 14, 17: 16, 18: 12, 19: 8, 20: 4 };

/** Deterministic pseudo-random numbers from a text seed (FNV-1a hash + mulberry32). */
export function aleatorio(semilla) {
  let h = 2166136261;
  for (let i = 0; i < semilla.length; i += 1) {
    h ^= semilla.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let estado = h >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function abierto(gym, diaSemana, hora) {
  const [desde, hasta] = diaSemana >= 6 ? gym.finde : gym.laborable;
  return hora >= desde && hora < hasta;
}

function esperadas(gym, diaSemana, hora) {
  const tabla = diaSemana >= 6 ? LLEGADAS_FINDE : LLEGADAS_LABORABLE;
  return (tabla[hora] ?? 3) * gym.escala;
}

/**
 * Counts for one gym and the hour that starts at `inicio` (a Date on the hour),
 * or null when the gym is closed. Most people stay one to two hours; at closing time
 * everybody leaves (the endpoint clamps the running total at zero).
 */
export function lecturaSimulada(rocodromoId, inicio) {
  const gym = GIMNASIOS_DEMO[rocodromoId];
  if (!gym) throw new Error(`unknown demo gym: ${rocodromoId}`);
  const { dia, hora, diaSemana } = enZona(inicio);
  const h = Number(hora);
  if (!abierto(gym, diaSemana, h)) return null;

  const azar = aleatorio(`${rocodromoId}|${dia}|${hora}`);
  const ruido = () => 0.75 + azar() * 0.5;
  const entradas = Math.round(esperadas(gym, diaSemana, h) * ruido());
  const [, cierre] = diaSemana >= 6 ? gym.finde : gym.laborable;
  const salidas = h === cierre - 1
    ? gym.capacidad
    : Math.round((0.55 * esperadas(gym, diaSemana, h - 1) + 0.35 * esperadas(gym, diaSemana, h - 2)) * ruido());

  return { rocodromoId, hora: horaIso(inicio), entradas, salidas };
}

/** ISO 8601 with the Madrid offset, as the endpoint expects. */
export function horaIso(date) {
  const { dia, hora } = enZona(date);
  const utcHora = date.getUTCHours();
  const offset = (Number(hora) - utcHora + 24) % 24;
  return `${dia}T${hora}:00:00+${String(offset).padStart(2, '0')}:00`;
}

/** Start of the last full hour before `ahora`. */
export function horaAnterior(ahora = new Date()) {
  const inicio = new Date(ahora);
  inicio.setUTCMinutes(0, 0, 0);
  inicio.setUTCHours(inicio.getUTCHours() - 1);
  return inicio;
}

const UNA_HORA_MS = 60 * 60 * 1000;

/**
 * Starts of every hour of the Madrid day of the last full hour, from midnight up to that hour,
 * oldest first. Sending them all on each run heals the hours a late or skipped run missed:
 * the running total starts at opening time, so one missing hour leaves the rest of the day low.
 */
export function horasDelDia(ahora = new Date()) {
  const fin = horaAnterior(ahora);
  const { dia } = enZona(fin);
  const horas = [];
  // At most 25 iterations: the longest day has 25 hours (end of summer time).
  for (let t = fin; enZona(t).dia === dia; t = new Date(t.getTime() - UNA_HORA_MS)) {
    horas.unshift(t);
  }
  return horas;
}

/** Counts of every demo gym for every open hour of today so far: the body the simulator sends. */
export function lecturasDelDia(ahora = new Date()) {
  return horasDelDia(ahora).flatMap((inicio) =>
    Object.keys(GIMNASIOS_DEMO).map((id) => lecturaSimulada(id, inicio)).filter(Boolean),
  );
}
