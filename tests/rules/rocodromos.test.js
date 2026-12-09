import { assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { callers, past, seed, startRulesEnvironment } from './helpers';

const directorio = {
  tipo: 'directorio', nombre: 'Rocódromo real', slug: 'real', ciudad: 'Burgos',
  lat: 42.34, lng: -3.7, web: 'https://example.com', modalidades: ['boulder'],
  fuente: 'https://example.com', estado: 'publicado',
};
const demo = { ...directorio, tipo: 'demo', nombre: 'Demo Norte', slug: 'demo-norte', aforoCapacidad: 120 };

const sector = {
  nombre: 'Desplome', zona: null, modalidad: 'deportiva', gradoPredominante: '6b', diasRenovacion: 42,
  situacion: 'abierto', ultimaRenovacion: past, orden: 0, estado: 'publicado',
};
const via = {
  nombre: 'Amarilla', grado: '6a', modalidad: 'deportiva', colorNombre: 'Amarillo', colorHex: '#ffcc00',
  sectorId: 's1', fechaApertura: past, estado: 'publicado',
};
const aviso = {
  titulo: 'Liga de bloque', mensaje: 'Primera prueba', tipo: 'evento',
  fechaEvento: past, publicarDesde: past, caducaEn: null, estado: 'publicado',
};

describe('rocodromos and their content', () => {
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
      'rocodromos/real': directorio,
      'rocodromos/demo-norte': demo,
      'rocodromos/oculto': { ...demo, slug: 'oculto', estado: 'borrador' },
      'rocodromos/demo-norte/sectores/s1': sector,
      'rocodromos/demo-norte/sectores/s2': { ...sector, estado: 'borrador' },
      'rocodromos/demo-norte/vias/v1': via,
      'rocodromos/demo-norte/avisos/e1': aviso,
      'rocodromos/demo-norte/renovaciones/r1': {
        sectorId: 's1', sectorNombre: 'Desplome', rocodromoNombre: 'Demo Norte', ciudad: 'Burgos',
        modalidad: 'boulder', fecha: past, viasNuevas: 8, gradoMin: '5c', gradoMax: '7a',
        colores: ['#ffcc00'], publicadaPor: 'staff1',
      },
      'rocodromos/demo-norte/aforoDias/2026-11-01': {
        fecha: '2026-11-01', capacidad: 120, fuente: 'simulado', horas: {}, actualizadoEn: past,
      },
      'rocodromos/demo-norte/aforoResumen/semanal': { media: {}, diasMuestra: 0, fuente: 'simulado', calculadoEn: past },
      'auditoria/x1': { actor: 'admin', accion: 'test', fecha: past },
    });
  });

  describe('gym documents', () => {
    it('lets a visitor read published gyms', async () => {
      await assertSucceeds(getDoc(doc(db.visitor, 'rocodromos/real')));
      await assertSucceeds(getDocs(query(collection(db.visitor, 'rocodromos'), where('estado', '==', 'publicado'))));
    });

    it('denies a visitor a draft gym', async () => {
      await assertFails(getDoc(doc(db.visitor, 'rocodromos/oculto')));
    });

    it('denies listing without the published filter', async () => {
      await assertFails(getDocs(collection(db.visitor, 'rocodromos')));
    });

    it('denies every browser write to a gym, even from its staff or a superadmin', async () => {
      await assertFails(updateDoc(doc(db.staffDemo, 'rocodromos/demo-norte'), { nombre: 'Otro' }));
      await assertFails(updateDoc(doc(db.superadmin, 'rocodromos/real'), { horario: '10-22' }));
      await assertFails(setDoc(doc(db.climber, 'rocodromos/nuevo'), demo));
    });
  });

  describe('sectors, routes and announcements', () => {
    it('lets a visitor read published items only', async () => {
      await assertSucceeds(getDoc(doc(db.visitor, 'rocodromos/demo-norte/sectores/s1')));
      await assertSucceeds(getDoc(doc(db.visitor, 'rocodromos/demo-norte/vias/v1')));
      await assertSucceeds(getDoc(doc(db.visitor, 'rocodromos/demo-norte/avisos/e1')));
      await assertFails(getDoc(doc(db.visitor, 'rocodromos/demo-norte/sectores/s2')));
    });

    it('lets the gym staff see drafts', async () => {
      await assertSucceeds(getDoc(doc(db.staffDemo, 'rocodromos/demo-norte/sectores/s2')));
    });

    it('denies staff of another gym the drafts', async () => {
      await assertFails(getDoc(doc(db.staffOther, 'rocodromos/demo-norte/sectores/s2')));
    });

    it('lets the gym staff write valid content', async () => {
      await assertSucceeds(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/sectores'), sector));
      await assertSucceeds(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/vias'), via));
      await assertSucceeds(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), aviso));
      await assertSucceeds(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), {
        ...aviso, categoria: 'curso', horaInicio: '18:00', horaFin: '20:00', nivel: 'iniciacion',
        precio: 15, plazas: 12, inscripcion: 'En recepción',
      }));
      await assertSucceeds(updateDoc(doc(db.staffDemo, 'rocodromos/demo-norte/sectores/s1'), { situacion: 'equipando' }));
      await assertSucceeds(deleteDoc(doc(db.staffDemo, 'rocodromos/demo-norte/vias/v1')));
    });

    it('lets a superadmin write any gym\'s content', async () => {
      await assertSucceeds(addDoc(collection(db.superadmin, 'rocodromos/demo-norte/vias'), via));
    });

    it('denies staff of another gym', async () => {
      await assertFails(addDoc(collection(db.staffOther, 'rocodromos/demo-norte/vias'), via));
      await assertFails(deleteDoc(doc(db.staffOther, 'rocodromos/demo-norte/vias/v1')));
    });

    it('denies climbers and visitors', async () => {
      await assertFails(addDoc(collection(db.climber, 'rocodromos/demo-norte/vias'), via));
      await assertFails(addDoc(collection(db.visitor, 'rocodromos/demo-norte/avisos'), aviso));
    });

    it('denies invalid content from staff', async () => {
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/sectores'), { ...sector, situacion: 'cerrado' }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/vias'), { ...via, colorHex: 'yellow' }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/vias'), { ...via, modalidad: 'hielo' }));
      const { modalidad: _sinModalidad, ...sectorSinModalidad } = sector;
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/sectores'), sectorSinModalidad));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/vias'), { ...via, equipador: 'Alguien' }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), { ...aviso, mensaje: 'x'.repeat(1001) }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), { ...aviso, categoria: 'fiesta' }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), { ...aviso, horaInicio: '25:00' }));
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/avisos'), { ...aviso, plazas: 2.5 }));
    });
  });

  describe('server-only data', () => {
    it('lets anyone read published resets', async () => {
      await assertSucceeds(getDoc(doc(db.visitor, 'rocodromos/demo-norte/renovaciones/r1')));
    });

    it('denies writing resets from the browser, even for staff', async () => {
      await assertFails(addDoc(collection(db.staffDemo, 'rocodromos/demo-norte/renovaciones'), { sectorId: 's1' }));
      await assertFails(updateDoc(doc(db.superadmin, 'rocodromos/demo-norte/renovaciones/r1'), { viasNuevas: 99 }));
    });

    it('denies reading or writing occupancy from the browser', async () => {
      await assertFails(getDoc(doc(db.visitor, 'rocodromos/demo-norte/aforoDias/2026-11-01')));
      await assertFails(getDoc(doc(db.staffDemo, 'rocodromos/demo-norte/aforoResumen/semanal')));
      await assertFails(setDoc(doc(db.staffDemo, 'rocodromos/demo-norte/aforoDias/2026-11-02'), { horas: {} }));
      await assertFails(updateDoc(doc(db.superadmin, 'rocodromos/demo-norte/aforoResumen/semanal'), { diasMuestra: 5 }));
    });

    it('lets only a superadmin read the audit log, and nobody write it', async () => {
      await assertSucceeds(getDoc(doc(db.superadmin, 'auditoria/x1')));
      await assertFails(getDoc(doc(db.staffDemo, 'auditoria/x1')));
      await assertFails(setDoc(doc(db.superadmin, 'auditoria/x2'), { accion: 'fake' }));
    });

    it('denies the removed social collections', async () => {
      for (const path of ['chats/a_b', 'posts/p1', 'amistades/a_b', 'partnerTickets/t1']) {
        await assertFails(getDoc(doc(db.climber, path)));
        await assertFails(setDoc(doc(db.climber, path), { x: 1 }));
      }
    });
  });
});
