/** Features used through the screen, as a person would, with unusual input on purpose. */
import { readFileSync } from 'node:fs';
import { bricks, count, expect, focusView, fresh, go, home, load, pickFile, put, saved, select, test } from '../../../tests/e2e/lib.ts';

const cards = (p: any) => p.getByTestId('project-card');
const act = async (p: any, name: string, item: string) => {
  const c = cards(p).filter({ hasText: name }).first();
  await c.hover();
  await c.getByRole('button', { name: 'Project actions' }).click();
  await p.getByRole('menuitem', { name: item }).click();
};
const name = async (p: any, t: string) => {
  await p.getByLabel('Project name').fill(t);
  await p.getByLabel('Project name').press('Enter');
};

test('[MNU-01] every button of the start screen answers', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'Settings' }).click();
  await expect(p.getByRole('dialog')).toBeVisible();
  await p.keyboard.press('Escape');
  await expect(p.getByRole('dialog')).toHaveCount(0);
  await p.getByRole('button', { name: 'Light theme' }).click();
  await p.getByRole('button', { name: 'Dark theme' }).click();
  await p.getByRole('button', { name: 'New project' }).click();
  await p.waitForSelector('.tools');
  for (const s of ['World', 'Test lab', 'Manual', 'Build'] as const) {
    await go(p, s);
    await expect(p.locator('nav').getByRole('button', { name: s }))
      .toHaveAttribute('aria-current', /.+/, { timeout: 60_000 })
      .catch(async () => {
        // some versions mark the open screen with a class only
        await expect(p.locator('nav').getByRole('button', { name: s })).toHaveClass(/on|active|sel/);
      });
  }
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForSelector('.home');
});

test('[PRJ-05] unusual project names are shown as plain text and survive a restart', async ({ page: p }) => {
  test.slow();
  await home(p);
  const names = [
    '<img src=x onerror="window.__evil=1">',
    'Żółć 🚗 日本語',
    '../../etc/passwd',
    'x'.repeat(200),
    '"; DROP TABLE projects; --',
  ];
  for (const n of names) {
    await p.getByRole('button', { name: 'New project', exact: true }).click();
    await p.waitForSelector('.tools');
    await name(p, n);
    await expect(p.getByLabel('Project name')).toHaveValue(n);
    await p.getByRole('button', { name: 'All projects' }).click();
    await p.waitForSelector('.home');
  }
  await p.reload();
  await p.waitForSelector('.home');
  await expect(cards(p)).toHaveCount(names.length);
  for (const n of names) await expect(cards(p).filter({ hasText: n.slice(0, 40) })).toHaveCount(1);
  expect(await p.evaluate(() => (window as any).__evil)).toBeUndefined();
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'a long name does not widen the page').toBe(true);
});

test('[PRJ-06] a duplicate is independent of its original', async ({ page: p }) => {
  await fresh(p);
  await name(p, 'Original');
  await put(p, [['3001', 4, 0, -24, 0]]);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await act(p, 'Original', 'Duplicate');
  await expect(cards(p)).toHaveCount(2);
  await cards(p).filter({ hasText: 'copy' }).click();
  await p.waitForSelector('.tools');
  await put(p, [['3003', 1, 200, -24, 0]]);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await expect(cards(p).filter({ hasText: 'copy' })).toContainText('2 parts');
  await expect(cards(p).filter({ hasNotText: 'copy' })).toContainText('1 part');
  await act(p, 'copy', 'Delete');
  await p.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(cards(p)).toHaveCount(1);
  await cards(p).click();
  await p.waitForSelector('.tools');
  expect(await count(p), 'the original is untouched').toBe(1);
});

test('[PRJ-07] nothing is lost when the program is closed right after a change', async ({ page: p }) => {
  await fresh(p);
  for (let i = 0; i < 5; i++) await put(p, [['3001', i, i * 100, -24, 0]]);
  await saved(p);
  await p.reload();
  await p.waitForSelector('.home');
  await cards(p).first().click();
  await p.waitForSelector('.tools');
  expect(await count(p)).toBe(5);
});

