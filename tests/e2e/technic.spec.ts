/** LEGO Technic only, official sets as projects, changed versions and the engineering report: what a person sees and presses. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { bricks, count, expect, fresh, home, load, pickFile, put, saved, test } from './lib.ts';

const odd = (p: Page) =>
  p.evaluate(() => {
    const a = (window as any).__app;
    return [...a.model.bricks.values()].map((b: any) => a.lib.byId.get(a.lib.resolve(b.part)).name).filter((n: string) => /^(Brick|Plate|Tile|Slope)/.test(n)); // prettier-ignore
  }) as Promise<string[]>;
const report = async (p: Page) => {
  await p.getByRole('tab', { name: 'Check' }).click();
  const e = p.getByTestId('engineering');
  await e.getByRole('button', { name: 'Make the engineering report' }).click();
  await expect(e.locator('[data-verdict]')).toBeVisible({ timeout: 90_000 });
  return e;
};

test('LEGO TECHNIC ONLY on the first page: the request in Polish becomes a machine without a single brick', async ({ page: p }) => {
  test.setTimeout(150_000);
  await home(p);
  await p.getByTestId('technic-only').click();
  await p
    .getByLabel('Describe a model')
    .fill(
      'Zbuduj mi ogromną koparkę LEGO Technic z napędem gąsienicowym, działającym ramieniem hydraulicznym, obrotową kabiną i realistycznym podwoziem.',
    );
  await p.getByRole('button', { name: 'Build it' }).click();
  await expect.poll(() => p.evaluate(() => (window as any).__app.app.state.project?.job?.state), { timeout: 120_000 }).toBe('done');
  expect(await count(p)).toBeGreaterThan(200);
  expect(await odd(p)).toEqual([]);
  await expect(p.getByTestId('technic-badge')).toHaveText('LEGO TECHNIC ONLY');
  // what turns it: two tracks, the upper part and three actuators, each with a control of its own
  await p.getByRole('tab', { name: 'Controls' }).click();
  await expect(p.getByTestId('motor-row')).toHaveCount(6);
  const e = await report(p);
  await expect(e.locator('[data-check=technic]')).toHaveAttribute('data-level', 'ok');
  await expect(e.locator('[data-level=bad]')).toHaveCount(0);
});

test('in a Technic model the library shows Technic only, and bricks are refused', async ({ page: p }) => {
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, 0, 0],
    ['32524', 0, 0, -100, 0],
  ]);
  const mode = p.getByTestId('technic-only');
  await mode.click();
  // it asks before anything is taken out
  await expect(p.getByRole('dialog')).toContainText('1 part in this model is not LEGO Technic');
  await p.getByRole('button', { name: 'Take them out' }).click();
  await expect(mode).toHaveAttribute('aria-checked', 'true');
  expect((await bricks(p)).map(b => b.part)).toEqual(['32524']);
  await p.getByLabel('Search parts').fill('brick 2 x 4');
  await expect(p.getByTestId('part-grid').getByText('3001', { exact: true })).toHaveCount(0);
  await p.getByLabel('Search parts').fill('32524');
  await expect(p.getByTestId('part-grid').getByText('32524', { exact: true })).toBeVisible();
  expect(await put(p, [['3001', 4, 0, 0, 0]])).toEqual([]);
  await expect(p.locator('.toasts')).toContainText('Left out, because this model is LEGO Technic only');
  // the mode is part of the project
  await saved(p);
  await p.reload();
  await p.getByTestId('project-card').first().click();
  await expect(p.getByTestId('technic-badge')).toBeVisible();
  // and taking out was one step
  await mode.click();
  await expect(mode).toHaveAttribute('aria-checked', 'false');
  expect((await put(p, [['3001', 4, 0, 0, 0]])).length).toBe(1);
});

test('official Technic sets are found by kind and year, and one is built from its parts list', async ({ page: p }) => {
  await home(p);
  await p.getByRole('button', { name: 'Official sets' }).click();
  await p.getByLabel('Product line').selectOption('Technic');
  await p.getByLabel('Kind of set').selectOption('excavator');
  await p.getByLabel('From the year').fill('2019');
  await p.getByLabel('To the year').fill('2019');
  const set = p.getByTestId('set');
  await expect(set).toContainText('42100');
  for (const num of ['42115', '42173', '42082', '8880']) {
    await p.getByLabel('Product line').selectOption('');
    await p.getByLabel('Kind of set').selectOption('');
    await p.getByLabel('From the year').fill('');
    await p.getByLabel('To the year').fill('');
    await p.getByLabel('Search', { exact: true }).fill(num);
    await expect(set).toContainText(num);
  }
  // what comes with the program is the work of builders, and it says so
  await expect(set).toContainText('They are not files of the LEGO Group');
  await set.getByRole('button', { name: 'Build it from its parts' }).click();
  const kit = p.getByTestId('kit');
  await expect(kit).toContainText('The list says which parts there are, not where they go');
  await expect(p.getByTestId('kit-count')).toHaveText(/^In the model: 0 of 1,3\d\d parts of the set$/);
  // a part of the set taken from its list counts
  await p.evaluate(async () => {
    const a = (window as any).__app;
    await a.lib.ensure(['2780']);
    a.model.add([{ part: '2780', color: 0, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }]);
  });
  await expect(p.getByTestId('kit-count')).toHaveText(/^In the model: 1 of /);
});

test('a digital model from BrickLink Studio opens and is counted against the list of its set', async ({ page: p }) => {
  test.setTimeout(90_000);
  await home(p);
  const m = JSON.parse(readFileSync('tests/models/offroad.json', 'utf8')).items as { part: string; color: number; m: number[] }[];
  const ldr = ['0 Somebody’s model', ...m.map(b => `1 ${b.color} ${b.m.join(' ')} ${b.part}.dat`)].join('\r\n');
  const io = Buffer.from(zipSync({ 'model.ldr': strToU8(ldr), 'thumbnail.png': new Uint8Array(4) }));
  await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), '8880 Super Car.io', io);
  await expect.poll(() => count(p), { timeout: 30_000 }).toBe(m.length);
  await expect(p.getByTestId('kit')).toContainText('Such files are made by builders, not by LEGO');
  await expect(p.getByTestId('kit-count')).toHaveText(/^In the model: \d+ of 1,3\d\d parts of the set$/);
  // it can be taken apart like any other model
  await p.getByRole('button', { name: 'DISASSEMBLE INTO COMPONENTS' }).click();
  await expect(p.getByTestId('explode-panel')).toBeVisible();
});

test('a model from a file can be changed like one’s own: by hand, and by words on a copy', async ({ page: p }) => {
  test.setTimeout(150_000);
  await home(p);
  const m = JSON.parse(readFileSync('tests/models/offroad.json', 'utf8')).items as { part: string; color: number; m: number[] }[];
  const ldr = ['0 Somebody’s car', ...m.map(b => `1 ${b.color} ${b.m.join(' ')} ${b.part}.dat`)].join('\r\n');
  await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), 'car.ldr', Buffer.from(ldr));
  await expect.poll(() => count(p), { timeout: 30_000 }).toBe(m.length);
  // by hand: one part out, and back with undo
  await p.evaluate(() => {
    const a = (window as any).__app;
    a.editor.select([[...a.model.bricks.keys()].at(-1)]);
  });
  await p.keyboard.press('Delete');
  await expect.poll(() => count(p)).toBe(m.length - 1);
  await p.keyboard.press('Control+z');
  await expect.poll(() => count(p)).toBe(m.length);
  await saved(p);
  const was = JSON.stringify(await bricks(p));
  // by words: the file has no design of this program behind it, so parts are exchanged
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.getByRole('radio', { name: 'Changed copy' }).click();
  const box = p.getByTestId('remake');
  await box.getByLabel('Describe the change').fill('wydłuż rozstaw osi o 2 moduły');
  await box.getByRole('button', { name: 'Make a changed version' }).click();
  const o = p.getByTestId('origin');
  await expect(o).toBeVisible({ timeout: 120_000 });
  await expect(o.locator('[data-done=true]')).toHaveCount(1);
  await expect(o.locator('[data-done=true]')).toContainText(/Longer wheelbase\s*From [\d.]+ cm to [\d.]+ cm/);
  expect(JSON.stringify(await bricks(p))).not.toBe(was);
  await o.getByRole('button', { name: 'Open the original' }).click();
  await expect.poll(async () => JSON.stringify(await bricks(p))).toBe(was);
});

test('a changed version is a project of its own, compared with the original', async ({ page: p }) => {
  test.setTimeout(150_000);
  await fresh(p);
  await load(p, 'offroad');
  await saved(p);
  const was = JSON.stringify(await bricks(p));
  const id = await p.evaluate(() => (window as any).__app.app.state.project.id);
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.getByRole('radio', { name: 'Changed copy' }).click();
  const box = p.getByTestId('remake');
  await box.getByLabel('Describe the change').fill('twardsze zawieszenie');
  await box.getByRole('button', { name: 'Make a changed version' }).click();
  const o = p.getByTestId('origin');
  await expect(o).toBeVisible({ timeout: 120_000 });
  expect(await p.evaluate(() => (window as any).__app.app.state.project.id)).not.toBe(id);
  await expect(o.locator('[data-done=true]')).not.toHaveCount(0);
  await expect(o.getByRole('row', { name: /^Parts/ })).toBeVisible();
  await o.getByRole('radio', { name: 'Original' }).click();
  await o.getByRole('radio', { name: 'Changed' }).click();
  expect(JSON.stringify(await bricks(p))).not.toBe(was);
  await o.getByRole('button', { name: 'Open the original' }).click();
  await expect.poll(() => p.evaluate(() => (window as any).__app.app.state.project.id)).toBe(id);
  expect(JSON.stringify(await bricks(p))).toBe(was);
});

test('the engineering report answers every question and can be saved; the knowledge base is one click away', async ({ page: p }) => {
  test.setTimeout(120_000);
  await fresh(p);
  await load(p, 'offroad');
  const e = await report(p);
  await expect(e.locator('[data-check=exist]')).toHaveAttribute('data-level', 'ok');
  expect(await e.locator('[data-check]').count()).toBeGreaterThan(8);
  const [file] = await Promise.all([p.waitForEvent('download'), e.getByRole('button', { name: 'Save the report' }).click()]);
  expect(readFileSync((await file.path())!, 'utf8').length).toBeGreaterThan(500);
  await p.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  await p.getByRole('radio', { name: 'Knowledge' }).click();
  await p.getByLabel('Search', { exact: true }).fill('differential');
  await expect(p.getByTestId('note')).toContainText(/differential/i);
});

test('before an assembly is added the program says whether it fits this model', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['32524', 0, 0, 0, 0]]);
  await p.getByTestId('technic-only').click();
  await p.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  await p.getByLabel('Search', { exact: true }).fill('worm');
  await p.locator('.hit[data-id=tech-worm]').click();
  const c = p.getByTestId('compat');
  await expect(c.locator('[data-check=technic]')).toHaveClass(/ok/);
  await expect(c.locator('[data-check=power]')).toHaveClass(/note/);
  await p.getByLabel('Search', { exact: true }).fill('turning platform');
  // what is made of bricks is not even offered here
  await expect(p.locator('.hit[data-id=platform]')).toHaveCount(0);
});
