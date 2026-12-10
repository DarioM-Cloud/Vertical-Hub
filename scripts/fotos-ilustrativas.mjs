// Gives every gym a generic cover photo (lib/fotos-ilustrativas.js): downloads it from Wikimedia
// Commons at 1600 px (gym page) and 640 px (cards and credits), stores both in Vercel Blob and
// writes `foto` with its credit to Firestore. Commons serves high-quality JPEGs, so both are
// re-encoded with sharp (mozjpeg) before the upload: about a third of the bytes, no visible loss.
// It uploads and writes only with --apply; without it, it prints what it would do.
//
//   node --env-file=.env.local scripts/fotos-ilustrativas.mjs           # dry run
//   node --env-file=.env.local scripts/fotos-ilustrativas.mjs --apply   # uploads and writes
//
// GOOGLE_APPLICATION_CREDENTIALS: key of vertical-hub-eu. BLOB_READ_WRITE_TOKEN: Vercel Blob store
// (only needed with --apply). The @vercel/blob package is loaded only with --apply.
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { FOTOS_ILUSTRATIVAS, LICENCIA_LIBRE, textoPlano } from '../lib/fotos-ilustrativas.js';
import { fotoRocodromo } from '../lib/schemas/index.js';

const PROYECTO = 'vertical-hub-eu';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';
const AGENTE = 'vertical-hub-photo-loader/1.0 (portfolio project)';
const ANCHO = 1600;
const ANCHO_PEQUENO = 640;
// JPEG quality after re-encoding: the cover is seen large, the cards small.
const CALIDAD = { grande: 80, pequena: 72 };
const apply = process.argv.includes('--apply');

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET with a polite pause and retries on 429 or 5xx, as the Wikimedia API asks. */
async function pedir(url) {
  for (let intento = 0; intento < 5; intento += 1) {
    await esperar(1500);
    const res = await fetch(url, { headers: { 'User-Agent': AGENTE } });
    if (res.ok) return res;
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} for ${url}`);
    const espera = Number(res.headers.get('retry-after')) || 10 * (intento + 1);
    console.log(`  ${res.status}, waiting ${espera}s`);
    await esperar(espera * 1000);
  }
  throw new Error(`gave up on ${url}`);
}

/** imageinfo of one Commons file, with its thumbnail at the given width. */
async function infoCommons(titulo, ancho) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', titles: titulo, prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata', iiurlwidth: String(ancho),
    iiextmetadatafilter: 'LicenseShortName|LicenseUrl|Artist',
  });
  const json = await (await pedir(`${COMMONS}?${params}`)).json();
  const pagina = Object.values(json.query?.pages ?? {})[0];
  const info = pagina?.imageinfo?.[0];
  if (!info) throw new Error(`not found on Commons: ${titulo}`);
  return info;
}

async function datosCommons(titulo) {
  const info = await infoCommons(titulo, ANCHO);
  const pequena = await infoCommons(titulo, ANCHO_PEQUENO);
  const meta = info.extmetadata ?? {};
  const licencia = textoPlano(meta.LicenseShortName?.value);
  if (!LICENCIA_LIBRE.test(licencia)) throw new Error(`not a free licence (${licencia}): ${titulo}`);
  return {
    descarga: info.thumburl ?? info.url,
    descargaPequena: pequena.thumburl ?? pequena.url,
    credito: {
      autor: textoPlano(meta.Artist?.value).slice(0, 160) || 'Wikimedia Commons',
      licencia,
      licenciaUrl: textoPlano(meta.LicenseUrl?.value) || null,
      fuenteUrl: info.descriptionurl,
      ilustrativa: true,
    },
  };
}

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) fail('set GOOGLE_APPLICATION_CREDENTIALS.');
const key = JSON.parse(readFileSync(keyPath, 'utf8'));
if (key.project_id !== PROYECTO) fail(`the key belongs to another project, not "${PROYECTO}".`);
const db = getFirestore(initializeApp({ credential: cert(key), projectId: PROYECTO }));

// Only says whether the token is there; its value is never printed.
const hayToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
console.log(`BLOB_READ_WRITE_TOKEN: ${hayToken ? 'present' : 'missing'}`);
if (apply && !hayToken) fail('set BLOB_READ_WRITE_TOKEN in .env.local to upload.');

const gyms = (await db.collection('rocodromos').select('tipo', 'nombre', 'foto').get()).docs
  .sort((a, b) => (a.get('tipo') === b.get('tipo') ? a.id.localeCompare(b.id) : a.get('tipo') === 'demo' ? -1 : 1));
if (gyms.length > FOTOS_ILUSTRATIVAS.length) fail(`${gyms.length} gyms but only ${FOTOS_ILUSTRATIVAS.length} photos.`);

const plan = [];
for (const [i, gym] of gyms.entries()) {
  const titulo = FOTOS_ILUSTRATIVAS[i];
  const { descarga, descargaPequena, credito } = await datosCommons(titulo);
  const ruta = `rocodromos/${gym.id}.jpg`;
  const rutaPequena = `rocodromos/${gym.id}-${ANCHO_PEQUENO}.jpg`;
  // The real URL comes from Blob after the upload; a stand-in checks the rest of the credit now.
  const check = fotoRocodromo.safeParse({
    ...credito, url: `https://blob.example/${ruta}`, urlPequena: `https://blob.example/${rutaPequena}`,
  });
  if (!check.success) fail(`${gym.id}: ${check.error.issues[0].path.join('.')} ${check.error.issues[0].message}`);
  plan.push({ gym, ruta, rutaPequena, descarga, descargaPequena, credito });
  console.log(`${gym.get('foto') ? 'replace' : 'create '} ${gym.id.padEnd(28)} ${credito.licencia.padEnd(13)} ${titulo.slice(5, 70)}`);
  console.log(`         credit: ${credito.autor.slice(0, 70)}`);
}