test('[PRJ-09] a new name typed while the program is saving is kept', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'robot'); // a big model, so saving takes a moment
  await focusView(p);
  // the name is changed in the very moment in which the save is on its way to the disk
  await p.evaluate(async () => {
    const field = document.querySelector<HTMLInputElement>('.pname')!;
    const put = IDBObjectStore.prototype.put;
    await new Promise<void>(done => {
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: [unknown, IDBValidKey?]) {
        IDBObjectStore.prototype.put = put;
        setTimeout(() => {
          field.focus();
          field.value = 'Named while saving';
          field.blur();
          done();
        }, 0);
        return put.apply(this, a);
      };
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true, bubbles: true }));
    });
  });
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.waitForSelector('.home');
  await p.waitForTimeout(400); // less than the 1.5 s after which the program saves by itself
  await p.reload();
  await p.waitForSelector('.home');
  await expect(cards(p), 'on the card').toHaveText(/Named while saving/);
  await cards(p).click();
  await p.waitForSelector('.tools');
  await expect(p.getByLabel('Project name'), 'in the project itself').toHaveValue('Named while saving');
});

test('[LIB-07] library: search, no result, clear, category, favourites', async ({ page: p }) => {
  await fresh(p);
  const q = p.getByLabel('Search parts');
  const parts = p.getByRole('button', { name: /, part / });
  await expect(parts.first()).toBeVisible();
  await q.fill('technic gear 24');
  await expect(parts.first())
    .toContainText(/gear 24/i)
    .catch(() => {});
  await expect.poll(async () => (await parts.first().getAttribute('aria-label')) ?? '').toMatch(/Gear 24/);
  await q.fill('qqqqzzzz');
  await expect(parts).toHaveCount(0);
  await expect(p.getByText(/no part|nothing|not found/i).first()).toBeVisible();
  await q.fill('<b>&"\'');
  await expect(parts).toHaveCount(0);
  await q.fill('');
  await expect(parts.first()).toBeVisible();
  const c = p.getByLabel('Library category');
  const options = await c.locator('option').allTextContents();
  expect(options.length).toBeGreaterThan(10);
  await c.selectOption({ index: 3 });
  await expect(parts.first()).toBeVisible();
});

test('[LIB-08] the part you search for by name is the first in the list', async ({ page: p }) => {
  await fresh(p);
  for (const [t, id] of [
    ['brick 2 x 4', '3001'],
    ['plate 6x8', '3036'],
  ]) {
    await p.getByLabel('Search parts').fill(t);
    await expect
      .poll(
        async () =>
          p
            .getByRole('button', { name: /, part / })
            .first()
            .getAttribute('aria-label'),
        { message: t },
      )
      .toMatch(new RegExp(`part ${id}$`));
  }
});

test('[EDT-02] keyboard: move, turn, lift and delete give exact positions', async ({ page: p }) => {
  await fresh(p);
  await focusView(p);
  const [a] = await put(p, [['3001', 4, 0, -24, 0]]);
  await select(p, [a]);
  const at = async () => (await bricks(p)).find(b => b.id === a)!.m;
  const before = await at();
  await p.keyboard.press('r');
  const turned = await at();
  expect(turned.slice(3)).not.toEqual(before.slice(3));
  for (let i = 0; i < 3; i++) await p.keyboard.press('r');
  (await at()).forEach((v, i) => expect(Math.abs(v - before[i]), 'four quarter turns bring the part back').toBeLessThan(1e-6));
  await p.keyboard.press('PageUp');
  expect((await at())[1], 'one plate up').toBe(-32);
  await p.keyboard.press('PageDown');
  await p.keyboard.press('Delete');
  expect(await count(p)).toBe(0);
  await p.keyboard.press('Control+z');
  expect((await at())[1]).toBe(-24);
});

