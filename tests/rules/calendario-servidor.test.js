// Server side of the calendars (lib/actions/calendario.js, lib/server/calendario.js and the two
// .ics routes) against the Firestore emulator, like escaladores-servidor.test.js: the session is
// mocked, Firestore is real. Run with `npm run test:rules` (or scripts/test-rules.ps1 on Windows).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { PROJECT_ID, seed, startRulesEnvironment } from './helpers';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
const sesion = { uid: null };
vi.mock('@/lib/session', () => ({ getSession: async () => (sesion.uid ? { uid: sesion.uid } : null) }));

process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = PROJECT_ID;

const acciones = await import('@/lib/actions/calendario');
const lecturas = await import('@/lib/server/calendario');
const feedPersonal = await import('@/app/feeds/mi-calendario/[token]/eventos.ics/route');
const feedGym = await import('@/app/feeds/rocodromos/[id]/eventos.ics/route');
const { adminDb } = await import('@/lib/firebase-admin');

const DIA_MS = 24 * 60 * 60 * 1000;
const enDias = (n) => Timestamp.fromDate(new Date(Date.now() + n * DIA_MS));
const como = (uid) => { sesion.uid = uid; };
const evento = (extra = {}) => ({
  tipo: 'evento', estado: 'publicado', titulo: 'Liga de bloque', mensaje: 'Primera prueba',
  categoria: 'competicion', fechaEvento: enDias(5), horaInicio: '19:00', horaFin: '22:00', ...extra,
});
const pedir = (ruta) => new Request(`http://localhost:3060${ruta}`);

