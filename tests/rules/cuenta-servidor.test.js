// Account export and deletion (lib/server/cuenta.js, lib/actions/cuenta.js and /perfil/exportar)
// against the Firestore emulator. Firestore is real; the session, the cookie store and Firebase
// Auth are mocked, because the emulator run starts Firestore only. Run with `npm run test:rules`
// (or scripts/test-rules.ps1 on Windows).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { PROJECT_ID, seed, startRulesEnvironment } from './helpers';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const sesion = { valor: null };
vi.mock('@/lib/session', () => ({ getSession: async () => sesion.valor }));
const galletas = { delete: vi.fn() };
vi.mock('next/headers', () => ({ cookies: async () => galletas }));
const auth = {
  revokeRefreshTokens: vi.fn(async () => {}),
  deleteUser: vi.fn(async () => {}),
  getUser: vi.fn(async (uid) => ({
    uid,
    email: 'ana@example.test',
    emailVerified: true,
    metadata: { creationTime: 'Mon, 02 Nov 2026 10:00:00 GMT', lastSignInTime: 'Thu, 10 Dec 2026 09:00:00 GMT' },
    providerData: [{ providerId: 'password' }],
  })),
};
vi.mock('@/lib/firebase-admin', async (importOriginal) => ({
  ...(await importOriginal()),
  adminAuth: () => auth,
}));

process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = PROJECT_ID;

const { borrarCuenta } = await import('@/lib/actions/cuenta');
const { seguir } = await import('@/lib/actions/escalador');
const { borrarDatos, exportarDatos } = await import('@/lib/server/cuenta');
const rutaExportar = await import('@/app/perfil/exportar/route');
const { adminDb } = await import('@/lib/firebase-admin');

const HASH = 'a'.repeat(64);
const ahoraSeg = () => Math.floor(Date.now() / 1000);
const como = (uid, extra = {}) => { sesion.valor = uid ? { uid, auth_time: ahoraSeg() - 30, ...extra } : null; };
const dia = (iso) => Timestamp.fromDate(new Date(`${iso}T10:00:00Z`));

/** Ana follows Marta (pending) and is followed by Luis; Luis also follows Pepe. */
const DATOS = {
  'usuarios/ana': { nombre: 'Ana', bio: 'Bloque', esPrivado: true, creadoEn: dia('2026-11-02') },
  'perfiles/ana': { nombre: 'Ana', esPrivado: true, totalAscensiones: 2 },
  'usuarios/ana/ascensiones/a1': { viaNombre: 'Placa gris', grado: '6a', modalidad: 'deportiva', fecha: dia('2026-12-01') },
  'usuarios/ana/ascensiones/a2': { viaNombre: 'Techo', grado: '6A', modalidad: 'boulder', fecha: dia('2026-12-05') },
  'usuarios/ana/seguidores/luis': { estado: 'aceptado' },
  'usuarios/ana/siguiendo/marta': { estado: 'pendiente' },
  'usuarios/ana/eventosGuardados/demo-norte__e1': { gymId: 'demo-norte', eventoId: 'e1', guardadoEn: dia('2026-12-03') },
  'usuarios/ana/privado/calendario': { hash: HASH, creadoEn: dia('2026-12-04') },
  [`calendariosPrivados/${HASH}`]: { uid: 'ana', creadoEn: dia('2026-12-04') },

  'usuarios/luis': { nombre: 'Luis', esPrivado: false, creadoEn: dia('2026-11-03') },
  'perfiles/luis': { nombre: 'Luis', esPrivado: false },
  'usuarios/luis/siguiendo/ana': { estado: 'aceptado' },
  'usuarios/luis/siguiendo/pepe': { estado: 'aceptado' },
  'usuarios/luis/ascensiones/l1': { viaNombre: 'La de Luis', grado: '7a', fecha: dia('2026-12-02') },

  'usuarios/marta': { nombre: 'Marta', esPrivado: true, creadoEn: dia('2026-11-04') },
  'perfiles/marta': { nombre: 'Marta', esPrivado: true },
  'usuarios/marta/seguidores/ana': { estado: 'pendiente' },
};

async function existe(ruta) {
  return (await adminDb().doc(ruta).get()).exists;
}