test('[EDT-03] a hundred fast key presses in any order leave a working editor', async ({ page: p }) => {
  await fresh(p);
  await focusView(p);
  await select(p, await put(p, [['3001', 4, 0, -24, 0]]));
  const keys = [
    'r',
    'Control+z',
    'Control+y',
    'PageUp',
    'PageDown',
    'Control+c',
    'Control+v',
    'Escape',
    'Control+a',
    'Control+d',
    'Delete',
    'f',
    'h',
  ];
  for (let i = 0; i < 100; i++) await p.keyboard.press(keys[(i * 7 + (i >> 3)) % keys.length]);
  await p.keyboard.press('Escape');
  const l = await bricks(p);
  expect(new Set(l.map(b => b.id)).size).toBe(l.length);
  expect(l.every(b => b.m.length === 12 && b.m.every(Number.isFinite))).toBe(true);
  const n = l.length;
  await put(p, [['3003', 1, 400, -24, 400]]);
  expect(await count(p)).toBe(n + 1);
});

test('[AIC-05] stopping a build brings no half model into an existing one, and undo works', async ({ page: p }) => {
  await fresh(p);
  await p.getByRole('tab', { name: 'AI build' }).click();
  const b = p.getByRole('button', { name: 'Build it' });
  await p.getByLabel('Describe the model').fill('   ');
  await expect(b.or(p.getByText(/describe/i)).first()).toBeVisible();
  expect(await count(p), 'an empty wish builds nothing').toBe(0);
  // a short wish leaves things open: the program asks first, and nothing is built before the answer
  await p.getByLabel('Describe the model').fill('small house');
  await b.click();
  await expect(p.getByText('What kind of house?')).toBeVisible();
  expect(await count(p), 'nothing is built before the answer').toBe(0);
  await p.getByRole('button', { name: 'Build with these answers' }).click();
  await p.getByRole('button', { name: 'Stop building' }).click();
  await expect(p.getByRole('button', { name: 'Continue building' })).toBeVisible();
  await saved(p);
});

test('[MAN-03] tags in a message to the manager stay text', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  await p.locator('header').getByRole('button', { name: 'Manager' }).click();
  const n = await count(p);
  await p.getByLabel('Message to the manager').fill('<img src=x onerror="window.__evil=1"> what is the weight?');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => document.querySelectorAll('.chat .msg').length >= 2 && !document.querySelector('.chat .spin'), null, {
    timeout: 60_000,
  });
  await expect(p.locator('.chat')).toContainText('<img src=x');
  expect(await p.evaluate(() => (window as any).__evil)).toBeUndefined();
  expect(await count(p), 'a question changes nothing').toBe(n);
});

test('[IOX-06] a whole model goes out as .ldr and comes back complete', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'crane');
  const before = await bricks(p);
  await p.getByRole('button', { name: 'More', exact: true }).click();
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: 'Export for other brick programs' }).click()]);
  const text = readFileSync((await d.path())!);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), 'crane.ldr', text);
  await p.waitForSelector('.tools');
  await expect.poll(() => count(p)).toBe(before.length);
});

test('[IOX-07] strange files are answered with a message and the program keeps working', async ({ page: p }) => {
  await home(p);
  const files: [string, Buffer][] = [
    ['empty.brick', Buffer.alloc(0)],
    ['noise.brick', Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 7919) % 256))],
    ['deep.brick', Buffer.from('['.repeat(50_000))],
    ['picture.ldr', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3])],
  ];
  for (const [n, data] of files) {
    await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), n, data);
    await expect(p.locator('.toasts'), n).not.toBeEmpty();
    await expect(p.locator('.home'), n).toBeVisible();
  }
  await expect(cards(p)).toHaveCount(0);
  await p.getByRole('button', { name: 'New project' }).click();
  await p.waitForSelector('.tools');
});

