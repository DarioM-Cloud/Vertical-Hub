import { describe, expect, it } from 'vitest';
import { aforoDia, aforoLectura, renovacion, rocodromo } from '@/lib/schemas';

const now = new Date('2026-12-08T10:00:00Z');

const directorio = {
  tipo: 'directorio',
  nombre: 'Rocódromo real',
  slug: 'real',
  ciudad: 'Burgos',
  provincia: 'Burgos',
  direccion: 'Calle Ejemplo 1, 09001 Burgos',
  lat: 42.34,
  lng: -3.7,
  web: 'https://example.com',
  modalidades: ['boulder'],
  fuente: 'https://example.com/contacto',
  verificadoEn: now,
  estado: 'publicado',
  actualizadoPor: null,
  actualizadoEn: now,
};

describe('rocodromo schema', () => {
  it('accepts a directory gym with only facts and a source', () => {
    expect(rocodromo.safeParse(directorio).success).toBe(true);
  });

  it('rejects a directory gym without a source', () => {
    const result = rocodromo.safeParse({ ...directorio, fuente: null });
    expect(result.success).toBe(false);
    expect(result.error.issues.map((issue) => issue.path[0])).toContain('fuente');
  });

  for (const [field, value] of [
    ['horario', 'L-V 10-23'],
    ['servicios', ['Sauna']],
    ['imagenUrl', 'https://example.com/foto.jpg'],
    ['aforoCapacidad', 120],
  ]) {
    it(`rejects invented data on a real gym: ${field}`, () => {
      const result = rocodromo.safeParse({ ...directorio, [field]: value });
      expect(result.success).toBe(false);
      expect(result.error.issues.map((issue) => issue.path[0])).toContain(field);
    });
  }

  it('accepts the same fields on a demo gym', () => {
    const demo = {
      ...directorio, tipo: 'demo', fuente: null, horario: 'L-V 10-23',
      servicios: ['Sauna'], aforoCapacidad: 120,
    };
    expect(rocodromo.safeParse(demo).success).toBe(true);
  });

  const foto = {
    url: 'https://example.public.blob.vercel-storage.com/rocodromos/real.jpg',
    autor: 'Some Author',
    licencia: 'CC BY-SA 4.0',
    licenciaUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    fuenteUrl: 'https://commons.wikimedia.org/wiki/File:Example.jpg',
    ilustrativa: true,
  };

  it('accepts a labelled illustrative photo with its credit on a real gym', () => {
    expect(rocodromo.safeParse({ ...directorio, foto }).success).toBe(true);
  });

  it('rejects a photo on a real gym that claims to show that gym', () => {
    const result = rocodromo.safeParse({ ...directorio, foto: { ...foto, ilustrativa: false } });
    expect(result.success).toBe(false);
    expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain('foto.ilustrativa');
  });

  it('rejects a photo without its credit or over plain http', () => {
    expect(rocodromo.safeParse({ ...directorio, foto: { ...foto, autor: '' } }).success).toBe(false);
    expect(rocodromo.safeParse({ ...directorio, foto: { ...foto, fuenteUrl: null } }).success).toBe(false);
    expect(rocodromo.safeParse({ ...directorio, foto: { ...foto, url: 'http://example.com/a.jpg' } }).success).toBe(false);
  });

  it('rejects an unknown modality', () => {
    expect(rocodromo.safeParse({ ...directorio, modalidades: ['escalada en hielo'] }).success).toBe(false);
  });
});

describe('renovacion schema', () => {
  const base = {
    sectorId: 's1', sectorNombre: 'Desplome', rocodromoNombre: 'Demo Norte', ciudad: 'Burgos',
    modalidad: 'boulder', fecha: now, viasNuevas: 8, gradoMin: '5c', gradoMax: '7a',
    colores: ['#ffcc00', '#2563eb'], publicadaPor: 'staff1',
  };

  it('accepts a reset', () => {
    expect(renovacion.safeParse(base).success).toBe(true);
  });

  it('rejects a reset with no new routes', () => {
    expect(renovacion.safeParse({ ...base, viasNuevas: 0 }).success).toBe(false);
  });
});

describe('occupancy schemas', () => {
  it('accepts a day with hourly buckets', () => {
    const day = {
      fecha: '2026-12-08', capacidad: 120, fuente: 'simulado', actualizadoEn: now,
      horas: { '18': { entradas: 40, salidas: 22, dentro: 61 } },
    };
    expect(aforoDia.safeParse(day).success).toBe(true);
  });

  it('rejects an hour key outside 00-23', () => {
    const day = {
      fecha: '2026-12-08', capacidad: 120, fuente: 'simulado', actualizadoEn: now,
      horas: { '24': { entradas: 1, salidas: 0, dentro: 1 } },
    };
    expect(aforoDia.safeParse(day).success).toBe(false);
  });

  it('accepts an ingestion body and rejects negative counts', () => {
    const lectura = { rocodromoId: 'demo-norte', hora: '2026-12-08T18:00:00+01:00', entradas: 40, salidas: 22 };
    expect(aforoLectura.safeParse({ lecturas: [lectura] }).success).toBe(true);
    expect(aforoLectura.safeParse({ lecturas: [{ ...lectura, salidas: -1 }] }).success).toBe(false);
    expect(aforoLectura.safeParse({ lecturas: [] }).success).toBe(false);
  });
});
