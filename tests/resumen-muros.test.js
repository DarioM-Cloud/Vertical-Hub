import { describe, expect, it } from 'vitest';
import { conRenovacion, conSituacion, construirResumen, soloPublicado } from '@/lib/resumen-muros';

const fecha = new Date('2026-12-01T10:00:00Z');
const ts = { toDate: () => fecha }; // what the Admin SDK returns for a Timestamp

const sectores = [
  { id: 'b', data: { nombre: 'Cueva', orden: 2, modalidad: 'boulder', situacion: 'abierto', estado: 'publicado', ultimaRenovacion: ts } },
  { id: 'a', data: { nombre: 'Placa', orden: 1, modalidad: 'deportiva', situacion: 'equipando', estado: 'publicado' } },
  { id: 'x', data: { nombre: 'Borrador', orden: 0, modalidad: 'boulder', situacion: 'abierto', estado: 'borrador' } },
];
const vias = [
  { id: 'v2', data: { sectorId: 'b', grado: '6A', modalidad: 'boulder', colorNombre: 'Azul', colorHex: '#2563eb', estado: 'publicado', fechaApertura: ts } },
  { id: 'v1', data: { sectorId: 'b', grado: '5+', modalidad: 'boulder', colorNombre: 'Rojo', colorHex: '#dc2626', estado: 'publicado' } },
  { id: 'v3', data: { sectorId: 'b', grado: '7A', modalidad: 'boulder', estado: 'borrador' } },
  { id: 'v4', data: { sectorId: 'x', grado: '6B', modalidad: 'boulder', estado: 'publicado' } },
  { id: 'v5', data: { sectorId: 'gone', grado: '6B', modalidad: 'boulder', estado: 'publicado' } },
];

describe('wall summary', () => {
  const resumen = construirResumen(sectores, vias);

  it('keeps every wall, drafts included, in their order, for the staff panel', () => {
    expect(resumen.muros.map((m) => m.id)).toEqual(['x', 'a', 'b']);
    expect(resumen.muros.find((m) => m.id === 'b').vias.map((v) => v.id)).toEqual(['v1', 'v2', 'v3']);
  });

  it('drops routes of walls that no longer exist', () => {
    expect(resumen.muros.flatMap((m) => m.vias).map((v) => v.id)).not.toContain('v5');
  });

  it('stores plain dates and the hold colour for the panel', () => {
    const v2 = resumen.muros.find((m) => m.id === 'b').vias.find((v) => v.id === 'v2');
    expect(v2.fechaApertura).toBe(fecha.toISOString());
    expect(v2.colorHex).toBe('#2563eb');
    expect(resumen.muros.find((m) => m.id === 'b').ultimaRenovacion).toBe(fecha.toISOString());
  });

  it('shows visitors published walls and published routes only', () => {
    const publicos = soloPublicado(resumen);
    expect(publicos.map((m) => m.id)).toEqual(['a', 'b']);
    expect(publicos.find((m) => m.id === 'b').vias.map((v) => v.id)).toEqual(['v1', 'v2']);
  });

  it('is plain JSON, so it can be stored and sent to the page as it is', () => {
    expect(JSON.parse(JSON.stringify(resumen))).toEqual(resumen);
  });

  it('changes the state of one wall only, without touching the original', () => {
    const nuevo = conSituacion(resumen, 'b', 'equipando');
    expect(nuevo.muros.find((m) => m.id === 'b').situacion).toBe('equipando');
    expect(nuevo.muros.find((m) => m.id === 'a')).toBe(resumen.muros.find((m) => m.id === 'a'));
    expect(resumen.muros.find((m) => m.id === 'b').situacion).toBe('abierto');
  });

  it('replaces the routes of a wall when a reset is published and opens it', () => {
    const nuevas = [
      { id: 'n2', grado: '6c', modalidad: 'deportiva', colorNombre: 'Verde', colorHex: '#16a34a', fechaApertura: '2026-12-08T10:00:00.000Z', estado: 'publicado' },
      { id: 'n1', grado: '6a', modalidad: 'deportiva', colorNombre: 'Negro', colorHex: '#111827', fechaApertura: '2026-12-08T10:00:00.000Z', estado: 'publicado' },
    ];
    const nuevo = conRenovacion(resumen, 'a', nuevas, '2026-12-08T10:00:00.000Z');
    const placa = nuevo.muros.find((m) => m.id === 'a');
    expect(placa.situacion).toBe('abierto');
    expect(placa.ultimaRenovacion).toBe('2026-12-08T10:00:00.000Z');
    expect(placa.vias.map((v) => v.id)).toEqual(['n1', 'n2']);
    expect(soloPublicado(nuevo).find((m) => m.id === 'a').vias).toHaveLength(2);
    expect(nuevo.muros.find((m) => m.id === 'b')).toEqual(resumen.muros.find((m) => m.id === 'b'));
  });
});
