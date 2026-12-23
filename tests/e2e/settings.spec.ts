import { expect, fresh, home, test } from './lib.ts';
test('theme, quality, keys and layout are kept', async ({ page: p }) => {
  await home(p);
  const theme = () =>
    p.evaluate(() => document.documentElement.dataset.theme ?? document.body.dataset.theme ?? document.documentElement.className);
  const a = await theme();
  await p.getByRole('button', { name: 'Light theme' }).click();
  expect(await theme()).not.toBe(a);
  await p.reload();
  await p.waitForSelector('.home');
  expect(await theme()).not.toBe(a);
  await p.getByRole('button', { name: 'Settings' }).click();
  const d = p.getByRole('dialog');
  await d.getByText('Low', { exact: true }).click();
  await d.getByText('Keys', { exact: true }).click();
  await d.getByRole('button', { name: 'Drive Forward, key W' }).click();
  await p.keyboard.press('KeyV');
  await expect(d.getByRole('button', { name: 'Drive Forward, key V' })).toBeVisible();
  await d.getByText('Gamepad', { exact: true }).click();
  await expect(d).toContainText('No gamepad');
  await d.getByText('About', { exact: true }).click();
  await expect(d).toContainText('14,073 parts');
  await p.keyboard.press('Escape');
  await expect(d).toHaveCount(0);
  await p.reload();
  await p.waitForSelector('.home');
  await p.getByRole('button', { name: 'Settings' }).click();
  await p.getByRole('dialog').getByText('Keys', { exact: true }).click();
  await expect(p.getByRole('dialog').getByRole('button', { name: 'Drive Forward, key V' })).toBeVisible();
  await p.getByRole('dialog').getByRole('button', { name: 'Restore default keys' }).click();
  await expect(p.getByRole('dialog').getByRole('button', { name: 'Drive Forward, key W' })).toBeVisible();
});
for (const [w, h] of [
  [1024, 700],
  [1366, 768],
  [1920, 1080],
  [2560, 1440],
])
  test(`nothing is cut off at ${w} x ${h}`, async ({ page: p }) => {
    await p.setViewportSize({ width: w, height: h });
    await fresh(p);
    const r = await p.evaluate(() => {
      const d = document.documentElement;
      const out = [...document.querySelectorAll('header button, nav button, .tools button, .views button')]
        .filter(e => {
          const b = e.getBoundingClientRect();
          return b.width > 0 && (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1);
        })
        .map(e => e.getAttribute('aria-label') ?? e.textContent);
      return { scroll: d.scrollWidth > innerWidth + 1 || d.scrollHeight > innerHeight + 1, out };
    });
    expect(r).toEqual({ scroll: false, out: [] });
  });
test('keyboard help opens', async ({ page: p }) => {
  await fresh(p);
  await p.getByRole('button', { name: 'More' }).click();
  await p.getByRole('menuitem', { name: 'Keyboard and mouse' }).click();
  await expect(p.getByRole('dialog')).toContainText('Undo, redo');
  await p.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(p.getByRole('dialog')).toHaveCount(0);
});
test('without 3D graphics the program says so and projects stay reachable', async ({ browser }) => {
  const c = await browser.newContext();
  const p = await c.newPage();
  await p.addInitScript(() => {
    const g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, t: string, ...a: unknown[]) {
      return /webgl/.test(t) ? null : (g as any).call(this, t, ...a);
    } as any;
  });
  await p.goto('/');
  await p.waitForSelector('.home', { timeout: 60000 });
  await p.getByRole('button', { name: 'New project' }).click();
  await expect(p.getByText(/3D graphics/i).first()).toBeVisible();
  await p.getByRole('button', { name: 'All projects' }).click();
  await expect(p.getByTestId('project-card')).toHaveCount(1);
  await c.close();
});
