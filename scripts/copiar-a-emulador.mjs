// Copies the public content of production Firestore (gyms and their walls, routes, events and
// occupancy) into the local emulator, so development reads the emulator and not the free quota.
// User profiles and the audit log are never copied: they stay in production only.
//
//   1. powershell -File scripts/dev-local.ps1                       # emulator + app, in one terminal
//   2. node --env-file=.env.local scripts/copiar-a-emulador.mjs     # dry run: counts only (cheap)
//      node --env-file=.env.local scripts/copiar-a-emulador.mjs --apply
//   3. npm run emulador:guardar                                     # saves it to .emulador/
//
// It reads production (one read per document copied) and writes only to the emulator.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROYECTO = 'vertical-hub-eu';
const EMULADOR = '127.0.0.1:8080';
// Only these subcollections of a gym are copied; anything else is left out on purpose.
const SUBCOLECCIONES = ['sectores', 'vias', 'avisos', 'renovaciones', 'aforoDias', 'aforoResumen', 'resumen'];
const apply = process.argv.includes('--apply');

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

// With this variable set, the "production" client below would also talk to the emulator.
if (process.env.FIRESTORE_EMULATOR_HOST) fail('unset FIRESTORE_EMULATOR_HOST before running this script.');

// Check the emulator first, so no production read is spent if it is not running.
try {
  const res = await fetch(`http://${EMULADOR}/`);
  if (!res.ok) throw new Error(String(res.status));
} catch {
  fail(`the Firestore emulator is not answering on ${EMULADOR}: start scripts/dev-local.ps1 first.`);
}

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) fail('set GOOGLE_APPLICATION_CREDENTIALS.');
const key = JSON.parse(readFileSync(keyPath, 'utf8'));
if (key.project_id !== PROYECTO) fail(`the key belongs to another project, not "${PROYECTO}".`);

const produccion = getFirestore(initializeApp({ credential: cert(key), projectId: PROYECTO }, 'produccion'));
const emulador = getFirestore(initializeApp({ projectId: PROYECTO }, 'emulador'));
emulador.settings({ host: EMULADOR, ssl: false });

const gyms = produccion.collection('rocodromos');

if (!apply) {
  // Aggregation counts cost one read per 1,000 documents: a cheap preview of the real copy.
  let total = (await gyms.count().get()).data().count;
  const ids = (await gyms.select().get()).docs.map((d) => d.id);
  for (const id of ids) {
    for (const sub of SUBCOLECCIONES) total += (await gyms.doc(id).collection(sub).count().get()).data().count;
  }
  console.log(`Dry run: ${ids.length} gyms, ${total} documents would be read from production and written to the emulator.`);
  console.log('Add --apply to copy.');
  process.exit(0);
}

const escritor = emulador.bulkWriter();
let copiados = 0;
for (const gym of (await gyms.get()).docs) {
  escritor.set(emulador.doc(gym.ref.path), gym.data());
  copiados += 1;
  for (const sub of SUBCOLECCIONES) {
    for (const doc of (await gym.ref.collection(sub).get()).docs) {
      escritor.set(emulador.doc(doc.ref.path), doc.data());
      copiados += 1;
    }
  }
  console.log(`copied ${gym.id}`);
}
await escritor.close();
console.log(`\nDone: ${copiados} documents copied to the emulator. Run "npm run emulador:guardar" to keep them.`);
