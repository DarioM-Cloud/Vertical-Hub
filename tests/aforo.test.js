import { describe, expect, it } from 'vitest';
import { aplicarLectura, enZona, nivelOcupacion, recalcularDia, resumenSemanal, ultimoDentro } from '@/lib/aforo';
import { GIMNASIOS_DEMO, horaAnterior, horaIso, lecturaSimulada } from '@/lib/aforo-simulador';
import { aforoLectura } from '@/lib/schemas';

describe('time zone', () => {
  it('uses Madrid time in winter (UTC+1)', () => {
    expect(enZona(new Date('2026-12-08T17:30:00Z'))).toEqual({ dia: '2026-12-08', hora: '18', diaSemana: 2 });
  });

  it('uses Madrid time in summer (UTC+2) and crosses midnight', () => {
    expect(enZona(new Date('2026-07-04T22:15:00Z'))).toEqual({ dia: '2026-07-05', hora: '00', diaSemana: 7 });
  });

  it('writes the hour with its offset', () => {
    expect(horaIso(new Date('2026-12-08T17:00:00Z'))).toBe('2026-12-08T18:00:00+01:00');
    expect(horaIso(new Date('2026-07-04T16:00:00Z'))).toBe('2026-07-04T18:00:00+02:00');
  });

  it('takes the last full hour', () => {
    expect(horaAnterior(new Date('2026-12-08T17:05:12Z')).toISOString()).toBe('2026-12-08T16:00:00.000Z');
  });
});

describe('running total', () => {
  it('adds entries and subtracts exits hour by hour', () => {
    const horas = recalcularDia({ '10': { entradas: 10, salidas: 0 }, '11': { entradas: 5, salidas: 3 } }, 100);
    expect(horas['10'].dentro).toBe(10);
    expect(horas['11'].dentro).toBe(12);
  });

  it('never goes below zero or above the capacity', () => {
    const horas = recalcularDia({ '10': { entradas: 80, salidas: 0 }, '11': { entradas: 50, salidas: 0 }, '12': { entradas: 0, salidas: 500 } }, 100);
    expect(horas['11'].dentro).toBe(100);
    expect(horas['12'].dentro).toBe(0);
  });

  it('overwrites a repeated hour instead of adding it twice', () => {
    let horas = aplicarLectura({}, '10', 10, 0, 100);
    horas = aplicarLectura(horas, '10', 10, 0, 100);
    expect(horas['10'].dentro).toBe(10);
  });

  it('fixes later hours when an earlier hour arrives late', () => {
    let horas = aplicarLectura({}, '11', 5, 0, 100);
    horas = aplicarLectura(horas, '10', 10, 0, 100);
    expect(horas['11'].dentro).toBe(15);
    expect(ultimoDentro(horas)).toEqual({ hora: '11', dentro: 15 });
  });

  it('has no latest value on an empty day', () => {
    expect(ultimoDentro({})).toBeNull();
  });
});

describe('weekly summary', () => {
  it('averages the same weekday and hour across weeks', () => {
    const media = resumenSemanal([
      { fecha: '2026-12-01', horas: { '18': { entradas: 0, salidas: 0, dentro: 40 } } },
      { fecha: '2026-12-08', horas: { '18': { entradas: 0, salidas: 0, dentro: 61 } } },
      { fecha: '2026-12-06', horas: { '11': { entradas: 0, salidas: 0, dentro: 30 } } },
    ]);
    expect(media).toEqual({ '2-18': 50.5, '7-11': 30 });
  });

  it('labels the level from the share of capacity', () => {
    expect(nivelOcupacion(20, 100)).toBe('tranquilo');
    expect(nivelOcupacion(50, 100)).toBe('normal');
    expect(nivelOcupacion(90, 100)).toBe('lleno');
  });
});

describe('simulated turnstile', () => {
  const tuesdayEvening = new Date('2026-12-08T18:00:00Z'); // 19:00 in Madrid

  it('sends nothing while the gym is closed', () => {
    expect(lecturaSimulada('demo-norte', new Date('2026-12-08T03:00:00Z'))).toBeNull();
  });

  it('is the same for the same gym and hour, so a retry does not change the data', () => {
    expect(lecturaSimulada('demo-norte', tuesdayEvening)).toEqual(lecturaSimulada('demo-norte', tuesdayEvening));
  });

  it('produces a body the endpoint accepts', () => {
    const lecturas = Object.keys(GIMNASIOS_DEMO).map((id) => lecturaSimulada(id, tuesdayEvening));
    expect(aforoLectura.safeParse({ lecturas }).success).toBe(true);
  });

  it('is busier on a weekday evening than at midday', () => {
    const tarde = lecturaSimulada('demo-norte', tuesdayEvening).entradas;
    const mediodia = lecturaSimulada('demo-norte', new Date('2026-12-08T11:00:00Z')).entradas;
    expect(tarde).toBeGreaterThan(mediodia);
  });

  it('empties the gym at closing time', () => {
    const cierre = lecturaSimulada('demo-norte', new Date('2026-12-08T21:00:00Z')); // 22:00, last hour
    expect(cierre.salidas).toBe(GIMNASIOS_DEMO['demo-norte'].capacidad);
  });
});
