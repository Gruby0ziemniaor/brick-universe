/** Tests of the desktop program itself. Needs a display (on Linux: xvfb-run). APP=path tests a packaged program. */
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/desktop',
  timeout: 120_000,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/desktop.json' }]],
  outputDir: 'test-results/desktop-files',
});
