import { readFileSync } from 'node:fs';
import { bricks, count, expect, fresh, home, pickFile, put, saved, test } from './lib.ts';
const act = async (p: any, name: string, item: string) => {
  const c = p.getByTestId('project-card').filter({ hasText: name }).first();
  await c.hover();
  await c.getByRole('button', { name: 'Project actions' }).click();
  await p.getByRole('menuitem', { name: item }).click();
};
test('create, save, close and open again', async ({ page: p }) => {
  await fresh(p);
  await p.getByLabel('Project name').fill('My tower');
  await p.getByLabel('Project name').press('Enter');
  await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3001', 1, 0, -48, 0],
  ]);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await expect(p.getByTestId('project-card').filter({ hasText: 'My tower' })).toContainText('2 parts');
  await p.reload();
  await p.getByTestId('project-card').filter({ hasText: 'My tower' }).click();
  await p.waitForSelector('.tools');
  expect(await count(p)).toBe(2);
  expect((await bricks(p)).map(b => b.color).sort()).toEqual([1, 4]);
});
test('rename, duplicate, folder, search and delete', async ({ page: p }) => {
  await fresh(p);
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await act(p, 'New project', 'Rename');
  await p.getByRole('dialog').getByRole('textbox').fill('Crane A');
  await p.getByRole('dialog').getByRole('button', { name: 'Rename' }).click();
  await expect(p.getByTestId('project-card')).toHaveText(/Crane A/);
  await act(p, 'Crane A', 'Duplicate');
  await expect(p.getByTestId('project-card')).toHaveCount(2);
  await act(p, 'copy', 'Move to folder');
  await p.getByRole('dialog').getByRole('textbox').fill('Machines');
  await p.getByRole('dialog').getByRole('button', { name: 'Move' }).click();
  await p.getByRole('button', { name: 'Machines' }).click();
  await expect(p.getByTestId('project-card')).toHaveCount(1);
  await p.getByRole('button', { name: 'All', exact: true }).click();
  await act(p, 'copy', 'Delete');
  await p.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(p.getByTestId('project-card')).toHaveCount(2);
  await act(p, 'copy', 'Delete');
  await p.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(p.getByTestId('project-card')).toHaveCount(1);
  await p.reload();
  await p.waitForSelector('.home');
  await expect(p.getByTestId('project-card')).toHaveCount(1);
});
test('export and import: own format and LDraw', async ({ page: p }) => {
  await fresh(p);
  await put(p, [
    ['3001', 4, 0, -24, 0],
    ['3020', 14, 0, -32, 0],
    ['32316', 0, 0, -100, 0],
  ]);
  await saved(p);
  const menu = async (item: string) => {
    await p.getByRole('button', { name: 'More' }).click();
    const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('menuitem', { name: item }).click()]);
    return (await d.path())!;
  };
  const own = readFileSync(await menu('Export project')),
    ldr = readFileSync(await menu('Export for other brick programs'));
  expect(ldr.toString()).toMatch(/^1 4 .* 3001\.dat/m);
  const before = await bricks(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  for (const [name, buffer] of [
    ['a.brick', own],
    ['b.ldr', ldr],
  ] as const) {
    await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), name, buffer);
    await p.waitForSelector('.tools');
    await expect.poll(() => count(p)).toBe(3);
    const now = await bricks(p);
    expect(now.map(b => b.part).sort()).toEqual(before.map(b => b.part).sort());
    expect(now.map(b => b.color).sort()).toEqual(before.map(b => b.color).sort());
    if (name === 'a.brick') expect(now.map(b => b.m)).toEqual(before.map(b => b.m));
    await p.getByRole('button', { name: 'All projects' }).click();
  }
  await expect(p.getByTestId('project-card')).toHaveCount(3);
});
test('bad files are refused and change nothing', async ({ page: p }) => {
  await home(p);
  for (const [name, text] of [
    ['x.brick', '{"format":"other"}'],
    ['y.brick', 'garbage'],
    ['z.ldr', '0 nothing here'],
  ]) {
    await pickFile(p, () => p.getByRole('button', { name: 'Import' }).click(), name, text);
    await expect(p.locator('.toast.error').last()).toContainText(`Could not import ${name}`);
  }
  await expect(p.getByTestId('project-card')).toHaveCount(0);
});
test('a damaged project file falls back to the last good version', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, -24, 0]]);
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(p.locator('.toast')).toContainText('Saved');
  await put(p, [['3001', 4, 0, -48, 0]]);
  await p.waitForTimeout(100);
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await saved(p);
  await p.getByRole('button', { name: 'All projects' }).click();
  await p.evaluate(
    () =>
      new Promise<void>((ok, no) => {
        const r = indexedDB.open('brick-universe', 1);
        r.onsuccess = () => {
          const t = r.result.transaction('kv', 'readwrite');
          const s = t.objectStore('kv');
          s.getAllKeys().onsuccess = e => {
            for (const k of (e.target as any).result) if (/\/project$/.test(k)) s.put('{"format":"brick-uni', k);
          };
          t.oncomplete = () => ok();
          t.onerror = () => no(t.error);
        };
      }),
  );
  await p.getByTestId('project-card').click();
  await p.waitForSelector('.tools');
  await expect(p.locator('.toast.warn')).toContainText('damaged');
  expect(await count(p)).toBeGreaterThan(0);
});
test('earlier versions can be restored', async ({ page: p }) => {
  await fresh(p);
  await put(p, [['3001', 4, 0, -24, 0]]);
  await p.keyboard.press('Control+s');
  await saved(p);
  await p.waitForTimeout(50);
  await put(p, [['3001', 1, 0, -48, 0]]);
  await p.keyboard.press('Control+s');
  await expect.poll(() => p.evaluate(() => (window as any).__app.app.state.dirty)).toBe(false);
  await p.getByRole('button', { name: 'More' }).click();
  await p.getByRole('menuitem', { name: 'Earlier versions' }).click();
  const d = p.getByRole('dialog');
  await expect(d.getByRole('button', { name: /Restore/ }).first()).toBeVisible();
  await d
    .getByRole('button', { name: /Restore/ })
    .first()
    .click();
  await expect.poll(() => count(p)).toBeLessThan(2);
});
