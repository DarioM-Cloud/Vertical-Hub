// Migration from the first version (docs/design.md §9). Reads the old project, builds the gyms
// and the demo content, validates every document with lib/schemas and prints counts.
// User accounts are not migrated (owner's decision, 2026-12-08). It writes only with --apply.
//
//   node --env-file=.env.local scripts/migrate.mjs --directorio <gyms-verified.json>           # dry run
//   node --env-file=.env.local scripts/migrate.mjs --directorio <gyms-verified.json> --apply   # writes
//
// GOOGLE_APPLICATION_CREDENTIALS: key of the new project (vertical-hub-eu).
// OLD_GOOGLE_APPLICATION_CREDENTIALS: key of the old project (read only).
// MIGRATE_DEMO_SOURCES (optional): "oldGymA,oldGymB" whose walls and routes feed demo-norte and demo-sur.
//
// Every document has a fixed id, so running it again overwrites instead of duplicating.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import * as schemas from '../lib/schemas/index.js';
import {
  contenidoDemo, DEMO, gimnasioDemo, gimnasioDirectorio, historialAforo, publicable,
} from './migracion/transform.mjs';

const OLD_PROJECT = 'vertical-hub';
const OLD_DATABASE = 'verticahub';
const NEW_PROJECT = 'vertical-hub-eu';
const BATCH = 400;
const DIAS_HISTORIAL = 28;

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const directorioPath = args[args.indexOf('--directorio') + 1];

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

if (!args.includes('--directorio') || !directorioPath) fail('pass --directorio <path to gyms-verified.json>.');

function loadKey(envName, projectId) {
  const path = process.env[envName];
  if (!path) fail(`set ${envName}.`);
  const key = JSON.parse(readFileSync(path, 'utf8'));
  if (key.project_id !== projectId) fail(`${envName} belongs to another project, not "${projectId}".`);
  return key;
}

const oldApp = initializeApp({ credential: cert(loadKey('OLD_GOOGLE_APPLICATION_CREDENTIALS', OLD_PROJECT)), projectId: OLD_PROJECT }, 'old');
const newApp = initializeApp({ credential: cert(loadKey('GOOGLE_APPLICATION_CREDENTIALS', NEW_PROJECT)), projectId: NEW_PROJECT }, 'new');
const oldDb = getFirestore(oldApp, OLD_DATABASE);
const newDb = getFirestore(newApp);

const hoy = new Date();
const report = [];
const log = (line) => report.push(line);

// ---------- Read the old project ----------

async function all(name) {
  const snap = await oldDb.collection(name).get();
  return snap.docs.map((d) => ({ id: d.id, data: d.data() }));
}

const [gymsOld, sectoresOld, viasOld, avisosOld] = await Promise.all([
  all('rocodromos'), all('sectores'), all('vias'), all('avisos'),
]);

// ---------- Directory gyms ----------

const verificados = JSON.parse(readFileSync(directorioPath, 'utf8'));
const directorio = verificados.filter(publicable).map((v) => ({ id: v.id, data: gimnasioDirectorio(v, hoy) }));
log(`Directory gyms: ${directorio.length} of ${verificados.length} verified (left out: ${verificados.filter((v) => !publicable(v)).map((v) => v.id).join(', ')})`);

// ---------- Demo gyms ----------
// They take the walls and routes of the two old gyms with most routes that match a wall.

const sectoresPorGym = Map.groupBy(sectoresOld, (s) => s.data.rocodromoId);
const viasPorGym = Map.groupBy(viasOld, (v) => v.data.rocodromoId);
function rutasCasadas(gymId) {
  const nombres = new Set((sectoresPorGym.get(gymId) ?? []).map((s) => String(s.data.nombre).trim().toLowerCase()));
  return (viasPorGym.get(gymId) ?? []).filter((v) => nombres.has(String(v.data.sector).trim().toLowerCase())).length;
}
const fuentes = process.env.MIGRATE_DEMO_SOURCES?.split(',').map((s) => s.trim())
  ?? gymsOld.map((g) => g.id).sort((a, b) => rutasCasadas(b) - rutasCasadas(a)).slice(0, 2);

