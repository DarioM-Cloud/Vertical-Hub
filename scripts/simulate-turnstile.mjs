// Simulated turnstile gateway (docs/design.md §5.4). Sends the last full hour's entries and
// exits of every open demo gym to POST /api/aforo in one call.
//
//   node scripts/simulate-turnstile.mjs            # last full hour
//   node scripts/simulate-turnstile.mjs --dry-run  # print the body, send nothing
//
// AFORO_INGEST_URL: full URL of the endpoint. AFORO_INGEST_SECRET: the shared secret.
import { GIMNASIOS_DEMO, horaAnterior, lecturaSimulada } from '../lib/aforo-simulador.js';

const dryRun = process.argv.includes('--dry-run');
const inicio = horaAnterior();
const lecturas = Object.keys(GIMNASIOS_DEMO)
  .map((id) => lecturaSimulada(id, inicio))
  .filter(Boolean);

if (lecturas.length === 0) {
  console.log(`${inicio.toISOString()}: every demo gym is closed, nothing to send.`);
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
console.log(`${respuesta.status} ${texto}`);
process.exit(respuesta.ok ? 0 : 1);
