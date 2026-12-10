import { describe, expect, it } from 'vitest';
import { avanceEnGrado, calcularNivel, evolucionMensual } from '@/lib/nivel';

const ahora = new Date('2026-12-10T12:00:00Z');
const hace = (dias) => new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
const via = (grado, modalidad = 'deportiva', estilo = 'encadenada', fecha = hace(5)) => ({ grado, modalidad, estilo, fecha });

describe('level from the logbook', () => {
  it('is null for each modality with nothing logged', () => {
    expect(calcularNivel([], ahora)).toEqual({ boulder: null, deportiva: null });
  });

  it('averages the sends of one modality and names the grade', () => {
    const nivel = calcularNivel([via('6a'), via('6b')], ahora).deportiva;
    // 6a and 6b are two steps apart: the average sits on 6a+.
    expect(nivel.grado).toBe('6a+');
    expect(nivel.mejor).toBe('6b');
    expect(nivel.contadas).toBe(2);
  });

  it('keeps boulder and rope apart', () => {
    const nivel = calcularNivel([via('7A', 'boulder'), via('5c', 'deportiva')], ahora);
    expect(nivel.boulder.grado).toBe('7A');
    expect(nivel.deportiva.grado).toBe('5c');
  });

  it('counts only the 10 hardest sends, so warm-ups do not lower it', () => {
    const duras = Array.from({ length: 10 }, () => via('7a'));
    const faciles = Array.from({ length: 30 }, () => via('5a'));
    const nivel = calcularNivel([...faciles, ...duras], ahora).deportiva;
    expect(nivel.grado).toBe('7a');
    expect(nivel.contadas).toBe(10);
    expect(nivel.encadenes).toBe(40);
  });

  it('leaves out attempts with falls and climbs with no style', () => {
    const nivel = calcularNivel([via('6a'), via('8a', 'deportiva', 'pegues'), via('8a', 'deportiva', null)], ahora);
    expect(nivel.deportiva.grado).toBe('6a');
  });

  it('leaves out sends older than a year and dates in the future', () => {
    const nivel = calcularNivel([via('6a'), via('8a', 'deportiva', 'encadenada', hace(400)),
      via('8a', 'deportiva', 'encadenada', hace(-3))], ahora);
    expect(nivel.deportiva.mejor).toBe('6a');
  });

  it('reads grades written in another scale (V, upper case) as the canonical one', () => {
    expect(calcularNivel([via('V3', 'boulder')], ahora).boulder.grado).toBe('6A');
  });

  it('accepts Firestore timestamps and ISO dates', () => {
    const ts = { toDate: () => hace(2) };
    const nivel = calcularNivel([via('6a', 'deportiva', 'flash', ts), via('6a', 'deportiva', 'a_vista', hace(1).toISOString())], ahora);
    expect(nivel.deportiva.contadas).toBe(2);
  });

  it('ignores grades it cannot read', () => {
    expect(calcularNivel([via('facil')], ahora).deportiva).toBeNull();
  });
});

describe('progress inside a grade', () => {
  it('is half way when the average sits on the grade', () => {
    expect(avanceEnGrado({ media: 12 })).toBeCloseTo(0.5);
  });

  it('grows as the average gets closer to the next grade', () => {
    expect(avanceEnGrado({ media: 12.4 })).toBeCloseTo(0.9);
    expect(avanceEnGrado({ media: 11.6 })).toBeCloseTo(0.1);
  });

  it('is zero without a level', () => {
    expect(avanceEnGrado(null)).toBe(0);
  });
});

describe('month by month', () => {
  it('lists the last months oldest first, empty ones included', () => {
    const meses = evolucionMensual([], ahora, 3);
    expect(meses.map((m) => m.mes)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(meses.every((m) => m.encadenes === 0 && m.boulder === null)).toBe(true);
  });

  it('keeps the hardest send of each modality and counts sends only', () => {
    const meses = evolucionMensual([
      via('6a', 'deportiva', 'encadenada', new Date('2026-11-03T10:00:00Z')),
      via('6c', 'deportiva', 'flash', new Date('2026-11-20T10:00:00Z')),
      via('7A', 'boulder', 'encadenada', new Date('2026-11-21T10:00:00Z')),
      via('8a', 'deportiva', 'pegues', new Date('2026-11-22T10:00:00Z')),
    ], ahora, 2);
    expect(meses[0]).toEqual({ mes: '2026-11', encadenes: 3, boulder: '7A', deportiva: '6c' });
  });
});
