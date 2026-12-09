// Simulated turnstile gateway (docs/design.md §5.4). Sends the entries and exits of every open
// demo gym for every hour of today up to the last full hour, in one call to POST /api/aforo.
// Resending the earlier hours is harmless (same counts, overwritten) and repairs the hours a late
// or skipped run left out, like a real gateway that resends its buffer after an outage.
//
//   node scripts/simulate-turnstile.mjs            # today so far
//   node scripts/simulate-turnstile.mjs --dry-run  # print the body, send nothing
//
// AFORO_INGEST_URL: full URL of the endpoint. AFORO_INGEST_SECRET: the shared secret.
import { horaAnterior, lecturasDelDia } from '../lib/aforo-simulador.js';

const dryRun = process.argv.includes('--dry-run');
const ahora = new Date();
const lecturas = lecturasDelDia(ahora);

if (lecturas.length === 0) {
  console.log(`${horaAnterior(ahora).toISOString()}: every demo gym has been closed today so far, nothing to send.`);
  process.exit(0);
}

if (dryRun) {
  console.log(JSON.stringify({ lecturas }, null, 2));
  process.exit(0);
}

const url = process.env.AFORO_INGEST_URL;
const secreto = process.env.AFORO_INGEST_SECRET;
if (!url || !secreto) {
  console.error('Error: set AFORO_INGEST_URL and AFORO_INGEST_SECRET.');
  process.exit(1);
}

const respuesta = await fetch(url, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${secreto}` },
  body: JSON.stringify({ lecturas }),
  signal: AbortSignal.timeout(30_000),
});
const texto = await respuesta.text();
console.log(`${lecturas.length} hours sent: ${respuesta.status} ${texto}`);
process.exit(respuesta.ok ? 0 : 1);
