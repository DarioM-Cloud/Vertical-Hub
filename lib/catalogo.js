// Shared lists for the CMS forms and the server actions: what staff can pick, so both sides
// validate against the same values. Grades live in lib/grados.js.

/** Hold colours a gym uses to mark its routes. */
export const COLORES = [
  { id: 'amarillo', nombre: 'Amarillo', hex: '#FACC15' },
  { id: 'naranja', nombre: 'Naranja', hex: '#F97316' },
  { id: 'rojo', nombre: 'Rojo', hex: '#EF4444' },
  { id: 'rosa', nombre: 'Rosa', hex: '#EC4899' },
  { id: 'morado', nombre: 'Morado', hex: '#A855F7' },
  { id: 'azul', nombre: 'Azul', hex: '#3B82F6' },
  { id: 'verde', nombre: 'Verde', hex: '#22C55E' },
  { id: 'blanco', nombre: 'Blanco', hex: '#F8FAFC' },
  { id: 'gris', nombre: 'Gris', hex: '#9CA3AF' },
  { id: 'negro', nombre: 'Negro', hex: '#111827' },
];

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * How fresh a wall is against its reset cycle: 1 just reset, 0 due.
 * `nivel` drives the colour of the freshness bar.
 */
export function frescura(ultimaRenovacionIso, diasRenovacion, ahora = new Date()) {
  if (!ultimaRenovacionIso) return { dias: null, ratio: 0, nivel: 'pendiente' };
  const dias = Math.max(0, Math.floor((ahora.getTime() - new Date(ultimaRenovacionIso).getTime()) / DIA_MS));
  const ciclo = diasRenovacion > 0 ? diasRenovacion : 45;
  const ratio = Math.min(1, Math.max(0, 1 - dias / ciclo));
  const nivel = ratio > 0.5 ? 'fresco' : ratio > 0.2 ? 'medio' : 'pendiente';
  return { dias, ratio, nivel };
}
