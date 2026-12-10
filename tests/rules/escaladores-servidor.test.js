// Server side of the climber pages (lib/actions/escalador.js and lib/server/escaladores.js) against
// the Firestore emulator. It lives with the rules tests because it needs the same emulator:
// `npm run test:rules` (or scripts/test-rules.ps1 on Windows). The session is mocked; Firestore
// is real, so the queries, batches and counts run as they do in production.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROJECT_ID, seed, startRulesEnvironment } from './helpers';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const sesion = { uid: null };
vi.mock('@/lib/session', () => ({ getSession: async () => (sesion.uid ? { uid: sesion.uid } : null) }));

process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = PROJECT_ID;

const acciones = await import('@/lib/actions/escalador');
const lecturas = await import('@/lib/server/escaladores');
const { adminDb } = await import('@/lib/firebase-admin');

const DIA_MS = 24 * 60 * 60 * 1000;
const dia = (hace) => new Date(Date.now() - hace * DIA_MS).toISOString().slice(0, 10);
const como = (uid) => { sesion.uid = uid; };
const manual = (extra = {}) => ({
  rocodromoId: null, viaId: null, viaNombre: 'Placa gris', grado: '6a', modalidad: 'deportiva',
  estilo: 'encadenada', intentos: 2, dia: dia(1), ...extra,
});
const perfil = async (uid) => (await adminDb().collection('perfiles').doc(uid).get()).data();

