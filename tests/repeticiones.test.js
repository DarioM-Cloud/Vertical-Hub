import { describe, expect, it } from 'vitest';
import { contarAscensiones, masRepetidas, repeticionesSimuladas, semanaDe } from '@/lib/repeticiones';

const jueves = new Date('2026-12-10T18:00:00Z');
const vias = [
  { id: 'facil', grado: '6A', modalidad: 'boulder', fechaApertura: '2026-11-01T10:00:00Z' },
  { id: 'nueva', grado: '6A', modalidad: 'boulder', fechaApertura: '2026-12-08T10:00:00Z' },
  { id: 'dura', grado: '8A', modalidad: 'boulder', fechaApertura: '2026-11-01T10:00:00Z' },
  { id: 'cuerda', grado: '6a', modalidad: 'deportiva', fechaApertura: '2026-11-01T10:00:00Z' },
];

describe('the week', () => {
  it('starts on Monday in Spain', () => {
    expect(semanaDe(jueves)).toEqual({ lunes: '2026-12-07', dias: 4 });
    // Sunday 23:30 in Madrid is still the same week, although it is Monday in UTC+2 zones.
    expect(semanaDe(new Date('2026-12-13T22:30:00Z'))).toEqual({ lunes: '2026-12-07', dias: 7 });
  });
});

describe('simulated repeats', () => {
  it('is the same on every read of the same moment', () => {
    expect([...repeticionesSimuladas('demo-norte', vias, jueves)])
      .toEqual([...repeticionesSimuladas('demo-norte', vias, jueves)]);
  });

  it('favours popular grades and new routes', () => {
    const conteo = repeticionesSimuladas('demo-norte', vias, jueves);
    expect(conteo.get('facil')).toBeGreaterThan(conteo.get('dura'));
    expect(conteo.get('dura')).toBeLessThanOrEqual(1);
  });

  it('only grows as the week goes on', () => {
    const lunes = repeticionesSimuladas('demo-norte', vias, new Date('2026-12-07T18:00:00Z'));
    const domingo = repeticionesSimuladas('demo-norte', vias, new Date('2026-12-13T18:00:00Z'));
    for (const v of vias) expect(domingo.get(v.id)).toBeGreaterThanOrEqual(lunes.get(v.id));
  });
});

describe('ranking', () => {
  it('counts real ascents of this week only, one each', () => {
    const desde = new Date('2026-12-07T00:00:00Z');
    const conteo = contarAscensiones([
      { viaId: 'a', fecha: new Date('2026-12-08T10:00:00Z') },
      { viaId: 'a', fecha: new Date('2026-12-09T10:00:00Z') },
      { viaId: 'b', fecha: new Date('2026-12-01T10:00:00Z') },
      { viaId: null, fecha: new Date('2026-12-08T10:00:00Z') },
    ], desde);
    expect([...conteo]).toEqual([['a', 2]]);
  });

  it('ranks by repeats, then newest, and leaves out zeros', () => {
    const top = masRepetidas(vias, new Map([['facil', 5], ['nueva', 5], ['dura', 0], ['cuerda', 9]]), 2);
    expect(top.map((v) => v.id)).toEqual(['cuerda', 'nueva']);
  });
});
