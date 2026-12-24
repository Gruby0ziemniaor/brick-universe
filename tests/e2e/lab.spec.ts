import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, fresh, go, load, saved, test } from './lib.ts';
test('drop test: report, saved file, weak points shown in Build, earlier tests', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  await go(p, 'Test lab');
  await p.getByRole('radio', { name: 'Drop' }).click();
  await p.getByRole('slider', { name: 'Height' }).fill('100');
  await p.getByRole('button', { name: 'Run the test' }).click();
  const r = p.getByTestId('report');
  await expect(r).toBeVisible({ timeout: 100000 });
  await expect(r).toContainText('Highest joint load');
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save the report' }).click()]);
  expect(readFileSync((await d.path())!, 'utf8')).toMatch(/drop test[\s\S]*Highest force/);
  await saved(p);
  await p.getByRole('button', { name: 'Show in Build' }).click();
  await p.waitForSelector('.tools');
  await go(p, 'Test lab');
  await expect(p.getByText('Earlier tests of this model')).toBeVisible();
});
test('a test can be stopped and another one started', async ({ page: p }) => {
  await fresh(p);
  await go(p, 'Test lab');
  await p.getByLabel('What to test').selectOption({ label: 'Example: Tower' });
  await p.getByRole('radio', { name: /quake/i }).click();
  await p.getByRole('button', { name: 'Run the test' }).click({ timeout: 60000 });
  await p.getByRole('button', { name: 'Stop the test' }).click({ timeout: 60000 });
  await expect(p.getByTestId('report')).toBeVisible({ timeout: 60000 });
  await p.getByRole('radio', { name: /tilt/i }).click();
  await p.getByRole('button', { name: 'Run the test' }).click();
  await expect(p.getByRole('button', { name: 'Stop the test' })).toBeVisible({ timeout: 30000 });
  await go(p, 'Build');
  await p.waitForSelector('.tools');
});
/** place of the model, of the camera and the clock of the running test */
const state = (p: Page) =>
  p.evaluate(() => {
    const l = (window as any).__app.lab,
      c = l.arena.engine.camera.position;
    return {
      t: l.run.time as number,
      z: l.arena.state().p[2] as number,
      camera: [c.x, c.y, c.z] as number[],
      track: l.run.track,
      frames: l.tape.frames.length as number,
      moment: l.tape.moment as number | null,
      room: l.camera.room as { z0: number; z1: number; half: number; floor: number; top: number | null },
    };
  });
test('crash test: preview, the whole way to the wall, replay, cameras, comparison', async ({ page: p }) => {
  // two whole crashes, drawn by the processor while other tests run beside them; alone it takes 76 s
  test.setTimeout(240_000);
  await fresh(p);
  await load(p, 'house');
  await go(p, 'Test lab');
  await p.getByRole('radio', { name: 'Crash', exact: true }).click();
  await p.getByLabel('Distance to the wall').selectOption('10 m');
  await p.getByRole('slider', { name: 'Speed' }).fill('4');
  // the track stands there before the start, and nothing moves
  await p.waitForFunction(() => (window as any).__app.lab?.run.track?.end - (window as any).__app.lab?.run.track?.start === 1000);
  await p.waitForTimeout(400);
  const a = await state(p);
  expect(a.t).toBe(0);
  // no slow motion here: software drawing is slow enough
  await p.getByRole('radio', { name: 'Side', exact: true }).click();
  await p.getByRole('button', { name: 'Run the test' }).click();
  const r = p.getByTestId('report');
  await expect(r).toBeVisible({ timeout: 90000 });
  await expect(r).toContainText('Speed at impact');
  await expect(r).toContainText('4 m/s');
  const b = await state(p);
  expect(b.moment).toBeGreaterThan(2.5);
  expect(b.frames).toBeGreaterThan(100);
  // replay: back at the start line, then half way, then at the wall
  const at = async (t: number) => {
    await p.getByRole('slider', { name: 'Moment of the test' }).fill(String(t));
    await p.waitForTimeout(500);
    return (await state(p)).z;
  };
  expect(Math.abs((await at(0)) - a.z)).toBeLessThan(2);
  const mid = await at(+(b.moment! * 0.6).toFixed(2));
  expect(mid).toBeGreaterThan(a.z + 200);
  expect(await at(+(b.moment! + 0.3).toFixed(2))).toBeGreaterThan(mid + 200);
  // every camera shows another picture and stays in the hall
  const seen = new Set<string>();
  for (const v of ['Film', 'Follow', 'Side', 'Front', 'Top', 'Close-up', 'Free']) {
    await p.getByRole('radio', { name: v, exact: true }).click();
    await p.waitForTimeout(500);
    const s = await state(p);
    expect(Math.abs(s.camera[0])).toBeLessThan(s.room.half);
    expect(s.camera[1]).toBeGreaterThan(s.room.floor);
    expect(s.camera[1]).toBeLessThan(s.room.floor + s.room.top!);
    expect(s.camera[2]).toBeGreaterThan(s.room.z0);
    expect(s.camera[2]).toBeLessThan(s.room.z1);
    seen.add(s.camera.map(x => Math.round(x / 4)).join());
  }
  expect(seen.size).toBeGreaterThanOrEqual(6);
  // play, pause, from the start
  await p.getByLabel('Speed of the replay').selectOption('0.5×');
  await p.getByRole('button', { name: 'Replay from the start' }).click();
  await p.waitForTimeout(900);
  await p.getByRole('button', { name: 'Pause' }).click();
  const t = +(await p.getByRole('slider', { name: 'Moment of the test' }).inputValue());
  expect(t).toBeGreaterThan(0);
  expect(t).toBeLessThan(2.5);
  // the same test at another speed is compared with this one
  await p.getByRole('slider', { name: 'Speed' }).fill('2');
  await p.getByRole('button', { name: 'Run the test' }).click();
  await expect(r).toBeVisible({ timeout: 90000 });
  await expect(r).toContainText('2 m/s');
  await p.getByLabel('Compare with').selectOption({ index: 1 });
  await expect(p.locator('.cmp')).toContainText('Speed at impact');
  await expect(p.locator('.cmp')).toContainText('4 m/s');
});
test('flood: the water covers the whole floor of the hall and stands at the depth that was set', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  await go(p, 'Test lab');
  await p.getByRole('radio', { name: 'Flood', exact: true }).click();
  await p.getByLabel('How it comes').selectOption('Fast');
  await p.getByRole('slider', { name: 'Depth' }).fill('12');
  await p.getByRole('slider', { name: 'Duration' }).fill('12');
  await p.getByRole('button', { name: 'Run the test' }).click();
  await expect(p.getByTestId('report')).toBeVisible({ timeout: 100000 });
  const w = await p.evaluate(() => {
    const l = (window as any).__app.lab;
    const { z0, z1, half } = l.camera.room;
    let min = Infinity,
      max = 0;
    for (let x = -half + 2; x < half; x += 23)
      for (let z = z0 + 2; z < z1; z += 23) {
        const h = l.run.water(x, z);
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
    return { min, max };
  });
  expect(w.min).toBeGreaterThan(8);
  expect(w.max).toBeLessThan(18);
});
