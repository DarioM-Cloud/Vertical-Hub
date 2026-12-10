import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { callers, past, seed, startRulesEnvironment } from './helpers';

describe('usuarios and their logbook', () => {
  let env;
  let db;

  beforeAll(async () => {
    env = await startRulesEnvironment();
    db = callers(env);
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await seed(env, {
      'usuarios/climber': { nombre: 'Escaladora', creadoEn: past },
      'usuarios/climber/ascensiones/a1': {
        rocodromoId: 'demo-norte', viaId: null, viaNombre: 'Placa gris', grado: '6a',
        modalidad: 'deportiva', estilo: 'flash', intentos: 1, fecha: past,
      },
    });
  });

  describe('profiles are private', () => {
    it('lets the owner read their profile', async () => {
      await assertSucceeds(getDoc(doc(db.climber, 'usuarios/climber')));
    });

    it('denies another climber', async () => {
      await assertFails(getDoc(doc(db.otherClimber, 'usuarios/climber')));
    });

    it('denies a visitor', async () => {
      await assertFails(getDoc(doc(db.visitor, 'usuarios/climber')));
    });

    it('denies staff of a gym', async () => {
      await assertFails(getDoc(doc(db.staffDemo, 'usuarios/climber')));
    });

    it('lets a superadmin read it', async () => {
      await assertSucceeds(getDoc(doc(db.superadmin, 'usuarios/climber')));
    });
  });

  describe('creating a profile', () => {
    it('accepts the own profile with the server time', async () => {
      await assertSucceeds(setDoc(doc(db.otherClimber, 'usuarios/other'), {
        nombre: 'Otra', esPrivado: true, creadoEn: serverTimestamp(),
      }));
    });

    it('accepts the profile the sign-up form writes (context/AuthContext register)', async () => {
      await assertSucceeds(setDoc(doc(db.otherClimber, 'usuarios/other'), {
        nombre: 'Otra',
        bio: '¡Nuevo escalador en la comunidad!',
        gradoMax: '-',
        esPrivado: true,
        creadoEn: serverTimestamp(),
      }));
    });

    it('denies a profile for someone else', async () => {
      await assertFails(setDoc(doc(db.climber, 'usuarios/other'), {
        nombre: 'Otra', creadoEn: serverTimestamp(),
      }));
    });

    it('denies a role set by the user (the old privilege escalation)', async () => {
      await assertFails(setDoc(doc(db.otherClimber, 'usuarios/other'), {
        nombre: 'Otra', rol: 'superadmin', creadoEn: serverTimestamp(),
      }));
    });

    it('denies an email field', async () => {
      await assertFails(setDoc(doc(db.otherClimber, 'usuarios/other'), {
        nombre: 'Otra', email: 'someone@example.com', creadoEn: serverTimestamp(),
      }));
    });

    it('denies a name over 60 characters', async () => {
      await assertFails(setDoc(doc(db.otherClimber, 'usuarios/other'), {
        nombre: 'x'.repeat(61), creadoEn: serverTimestamp(),
      }));
    });
  });

  describe('updating a profile', () => {
    it('denies profile fields from the browser: guardarPerfil keeps the public copy in step', async () => {
      await assertFails(updateDoc(doc(db.climber, 'usuarios/climber'), { gradoMax: '7a', ubicacion: 'Burgos' }));
    });

    for (const field of ['rol', 'adminRocoId', 'bloqueado']) {
      it(`denies the server-only field ${field}`, async () => {
        await assertFails(updateDoc(doc(db.climber, 'usuarios/climber'), { [field]: 'superadmin' }));
      });
    }

    it('denies deleting the profile from the browser', async () => {
      await assertFails(deleteDoc(doc(db.climber, 'usuarios/climber')));
    });
  });

  describe('logbook', () => {
    const ascent = {
      rocodromoId: null, viaId: null, viaNombre: 'Desplome rojo', grado: '6b+',
      modalidad: 'boulder', estilo: 'encadenada', intentos: 3, fecha: past,
    };

    it('lets the owner read it', async () => {
      await assertSucceeds(getDoc(doc(db.climber, 'usuarios/climber/ascensiones/a1')));
    });

    it('denies anyone else', async () => {
      await assertFails(getDoc(doc(db.otherClimber, 'usuarios/climber/ascensiones/a1')));
      await assertFails(getDoc(doc(db.visitor, 'usuarios/climber/ascensiones/a1')));
    });

    it('denies logging from the browser: the server action keeps the level in step', async () => {
      await assertFails(addDoc(collection(db.climber, 'usuarios/climber/ascensiones'), ascent));
    });

    it('denies logging in someone else\'s book', async () => {
      await assertFails(addDoc(collection(db.otherClimber, 'usuarios/climber/ascensiones'), ascent));
    });

    it('denies editing or deleting a climb from the browser', async () => {
      await assertFails(updateDoc(doc(db.climber, 'usuarios/climber/ascensiones/a1'), { grado: '8a' }));
      await assertFails(deleteDoc(doc(db.climber, 'usuarios/climber/ascensiones/a1')));
    });
  });

  describe('public profiles and follows: server only', () => {
    beforeEach(async () => {
      await seed(env, {
        'perfiles/climber': { nombre: 'Escaladora', nombreBusqueda: 'escaladora', esPrivado: false, totalAscensiones: 1 },
        'usuarios/climber/seguidores/other': { estado: 'aceptado', desde: past },
        'usuarios/other/siguiendo/climber': { estado: 'aceptado', desde: past },
      });
    });

    it('denies reading a public profile from the browser, even the own one', async () => {
      await assertFails(getDoc(doc(db.climber, 'perfiles/climber')));
      await assertFails(getDoc(doc(db.otherClimber, 'perfiles/climber')));
      await assertFails(getDoc(doc(db.visitor, 'perfiles/climber')));
    });

    it('denies writing a public profile, so nobody can fake a level', async () => {
      await assertFails(setDoc(doc(db.climber, 'perfiles/climber'), { nombre: 'Escaladora', nivel: { deportiva: { grado: '9c' } } }));
    });

    it('denies reading the logbook of a climber one follows: the server decides that', async () => {
      await assertFails(getDoc(doc(db.otherClimber, 'usuarios/climber/ascensiones/a1')));
    });

    it('denies reading or writing follows from the browser', async () => {
      await assertFails(getDoc(doc(db.climber, 'usuarios/climber/seguidores/other')));
      await assertFails(setDoc(doc(db.otherClimber, 'usuarios/climber/seguidores/other'), { estado: 'aceptado', desde: serverTimestamp() }));
      await assertFails(setDoc(doc(db.otherClimber, 'usuarios/other/siguiendo/climber'), { estado: 'aceptado', desde: serverTimestamp() }));
    });
  });

  describe('personal calendar: server only', () => {
    beforeEach(async () => {
      await seed(env, {
        'usuarios/climber/eventosGuardados/demo-norte__e1': { gymId: 'demo-norte', eventoId: 'e1', guardadoEn: past },
        'usuarios/climber/privado/calendario': { hash: 'abc', creadoEn: past },
        'calendariosPrivados/abc': { uid: 'climber', creadoEn: past },
      });
    });

    it('denies the owner reading or writing saved events from the browser', async () => {
      await assertFails(getDoc(doc(db.climber, 'usuarios/climber/eventosGuardados/demo-norte__e1')));
      await assertFails(setDoc(doc(db.climber, 'usuarios/climber/eventosGuardados/demo-norte__e2'), { gymId: 'demo-norte', eventoId: 'e2' }));
      await assertFails(getDoc(doc(db.otherClimber, 'usuarios/climber/eventosGuardados/demo-norte__e1')));
    });

    it('denies anyone reading the feed link hash or the link lookup', async () => {
      await assertFails(getDoc(doc(db.climber, 'usuarios/climber/privado/calendario')));
      await assertFails(getDoc(doc(db.climber, 'calendariosPrivados/abc')));
      await assertFails(getDoc(doc(db.visitor, 'calendariosPrivados/abc')));
      await assertFails(setDoc(doc(db.otherClimber, 'calendariosPrivados/xyz'), { uid: 'climber' }));
    });
  });
});