if (!apply) {
  console.log(`\nDry run: ${plan.length * 2} uploads and ${plan.length} Firestore writes would be made. Add --apply to do them.`);
  process.exit(0);
}

let put;
let sharp;
try {
  ({ put } = await import('@vercel/blob'));
  sharp = (await import('sharp')).default;
} catch {
  fail('the @vercel/blob and sharp packages are needed: npm install.');
}

/**
 * Downloads one JPEG from Commons, re-encodes it at `calidad` and stores it in Blob under `ruta`;
 * returns its public URL. Metadata (EXIF, GPS) is dropped by the re-encode.
 */
async function subir(gymId, descarga, ruta, calidad) {
  const res = await pedir(descarga);
  const tipo = res.headers.get('content-type') ?? '';
  if (!tipo.startsWith('image/jpeg')) fail(`${gymId}: expected a JPEG, got "${tipo}".`);
  const original = Buffer.from(await res.arrayBuffer());
  const cuerpo = await sharp(original).rotate().jpeg({ quality: calidad, mozjpeg: true, progressive: true }).toBuffer();
  const subida = await put(ruta, cuerpo, {
    access: 'public',
    contentType: 'image/jpeg',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60 * 60 * 24 * 30,
    // Explicit, because @vercel/blob prefers VERCEL_OIDC_TOKEN + BLOB_STORE_ID when they are set
    // (`vercel env pull` writes both), and those can point to another or a deleted store.
    token: process.env.BLOB_READ_WRITE_TOKEN,
  });
  console.log(`uploaded ${ruta} (${Math.round(original.length / 1024)} KB -> ${Math.round(cuerpo.length / 1024)} KB)`);
  return subida.url;
}

const batch = db.batch();
for (const { gym, ruta, rutaPequena, descarga, descargaPequena, credito } of plan) {
  const url = await subir(gym.id, descarga, ruta, CALIDAD.grande);
  const urlPequena = await subir(gym.id, descargaPequena, rutaPequena, CALIDAD.pequena);
  const foto = fotoRocodromo.parse({ ...credito, url, urlPequena });
  batch.update(gym.ref, { foto, actualizadoEn: FieldValue.serverTimestamp() });
}
batch.set(db.collection('auditoria').doc(), {
  actor: 'migracion',
  accion: 'fotosIlustrativas',
  despues: { fotos: plan.length },
  fecha: FieldValue.serverTimestamp(),
});
await batch.commit();
console.log(`\nDone: ${plan.length * 2} uploads, ${plan.length} writes and 1 audit entry.`);
