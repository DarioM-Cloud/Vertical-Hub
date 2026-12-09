// One-off fix of the demo content already in Firestore: gives every wall a modality and every
// route a canonical grade (lib/grados.js), and recomputes the grade range of each reset.
// The migration does the same for new runs (scripts/migracion/transform.mjs `normalizarMuro`).
// It writes only with --apply; without it, it prints what would change.
//
//   node --env-file=.env.local scripts/normalizar-grados.mjs           # dry run
//   node --env-file=.env.local scripts/normalizar-grados.mjs --apply   # writes
//
// GOOGLE_APPLICATION_CREDENTIALS: key of vertical-hub-eu.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { rangoGrados } from '../lib/grados.js';
import * as schemas from '../lib/schemas/index.js';
import { normalizarMuro } from './migracion/transform.mjs';

const PROYECTO = 'vertical-hub-eu';
const DEMO = ['demo-norte', 'demo-sur'];
const BATCH = 400;
const apply = process.argv.includes('--apply');

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) fail('set GOOGLE_APPLICATION_CREDENTIALS.');
const key = JSON.parse(readFileSync(keyPath, 'utf8'));
if (key.project_id !== PROYECTO) fail(`the key belongs to another project, not "${PROYECTO}".`);
const db = getFirestore(initializeApp({ credential: cert(key), projectId: PROYECTO }));

const operaciones = [];
const resumen = {};

for (const gymId of DEMO) {
  const gymRef = db.collection('rocodromos').doc(gymId);
  const [gym, sectores, vias, renovaciones] = await Promise.all([
    gymRef.get(),
    gymRef.collection('sectores').get(),
    gymRef.collection('vias').get(),
    gymRef.collection('renovaciones').get(),
  ]);
  if (!gym.exists || gym.get('tipo') !== 'demo') fail(`${gymId} is missing or is not a demo gym.`);

  const viasPorSector = new Map();
  for (const v of vias.docs) {
    viasPorSector.set(v.get('sectorId'), [...(viasPorSector.get(v.get('sectorId')) ?? []), v]);
  }

  const cuenta = { muros: { boulder: 0, deportiva: 0 }, viasCambiadas: 0, viasBorradas: 0, renovaciones: 0, huerfanas: 0 };
  const nuevasPorSector = new Map();

  for (const s of sectores.docs) {
    const suyas = viasPorSector.get(s.id) ?? [];
    viasPorSector.delete(s.id);
    const { modalidad, grados } = normalizarMuro({
      zona: s.get('zona'),
      grados: suyas.map((v) => v.get('grado')),
      modalidadesGym: gym.get('modalidades'),
    });
    cuenta.muros[modalidad] += 1;
    const [gradoPredominante] = normalizarMuro({
      zona: s.get('zona'), grados: [s.get('gradoPredominante')], modalidadesGym: [modalidad],
    }).grados;
    const sector = { ...s.data(), modalidad, gradoPredominante: gradoPredominante ?? null };
    if (!schemas.sector.safeParse(sector).success) fail(`${s.ref.path} would not be valid.`);
    operaciones.push(['update', s.ref, { modalidad, gradoPredominante: sector.gradoPredominante }]);

    const nuevos = [];
    suyas.forEach((v, i) => {
      if (!grados[i]) {
        operaciones.push(['delete', v.ref]);
        cuenta.viasBorradas += 1;
        return;
      }
      const via = { ...v.data(), grado: grados[i], modalidad };
      if (!schemas.via.safeParse(via).success) fail(`${v.ref.path} would not be valid.`);
      if (v.get('grado') !== grados[i] || v.get('modalidad') !== modalidad) cuenta.viasCambiadas += 1;
      operaciones.push(['update', v.ref, { grado: grados[i], modalidad }]);
      nuevos.push(grados[i]);
    });
    nuevasPorSector.set(s.id, { modalidad, grados: nuevos });
  }
  // Routes whose wall no longer exists are not shown anywhere; they are only counted.
  for (const lista of viasPorSector.values()) cuenta.huerfanas += lista.length;

  for (const r of renovaciones.docs) {
    const muro = nuevasPorSector.get(r.get('sectorId'));
    if (!muro) continue;
    const rango = rangoGrados(muro.grados, muro.modalidad) ?? { gradoMin: '?', gradoMax: '?' };
    const cambio = { modalidad: muro.modalidad, ...rango };
    if (!schemas.renovacion.safeParse({ ...r.data(), ...cambio }).success) fail(`${r.ref.path} would not be valid.`);
    operaciones.push(['update', r.ref, cambio]);
    cuenta.renovaciones += 1;
  }
  resumen[gymId] = cuenta;
}

console.log(JSON.stringify(resumen, null, 2));

if (!apply) {
  console.log(`\nDry run: ${operaciones.length} writes would be made. Add --apply to write.`);
  process.exit(0);
}

for (let i = 0; i < operaciones.length; i += BATCH) {
  const batch = db.batch();
  for (const [tipo, ref, data] of operaciones.slice(i, i + BATCH)) {
    if (tipo === 'delete') batch.delete(ref);
    else batch.update(ref, data);
  }
  await batch.commit();
}
await db.collection('auditoria').add({
  actor: 'migracion',
  accion: 'normalizarGrados',
  despues: resumen,
  fecha: FieldValue.serverTimestamp(),
});
console.log(`\nDone: ${operaciones.length} writes and 1 audit entry.`);
