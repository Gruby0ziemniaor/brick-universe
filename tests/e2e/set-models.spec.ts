/** The digital models of official Technic sets that come with the program: found, opened, counted, taken apart, driven. */
import type { Page } from '@playwright/test';
import { count, expect, home, saved, test } from './lib.ts';

const open = async (p: Page, num: string) => {
  await p.getByLabel('Search', { exact: true }).fill(num);
  await expect(p.getByTestId('set')).toContainText(num);
  await p.getByTestId('built').getByRole('button').first().click();
  await expect(p.getByRole('dialog')).toHaveCount(0, { timeout: 60_000 });
  await expect(p.getByLabel('Project name')).toHaveValue(new RegExp('^' + num));
};

test('the finished model of an official set opens, says who built it and how complete it is, and comes apart', async ({ page: p }) => {
  test.setTimeout(180_000);
  await home(p);
  await p.getByRole('button', { name: 'Official sets' }).click();
  await p.getByLabel('Search', { exact: true }).fill('42173');
  await expect(p.getByTestId('set')).toContainText('42173');
  // there is no model of this one, and nothing pretends that there is
  await expect(p.getByTestId('built')).toHaveCount(0);
  await expect(p.getByTestId('set')).toContainText('The program has no 3D file of the finished set.');
  await open(p, '8880');
  await expect.poll(() => count(p)).toBeGreaterThan(1300);
  const kit = p.getByTestId('kit');
  await expect(kit).toContainText('it is not a file of the LEGO Group');
  await expect(kit).toContainText('Orion Pobursky');
  await expect(p.getByTestId('kit-count')).toHaveText(/^In the model: 1,3\d\d of 1,346 parts of the set$/);
  await p.getByRole('button', { name: 'DISASSEMBLE INTO COMPONENTS' }).click();
  const l = p.getByTestId('explode-panel');
  await expect(l).toContainText(/Engine/i, { timeout: 60_000 });
  await expect(l).toContainText(/gearbox/i);
});

test('in the world a set drives off whole: what the file joins to nothing rides along', async ({ page: p }) => {
  test.setTimeout(240_000);
  await home(p);
  await p.getByRole('button', { name: 'Official sets' }).click();
  await open(p, '8880');
  await p.getByRole('button', { name: 'World', exact: true }).click();
  await expect(p.locator('.toasts')).toContainText(/\d+ parts joined to nothing in the file, held in place here/, { timeout: 90_000 });
  await p.waitForFunction(() => (window as any).__app.world.arena.sim.time > 1, null, { timeout: 120_000 });
  const s = await p.evaluate(() => {
    const a = (window as any).__app.world.arena;
    const c = a.construct;
    const v = a.sim.main(c).rb.linvel();
    return { broken: c.broken.length, speed: Math.hypot(v.x, v.y, v.z), cost: a.sim.stepMs };
  });
  expect(s.broken).toBe(0);
  expect(s.speed).toBeLessThan(15);
});

test('going from one set to the next leaves nothing of the first on the screen', async ({ page: p }) => {
  test.setTimeout(180_000);
  await home(p);
  await p.getByRole('button', { name: 'Official sets' }).click();
  await open(p, '8880');
  await p.getByRole('tab', { name: 'Details' }).click();
  const names = p.getByTestId('groups').locator('.layer .name');
  await expect(names.first()).toBeVisible();
  const first = await names.allTextContents();
  await saved(p);
  await p.getByRole('button', { name: 'Find sets, vehicles and constructions' }).click();
  // inside a project the window begins with the constructions
  await p.getByRole('radio', { name: 'Official sets' }).click();
  await open(p, '42082');
  await expect.poll(() => count(p)).toBeGreaterThan(3500);
  await p.getByRole('tab', { name: 'Details' }).click();
  await expect(names.first()).toBeVisible();
  const real = await p.evaluate(() => (window as any).__app.model.groups.map((g: any) => g.name) as string[]);
  const second = await names.allTextContents();
  expect(second).not.toEqual(first);
  for (const n of second) expect(real.some(r => n.startsWith(r)) || n.startsWith('Without a group')).toBe(true);
});
