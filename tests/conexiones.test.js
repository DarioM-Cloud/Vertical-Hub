import { describe, expect, it } from 'vitest';
import { botonSeguir, estadoInicial, nombreBusqueda, puedeVerActividad } from '@/lib/conexiones';

const publico = { id: 'ana', esPrivado: false };
const privado = { id: 'ana', esPrivado: true };
const aceptado = { estado: 'aceptado' };
const pendiente = { estado: 'pendiente' };

describe('who sees the level and the logbook', () => {
  it('lets the owner see their own', () => {
    expect(puedeVerActividad('ana', privado, null)).toBe(true);
  });

  it('lets any signed-in climber see a public profile', () => {
    expect(puedeVerActividad('luis', publico, null)).toBe(true);
  });

  it('hides a private profile until the request is accepted', () => {
    expect(puedeVerActividad('luis', privado, null)).toBe(false);
    expect(puedeVerActividad('luis', privado, pendiente)).toBe(false);
    expect(puedeVerActividad('luis', privado, aceptado)).toBe(true);
  });

  it('treats a profile with no privacy field as private', () => {
    expect(puedeVerActividad('luis', { id: 'ana' }, null)).toBe(false);
  });

  it('shows nothing to a visitor', () => {
    expect(puedeVerActividad(null, publico, null)).toBe(false);
  });
});

describe('following', () => {
  it('is immediate on a public profile and a request on a private one', () => {
    expect(estadoInicial(publico)).toBe('aceptado');
    expect(estadoInicial(privado)).toBe('pendiente');
    expect(estadoInicial({})).toBe('pendiente');
  });

  it('labels the button from the reader\'s side', () => {
    expect(botonSeguir('luis', publico, null)).toEqual({ accion: 'seguir', texto: 'Seguir' });
    expect(botonSeguir('luis', privado, null)).toEqual({ accion: 'seguir', texto: 'Pedir seguir' });
    expect(botonSeguir('luis', privado, pendiente).texto).toBe('Solicitud enviada');
    expect(botonSeguir('luis', publico, aceptado)).toEqual({ accion: 'dejar', texto: 'Siguiendo' });
  });

  it('has no button on the own profile or for a visitor', () => {
    expect(botonSeguir('ana', publico, null)).toBeNull();
    expect(botonSeguir(null, publico, null)).toBeNull();
  });
});

describe('search names', () => {
  it('drops accents, case and extra spaces', () => {
    expect(nombreBusqueda('  Martín   Pérez ')).toBe('martin perez');
  });
});
