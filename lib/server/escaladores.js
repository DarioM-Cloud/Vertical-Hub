import 'server-only';

import { FieldValue } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/firebase-admin';
import { nombreBusqueda, puedeVerActividad } from '@/lib/conexiones';
import { LIMITE_CUADERNILLO, NIVEL_DIAS, aFecha, calcularNivel, evolucionMensual } from '@/lib/nivel';

// Climber profiles, logbooks and follows, read on the server with the Admin SDK (docs/design.md §4).
// Pages call these after checking the session; access between climbers is decided here, with
// lib/conexiones.js, never in the browser. The browser has no read access to any of it.

const LIMITE_LISTA = 100;
const LIMITE_NIVEL = 2000;
const DIA_MS = 24 * 60 * 60 * 1000;

export const refPerfil = (db, uid) => db.collection('perfiles').doc(uid);
export const refUsuario = (db, uid) => db.collection('usuarios').doc(uid);
export const refAscensiones = (db, uid) => refUsuario(db, uid).collection('ascensiones');
export const refSeguidores = (db, uid) => refUsuario(db, uid).collection('seguidores');
export const refSiguiendo = (db, uid) => refUsuario(db, uid).collection('siguiendo');

const PERFIL_VACIO = { boulder: null, deportiva: null };

function perfilDe(snap) {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    nombre: d.nombre ?? 'Escalador',
    bio: d.bio ?? null,
    ubicacion: d.ubicacion ?? null,
    rocodromoHabitual: d.rocodromoHabitual ?? null,
    modalidadFavorita: d.modalidadFavorita ?? null,
    esPrivado: d.esPrivado !== false,
    nivel: d.nivel ?? PERFIL_VACIO,
    totalAscensiones: d.totalAscensiones ?? 0,
  };
}

/** Only the name, for lists of other climbers whose activity the reader may not see. */
function perfilBreve(perfil, verNivel) {
  return {
    id: perfil.id,
    nombre: perfil.nombre,
    esPrivado: perfil.esPrivado,
    nivel: verNivel ? perfil.nivel : PERFIL_VACIO,
  };
}

function ascensionDe(snap) {
  const d = snap.data();
  const fecha = aFecha(d.fecha);
  return {
    id: snap.id,
    rocodromoId: d.rocodromoId ?? null,
    rocodromoNombre: d.rocodromoNombre ?? null,
    viaId: d.viaId ?? null,
    viaNombre: d.viaNombre,
    grado: d.grado,
    modalidad: d.modalidad ?? null,
    estilo: d.estilo ?? null,
    intentos: d.intentos ?? null,
    dia: fecha ? fecha.toISOString().slice(0, 10) : null,
  };
}

/** Public profile fields built from the private profile, for climbers who never saved one. */
function perfilDesdeUsuario(usuario) {
  const nombre = (usuario?.nombre ?? '').trim() || 'Escalador';
  const favorita = ['boulder', 'deportiva', 'ambas'].includes(usuario?.modalidadFavorita)
    ? usuario.modalidadFavorita : null;
  return {
    nombre,
    nombreBusqueda: nombreBusqueda(nombre),
    bio: usuario?.bio ?? null,
    ubicacion: usuario?.ubicacion ?? null,
    rocodromoHabitual: usuario?.rocodromoHabitual ?? null,
    modalidadFavorita: favorita,
    esPrivado: usuario?.esPrivado !== false,
  };
}

/**
 * Recomputes the level and the climb count of `uid` and writes them to the public profile.
 * Reads the sends of the last year only (plus one count query), so it costs the same for a
 * climber with ten climbs as for one with a thousand old ones.
 */
export async function recalcularNivel(db, uid, ahora = new Date()) {
  const desde = new Date(ahora.getTime() - NIVEL_DIAS * DIA_MS);
  const [recientes, total] = await Promise.all([
    refAscensiones(db, uid).where('fecha', '>=', desde).orderBy('fecha', 'desc').limit(LIMITE_NIVEL).get(),
    refAscensiones(db, uid).count().get(),
  ]);
  const nivel = calcularNivel(recientes.docs.map((d) => d.data()), ahora);
  await refPerfil(db, uid).set({
    nivel,
    totalAscensiones: total.data().count,
    actualizadoEn: FieldValue.serverTimestamp(),
  }, { merge: true });
  return nivel;
}

/**
 * The public profile of `uid`, created from the private one on first use. Climbers who signed up
 * before public profiles existed get theirs here, private by default.
 */
export async function asegurarPerfil(db, uid) {
  const snap = await refPerfil(db, uid).get();
  if (snap.exists) return perfilDe(snap);
  const usuario = await refUsuario(db, uid).get();
  if (!usuario.exists) return null;
  await refPerfil(db, uid).set({
    ...perfilDesdeUsuario(usuario.data()),
    nivel: PERFIL_VACIO,
    totalAscensiones: 0,
    actualizadoEn: FieldValue.serverTimestamp(),
  });
  await recalcularNivel(db, uid);
  return perfilDe(await refPerfil(db, uid).get());
}

async function contarAceptados(coleccion) {
  const r = await coleccion.where('estado', '==', 'aceptado').count().get();
  return r.data().count;
}

async function leerCuadernillo(db, uid) {
  const snap = await refAscensiones(db, uid).orderBy('fecha', 'desc').limit(LIMITE_CUADERNILLO).get();
  return snap.docs.map(ascensionDe);
}

