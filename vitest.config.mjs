import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: { '@': root },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    // Rules tests need the Firestore emulator, so they run through `npm run test:rules`.
    exclude: process.env.RULES_TESTS ? [] : ['tests/rules/**'],
    // One emulator is shared, so rules test files must not run in parallel.
    fileParallelism: !process.env.RULES_TESTS,
  },
});
