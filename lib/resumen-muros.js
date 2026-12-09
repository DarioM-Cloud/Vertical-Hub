// Summary of a gym's walls and routes, stored in one document (rocodromos/{id}/resumen/muros) so
// the public gym page costs one read instead of one per route (about 650 on a demo gym).
// Pure functions: the server actions, the backfill script and the tests share them.

export const RESUMEN_COLECCION = 'resumen';
export const RESUMEN_DOC = 'muros';

/** Firestore Timestamp, Date or ISO string to an ISO string (null when missing). */
function aIso(valor) {
  if (!valor) return null;
  if (typeof valor === 'string') return valor;
  if (typeof valor.toDate === 'function') return valor.toDate().toISOString();
  if (valor instanceof Date) return valor.toISOString();
  return null;
}

/**
 * Builds the summary from the raw documents, as `{ id, data }` pairs. Every wall and route goes
 * in with its `estado`: the staff panel shows drafts too, the public page keeps the published
 * ones (`soloPublicado`). Routes of a wall that no longer exists are left out.
 */
export function construirResumen(sectores, vias) {
  const muros = [...sectores]
    .sort((a, b) => (a.data.orden ?? 0) - (b.data.orden ?? 0))
    .map((s) => ({
      id: s.id,
      nombre: s.data.nombre,
      zona: s.data.zona ?? null,
      modalidad: s.data.modalidad ?? 'boulder',
      situacion: s.data.situacion,
      diasRenovacion: s.data.diasRenovacion ?? null,
      ultimaRenovacion: aIso(s.data.ultimaRenovacion),
      estado: s.data.estado ?? 'publicado',
      vias: [],
    }));
  const porId = new Map(muros.map((m) => [m.id, m]));

  for (const v of vias) {
    const muro = porId.get(v.data.sectorId);
    if (!muro) continue;
    muro.vias.push({
      id: v.id,
      grado: v.data.grado,
      modalidad: v.data.modalidad,
      colorNombre: v.data.colorNombre ?? null,
      colorHex: v.data.colorHex ?? null,
      fechaApertura: aIso(v.data.fechaApertura),
      estado: v.data.estado ?? 'publicado',
    });
  }
  // Stable order inside a wall, whatever order Firestore returned the routes in.
  for (const muro of muros) muro.vias.sort((a, b) => a.id.localeCompare(b.id));

  return { version: 2, muros };
}

/** What visitors may see: published walls with their published routes only. */
export function soloPublicado(resumen) {
  return resumen.muros
    .filter((m) => m.estado === 'publicado')
    .map((m) => ({ ...m, vias: m.vias.filter((v) => v.estado === 'publicado') }));
}

/** Same summary with one wall's state changed (a reset started or cancelled). */
export function conSituacion(resumen, sectorId, situacion) {
  return {
    ...resumen,
    muros: resumen.muros.map((m) => (m.id === sectorId ? { ...m, situacion } : m)),
  };
}

/** Same summary after a reset is published: the wall's routes replaced and the wall open again. */
export function conRenovacion(resumen, sectorId, viasNuevas, fechaIso) {
  return {
    ...resumen,
    muros: resumen.muros.map((m) => (m.id === sectorId
      ? {
        ...m,
        situacion: 'abierto',
        ultimaRenovacion: fechaIso,
        vias: [...viasNuevas].sort((a, b) => a.id.localeCompare(b.id)),
      }
      : m)),
  };
}
