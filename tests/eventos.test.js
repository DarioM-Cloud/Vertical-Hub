import { describe, expect, it } from 'vitest';
import { calendarioIcs, diaDelEvento, horarioTexto, madridAUtc, plazasOcupadas, precioTexto } from '../lib/eventos.js';
import { GIMNASIOS_CON_EVENTOS, eventosDeEjemplo } from '../lib/eventos-ejemplo.js';
import { aviso } from '../lib/schemas/index.js';

const base = {
  titulo: 'Curso de iniciación', mensaje: 'Dos horas con monitor.', tipo: 'evento',
  fechaEvento: new Date('2026-12-18T11:00:00Z'), publicarDesde: new Date(), caducaEn: null, estado: 'publicado',
};

describe('event schema', () => {
  it('keeps old events without details valid', () => {
    expect(aviso.safeParse(base).success).toBe(true);
  });

  it('accepts full details and rejects an end before the start', () => {
    const lleno = { ...base, categoria: 'curso', horaInicio: '18:00', horaFin: '20:00', nivel: 'iniciacion', precio: 15, plazas: 12, inscripcion: 'En recepción' };
    expect(aviso.safeParse(lleno).success).toBe(true);
    expect(aviso.safeParse({ ...lleno, horaFin: '17:00' }).success).toBe(false);
    expect(aviso.safeParse({ ...lleno, horaInicio: '7:00' }).success).toBe(false);
    expect(aviso.safeParse({ ...lleno, categoria: 'fiesta' }).success).toBe(false);
  });
});

describe('madridAUtc', () => {
  it('uses winter time in December and summer time in July', () => {
    expect(madridAUtc('2026-12-18', '19:00').toISOString()).toBe('2026-12-18T18:00:00.000Z');
    expect(madridAUtc('2026-07-10', '19:00').toISOString()).toBe('2026-07-10T17:00:00.000Z');
  });
});

describe('texts', () => {
  it('formats price and hours', () => {
    expect(precioTexto(0)).toBe('Gratis');
    expect(precioTexto(8)).toBe('8 €');
    expect(precioTexto(12.5)).toBe('12,50 €');
    expect(precioTexto(null)).toBeNull();
    expect(horarioTexto('19:00', '22:00')).toBe('19:00 a 22:00');
    expect(horarioTexto(null, null)).toBeNull();
  });

  it('reads the event day in Madrid', () => {
    expect(diaDelEvento('2026-12-18T11:00:00.000Z')).toBe('2026-12-18');
  });
});

describe('plazasOcupadas', () => {
  const evento = { gymId: 'demo-norte', eventoId: 'e1', plazas: 40, fechaEventoIso: '2026-12-28T11:00:00.000Z' };

  it('is stable, within the places and never goes down as the day gets closer', () => {
    const lejos = plazasOcupadas(evento, new Date('2026-12-08T10:00:00Z'));
    const cerca = plazasOcupadas(evento, new Date('2026-12-26T10:00:00Z'));
    expect(plazasOcupadas(evento, new Date('2026-12-08T10:00:00Z'))).toBe(lejos);
    expect(cerca).toBeGreaterThanOrEqual(lejos);
    expect(cerca).toBeLessThanOrEqual(40);
    expect(plazasOcupadas({ ...evento, plazas: null })).toBeNull();
  });
});

describe('calendarioIcs', () => {
  it('writes a timed event in UTC with escaped text and CRLF lines', () => {
    const ics = calendarioIcs({
      uid: 'demo-norte-e1@vertical-hub', titulo: 'Liga, prueba 1', descripcion: 'Línea 1\nLínea 2',
      lugar: 'Demo Norte; Valladolid', dia: '2026-12-18', horaInicio: '19:00', horaFin: '22:00', url: 'https://example.com/e1',
    }, new Date('2026-12-08T10:00:00Z'));
    expect(ics).toContain('DTSTART:20261218T180000Z\r\n');
    expect(ics).toContain('DTEND:20261218T210000Z\r\n');
    expect(ics).toContain('SUMMARY:Liga\\, prueba 1\r\n');
    expect(ics).toContain('DESCRIPTION:Línea 1\\nLínea 2\r\n');
    expect(ics).toContain('LOCATION:Demo Norte\\; Valladolid\r\n');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });

  it('writes an all-day event without a start time and folds long lines', () => {
    const ics = calendarioIcs({ uid: 'x', titulo: 'a'.repeat(120), descripcion: '', lugar: '', dia: '2026-12-31' });
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    for (const linea of ics.split('\r\n')) expect(new TextEncoder().encode(linea).length).toBeLessThanOrEqual(75);
  });
});

describe('example events', () => {
  it('match the schema, sit in the future and say they are examples', () => {
    const ahora = new Date('2026-12-08T10:00:00Z');
    for (const gymId of GIMNASIOS_CON_EVENTOS) {
      const eventos = eventosDeEjemplo(gymId, '2026-12-08', ahora);
      expect(eventos.length).toBeGreaterThanOrEqual(5);
      for (const { id, data } of eventos) {
        expect(id.startsWith(`${gymId}-`)).toBe(true);
        expect(aviso.safeParse(data).success).toBe(true);
        expect(data.fechaEvento.getTime()).toBeGreaterThan(ahora.getTime());
        expect(data.mensaje).toMatch(/Evento de ejemplo\.$/);
      }
    }
  });
});
