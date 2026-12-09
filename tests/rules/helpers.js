import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';

// A "demo-" project id never reaches a real Firebase project: the emulator only.
export const PROJECT_ID = 'demo-vertical-hub';

export function startRulesEnvironment() {
  return initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
}

/** Firestore clients for each kind of caller. Claims match lib/actions/roles.js. */
export function callers(env) {
  return {
    visitor: env.unauthenticatedContext().firestore(),
    climber: env.authenticatedContext('climber').firestore(),
    otherClimber: env.authenticatedContext('other').firestore(),
    staffDemo: env.authenticatedContext('staff1', { rol: 'staff', rocodromoId: 'demo-norte' }).firestore(),
    staffOther: env.authenticatedContext('staff2', { rol: 'staff', rocodromoId: 'demo-sur' }).firestore(),
    superadmin: env.authenticatedContext('admin', { rol: 'superadmin' }).firestore(),
  };
}

export const past = Timestamp.fromDate(new Date('2026-11-01T10:00:00Z'));

/** Writes documents with the rules switched off, as the server or the migration would. */
export async function seed(env, docs) {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    for (const [path, value] of Object.entries(docs)) {
      await setDoc(doc(db, path), value);
    }
  });
}
