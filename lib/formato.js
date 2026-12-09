// Dates as the pages show them, always in the gyms' time zone so server and browser agree.

const ZONA = 'Europe/Madrid';
const DIA_MS = 24 * 60 * 60 * 1000;

export const diaMes = new Intl.DateTimeFormat('es-ES', { day: 'numeric', timeZone: ZONA });
export const mesCorto = new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: ZONA });
export const fechaLarga = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONA });
export const diaSemana = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: ZONA });

/** "hoy", "ayer" or "hace N días" from an ISO date. */
export function haceDias(isoFecha, ahora = new Date()) {
  const dias = Math.max(0, Math.floor((ahora.getTime() - Date.parse(isoFecha)) / DIA_MS));
  if (dias === 0) return 'hoy';
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

/** "Viernes" rather than "viernes", for the start of a line. */
export function diaSemanaMayuscula(fecha) {
  const dia = diaSemana.format(fecha);
  return dia.charAt(0).toUpperCase() + dia.slice(1);
}

/** Short month without the trailing dot Spanish formats add ("dic", not "dic."). */
export function mes(isoFecha) {
  return mesCorto.format(new Date(isoFecha)).replace('.', '');
}
