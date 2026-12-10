// Who sees what between climbers (docs/design.md §4 and §5.3). Pure functions, so the pages, the
// server actions and the tests share one answer.
//
// Model "follow", as on Strava: following a public profile is immediate; following a private one
// sends a request the other climber accepts or turns down. Nobody writes to anybody: there is no
// chat and there are no posts, so there is nothing to moderate.

export const ESTADOS = ['pendiente', 'aceptado'];

/** The state a new follow starts in, given the target's privacy. */
export function estadoInicial(perfilDestino) {
  return perfilDestino?.esPrivado === false ? 'aceptado' : 'pendiente';
}

/**
 * Whether `lectorUid` may see the level and the logbook of the profile `perfil` (with its `id`).
 * `relacion`: the follow document from the reader to that profile, or null.
 * A missing `esPrivado` counts as private: privacy is the default (design §8).
 */
export function puedeVerActividad(lectorUid, perfil, relacion) {
  if (!lectorUid || !perfil) return false;
  if (lectorUid === perfil.id) return true;
  if (perfil.esPrivado === false) return true;
  return relacion?.estado === 'aceptado';
}

/** What the follow button of a profile says and does, from the reader's point of view. */
export function botonSeguir(lectorUid, perfil, relacion) {
  if (!lectorUid || !perfil || lectorUid === perfil.id) return null;
  if (relacion?.estado === 'aceptado') return { accion: 'dejar', texto: 'Siguiendo' };
  if (relacion?.estado === 'pendiente') return { accion: 'dejar', texto: 'Solicitud enviada' };
  return { accion: 'seguir', texto: perfil.esPrivado === false ? 'Seguir' : 'Pedir seguir' };
}

/** Lower-case name without accents, for the prefix search of climbers. */
export function nombreBusqueda(nombre) {
  return String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
