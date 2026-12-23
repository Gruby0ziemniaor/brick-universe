/**
 * The tester's own browser tests. They run against the finished build in dist/.
 * Run from the project folder: npx playwright test -c AI_TESTER/config/playwright.config.ts --trace off
 * Every test gets a fresh, empty browser profile, so no project of the user can be touched.
 */
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
const root = fileURLToPath(new URL('../../', import.meta.url));
const at = (p: string) => root + 'AI_TESTER/' + p;
/** GPU=1 uses the real graphics card; without it Chromium draws in software, which works on every machine but is slow */
const software = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
export default defineConfig({
  testDir: at('tests/ui'),
  timeout: 110_000,
  expect: { timeout: 15_000 },
  workers: Number(process.env.WORKERS ?? 2),
  fullyParallel: true,
  retries: 0, // a test that passes only the second time is reported as a failure, not hidden
  reporter: [['list'], ['json', { outputFile: process.env.QA_JSON ?? at('results/raw/ui.json') }]],
  outputDir: at('results/files'),
  snapshotPathTemplate: at('baseline/screens') + '/{arg}{ext}',
  use: {
    baseURL: 'http://localhost:4173/',
    actionTimeout: 20_000,
    viewport: { width: 1440, height: 860 },
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: { args: process.env.GPU ? ['--enable-gpu', '--ignore-gpu-blocklist'] : software },
  },
  webServer: { command: 'node AI_TESTER/scripts/serve.mjs dist 4173', cwd: root, url: 'http://localhost:4173/', reuseExistingServer: true },
});
