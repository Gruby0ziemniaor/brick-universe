/** Independent core tests of the AI tester. Run from the project folder: npx vitest run -c AI_TESTER/config/vitest.config.ts */
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
export default defineConfig({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  test: { include: ['AI_TESTER/tests/core/**/*.test.ts'], testTimeout: 90_000, hookTimeout: 60_000, pool: 'threads' },
});
