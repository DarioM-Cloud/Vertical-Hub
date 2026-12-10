import { aleatorio } from './aforo-simulador.js';
import { enZona } from './aforo.js';

// Event helpers shared by the server pages and the calendar file. Pure: no Firestore here.

export const CATEGORIAS = {
  competicion: 'Competición',
  curso: 'Curso',
  quedada: 'Quedada',
  apertura: 'Apertura de muro',
  otro: 'Evento',
};

export const NIVELES = {
  todos: 'Todos los niveles',
  iniciacion: 'Iniciación',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
};

const DIA_MS = 24 * 60 * 60 * 1000;

/** The event day in the gym's time zone, "YYYY-MM-DD". `fechaEvento` is stored at midday UTC. */
export function diaDelEvento(fechaEventoIso) {
  return enZona(new Date(fechaEventoIso)).dia;
}

/** "Gratis", "8 €" or "12,50 €"; null when the gym did not say. */
export function precioTexto(precio) {
  if (precio == null) return null;
  if (precio === 0) return 'Gratis';
  return `${new Intl.NumberFormat('es-ES', { minimumFractionDigits: Number.isInteger(precio) ? 0 : 2 }).format(precio)} €`;
}

/** "19:00 a 22:00", "desde las 19:00" or null. */
export function horarioTexto(horaInicio, horaFin) {
  if (horaInicio && horaFin) return `${horaInicio} a ${horaFin}`;
  if (horaInicio) return `desde las ${horaInicio}`;
  return null;
}

/**
 * Places taken in an example event. Simulated, like the turnstile: it fills up as the day gets
 * closer, never goes down from one day to the next, and is the same for every visitor.
 */
export function plazasOcupadas({ gymId, eventoId, plazas, fechaEventoIso }, ahora = new Date()) {
  if (!plazas) return null;
  const azar = aleatorio(`${gymId}/${eventoId}`);
  const interes = 0.55 + azar() * 0.45;
  const diasQueFaltan = Math.max(0, (Date.parse(fechaEventoIso) - ahora.getTime()) / DIA_MS);
  const avance = Math.min(1, Math.max(0.15, 1 - diasQueFaltan / 21));
  return Math.min(plazas, Math.round(plazas * interes * avance));
}

/** Offset of Europe/Madrid from UTC, in minutes, at a given instant. */
function desfaseMadrid(instante) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(instante).map(({ type, value }) => [type, value]),
  );
  const comoUtc = Date.UTC(partes.year, partes.month - 1, partes.day, partes.hour, partes.minute);
  return Math.round((comoUtc - instante.getTime()) / 60000);
}

/** A local time in Madrid ("2026-12-18", "19:00") as a real instant, summer time included. */
export function madridAUtc(dia, horaMinuto) {
  const [anio, mesNum, diaNum] = dia.split('-').map(Number);
  const [h, m] = horaMinuto.split(':').map(Number);
  const ingenuo = Date.UTC(anio, mesNum - 1, diaNum, h, m);
  // Two passes: the offset of the guess, then the offset of the corrected instant.
  const primero = ingenuo - desfaseMadrid(new Date(ingenuo)) * 60000;
  return new Date(ingenuo - desfaseMadrid(new Date(primero)) * 60000);
}

// ---------- Calendar file (RFC 5545) ----------

const escapar = (texto) => String(texto ?? '')
  .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

