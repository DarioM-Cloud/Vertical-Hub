// Estimated occupancy (docs/design.md §5.4): pure functions shared by the ingestion endpoint,
// the turnstile simulator and the seed. No Firestore here, so it is unit-tested directly.

export const ZONA = 'Europe/Madrid';
/** Days of history averaged into the quiet-hours summary. */
export const DIAS_RESUMEN = 28;

const DIAS_SEMANA = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

const formato = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

/** Day id, hour bucket and ISO weekday of an instant, in the gyms' time zone. */
export function enZona(date) {
  const parts = Object.fromEntries(formato.formatToParts(date).map(({ type, value }) => [type, value]));
  return {
    dia: `${parts.year}-${parts.month}-${parts.day}`,
    hora: parts.hour,
    diaSemana: DIAS_SEMANA[parts.weekday],
  };
}

function limitar(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Recomputes the running total `dentro` of every hour of a day from its entries and exits.
 * The gym opens empty each day. Order-independent, so a late or repeated hour cannot
 * leave the following hours wrong.
 */
export function recalcularDia(horas, capacidad) {
  let dentro = 0;
  const resultado = {};
  for (const hora of Object.keys(horas).sort()) {
    const { entradas, salidas } = horas[hora];
    dentro = limitar(dentro + entradas - salidas, 0, capacidad);
    resultado[hora] = { entradas, salidas, dentro };
  }
  return resultado;
}

/** Sets one hour's counts (overwriting a previous send of the same hour) and recomputes the day. */
export function aplicarLectura(horas, hora, entradas, salidas, capacidad) {
  return aplicarLecturas(horas, [{ hora, entradas, salidas }], capacidad);
}

/**
 * Sets several hours of one day at once (each overwrites a previous send of that hour) and
 * recomputes the day, so a batch costs one write however many hours it carries.
 */
export function aplicarLecturas(horas, lecturas, capacidad) {
  const nuevas = { ...horas };
  for (const { hora, entradas, salidas } of lecturas) nuevas[hora] = { entradas, salidas };
  return recalcularDia(nuevas, capacidad);
}

/** People inside at the latest hour that has data, or null for a day with no data. */
export function ultimoDentro(horas) {
  const ultima = Object.keys(horas ?? {}).sort().at(-1);
  return ultima ? { hora: ultima, dentro: horas[ultima].dentro } : null;
}

/**
 * Average people inside by weekday and hour ("d-HH") over the given day documents.
 * Each bucket is averaged over the days that have it, rounded to one decimal.
 */
export function resumenSemanal(dias) {
  const sumas = new Map();
  for (const { fecha, horas } of dias) {
    const diaSemana = enZona(new Date(`${fecha}T12:00:00Z`)).diaSemana;
    for (const [hora, { dentro }] of Object.entries(horas ?? {})) {
      const clave = `${diaSemana}-${hora}`;
      const actual = sumas.get(clave) ?? { total: 0, n: 0 };
      sumas.set(clave, { total: actual.total + dentro, n: actual.n + 1 });
    }
  }
  const media = {};
  for (const [clave, { total, n }] of sumas) {
    media[clave] = Math.round((total / n) * 10) / 10;
  }
  return media;
}

/** Level shown to climbers for a share of the capacity. */
export function nivelOcupacion(dentro, capacidad) {
  const ratio = capacidad > 0 ? dentro / capacidad : 0;
  if (ratio < 0.35) return 'tranquilo';
  if (ratio < 0.7) return 'normal';
  return 'lleno';
}