async function docsDeAna() {
  const pendientes = [
    'usuarios/ana', 'perfiles/ana', `calendariosPrivados/${HASH}`,
    'usuarios/luis/siguiendo/ana', 'usuarios/marta/seguidores/ana',
  ];
  const quedan = [];
  for (const ruta of pendientes) if (await existe(ruta)) quedan.push(ruta);
  for (const sub of ['ascensiones', 'seguidores', 'siguiendo', 'eventosGuardados', 'privado']) {
    const snap = await adminDb().collection(`usuarios/ana/${sub}`).get();
    quedan.push(...snap.docs.map((d) => d.ref.path));
  }
  return quedan;
}

describe.runIf(process.env.FIRESTORE_EMULATOR_HOST)('account export and deletion on the emulator', () => {
  let env;

  beforeAll(async () => {
    env = await startRulesEnvironment();
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    como(null);
    vi.clearAllMocks();
    await seed(env, DATOS);
  });

  describe('export', () => {
    it('gathers everything of the climber as plain JSON', async () => {
      const datos = await exportarDatos(adminDb(), 'ana', { cuenta: { uid: 'ana' }, ahora: new Date('2026-12-10T12:00:00Z') });
      expect(datos).toMatchObject({
        exportadoEn: '2026-12-10T12:00:00.000Z',
        cuenta: { uid: 'ana' },
        perfilPrivado: { nombre: 'Ana', creadoEn: '2026-11-02T10:00:00.000Z' },
        perfilPublico: { nombre: 'Ana', totalAscensiones: 2 },
        seguidores: [{ uid: 'luis', nombre: 'Luis', estado: 'aceptado' }],
        siguiendo: [{ uid: 'marta', nombre: 'Marta', estado: 'pendiente' }],
        calendario: {
          eventosGuardados: [{ id: 'demo-norte__e1', gymId: 'demo-norte', eventoId: 'e1', guardadoEn: '2026-12-03T10:00:00.000Z' }],
          enlacePrivado: { creadoEn: '2026-12-04T10:00:00.000Z' },
        },
      });
      // Newest first, the whole logbook.
      expect(datos.cuadernillo.map((a) => a.id)).toEqual(['a2', 'a1']);
    });

    it('never includes the calendar hash or another climber\'s data', async () => {
      const texto = JSON.stringify(await exportarDatos(adminDb(), 'ana'));
      expect(texto).not.toContain(HASH);
      expect(texto).not.toContain('La de Luis');
      expect(texto).not.toContain('pepe');
    });

    it('includes the changes a superadmin made to the account, without who made them', async () => {
      await seed(env, {
        'auditoria/x1': { accion: 'blockUser', actorUid: 'admin', objetivoUid: 'ana', fecha: dia('2026-12-06') },
        'auditoria/x2': { accion: 'blockUser', actorUid: 'admin', objetivoUid: 'luis', fecha: dia('2026-12-06') },
      });
      const datos = await exportarDatos(adminDb(), 'ana');
      expect(datos.cambiosEnTuCuenta).toEqual([{ accion: 'blockUser', fecha: '2026-12-06T10:00:00.000Z', antes: null, despues: null }]);
      expect(JSON.stringify(datos)).not.toContain('admin');
    });

    it('works for a climber with nothing stored', async () => {
      const datos = await exportarDatos(adminDb(), 'nadie');
      expect(datos).toMatchObject({ perfilPrivado: null, perfilPublico: null, cuadernillo: [], seguidores: [], siguiendo: [] });
      expect(datos.calendario).toEqual({ eventosGuardados: [], enlacePrivado: null });
    });

    it('downloads as a private, uncached file and needs a session', async () => {
      const sinSesion = await rutaExportar.GET();
      expect(sinSesion.status).toBe(401);
      expect(sinSesion.headers.get('cache-control')).toBe('private, no-store');

      como('ana');
      const respuesta = await rutaExportar.GET();
      expect(respuesta.status).toBe(200);
      expect(respuesta.headers.get('cache-control')).toBe('private, no-store');
      expect(respuesta.headers.get('content-disposition')).toMatch(/^attachment; filename="vertical-hub-mis-datos-\d{4}-\d{2}-\d{2}\.json"$/);
      const datos = await respuesta.json();
      expect(datos.cuenta).toMatchObject({ uid: 'ana', correoVerificado: true, proveedores: ['password'] });
      expect(datos.cuadernillo).toHaveLength(2);
      expect(auth.getUser).toHaveBeenCalledWith('ana');
    });
  });

  describe('deletion of the data', () => {
    it('removes every document of the climber, mirrors in other accounts included', async () => {
      const borrados = await borrarDatos(adminDb(), 'ana');
      expect(await docsDeAna()).toEqual([]);
      // 4 outside the account (2 follow mirrors, the calendar hash, the public profile) and 7 inside.
      expect(borrados).toBe(11);
    });

    it('leaves the other climbers\' own data alone', async () => {
      await borrarDatos(adminDb(), 'ana');
      for (const ruta of ['usuarios/luis', 'perfiles/luis', 'usuarios/luis/siguiendo/pepe', 'usuarios/luis/ascensiones/l1', 'usuarios/marta', 'perfiles/marta']) {
        expect(await existe(ruta), ruta).toBe(true);
      }
    });

    it('can run twice: the second pass only re-sends the deletes of the two root documents', async () => {
      await borrarDatos(adminDb(), 'ana');
      // perfiles/ana and usuarios/ana: a delete of a missing document still counts as one write.
      expect(await borrarDatos(adminDb(), 'ana')).toBe(2);
      expect(await docsDeAna()).toEqual([]);
    });

    it('lets nobody follow a deleted account', async () => {
      await borrarDatos(adminDb(), 'ana');
      como('luis');
      expect(await seguir('ana')).toEqual({ ok: false, error: 'not_found' });
      expect(await existe('usuarios/ana/seguidores/luis')).toBe(false);
      expect(await existe('usuarios/luis/siguiendo/ana')).toBe(false);
    });
  });

  describe('borrarCuenta', () => {
    it('needs a session and the exact confirmation word', async () => {
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: false, error: 'unauthenticated' });
      como('ana');
      expect(await borrarCuenta('borrar')).toEqual({ ok: false, error: 'bad_request' });
      expect(await borrarCuenta(undefined)).toEqual({ ok: false, error: 'bad_request' });
      expect(await existe('usuarios/ana')).toBe(true);
    });

    it('needs a recent sign-in', async () => {
      como('ana', { auth_time: ahoraSeg() - 10 * 60 });
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: false, error: 'recent_sign_in_required' });
      como('ana', { auth_time: undefined });
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: false, error: 'recent_sign_in_required' });
      expect(await existe('usuarios/ana')).toBe(true);
      expect(auth.revokeRefreshTokens).not.toHaveBeenCalled();
    });

    it('refuses staff accounts, by claim or by profile', async () => {
      como('ana', { rol: 'superadmin' });
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: false, error: 'staff_account' });
      await adminDb().doc('usuarios/ana').set({ rol: 'staff', adminRocoId: 'demo-norte' }, { merge: true });
      como('ana');
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: false, error: 'staff_account' });
      expect(await existe('perfiles/ana')).toBe(true);
      expect(auth.deleteUser).not.toHaveBeenCalled();
    });

    it('revokes the sessions, deletes the data, then the Auth user, and clears the cookie', async () => {
      como('ana');
      expect(await borrarCuenta(' BORRAR ')).toEqual({ ok: false, error: 'bad_request' });
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: true });
      expect(await docsDeAna()).toEqual([]);
      expect(auth.revokeRefreshTokens).toHaveBeenCalledWith('ana');
      expect(auth.deleteUser).toHaveBeenCalledWith('ana');
      expect(auth.revokeRefreshTokens.mock.invocationCallOrder[0]).toBeLessThan(auth.deleteUser.mock.invocationCallOrder[0]);
      expect(galletas.delete).toHaveBeenCalledWith('__session');
    });

    it('cleans up what a request still in flight wrote during the deletion', async () => {
      como('ana');
      // A climb logged in another tab lands between the first pass and the Auth deletion.
      auth.deleteUser.mockImplementationOnce(async () => {
        await adminDb().doc('usuarios/ana/ascensiones/tarde').set({ viaNombre: 'Tarde', grado: '6a' });
        await adminDb().doc('perfiles/ana').set({ nombre: 'Ana', totalAscensiones: 1 });
      });
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: true });
      expect(await docsDeAna()).toEqual([]);
    });

    it('finishes when the Auth user is already gone, and fails loudly on other Auth errors', async () => {
      como('ana');
      auth.deleteUser.mockRejectedValueOnce(Object.assign(new Error('gone'), { code: 'auth/user-not-found' }));
      expect(await borrarCuenta('BORRAR')).toEqual({ ok: true });

      await seed(env, { 'usuarios/ana': { nombre: 'Ana', creadoEn: dia('2026-11-02') } });
      auth.deleteUser.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'auth/internal-error' }));
      await expect(borrarCuenta('BORRAR')).rejects.toThrow('down');
      expect(galletas.delete).toHaveBeenCalledTimes(1);
    });
  });
});
