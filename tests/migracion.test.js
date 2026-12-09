import { describe, expect, it } from 'vitest';
import { frescura } from '@/lib/catalogo';
import { rocodromo, sector, via } from '@/lib/schemas';
import {
  contenidoDemo, gimnasioDemo, gimnasioDirectorio, historialAforo, normalizarModalidades,
  normalizarMuro, publicable,
} from '../scripts/migracion/transform.mjs';

const hoy = new Date('2026-12-08T10:00:00Z');
const verificado = {
  id: 'real', nombreOficial: 'Rocódromo Real', ciudad: 'Burgos', provincia: 'Burgos',
  direccion: 'Calle Ejemplo 1, 09001 Burgos', lat: 42.36, lng: -3.7, web: 'https://example.com',
  modalidades: ['boulder', 'deportiva'], abierto: true, confianza: 'alta', fuentes: ['https://example.com'],
};

describe('directory gyms', () => {
  it('publishes only confirmed, open gyms with a source', () => {
    expect(publicable(verificado)).toBe(true);
    expect(publicable({ ...verificado, confianza: 'media' })).toBe(false);
    expect(publicable({ ...verificado, abierto: null })).toBe(false);
    expect(publicable({ ...verificado, fuentes: [] })).toBe(false);
  });

  it('builds a directory gym the schema accepts, with no invented fields', () => {
    const gym = gimnasioDirectorio(verificado, hoy);
    expect(rocodromo.safeParse(gym).success).toBe(true);
    expect(gym.horario).toBeNull();
    expect(gym.aforoCapacidad).toBeNull();
  });

  it('builds demo gyms the schema accepts', () => {
    expect(rocodromo.safeParse(gimnasioDemo('demo-norte', ['Boulder'], hoy)).success).toBe(true);
  });
});

describe('old values', () => {
  it('maps old modality labels', () => {
    expect(normalizarModalidades(['Boulder', 'Vías de cuerda', 'Autobelay'])).toEqual(['boulder', 'deportiva', 'autobelay']);
  });

  it('reads the wall modality from its grades and converts them to its scale', () => {
    const ambas = ['boulder', 'deportiva'];
    expect(normalizarMuro({ zona: 'Cueva', grados: ['V3', 'V5', '6b'], modalidadesGym: ambas }))
      .toEqual({ modalidad: 'boulder', grados: ['6A', '6C', '6B'] });
    expect(normalizarMuro({ zona: 'Placa', grados: ['6a', 'IV', '?'], modalidadesGym: ambas }))
      .toEqual({ modalidad: 'deportiva', grados: ['6a', '4', null] });
    expect(normalizarMuro({ zona: 'Diedro', grados: [], modalidadesGym: ambas }).modalidad).toBe('deportiva');
    expect(normalizarMuro({ zona: 'Placa', grados: ['6a'], modalidadesGym: ['boulder'] }).grados).toEqual(['6A']);
  });

  it('gives demo routes canonical grades the schema accepts, and drops unreadable ones', () => {
    const gym = gimnasioDemo('demo-norte', ['Boulder', 'Vías de cuerda'], hoy);
    const { sectores, vias, renovaciones, descartadas } = contenidoDemo({
      demoId: 'demo-norte',
      gym,
      sectoresViejos: [
        { id: 's1', data: { nombre: 'Cueva', zona: 'Cueva', diasRenovacion: 20 } },
        { id: 's2', data: { nombre: 'Placa', zona: 'Placa', diasRenovacion: 30 } },
      ],
      viasViejas: [
        { id: 'v1', data: { sector: 'Cueva', grado: 'V4', colorHex: '#ff0000' } },
        { id: 'v2', data: { sector: 'Cueva', grado: 'V9' } },
        { id: 'v3', data: { sector: 'Placa', grado: 'V+' } },
        { id: 'v4', data: { sector: 'Placa', grado: '6b+' } },
        { id: 'v5', data: { sector: 'Placa', grado: '?' } },
        { id: 'v6', data: { sector: 'Nadie', grado: '6a' } },
      ],
      avisosViejos: [],
      hoy,
    });
    expect(sectores.map((s) => s.data.modalidad)).toEqual(['boulder', 'deportiva']);
    expect(vias.map((v) => [v.id, v.data.grado])).toEqual([['v1', '6B'], ['v2', '7C'], ['v3', '5b'], ['v4', '6b+']]);
    for (const { data } of vias) expect(via.safeParse(data).success).toBe(true);
    for (const { data } of sectores) expect(sector.safeParse(data).success).toBe(true);
    expect(descartadas).toBe(2);
    expect(renovaciones.find((r) => r.data.sectorId === 's1').data).toMatchObject({ modalidad: 'boulder', gradoMin: '6B', gradoMax: '7C' });
  });

  it('measures wall freshness against its cycle', () => {
    const ahora = new Date('2026-12-08T10:00:00Z');
    expect(frescura('2026-12-07T10:00:00Z', 40, ahora)).toMatchObject({ dias: 1, nivel: 'fresco' });
    expect(frescura('2026-11-08T10:00:00Z', 40, ahora)).toMatchObject({ dias: 30, nivel: 'medio' });
    expect(frescura('2026-10-01T10:00:00Z', 40, ahora)).toMatchObject({ nivel: 'pendiente', ratio: 0 });
  });
});

describe('occupancy history', () => {
  it('covers 28 days and summarises them', () => {
    const { dias, resumen } = historialAforo('demo-norte', hoy, 28);
    expect(dias.length).toBeGreaterThanOrEqual(28);
    expect(resumen.diasMuestra).toBe(28);
    expect(resumen.media['2-19']).toBeGreaterThan(resumen.media['2-11']);
  });
});