/** Public profiles of these ids, in the same order, skipping ids without one. */
async function perfilesDe(db, ids) {
  if (ids.length === 0) return [];
  const snaps = await db.getAll(...ids.map((id) => refPerfil(db, id)));
  return snaps.filter((s) => s.exists).map(perfilDe);
}

/** Month-by-month progress of logbook entries as pages get them (with `dia`, not `fecha`). */
function evolucion(ascensiones, ahora) {
  return evolucionMensual(ascensiones.map((a) => ({ ...a, fecha: a.dia ? `${a.dia}T12:00:00Z` : null })), ahora);
}

/** Everything the own profile page shows. */
export async function leerMiPerfil(uid, ahora = new Date()) {
  const db = adminDb();
  const perfil = await asegurarPerfil(db, uid);
  if (!perfil) return null;
  const [ascensiones, seguidores, siguiendo, pendientes] = await Promise.all([
    leerCuadernillo(db, uid),
    contarAceptados(refSeguidores(db, uid)),
    contarAceptados(refSiguiendo(db, uid)),
    refSeguidores(db, uid).where('estado', '==', 'pendiente').limit(LIMITE_LISTA).get(),
  ]);
  const solicitudes = (await perfilesDe(db, pendientes.docs.map((d) => d.id))).map((p) => perfilBreve(p, false));
  return {
    perfil,
    ascensiones,
    evolucion: evolucion(ascensiones, ahora),
    seguidores,
    siguiendo,
    solicitudes,
  };
}

/**
 * Another climber's page as `lectorUid` sees it, or null when there is no such climber.
 * Level, progress and logbook come only when lib/conexiones.js allows it.
 */
export async function leerEscalador(lectorUid, uid, ahora = new Date()) {
  const db = adminDb();
  const perfil = await asegurarPerfil(db, uid);
  if (!perfil) return null;
  const relacionSnap = await refSeguidores(db, uid).doc(lectorUid).get();
  const relacion = relacionSnap.exists ? { estado: relacionSnap.get('estado') } : null;
  const puedeVer = puedeVerActividad(lectorUid, perfil, relacion);
  // A private profile shows its name and nothing else, not even how many people it follows.
  const [seguidores, siguiendo, ascensiones] = puedeVer
    ? await Promise.all([contarAceptados(refSeguidores(db, uid)), contarAceptados(refSiguiendo(db, uid)), leerCuadernillo(db, uid)])
    : [null, null, []];
  return {
    perfil: puedeVer ? perfil : { ...perfilBreve(perfil, false), bio: null, ubicacion: null,
      rocodromoHabitual: null, modalidadFavorita: null, totalAscensiones: null },
    relacion,
    puedeVer,
    seguidores,
    siguiendo,
    ascensiones,
    evolucion: puedeVer ? evolucion(ascensiones, ahora) : [],
  };
}

/** Whom `uid` follows and who follows them, with the level of those whose activity they may see. */
export async function leerConexiones(uid) {
  const db = adminDb();
  const [siguiendo, seguidores] = await Promise.all([
    refSiguiendo(db, uid).orderBy('desde', 'desc').limit(LIMITE_LISTA).get(),
    refSeguidores(db, uid).where('estado', '==', 'aceptado').limit(LIMITE_LISTA).get(),
  ]);
  const estadoDe = new Map(siguiendo.docs.map((d) => [d.id, d.get('estado')]));
  const [perfilesSiguiendo, perfilesSeguidores] = await Promise.all([
    perfilesDe(db, siguiendo.docs.map((d) => d.id)),
    perfilesDe(db, seguidores.docs.map((d) => d.id)),
  ]);
  return {
    siguiendo: perfilesSiguiendo.map((p) => ({
      ...perfilBreve(p, puedeVerActividad(uid, p, { estado: estadoDe.get(p.id) })),
      estado: estadoDe.get(p.id),
    })),
    seguidores: perfilesSeguidores.map((p) => ({
      ...perfilBreve(p, puedeVerActividad(uid, p, { estado: estadoDe.get(p.id) })),
      teSigo: estadoDe.get(p.id) ?? null,
    })),
  };
}

/**
 * Climbers whose name starts with `texto` (accents and case ignored), without the reader.
 * A prefix range on `nombreBusqueda` is the search Firestore can do without a search service.
 */
export async function buscarEscaladores(lectorUid, texto) {
  const q = nombreBusqueda(texto);
  if (q.length < 2) return [];
  const db = adminDb();
  const snap = await db.collection('perfiles')
    .where('nombreBusqueda', '>=', q)
    .where('nombreBusqueda', '<', `${q}`)
    .limit(21)
    .get();
  const perfiles = snap.docs.map(perfilDe).filter((p) => p.id !== lectorUid).slice(0, 20);
  if (perfiles.length === 0) return [];
  const relaciones = await db.getAll(...perfiles.map((p) => refSeguidores(db, p.id).doc(lectorUid)));
  return perfiles.map((p, i) => {
    const relacion = relaciones[i].exists ? { estado: relaciones[i].get('estado') } : null;
    return { ...perfilBreve(p, puedeVerActividad(lectorUid, p, relacion)), estado: relacion?.estado ?? null };
  });
}

export { perfilDesdeUsuario };
