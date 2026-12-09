// Writes the example events of the demo gyms (lib/eventos-ejemplo.js), with dates relative to
// today. Run it again to move them forward. Only touches events with the ids it owns.
// It writes only with --apply; without it, it prints what would be written.
//
//   node --env-file=.env.local scripts/eventos-ejemplo.mjs           # dry run
//   node --env-file=.env.local scripts/eventos-ejemplo.mjs --apply   # writes
//
// GOOGLE_APPLICATION_CREDENTIALS: key of vertical-hub-eu.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { enZona } from '../lib/aforo.js';
import { GIMNASIOS_CON_EVENTOS, eventosDeEjemplo } from '../lib/eventos-ejemplo.js';
import { aviso } from '../lib/schemas/index.js';

const PROYECTO = 'vertical-hub-eu';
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

const ahora = new Date();
const hoy = enZona(ahora).dia;
const escrituras = [];

for (const gymId of GIMNASIOS_CON_EVENTOS) {
  const gymRef = db.collection('rocodromos').doc(gymId);
  const gym = await gymRef.get();
  if (!gym.exists || gym.get('tipo') !== 'demo') fail(`${gymId} is missing or is not a demo gym.`);

  for (const { id, data } of eventosDeEjemplo(gymId, hoy, ahora)) {
    const check = aviso.safeParse(data);
    if (!check.success) fail(`${id} does not match the schema: ${check.error.issues[0].message}`);
    const ref = gymRef.collection('avisos').doc(id);
    const existe = (await ref.get()).exists;
    escrituras.push({ ref, data, existe });
    console.log(`${existe ? 'replace' : 'create '} ${gymId}/${id}  ${data.fechaEvento.toISOString().slice(0, 10)} ${data.horaInicio}  ${data.titulo}`);
  }
}

if (!apply) {
  console.log(`\nDry run: ${escrituras.length} writes would be made. Add --apply to write.`);
  process.exit(0);
}

const batch = db.batch();
for (const { ref, data } of escrituras) {
  const conFechas = { ...data };
  for (const campo of ['fechaEvento', 'publicarDesde', 'caducaEn']) {
    if (conFechas[campo]) conFechas[campo] = Timestamp.fromDate(conFechas[campo]);
  }
  batch.set(ref, conFechas);
}
batch.set(db.collection('auditoria').doc(), {
  actor: 'migracion',
  accion: 'eventosEjemplo',
  despues: { eventos: escrituras.length, desde: hoy },
  fecha: FieldValue.serverTimestamp(),
});
await batch.commit();
console.log(`\nDone: ${escrituras.length} writes and 1 audit entry.`);
