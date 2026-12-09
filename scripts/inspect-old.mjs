// Read-only report of the old project, used to confirm the migration mapping (docs/design.md §9).
// It prints collection paths, document counts, field names, types and how often each field appears.
// It never prints field values, emails or ids.
//
//   node --env-file=.env.local scripts/inspect-old.mjs
//
// OLD_GOOGLE_APPLICATION_CREDENTIALS: path to the old project's service account JSON (outside the repository).
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const OLD_PROJECT_ID = 'vertical-hub';
const OLD_DATABASE_ID = 'verticahub';

const keyPath = process.env.OLD_GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) {
  console.error('Error: set OLD_GOOGLE_APPLICATION_CREDENTIALS to the old service account JSON path.');
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(keyPath, 'utf8'));
if (serviceAccount.project_id !== OLD_PROJECT_ID) {
  console.error(`Error: the key belongs to another project, not "${OLD_PROJECT_ID}".`);
  process.exit(1);
}

const app = initializeApp({ credential: cert(serviceAccount), projectId: OLD_PROJECT_ID }, 'old');
const db = getFirestore(app, OLD_DATABASE_ID);
const auth = getAuth(app);

function typeOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return value.length > 0 ? `array<${typeOf(value[0])}>` : 'array';
  if (value?.constructor?.name === 'Timestamp') return 'timestamp';
  if (value?.constructor?.name === 'GeoPoint') return 'geopoint';
  if (value?.constructor?.name === 'DocumentReference') return 'reference';
  return typeof value;
}

// Collection paths with ids replaced by {id}, so 40 chats give one "chats/{id}/mensajes" line.
const report = new Map();

async function walk(collectionRef, pattern) {
  const snapshot = await collectionRef.get();
  const entry = report.get(pattern) ?? { docs: 0, fields: new Map() };
  report.set(pattern, entry);

  for (const docSnap of snapshot.docs) {
    entry.docs += 1;
    for (const [field, value] of Object.entries(docSnap.data())) {
      const stat = entry.fields.get(field) ?? { count: 0, types: new Set() };
      stat.count += 1;
      stat.types.add(typeOf(value));
      entry.fields.set(field, stat);
    }
    for (const sub of await docSnap.ref.listCollections()) {
      await walk(sub, `${pattern}/{id}/${sub.id}`);
    }
  }
}

for (const collectionRef of await db.listCollections()) {
  await walk(collectionRef, collectionRef.id);
}

console.log(`Firestore ${OLD_PROJECT_ID}/${OLD_DATABASE_ID}\n`);
for (const [pattern, { docs, fields }] of [...report].sort(([a], [b]) => a.localeCompare(b))) {
  console.log(`${pattern}  (${docs} docs)`);
  for (const [field, { count, types }] of [...fields].sort(([a], [b]) => a.localeCompare(b))) {
    console.log(`  ${field.padEnd(26)} ${[...types].join('|').padEnd(22)} ${count}/${docs}`);
  }
  console.log('');
}

const providers = new Map();
const roles = new Map();
let users = 0;
let pageToken;
do {
  const page = await auth.listUsers(1000, pageToken);
  for (const user of page.users) {
    users += 1;
    for (const { providerId } of user.providerData) providers.set(providerId, (providers.get(providerId) ?? 0) + 1);
    const rol = user.customClaims?.rol ?? '(none)';
    roles.set(rol, (roles.get(rol) ?? 0) + 1);
  }
  pageToken = page.pageToken;
} while (pageToken);

console.log(`Auth: ${users} users`);
console.log(`  providers: ${[...providers].map(([p, n]) => `${p}=${n}`).join(', ')}`);
console.log(`  claim rol: ${[...roles].map(([r, n]) => `${r}=${n}`).join(', ')}`);
