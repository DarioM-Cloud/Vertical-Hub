// Makes the first superadmin (docs/design.md §5.2). Run once, locally:
//
//   node --env-file=.env.local scripts/bootstrap-superadmin.mjs someone@example.com
//
// The account must already exist (sign up in the app first). The service account comes from
// GOOGLE_APPLICATION_CREDENTIALS (path to the JSON, outside the repository) or
// FIREBASE_SERVICE_ACCOUNT_BASE64. It refuses to run if a superadmin already exists, unless --force.
import { applicationDefault, cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';

function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const email = args.find((arg) => !arg.startsWith('--'));
if (!email) fail('pass the email of an existing account.');

const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
if (!projectId) fail('NEXT_PUBLIC_FIREBASE_PROJECT_ID is missing (run with --env-file=.env.local).');

const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
if (!encoded && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  fail('set GOOGLE_APPLICATION_CREDENTIALS to the path of the service account JSON.');
}
const credential = encoded
  ? cert(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')))
  : applicationDefault();

initializeApp({ credential, projectId });
const auth = getAuth();

async function existingSuperadmins() {
  const found = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const user of page.users) {
      if (user.customClaims?.rol === 'superadmin') found.push(user.uid);
    }
    pageToken = page.pageToken;
  } while (pageToken);
  return found;
}

try {
  const current = await existingSuperadmins();
  if (current.length > 0 && !force) {
    fail(`${current.length} superadmin(s) already exist. Use the roles page, or --force.`);
  }

  const user = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(user.uid, { rol: 'superadmin' });
  await auth.revokeRefreshTokens(user.uid);

  const db = getFirestore();
  const batch = db.batch();
  batch.set(db.collection('usuarios').doc(user.uid), { rol: 'superadmin', adminRocoId: null }, { merge: true });
  batch.set(db.collection('auditoria').doc(), {
    accion: 'bootstrapSuperadmin',
    actorUid: 'script',
    objetivoUid: user.uid,
    antes: user.customClaims ?? null,
    despues: { rol: 'superadmin' },
    fecha: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  console.log(`Done: ${user.uid} is superadmin. Sign in again in the app to get the new role.`);
} catch (error) {
  fail(error.code === 'auth/user-not-found' ? 'no account with that email.' : error.message);
}
