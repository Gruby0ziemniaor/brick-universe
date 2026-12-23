/** Tests of the web edition, with a stand-in for what Claude gives a page. Run scripts/build-web.mjs first. */
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/web',
  timeout: 110_000,
  expect: { timeout: 20_000 },
  workers: 3,
  fullyParallel: true,
  reporter: [['list'], ['json', { outputFile: 'test-results/web.json' }]],
  outputDir: 'test-results/web-files',
  use: {
    baseURL: 'http://localhost:4180/',
    actionTimeout: 20_000,
    viewport: { width: 1280, height: 760 },
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'npx vite preview --outDir dist-web --port 4180 --strictPort',
    url: 'http://localhost:4180/',
    reuseExistingServer: true,
  },
});
