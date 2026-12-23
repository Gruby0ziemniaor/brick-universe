import { build, count, expect, focusView, fresh, go, home, put, saved, simulate, state, test, load } from '../e2e/lib.ts';
import type { Page } from '@playwright/test';

/** what Claude offers a page: saving asks the viewer, downloads by the page itself do nothing */
const claude = (p: Page, answer: 'yes' | 'no' = 'yes') =>
  p.addInitScript(answer => {
    const w = window as any;
    w.files = [];
    w.installed = 0;
    HTMLAnchorElement.prototype.click = function () {
      w.files.push({ name: 'BLOCKED ' + this.download, text: '' });
    };
    const ok = /\.(png|jpe?g|txt|json|csv|pdf|xlsx|zip)$/i;
    w.claude = {
      use: async (n: string) =>
        n === 'downloads'
          ? {
              save: async (o: { filename: string; data: Blob }) => {
                if (!ok.test(o.filename)) throw Object.assign(new Error('extension'), { code: 'rejected_extension' });
                if (answer === 'no') throw Object.assign(new Error('no'), { code: 'declined' });
                w.files.push({ name: o.filename, size: o.data.size, text: o.data.size < 3e6 ? await o.data.text() : '' });
                return { status: 'saved' };
              },
            }
          : n === 'desktop'
            ? {
                install: {
                  state: async () => (w.installed ? 'installed' : 'available'),
                  request: async () => (w.installed++, 'installed'),
                  open: async () => 'opened',
                },
              }
            : null,
    };
  }, answer);
const files = (p: Page) => p.evaluate(() => (window as any).files as { name: string; size: number; text: string }[]);
const menu = async (p: Page, item: string | RegExp) => {
  await p.getByRole('button', { name: 'More' }).click();
  await p.getByRole('menuitem', { name: item }).click();
};

test('describe, build, come back later', async ({ page: p }) => {
  await claude(p);
  await fresh(p);
  await build(p, 'small robot');
  const n = await count(p);
  await saved(p);
  await p.reload();
  await p.getByTestId('project-card').first().click();
  await expect.poll(() => count(p)).toBe(n);
});

test('files go through Claude with endings it accepts, and open again', async ({ page: p }) => {
  await claude(p);
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, 0, 0],
    ['3001', 1, 0, -24, 0],
  ]);
  await saved(p);
  await menu(p, /Export project/);
  await expect.poll(async () => (await files(p)).length).toBe(1);
  await menu(p, /other brick programs/);
  await expect.poll(async () => (await files(p)).length).toBe(2);
  const f = await files(p);
  expect(f.map(x => x.name.replace(/^[^.]*/, ''))).toEqual(['.brick.json', '.ldr.txt']);
  for (const x of f) {
    await home(p);
    const before = await p.getByTestId('project-card').count();
    const [c] = await Promise.all([
      p.waitForEvent('filechooser'),
      p
        .getByRole('button', { name: /Import/ })
        .first()
        .click(),
    ]);
    await c.setFiles({ name: x.name, mimeType: 'text/plain', buffer: Buffer.from(x.text) });
    await expect.poll(() => count(p)).toBe(2);
    await saved(p);
    await home(p);
    await expect(p.getByTestId('project-card')).toHaveCount(before + 1);
  }
});

test('the manual, the parts list and the wanted list can be saved', async ({ page: p }) => {
  await claude(p);
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, 0, 0],
    ['3001', 1, 0, -24, 0],
  ]);
  await go(p, 'Manual');
  await p.getByText('Save', { exact: true }).last().click();
  for (const b of ['Save for Excel', 'Save as CSV', 'Save BrickLink wanted list', 'Save manual as PDF']) {
    const n = (await files(p)).length;
    await p.getByRole('button', { name: b }).click();
    await expect.poll(async () => (await files(p)).length, { timeout: 60_000 }).toBe(n + 1);
  }
  expect((await files(p)).map(f => f.name.split('.').slice(1).join('.'))).toEqual(['xlsx', 'csv', 'xml.txt', 'pdf']);
});

test('saying no to a file is not an error', async ({ page: p }) => {
  await claude(p, 'no');
  await fresh(p);
  await menu(p, /Export project/);
  await p.waitForTimeout(800);
  await expect(p.getByText('Project exported')).toHaveCount(0);
  await expect(p.getByText('could not save')).toHaveCount(0);
});

test('can be installed from the first page', async ({ page: p }) => {
  await claude(p);
  await home(p);
  await p.getByRole('button', { name: 'Install as a program' }).click();
  await expect(p.getByRole('button', { name: 'Open the installed program' })).toBeVisible();
});

test('drives in the world', async ({ page: p }) => {
  await claude(p);
  await fresh(p);
  await load(p, 'red_supercar');
  await go(p, 'World');
  await p.waitForSelector('[data-testid=hud]', { timeout: 60_000 });
  await simulate(p, 1);
  await focusView(p);
  const a = await state(p);
  await p.keyboard.down('KeyW');
  await simulate(p, 2);
  await p.keyboard.up('KeyW');
  const b = await state(p);
  expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2])).toBeGreaterThan(10);
  expect(b.broken).toBe(0);
});

test('works where the browser keeps nothing, and says so', async ({ page: p }) => {
  await claude(p);
  await p.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get: () => ({
        open: () => {
          throw new DOMException('denied', 'SecurityError');
        },
      }),
    });
  });
  await home(p);
  await expect(p.getByText(/cannot keep projects/)).toBeVisible();
  await p.getByRole('button', { name: 'New project' }).click();
  await p.waitForSelector('.tools');
  await put(p, [['3001', 4, 0, 0, 0]]);
  await saved(p);
});

test('the theme stays the one chosen in the program', async ({ page: p }) => {
  await claude(p);
  await home(p);
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await expect.poll(() => p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
});