const demos = Object.keys(DEMO).map((demoId, i) => {
  const origen = gymsOld.find((g) => g.id === fuentes[i]);
  if (!origen) fail(`demo source gym "${fuentes[i]}" not found.`);
  const gym = gimnasioDemo(demoId, origen.data.modalidades, hoy);
  const contenido = contenidoDemo({
    demoId,
    gym,
    sectoresViejos: sectoresPorGym.get(origen.id) ?? [],
    viasViejas: viasPorGym.get(origen.id) ?? [],
    avisosViejos: avisosOld.filter((a) => a.data.rocodromoId === origen.id),
    hoy,
  });
  const aforo = historialAforo(demoId, hoy, DIAS_HISTORIAL);
  log(`${demoId}: ${contenido.sectores.length} walls, ${contenido.vias.length} routes (${contenido.descartadas} without a matching wall dropped), ${contenido.renovaciones.length} resets, ${contenido.avisos.length} announcements, ${aforo.dias.length} occupancy days`);
  return { demoId, gym, contenido, aforo };
});

// ---------- Validate everything ----------

let invalidos = 0;
function validar(schema, docs, nombre) {
  for (const { data } of docs) {
    const result = schema.safeParse(data);
    if (!result.success) {
      invalidos += 1;
      if (invalidos <= 10) log(`  INVALID ${nombre}: ${result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    }
  }
}
validar(schemas.rocodromo, [...directorio, ...demos.map((d) => ({ data: d.gym }))], 'rocodromo');
for (const d of demos) {
  validar(schemas.sector, d.contenido.sectores, 'sector');
  validar(schemas.via, d.contenido.vias, 'via');
  validar(schemas.renovacion, d.contenido.renovaciones, 'renovacion');
  validar(schemas.aviso, d.contenido.avisos, 'aviso');
  validar(schemas.aforoDia, d.aforo.dias.map((dia) => ({ data: { ...dia, actualizadoEn: hoy } })), 'aforoDia');
  validar(schemas.aforoResumen, [{ data: { ...d.aforo.resumen, calculadoEn: hoy } }], 'aforoResumen');
}
log(`Validation: ${invalidos} invalid documents`);

const gymsNew = (await newDb.collection('rocodromos').count().get()).data().count;
log(`Target ${NEW_PROJECT}: ${gymsNew} gyms before the run`);

console.log(report.join('\n'));
if (invalidos > 0) fail('invalid documents: nothing written.');

// ---------- Build the writes ----------

/** Turns Dates into Timestamps, deeply, so the documents store real Firestore dates. */
function aFirestore(value) {
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (Array.isArray(value)) return value.map(aFirestore);
  if (value && typeof value === 'object' && value.constructor === Object) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, aFirestore(v)]));
  }
  return value;
}

const escrituras = [];
const put = (path, data) => escrituras.push([path, aFirestore(data)]);

for (const g of directorio) put(`rocodromos/${g.id}`, g.data);
for (const d of demos) {
  const base = `rocodromos/${d.demoId}`;
  put(base, d.gym);
  for (const s of d.contenido.sectores) put(`${base}/sectores/${s.id}`, s.data);
  for (const v of d.contenido.vias) put(`${base}/vias/${v.id}`, v.data);
  for (const r of d.contenido.renovaciones) put(`${base}/renovaciones/${r.id}`, r.data);
  for (const a of d.contenido.avisos) put(`${base}/avisos/${a.id}`, a.data);
  for (const dia of d.aforo.dias) put(`${base}/aforoDias/${dia.fecha}`, { ...dia, actualizadoEn: hoy });
  put(`${base}/aforoResumen/semanal`, { ...d.aforo.resumen, calculadoEn: hoy });
}

if (!apply) {
  console.log(`\nDry run: ${escrituras.length} documents would be written. Add --apply to write.`);
  process.exit(0);
}

// ---------- Write ----------

for (let i = 0; i < escrituras.length; i += BATCH) {
  const batch = newDb.batch();
  for (const [path, data] of escrituras.slice(i, i + BATCH)) batch.set(newDb.doc(path), data);
  await batch.commit();
}

await newDb.collection('auditoria').add({
  actor: 'migracion',
  accion: 'migrate',
  ruta: 'scripts/migrate.mjs',
  antes: null,
  despues: { documentos: escrituras.length, directorio: directorio.length, demo: demos.length },
  fecha: FieldValue.serverTimestamp(),
});

console.log(`\nWritten: ${escrituras.length} documents and 1 audit entry.`);
