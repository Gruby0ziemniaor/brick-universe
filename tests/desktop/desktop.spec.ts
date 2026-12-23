import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';

let dir = '';
let app: ElectronApplication;
let page: Page;
const errors: string[] = [];

async function start(extra: string[] = []) {
  const packaged = process.env.APP;
  app = await _electron.launch({
    executablePath: packaged,
    args: [...(packaged ? [] : ['.']), '--no-sandbox', `--log-net-log=${join(dir, 'net.json')}`, ...extra],
    env: { ...(process.env as Record<string, string>), BRICK_UNIVERSE_DATA: join(dir, 'data'), BRICK_UNIVERSE_SAVE_TO: dir },
  });
  page = await app.firstWindow();
  page.on('pageerror', e => errors.push(String(e)));
  await page.waitForSelector('.home, .tools', { timeout: 60_000 });
}
async function close() {
  const gone = app.waitForEvent('close');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await gone;
}
const parts = () => page.evaluate(() => (window as any).__app.model.bricks.size as number);

test.beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'brick-'));
  errors.length = 0;
});
test.afterEach(async () => {
  await app.close().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
  expect(errors).toEqual([]);
});

test('starts sealed off from the system and without using the network', async () => {
  await start();
  expect(await page.evaluate(() => [location.href, typeof (window as any).require, typeof (window as any).process])).toEqual([
    'app://brick/index.html',
    'undefined',
    'undefined',
  ]);
  await page.waitForTimeout(3000);
  await close();
  const log = readFileSync(join(dir, 'net.json'), 'utf8');
  expect([...new Set([...log.matchAll(/"url":"(https?:[^"]*)"/g)].map(m => m[1]))]).toEqual([]);
});

test('keys: unknown names are refused, services without a key say so', async () => {
  await start();
  const r = await page.evaluate(async () => {
    const d = (window as any).desktop;
    return {
      odd: await d.secret.set('evil', 'x').catch((e: Error) => e.message),
      prices: await d.prices([{ key: 'a', part: '3001', color: 4 }], 'EUR'),
    };
  });
  expect(r.odd).toContain('Unknown key');
  expect(r.prices).toMatchObject({ ok: false });
});

test('a change made right before closing is there next time', async () => {
  await start();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.waitForSelector('.tools');
  const model = JSON.parse(readFileSync('tests/models/house.json', 'utf8'));
  await page.evaluate(async r => {
    const a = (window as any).__app;
    await a.lib.ensure(r.items.map((i: { part: string }) => i.part));
    a.model.replaceAll(r.items, r.groups ?? [], r.controls ?? [], 'Test');
  }, model);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const m = (window as any).__app.model;
    m.remove([m.bricks.keys().next().value]);
  });
  const left = await parts();
  const t = Date.now();
  await close();
  expect(Date.now() - t).toBeLessThan(10_000);
  await start();
  await page.getByTestId('project-card').first().click();
  await page.waitForSelector('.tools');
  await expect.poll(parts, { timeout: 30_000 }).toBe(left); // a busy computer needs a few seconds to show a large model
});

test('a project saved to disk opens when its file is started', async () => {
  await start();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.waitForSelector('.tools');
  await page.evaluate(async () => {
    const a = (window as any).__app;
    await a.lib.ensure(['3001']);
    a.model.replaceAll([{ part: '3001', color: 4, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }], [], [], 'Test');
  });
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByText('Export project').click();
  const saved = () => readdirSync(dir).filter(f => f.endsWith('.brick'));
  await expect.poll(saved).toHaveLength(1);
  await close();
  await start([join(dir, saved()[0])]);
  await page.waitForSelector('.tools', { timeout: 60_000 });
  await expect.poll(parts).toBe(1);
});

test('a damaged file given at the start is refused and the program still works', async () => {
  const bad = join(dir, 'bad.brick');
  writeFileSync(bad, 'this is not a project');
  await start([bad]);
  await page.waitForTimeout(1000);
  await expect(page.getByRole('button', { name: 'New project' })).toBeVisible();
});