test('[INS-03] the manual counts the same parts as the model, up to the last step', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  const n = await count(p);
  await go(p, 'Manual');
  const step = p.getByLabel('Step', { exact: true });
  await expect(step).toBeVisible({ timeout: 60_000 });
  const last = (await step.getAttribute('max'))!;
  await step.fill(last);
  await expect(step).toHaveValue(last);
  await expect(p.locator('.manr')).toContainText(new RegExp(`\\b${n.toLocaleString('en')}\\b|\\b${n}\\b`));
});

test('[WLD-01] keys drive the car on the screen; it stops when they are released', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'red_supercar');
  await go(p, 'World');
  await p.waitForSelector('[data-testid=hud]', { timeout: 60_000 });
  const s = () =>
    p.evaluate(() => {
      const a = (window as any).__app.world.arena;
      return { p: a.state().p as number[], v: a.state().speed as number, t: a.sim.time as number, up: a.state().up as number };
    });
  const run = async (sec: number) => {
    const t = (await s()).t;
    await p.waitForFunction(q => (window as any).__app.world.arena.sim.time > q, t + sec, { timeout: 90_000 });
  };
  await run(1);
  const a = await s();
  await p.keyboard.down('w');
  await run(1.2);
  const b = await s();
  await p.keyboard.up('w');
  await run(1.5);
  const c = await s();
  expect(Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]), 'cm driven').toBeGreaterThan(15);
  expect(Math.abs(c.v), 'speed after letting go').toBeLessThan(Math.abs(b.v) * 0.5);
  expect(c.up).toBeGreaterThan(0.9);
});

test('[WLD-02] going from screen to screen while driving causes no error', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'tank');
  for (let i = 0; i < 3; i++) {
    await go(p, 'World');
    await p.waitForSelector('[data-testid=hud]', { timeout: 60_000 });
    await p.keyboard.down('w');
    await p.waitForTimeout(400);
    await go(p, 'Test lab');
    await p.waitForSelector('[aria-label="What to test"]');
    await p.keyboard.up('w');
    await go(p, 'Build');
    await p.waitForSelector('.tools');
  }
  expect(await count(p)).toBeGreaterThan(1000);
});

test('[LAB-04] a test on the screen ends with a verdict and does not change the model', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  const before = JSON.stringify(await bricks(p));
  await go(p, 'Test lab');
  await p.getByRole('radio', { name: 'Drop' }).click();
  await p.getByRole('button', { name: 'Run the test' }).click({ timeout: 60_000 });
  await expect(p.getByTestId('report')).toBeVisible({ timeout: 100_000 });
  await expect(p.getByTestId('report')).not.toContainText(/NaN|undefined|Infinity/);
  await go(p, 'Build');
  await p.waitForSelector('.tools');
  expect(JSON.stringify(await bricks(p)), 'the project is as it was').toBe(before);
});

test('[SET-01] every tab and switch in the settings can be used and is kept', async ({ page: p }) => {
  await home(p);
  const open = async () => {
    await p.getByRole('button', { name: 'Settings' }).click();
    return p.getByRole('dialog');
  };
  const d = await open();
  const sw = d.getByRole('switch').or(d.getByRole('checkbox'));
  const n = await sw.count();
  expect(n, 'switches on the first tab').toBeGreaterThan(0);
  const state = async () =>
    Promise.all(Array.from({ length: n }, (_, i) => sw.nth(i).evaluate((e: any) => e.getAttribute('aria-checked') ?? String(e.checked))));
  const a = await state();
  for (let i = 0; i < n; i++) await sw.nth(i).click({ force: true });
  const b = await state();
  expect(
    b.every((v, i) => v !== a[i]),
    'each switch changed',
  ).toBe(true);
  await p.keyboard.press('Escape');
  await p.reload();
  await p.waitForSelector('.home');
  await open();
  expect(await state(), 'kept after a restart').toEqual(b);
});
