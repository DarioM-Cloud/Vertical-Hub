// Runs the Firestore rules tests. `npm run test:rules` starts the emulator first and calls this.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vitest = require.resolve('vitest/vitest.mjs');

const result = spawnSync(process.execPath, [vitest, 'run', 'tests/rules'], {
  stdio: 'inherit',
  env: { ...process.env, RULES_TESTS: '1' },
});

process.exit(result.status ?? 1);