const sello = (fecha) => fecha.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** Lines longer than 75 bytes are folded with CRLF plus a space, as the standard asks. */
function plegar(linea) {
  const bytes = new TextEncoder().encode(linea);
  if (bytes.length <= 75) return linea;
  const partes = [];
  let actual = '';
  let tam = 0;
  for (const caracter of linea) {
    const t = new TextEncoder().encode(caracter).length;
    if (tam + t > (partes.length === 0 ? 75 : 74)) {
      partes.push(actual);
      actual = '';
      tam = 0;
    }
    actual += caracter;
    tam += t;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

/** The VEVENT lines of one event. Without a start time it is an all-day event. */
function lineasEvento({ uid, titulo, descripcion, lugar, dia, horaInicio, horaFin, url }, ahora) {
  const lineas = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${sello(ahora)}`,
  ];
  if (horaInicio) {
    const inicio = madridAUtc(dia, horaInicio);
    const fin = horaFin ? madridAUtc(dia, horaFin) : new Date(inicio.getTime() + 2 * 60 * 60 * 1000);
    lineas.push(`DTSTART:${sello(inicio)}`, `DTEND:${sello(fin)}`);
  } else {
    const siguiente = new Date(Date.parse(`${dia}T00:00:00Z`) + DIA_MS).toISOString().slice(0, 10);
    lineas.push(`DTSTART;VALUE=DATE:${dia.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${siguiente.replace(/-/g, '')}`);
  }
  lineas.push(
    `SUMMARY:${escapar(titulo)}`,
    `DESCRIPTION:${escapar(descripcion)}`,
    `LOCATION:${escapar(lugar)}`,
  );
  if (url) lineas.push(`URL:${url}`);
  lineas.push('END:VEVENT');
  return lineas;
}

/**
 * Several events as one calendar a calendar app can subscribe to (RFC 5545). `nombre` is the
 * calendar's name in Google Calendar, Outlook and Apple Calendar; they refresh it on their own.
 */
export function calendarioIcsVarios({ nombre = null, eventos }, ahora = new Date()) {
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vertical Hub//Eventos//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  if (nombre) {
    lineas.push(
      `X-WR-CALNAME:${escapar(nombre)}`,
      'X-WR-TIMEZONE:Europe/Madrid',
      // A hint for how often to check for changes; each app decides in the end.
      'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
      'X-PUBLISHED-TTL:PT6H',
    );
  }
  for (const evento of eventos) lineas.push(...lineasEvento(evento, ahora));
  lineas.push('END:VCALENDAR');
  return `${lineas.map(plegar).join('\r\n')}\r\n`;
}

/** One event as an .ics file to download. */
export function calendarioIcs(evento, ahora = new Date()) {
  return calendarioIcsVarios({ eventos: [evento] }, ahora);
}

/**
 * A public event (lib/server/evento.js `eventoPublico`) as the input of the .ics helpers.
 * `origen` is the site's origin, for the link back to the event page.
 */
export function eventoParaIcs(evento, gym, origen) {
  const pagina = `${origen}/rocodromos/${evento.gymId}/eventos/${evento.id}`;
  return {
    uid: `${evento.gymId}-${evento.id}@vertical-hub`,
    titulo: evento.titulo,
    descripcion: `${evento.ejemplo ? 'Evento de ejemplo. ' : ''}${evento.mensaje ?? ''}\n\n${pagina}`,
    lugar: [gym.nombre, gym.direccion, gym.ciudad].filter(Boolean).join(', '),
    dia: diaDelEvento(evento.fechaEvento),
    horaInicio: evento.horaInicio,
    horaFin: evento.horaFin,
    url: pagina,
  };
}

// ---------- Month grid ----------

/**
 * The weeks of a month for a calendar grid, Monday first: an array of weeks, each of seven
 * "YYYY-MM-DD" strings or null for the days outside the month. `mes` is 1 to 12.
 */
export function semanasDelMes(anio, mes) {
  const primero = new Date(Date.UTC(anio, mes - 1, 1));
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const hueco = (primero.getUTCDay() + 6) % 7; // Monday = 0
  const celdas = [...Array(hueco).fill(null)];
  for (let d = 1; d <= dias; d += 1) {
    celdas.push(`${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  while (celdas.length % 7) celdas.push(null);
  const semanas = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

/** The month after (+1) or before (-1) { anio, mes }. */
export function moverMes({ anio, mes }, paso) {
  const total = anio * 12 + (mes - 1) + paso;
  return { anio: Math.floor(total / 12), mes: (total % 12) + 1 };
}
