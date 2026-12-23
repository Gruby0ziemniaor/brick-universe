import { defineConfig } from '@playwright/test';
/** Runs against the finished build. Chromium draws in software here, so times are far slower than on a real graphics card. */
export default defineConfig({
  testDir: 'tests/e2e', timeout: 110_000, expect: { timeout: 15_000 }, workers: process.env.CI ? 1 : 2, fullyParallel: false, reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]], outputDir: 'test-results/files',
  use: { baseURL: 'http://localhost:4173/', actionTimeout: 20_000, viewport: { width: 1440, height: 860 }, trace: 'off', launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: { command: 'npx vite preview', url: 'http://localhost:4173/', reuseExistingServer: true },
});
