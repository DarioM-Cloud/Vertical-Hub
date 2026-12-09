// "Most repeated routes this week" for a gym page (docs/concept.md §5).
// Real gyms will count the ascents climbers log; demo gyms have no climbers, so their counts are
// simulated here: deterministic for each route and week, computed on read, never written.
import { GIMNASIOS_DEMO, aleatorio } from './aforo-simulador.js';
import { enZona } from './aforo.js';
import { FONT, FRANCESA } from './grados.js';

const DIA_MS = 24 * 60 * 60 * 1000;

/** The week of `ahora` in the gyms' time zone: its Monday as AAAA-MM-DD, and days so far (1 to 7). */
export function semanaDe(ahora = new Date()) {
  const { dia, diaSemana } = enZona(ahora);
  const lunes = new Date(Date.parse(`${dia}T12:00:00Z`) - (diaSemana - 1) * DIA_MS);
  return { lunes: lunes.toISOString().slice(0, 10), dias: diaSemana };
}

// Grades most climbers can do are repeated most: the curve peaks at 6A on boulder walls and
// 6a on rope walls, and halves about three grades away.
const PICO = { boulder: FONT.indexOf('6A'), deportiva: FRANCESA.indexOf('6a') };
const ANCHO = 3;
const BASE_SEMANAL = 24;

function popularidad(grado, modalidad) {
  const lista = modalidad === 'boulder' ? FONT : FRANCESA;
  const i = lista.indexOf(grado);
  if (i === -1) return 0;
  const d = i - PICO[modalidad];
  return Math.exp(-(d * d) / (2 * ANCHO * ANCHO));
}

/**
 * Simulated repeats so far this week for each route of a demo gym: more for popular grades and
 * routes set in the last weeks, scaled by the gym size and by how much of the week has passed.
 * `vias`: [{ id, grado, modalidad, fechaApertura (ISO) }]. Returns Map viaId → repeats.
 */
export function repeticionesSimuladas(gymId, vias, ahora = new Date()) {
  const escala = GIMNASIOS_DEMO[gymId]?.escala ?? 1;
  const semana = semanaDe(ahora);
  const conteo = new Map();
  for (const via of vias) {
    const dias = via.fechaApertura ? (ahora.getTime() - Date.parse(via.fechaApertura)) / DIA_MS : 99;
    const novedad = dias < 7 ? 1.6 : dias < 21 ? 1.2 : 1;
    const azar = aleatorio(`${gymId}|${via.id}|${semana.lunes}`)();
    const n = BASE_SEMANAL * escala * popularidad(via.grado, via.modalidad) * novedad
      * (0.6 + 0.8 * azar) * (semana.dias / 7);
    conteo.set(via.id, Math.round(n));
  }
  return conteo;
}

/**
 * Real repeats: logged ascents of this week grouped by route. Each ascent counts once;
 * who logged it is never read or returned. `ascensiones`: [{ viaId, fecha (Date) }].
 */
export function contarAscensiones(ascensiones, desde) {
  const conteo = new Map();
  for (const { viaId, fecha } of ascensiones) {
    if (!viaId || !(fecha instanceof Date) || fecha < desde) continue;
    conteo.set(viaId, (conteo.get(viaId) ?? 0) + 1);
  }
  return conteo;
}

/** The `n` routes with most repeats (ties: newest first), leaving out routes nobody repeated. */
export function masRepetidas(vias, conteo, n = 10) {
  return vias
    .map((via) => ({ ...via, repeticiones: conteo.get(via.id) ?? 0 }))
    .filter((via) => via.repeticiones > 0)
    .sort((a, b) => b.repeticiones - a.repeticiones
      || String(b.fechaApertura ?? '').localeCompare(String(a.fechaApertura ?? '')))
    .slice(0, n);
}