describe.runIf(process.env.FIRESTORE_EMULATOR_HOST)('calendars on the emulator', () => {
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
      'rocodromos/demo-norte': { nombre: 'Demo Norte', tipo: 'demo', estado: 'publicado', ciudad: 'Valladolid' },
      'rocodromos/demo-norte/avisos/e1': evento(),
      'rocodromos/demo-norte/avisos/e2': evento({ titulo: 'Curso de iniciación', categoria: 'curso', fechaEvento: enDias(9) }),
      'rocodromos/demo-norte/avisos/borrador': evento({ estado: 'borrador' }),
      'rocodromos/demo-norte/avisos/viejo': evento({ titulo: 'Muy antiguo', fechaEvento: enDias(-120) }),
      'rocodromos/demo-norte/avisos/aviso': { tipo: 'informativo', estado: 'publicado', titulo: 'Cerrado', mensaje: 'x' },
      'rocodromos/oculto': { nombre: 'Oculto', tipo: 'demo', estado: 'borrador', ciudad: 'Soria' },
      'rocodromos/oculto/avisos/e9': evento(),
    });
  });

  describe('saved events', () => {
    it('lets a visitor ask but not save', async () => {
      expect(await acciones.estadoEventoGuardado('demo-norte', 'e1')).toEqual({ ok: true, guardado: false });
      expect(await acciones.guardarEvento('demo-norte', 'e1')).toEqual({ ok: false, error: 'unauthenticated' });
    });

    it('saves a published event once, with its gym, and removes it', async () => {
      como('ana');
      expect(await acciones.guardarEvento('demo-norte', 'e1')).toEqual({ ok: true });
      expect(await acciones.guardarEvento('demo-norte', 'e1')).toEqual({ ok: true });
      expect(await acciones.estadoEventoGuardado('demo-norte', 'e1')).toEqual({ ok: true, guardado: true });

      const { eventos, perdidos } = await lecturas.leerEventosGuardados(adminDb(), 'ana');
      expect(perdidos).toBe(0);
      expect(eventos).toHaveLength(1);
      expect(eventos[0]).toMatchObject({ id: 'e1', gymId: 'demo-norte', titulo: 'Liga de bloque', lugar: { nombre: 'Demo Norte' } });

      expect(await acciones.quitarEvento('demo-norte', 'e1')).toEqual({ ok: true });
      expect((await lecturas.leerEventosGuardados(adminDb(), 'ana')).eventos).toHaveLength(0);
    });

    it('keeps each climber\'s calendar to themselves', async () => {
      como('ana');
      await acciones.guardarEvento('demo-norte', 'e1');
      como('luis');
      expect(await acciones.estadoEventoGuardado('demo-norte', 'e1')).toEqual({ ok: true, guardado: false });
      expect((await lecturas.leerEventosGuardados(adminDb(), 'luis')).eventos).toHaveLength(0);
    });

    it('refuses drafts, notices, unpublished gyms, unknown events and bad ids', async () => {
      como('ana');
      for (const [gym, ev] of [['demo-norte', 'borrador'], ['demo-norte', 'aviso'], ['oculto', 'e9'], ['demo-norte', 'nada']]) {
        expect(await acciones.guardarEvento(gym, ev)).toEqual({ ok: false, error: 'not_found' });
      }
      expect(await acciones.guardarEvento('Demo Norte', 'e1')).toEqual({ ok: false, error: 'bad_request' });
      expect(await acciones.guardarEvento('demo-norte', '../e1')).toEqual({ ok: false, error: 'bad_request' });
    });

    it('counts an event the gym removed instead of showing it', async () => {
      como('ana');
      await acciones.guardarEvento('demo-norte', 'e1');
      await acciones.guardarEvento('demo-norte', 'e2');
      await adminDb().doc('rocodromos/demo-norte/avisos/e2').delete();
      const { eventos, perdidos } = await lecturas.leerEventosGuardados(adminDb(), 'ana');
      expect(eventos.map((e) => e.id)).toEqual(['e1']);
      expect(perdidos).toBe(1);
      // A removed event can still be taken off the list.
      expect(await acciones.quitarEvento('demo-norte', 'e2')).toEqual({ ok: true });
      expect((await lecturas.leerEventosGuardados(adminDb(), 'ana')).perdidos).toBe(0);
    });

    it('stops at the limit of saved events', async () => {
      const lote = adminDb().batch();
      for (let i = 0; i < lecturas.LIMITE_GUARDADOS; i += 1) {
        lote.set(lecturas.refGuardados(adminDb(), 'ana').doc(`demo-norte__x${i}`), { gymId: 'demo-norte', eventoId: `x${i}` });
      }
      await lote.commit();
      como('ana');
      expect(await acciones.guardarEvento('demo-norte', 'e1')).toEqual({ ok: false, error: 'limit' });
    });
  });

  describe('private feed link', () => {
    it('needs a session', async () => {
      expect(await acciones.crearEnlaceCalendario()).toEqual({ ok: false, error: 'unauthenticated' });
    });

    it('stores only the hash, and a new link switches the old one off', async () => {
      como('ana');
      const primero = await acciones.crearEnlaceCalendario();
      expect(primero.ok).toBe(true);
      expect(primero.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(await lecturas.uidDeToken(adminDb(), primero.token)).toBe('ana');

      const guardado = await lecturas.refEnlace(adminDb(), 'ana').get();
      expect(guardado.get('hash')).toBe(lecturas.hashToken(primero.token));
      expect(JSON.stringify(guardado.data())).not.toContain(primero.token);
      expect(await lecturas.leerEnlace(adminDb(), 'ana')).toMatchObject({ creadoEn: expect.any(String) });

      const segundo = await acciones.crearEnlaceCalendario();
      expect(await lecturas.uidDeToken(adminDb(), primero.token)).toBeNull();
      expect(await lecturas.uidDeToken(adminDb(), segundo.token)).toBe('ana');
      expect((await adminDb().collection('calendariosPrivados').get()).size).toBe(1);
    });

    it('switches the link off', async () => {
      como('ana');
      const { token } = await acciones.crearEnlaceCalendario();
      expect(await acciones.desactivarEnlaceCalendario()).toEqual({ ok: true });
      expect(await lecturas.uidDeToken(adminDb(), token)).toBeNull();
      expect(await lecturas.leerEnlace(adminDb(), 'ana')).toBeNull();
      expect(await acciones.desactivarEnlaceCalendario()).toEqual({ ok: true });
    });

    it('serves the saved events to the feed and nothing to a wrong token', async () => {
      como('ana');
      await acciones.guardarEvento('demo-norte', 'e1');
      const { token } = await acciones.crearEnlaceCalendario();

      const ok = await feedPersonal.GET(pedir(`/feeds/mi-calendario/${token}/eventos.ics`), { params: Promise.resolve({ token }) });
      expect(ok.status).toBe(200);
      expect(ok.headers.get('cache-control')).toBe('private, no-store');
      const ics = await ok.text();
      expect(ics).toContain('SUMMARY:Liga de bloque');
      expect(ics).toContain('LOCATION:Demo Norte\\, Valladolid');
      expect(ics).not.toContain('Curso de iniciación');

      for (const malo of ['x'.repeat(43), 'corto', `${token.slice(0, 42)}!`]) {
        const r = await feedPersonal.GET(pedir('/feeds/mi-calendario/x/eventos.ics'), { params: Promise.resolve({ token: malo }) });
        expect(r.status).toBe(404);
      }
    });
  });

  describe('gym feed', () => {
    it('lists the published events of the last 60 days on, by date', async () => {
      const r = await feedGym.GET(pedir('/feeds/rocodromos/demo-norte/eventos.ics'), { params: Promise.resolve({ id: 'demo-norte' }) });
      expect(r.status).toBe(200);
      const ics = await r.text();
      expect(ics).toContain('X-WR-CALNAME:Demo Norte · Vertical Hub');
      expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
      expect(ics.indexOf('Liga de bloque')).toBeLessThan(ics.indexOf('Curso de iniciación'));
      expect(ics).not.toContain('Muy antiguo');
      expect(ics).not.toContain('Cerrado');
    });

    it('does not exist for an unpublished or unknown gym', async () => {
      for (const id of ['oculto', 'nada', 'Mal Id']) {
        const r = await feedGym.GET(pedir(`/feeds/rocodromos/${id}/eventos.ics`), { params: Promise.resolve({ id }) });
        expect(r.status).toBe(404);
      }
    });
  });
});
