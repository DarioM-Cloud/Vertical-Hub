import 'server-only';

import { Timestamp } from 'firebase-admin/firestore';
import { refCalendarioPrivado, refEnlace, refGuardados } from '@/lib/server/calendario';
import { refAscensiones, refPerfil, refSeguidores, refSiguiendo, refUsuario } from '@/lib/server/escaladores';

// Account export and deletion (docs/design.md §8, GDPR art. 15, 17 and 20). Everything a climber
// has is under `usuarios/{uid}`, in `perfiles/{uid}`, in `calendariosPrivados/{hash}` and, for each
// follow, in a mirror document in the other climber's account. Both functions take the database,
// so they run the same against the emulator in the tests.
//
// Kept on deletion, on legitimate interest: `auditoria` entries that name the uid, as the staff
// member who changed something (`actorUid`) or as the account a superadmin changed or blocked
// (`objetivoUid`), and `publicadaPor` on gym resets. The export includes the entries about the
// climber's own account. Staff accounts cannot delete themselves (lib/actions/cuenta.js).

export const ROLES_SIN_AUTOBORRADO = ['staff', 'superadmin'];

/** Firestore values as plain JSON: timestamps become ISO strings. */
function aJson(valor) {
  if (valor instanceof Timestamp) return valor.toDate().toISOString();
  if (Array.isArray(valor)) return valor.map(aJson);
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, aJson(v)]));
  }
  return valor;
}

const datos = (snap) => (snap.exists ? aJson(snap.data()) : null);
const documentos = (snap) => snap.docs.map((d) => ({ id: d.id, ...aJson(d.data()) }));

/** Follows with the other climber's public name, so the export makes sense on its own. */
async function conNombres(db, snap) {
  if (snap.empty) return [];
  const perfiles = await db.getAll(...snap.docs.map((d) => refPerfil(db, d.id)));
  return snap.docs.map((d, i) => ({
    uid: d.id,
    nombre: perfiles[i].exists ? perfiles[i].get('nombre') ?? null : null,
    estado: d.get('estado') ?? null,
  }));
}

/**
 * Everything stored about `uid`, as JSON-ready data. `cuenta` is what Firebase Auth holds
 * (passed in by the caller, so this stays a Firestore-only function). The calendar link is
 * exported without its hash: the hash is a credential, not data about the climber.
 */
export async function exportarDatos(db, uid, { cuenta = null, ahora = new Date() } = {}) {
  const [usuario, perfil, ascensiones, seguidores, siguiendo, guardados, enlace, auditoria] = await Promise.all([
    refUsuario(db, uid).get(),
    refPerfil(db, uid).get(),
    refAscensiones(db, uid).orderBy('fecha', 'desc').get(),
    refSeguidores(db, uid).get(),
    refSiguiendo(db, uid).get(),
    refGuardados(db, uid).get(),
    refEnlace(db, uid).get(),
    db.collection('auditoria').where('objetivoUid', '==', uid).get(),
  ]);

  return {
    exportadoEn: ahora.toISOString(),
    formato: 'vertical-hub/export v1',
    cuenta,
    perfilPrivado: datos(usuario),
    perfilPublico: datos(perfil),
    cuadernillo: documentos(ascensiones),
    seguidores: await conNombres(db, seguidores),
    siguiendo: await conNombres(db, siguiendo),
    calendario: {
      eventosGuardados: documentos(guardados),
      enlacePrivado: enlace.exists ? { creadoEn: aJson(enlace.get('creadoEn')) ?? null } : null,
    },
    // Changes a superadmin made to this account (role, block). Without who made them: that uid is
    // another person's data.
    cambiosEnTuCuenta: auditoria.docs.map((d) => ({
      accion: d.get('accion') ?? null,
      fecha: aJson(d.get('fecha')) ?? null,
      antes: aJson(d.get('antes')) ?? null,
      despues: aJson(d.get('despues')) ?? null,
    })),
  };
}

/**
 * Deletes every document of `uid`: the mirrors of its follows in other accounts, the calendar
 * hash, the public profile and `usuarios/{uid}` with all its subcollections. Mirrors go first,
 * read from the climber's own follows: once those are deleted nothing points to them any more.
 * Safe to run twice; returns how many deletes it sent (a delete of a missing document counts too).
 * Throws if any delete fails, so the caller never goes on to delete the Auth user.
 */
export async function borrarDatos(db, uid) {
  const [seguidores, siguiendo, enlace] = await Promise.all([
    refSeguidores(db, uid).select().get(),
    refSiguiendo(db, uid).select().get(),
    refEnlace(db, uid).get(),
  ]);

  // Each delete's own promise is awaited: close() resolves even when a delete failed for good,
  // and a silent failure here would go on to delete the Auth user with data still in place.
  const writer = db.bulkWriter();
  const pendientes = [];
  const borrar = (ref) => pendientes.push(writer.delete(ref));
  // Someone who follows me keeps a copy in their `siguiendo`, and the other way round.
  for (const d of seguidores.docs) borrar(refSiguiendo(db, d.id).doc(uid));
  for (const d of siguiendo.docs) borrar(refSeguidores(db, d.id).doc(uid));
  const hash = enlace.get('hash');
  if (typeof hash === 'string' && hash) borrar(refCalendarioPrivado(db, hash));
  borrar(refPerfil(db, uid));
  const [resultados] = await Promise.all([Promise.allSettled(pendientes), writer.close()]);
  const fallo = resultados.find((r) => r.status === 'rejected');
  if (fallo) throw fallo.reason;

  let enUsuario = 0;
  const writerUsuario = db.bulkWriter();
  writerUsuario.onWriteResult(() => { enUsuario += 1; });
  await db.recursiveDelete(refUsuario(db, uid), writerUsuario);
  return pendientes.length + enUsuario;
}