describe.runIf(process.env.FIRESTORE_EMULATOR_HOST)('climber actions on the emulator', () => {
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
    await seed(env, {
      'usuarios/ana': { nombre: 'Ana Pérez', esPrivado: true },
      'usuarios/luis': { nombre: 'Luis', esPrivado: false },
      'usuarios/carlos': { nombre: 'Carlos', esPrivado: false },
      'rocodromos/demo-norte': { nombre: 'Demo Norte', tipo: 'demo', estado: 'publicado' },
      'rocodromos/demo-norte/vias/v1': { grado: '6b', modalidad: 'deportiva', colorNombre: 'Verde', estado: 'publicado', sectorId: 's1' },
      'rocodromos/demo-norte/vias/v2': { grado: '7a', modalidad: 'deportiva', colorNombre: 'Rosa', estado: 'borrador', sectorId: 's1' },
    });
  });

  describe('logbook and level', () => {
    it('refuses a visitor', async () => {
      expect(await acciones.apuntarAscension(manual())).toEqual({ ok: false, error: 'unauthenticated' });
    });

    it('logs a climb, creates the public profile and computes the level', async () => {
      como('ana');
      expect(await acciones.apuntarAscension(manual())).toEqual({ ok: true });
      const p = await perfil('ana');
      expect(p.nombre).toBe('Ana Pérez');
      expect(p.nombreBusqueda).toBe('ana perez');
      expect(p.esPrivado).toBe(true);
      expect(p.totalAscensiones).toBe(1);
      expect(p.nivel.deportiva.grado).toBe('6a');
      expect(p.nivel.boulder).toBeNull();
    });

    it('takes name, grade and modality of a gym route from Firestore, not from the browser', async () => {
      como('ana');
      await acciones.apuntarAscension(manual({ rocodromoId: 'demo-norte', viaId: 'v1', grado: '9a', viaNombre: 'Inventada' }));
      const { ascensiones } = await lecturas.leerMiPerfil('ana');
      expect(ascensiones[0]).toMatchObject({ grado: '6b', viaNombre: 'Verde 6b', rocodromoNombre: 'Demo Norte' });
    });

    it('refuses an unpublished route, a future date and a grade of the wrong scale', async () => {
      como('ana');
      expect((await acciones.apuntarAscension(manual({ rocodromoId: 'demo-norte', viaId: 'v2' }))).error).toBe('not_found');
      expect((await acciones.apuntarAscension(manual({ dia: dia(-2) }))).error).toBe('future_date');
      expect((await acciones.apuntarAscension(manual({ grado: 'facil' }))).error).toBe('bad_grade');
      expect((await acciones.apuntarAscension(manual({ estilo: 'rapel' }))).error).toBe('bad_request');
    });

    it('stores one attempt for on sight and flash, whatever the browser sent', async () => {
      como('ana');
      await acciones.apuntarAscension(manual({ estilo: 'flash', intentos: 7 }));
      expect((await lecturas.leerMiPerfil('ana')).ascensiones[0].intentos).toBe(1);
    });

    it('recomputes the level on edit and delete, and ignores attempts with falls', async () => {
      como('ana');
      await acciones.apuntarAscension(manual({ grado: '6a' }));
      await acciones.apuntarAscension(manual({ grado: '8a', estilo: 'pegues' }));
      expect((await perfil('ana')).nivel.deportiva.grado).toBe('6a');

      const { ascensiones } = await lecturas.leerMiPerfil('ana');
      const pegues = ascensiones.find((a) => a.estilo === 'pegues');
      await acciones.editarAscension(pegues.id, manual({ grado: '8a', estilo: 'encadenada' }));
      expect((await perfil('ana')).nivel.deportiva.mejor).toBe('8a');

      await acciones.borrarAscension(pegues.id);
      const despues = await perfil('ana');
      expect(despues.nivel.deportiva.mejor).toBe('6a');
      expect(despues.totalAscensiones).toBe(1);
    });

    it('cannot touch another climber\'s logbook', async () => {
      como('luis');
      await acciones.apuntarAscension(manual());
      const [ajena] = (await lecturas.leerMiPerfil('luis')).ascensiones;
      como('ana');
      expect((await acciones.editarAscension(ajena.id, manual())).error).toBe('not_found');
      await acciones.borrarAscension(ajena.id);
      expect((await lecturas.leerMiPerfil('luis')).ascensiones).toHaveLength(1);
    });

    it('fills the month-by-month progress', async () => {
      como('ana');
      await acciones.apuntarAscension(manual({ dia: dia(0) }));
      const { evolucion } = await lecturas.leerMiPerfil('ana');
      expect(evolucion).toHaveLength(6);
      expect(evolucion.at(-1).encadenes).toBe(1);
    });
  });

  describe('profile', () => {
    it('saves the private and the public copy together', async () => {
      como('ana');
      const r = await acciones.guardarPerfil({
        nombre: 'Ana P.', bio: 'Bloque los martes', ubicacion: 'Burgos', rocodromoHabitual: 'Demo Norte',
        modalidadFavorita: 'boulder', esPrivado: false,
      });
      expect(r).toEqual({ ok: true });
      expect(await perfil('ana')).toMatchObject({ nombre: 'Ana P.', nombreBusqueda: 'ana p.', esPrivado: false, ubicacion: 'Burgos' });
      const privado = (await adminDb().collection('usuarios').doc('ana').get()).data();
      expect(privado).toMatchObject({ nombre: 'Ana P.', bio: 'Bloque los martes', esPrivado: false });
    });

    it('refuses an empty name', async () => {
      como('ana');
      expect((await acciones.guardarPerfil({ nombre: ' ', esPrivado: true, modalidadFavorita: null })).error).toBe('bad_request');
    });
  });

  describe('following', () => {
    it('hides a private climber until the request is accepted', async () => {
      como('ana');
      await acciones.apuntarAscension(manual());
      await acciones.guardarPerfil({ nombre: 'Ana Pérez', bio: 'Secreto', esPrivado: true, modalidadFavorita: null });

      como('luis');
      const antes = await lecturas.leerEscalador('luis', 'ana');
      expect(antes.puedeVer).toBe(false);
      expect(antes.ascensiones).toEqual([]);
      expect(antes.perfil.bio).toBeNull();
      expect(antes.perfil.nivel).toEqual({ boulder: null, deportiva: null });
      expect(antes.seguidores).toBeNull();

      expect(await acciones.seguir('ana')).toEqual({ ok: true, estado: 'pendiente' });
      expect((await lecturas.leerEscalador('luis', 'ana')).puedeVer).toBe(false);
      expect((await lecturas.leerMiPerfil('ana')).solicitudes.map((s) => s.id)).toEqual(['luis']);

      como('ana');
      expect(await acciones.responderSolicitud('luis', true)).toEqual({ ok: true });
      const despues = await lecturas.leerEscalador('luis', 'ana');
      expect(despues.puedeVer).toBe(true);
      expect(despues.ascensiones).toHaveLength(1);
      expect(despues.seguidores).toBe(1);
      expect((await lecturas.leerConexiones('luis')).siguiendo[0]).toMatchObject({ id: 'ana', estado: 'aceptado' });
    });

    it('follows a public climber at once', async () => {
      como('ana');
      expect(await acciones.seguir('luis')).toEqual({ ok: true, estado: 'aceptado' });
      expect((await lecturas.leerEscalador('ana', 'luis')).puedeVer).toBe(true);
    });

    it('turning down a request removes both sides', async () => {
      como('luis');
      await acciones.seguir('ana');
      como('ana');
      await acciones.responderSolicitud('luis', false);
      expect((await lecturas.leerConexiones('luis')).siguiendo).toEqual([]);
      expect((await lecturas.leerMiPerfil('ana')).solicitudes).toEqual([]);
    });

    it('making a profile public accepts the waiting requests', async () => {
      como('luis');
      await acciones.seguir('ana');
      como('carlos');
      await acciones.seguir('ana');
      como('ana');
      await acciones.guardarPerfil({ nombre: 'Ana Pérez', esPrivado: false, modalidadFavorita: null });
      const conexiones = await lecturas.leerConexiones('ana');
      expect(conexiones.seguidores.map((s) => s.id).sort()).toEqual(['carlos', 'luis']);
      expect((await lecturas.leerConexiones('carlos')).siguiendo[0].estado).toBe('aceptado');
    });

    it('accepts more waiting requests than fit in one batch', async () => {
      const docs = {};
      for (let i = 0; i < 260; i += 1) {
        docs[`usuarios/ana/seguidores/c${i}`] = { estado: 'pendiente', desde: new Date() };
      }
      await seed(env, docs);
      como('ana');
      await acciones.guardarPerfil({ nombre: 'Ana Pérez', esPrivado: false, modalidadFavorita: null });
      const quedan = await adminDb().collection('usuarios/ana/seguidores').where('estado', '==', 'pendiente').count().get();
      expect(quedan.data().count).toBe(0);
    });

    it('a follow made after the profile turned public is accepted at once', async () => {
      como('ana');
      await acciones.guardarPerfil({ nombre: 'Ana Pérez', esPrivado: false, modalidadFavorita: null });
      como('luis');
      expect(await acciones.seguir('ana')).toEqual({ ok: true, estado: 'aceptado' });
    });

    it('unfollowing and removing a follower clean both sides', async () => {
      como('ana');
      await acciones.seguir('luis');
      await acciones.dejarDeSeguir('luis');
      expect((await lecturas.leerConexiones('luis')).seguidores).toEqual([]);

      como('luis');
      await acciones.seguir('carlos');
      como('carlos');
      await acciones.quitarSeguidor('luis');
      expect((await lecturas.leerConexiones('luis')).siguiendo).toEqual([]);
    });

    it('refuses following oneself or someone who does not exist', async () => {
      como('ana');
      expect((await acciones.seguir('ana')).error).toBe('bad_request');
      expect((await acciones.seguir('nadie')).error).toBe('not_found');
    });
  });

  describe('search', () => {
    it('finds by the start of the name, ignoring accents and case, without the reader', async () => {
      como('ana');
      await acciones.guardarPerfil({ nombre: 'Ana Pérez', esPrivado: true, modalidadFavorita: null });
      como('luis');
      await acciones.guardarPerfil({ nombre: 'Luis', esPrivado: false, modalidadFavorita: null });

      const r = await lecturas.buscarEscaladores('luis', 'ANA')
      expect(r.map((e) => e.id)).toEqual(['ana']);
      expect(r[0].nivel).toEqual({ boulder: null, deportiva: null });
      expect(await lecturas.buscarEscaladores('luis', 'luis')).toEqual([]);
      expect(await lecturas.buscarEscaladores('luis', 'a')).toEqual([]);
    });
  });
});
