import { describe, expect, it } from 'vitest';
import {
  FONT, FRANCESA, V, aFont, aFrancesa, canonico, etiquetaGrado, leerGrado,
  modalidadPorGrados, opcionesGrado, rangoGrados,
} from '@/lib/grados';

describe('reading grades', () => {
  it('tells the scales apart by how they are written', () => {
    expect(leerGrado('V4')).toEqual({ escala: 'v', grado: 'V4' });
    expect(leerGrado('6A+')).toEqual({ escala: 'font', grado: '6A+' });
    expect(leerGrado('6a+')).toEqual({ escala: 'francesa', grado: '6a+' });
    expect(leerGrado('IV')).toEqual({ escala: 'uiaa', grado: 'IV' });
    expect(leerGrado('5+')).toEqual({ escala: 'numero', grado: '5+' });
  });

  it('reads a bare V as the Roman numeral, not as a V grade', () => {
    expect(leerGrado('V').escala).toBe('uiaa');
    expect(leerGrado('V+').escala).toBe('uiaa');
  });

  it('rejects what is not a grade', () => {
    for (const t of ['', null, '?', 'V99', '10a', 'facil']) expect(leerGrado(t)).toBeNull();
  });
});

describe('converting to the canonical scale', () => {
  it('turns V grades into Fontainebleau for boulders', () => {
    expect(aFont('V0')).toBe('4');
    expect(aFont('V3')).toBe('6A');
    expect(aFont('V10')).toBe('7C+');
  });

  it('turns French sport grades into Fontainebleau and back', () => {
    expect(aFont('6b+')).toBe('6B+');
    expect(aFont('5a')).toBe('5');
    expect(aFont('5c')).toBe('5+');
    expect(aFrancesa('7A')).toBe('7a');
    expect(aFrancesa('5+')).toBe('5c');
  });

  it('reads the old Roman numerals as French sport grades', () => {
    expect(aFrancesa('IV')).toBe('4');
    expect(aFrancesa('V')).toBe('5a');
    expect(aFrancesa('V+')).toBe('5b');
  });

  it('picks the scale from the wall modality', () => {
    expect(canonico('V5', 'boulder')).toBe('6C');
    expect(canonico('V5', 'deportiva')).toBe('6c');
    expect(canonico('nada', 'boulder')).toBeNull();
  });

  it('gives every V grade a Fontainebleau grade that maps back to it', () => {
    for (const { v, font } of V) expect(etiquetaGrado(font, 'boulder', 'v')).toBe(v);
  });
});

describe('showing grades', () => {
  it('shows V only for boulders and only when the climber prefers it', () => {
    expect(etiquetaGrado('7A', 'boulder', 'v')).toBe('V6');
    expect(etiquetaGrado('7A', 'boulder', 'francesa')).toBe('7A');
    expect(etiquetaGrado('7a', 'deportiva', 'v')).toBe('7a');
  });

  it('offers V options that store Fontainebleau grades', () => {
    const opciones = opcionesGrado('boulder', 'v');
    expect(opciones[0]).toEqual({ valor: '3', etiqueta: 'VB' });
    expect(opciones.every((o) => FONT.includes(o.valor))).toBe(true);
    expect(opcionesGrado('deportiva', 'v').map((o) => o.valor)).toEqual(FRANCESA);
  });
});

describe('ranges and modality', () => {
  it('orders a wall range within its own scale', () => {
    expect(rangoGrados(['6B', '5+', '7A', '6A+'], 'boulder')).toEqual({ gradoMin: '5+', gradoMax: '7A' });
    expect(rangoGrados(['6b', 'V4'], 'deportiva')).toEqual({ gradoMin: '6b', gradoMax: '6b' });
    expect(rangoGrados([], 'boulder')).toBeNull();
  });

  it('guesses the wall modality from the grades it was written in', () => {
    expect(modalidadPorGrados(['V3', 'V5', '6b'])).toBe('boulder');
    expect(modalidadPorGrados(['6a', '6b+', 'IV', 'V2'])).toBe('deportiva');
    expect(modalidadPorGrados(['5+', '4'])).toBe('boulder');
  });
});
