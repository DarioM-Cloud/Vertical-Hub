// Builds the wall summary (lib/resumen-muros.js) of every demo gym, so the gym page and the staff
// panel read one document instead of every route. Run once; afterwards the panel actions keep it
// up to date. It writes only with --apply; without it, it prints what it would write. Costs one
// read per wall and route (about 280 today) plus one write per gym.
//
//   node --env-file=.env.local scripts/resumen-muros.mjs           # dry run
//   node --env-file=.env.local scripts/resumen-muros.mjs --apply   # writes
//
// GOOGLE_APPLICATION_CREDENTIALS: key of vertical-hub-eu.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { RESUMEN_COLECCION, RESUMEN_DOC, construirResumen } from '../lib/resumen-muros.js';

const PROYECTO = 'vertical-hub-eu';
const LIMITE_BYTES = 900 * 1024; // Firestore caps a document at 1 MiB; keep a margin.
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

const aPares = (snap) => snap.docs.map((d) => ({ id: d.id, data: d.data() }));
const demos = await db.collection('rocodromos').where('tipo', '==', 'demo').get();
const escrituras = [];

for (const gym of demos.docs) {
  const [sectores, vias] = await Promise.all([gym.ref.collection('sectores').get(), gym.ref.collection('vias').get()]);
  const resumen = construirResumen(aPares(sectores), aPares(vias));
  const bytes = Buffer.byteLength(JSON.stringify(resumen));
  if (bytes > LIMITE_BYTES) fail(`${gym.id}: the summary is ${bytes} bytes, too close to the 1 MiB limit.`);
  const total = resumen.muros.reduce((n, m) => n + m.vias.length, 0);
  console.log(`${gym.id}: ${resumen.muros.length} walls, ${total} routes (read ${sectores.size + vias.size} docs), ${Math.round(bytes / 1024)} KB`);
  escrituras.push({ ref: gym.ref.collection(RESUMEN_COLECCION).doc(RESUMEN_DOC), resumen });
}

if (!apply) {
  console.log(`\nDry run: ${escrituras.length} summaries would be written. Add --apply to write.`);
  process.exit(0);
}

const batch = db.batch();
for (const { ref, resumen } of escrituras) batch.set(ref, { ...resumen, actualizadoEn: FieldValue.serverTimestamp() });
batch.set(db.collection('auditoria').doc(), {
  actor: 'migracion',
  accion: 'resumenMuros',
  despues: { rocodromos: escrituras.length },
  fecha: FieldValue.serverTimestamp(),
});
await batch.commit();
console.log(`\nDone: ${escrituras.length} summaries and 1 audit entry.`);
