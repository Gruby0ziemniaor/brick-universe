/** Exchanging a part for a similar one, and lining parts up. */
import { bricks, count, expect, focusView, fresh, load, put, select, test } from './lib.ts';

const undo = (p: Parameters<typeof count>[0]) => p.evaluate(() => (window as any).__app.model.undoStack.length as number);
const mates = (p: Parameters<typeof count>[0], id: number) =>
  p.evaluate(id => {
    const ix = (window as any).__app.editor.index;
    const l = ix.connections(ix.parts.get(id)).map((c: any) => (c.a === id ? c.b : c.a)) as number[];
    return [...new Set(l)].sort((a, b) => a - b);
  }, id);

test('replaces a part inside a finished model without letting go of its neighbours', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'offroad');
  const one = (await bricks(p)).find(b => b.part === '32062')!;
  const before = await mates(p, one.id);
  expect(before.length).toBeGreaterThan(0);
  await select(p, [one.id]);
  const box = p.getByTestId('swaps');
  await box.getByRole('button', { name: 'Look for replacements' }).click();
  const other = box.locator('[data-part]').first();
  await expect(other).toBeVisible({ timeout: 30_000 });
  const part = (await other.getAttribute('data-part'))!;
  const steps = await undo(p);
  await other.hover();
  expect((await bricks(p)).find(b => b.id === one.id)!.part).toBe('32062');
  await other.click();
  const now = (await bricks(p)).find(b => b.id === one.id)!;
  expect(now.part).toBe(part);
  expect(await undo(p)).toBe(steps + 1);
  const after = await mates(p, one.id);
  for (const m of before) expect(after).toContain(m);
  await focusView(p);
  await p.keyboard.press('Control+z');
  expect((await bricks(p)).find(b => b.id === one.id)).toEqual(one);
});

test('lines selected parts up in one step', async ({ page: p }) => {
  await fresh(p);
  const ids = await put(p, [
    ['3001', 4, 0, 0, 0],
    ['3005', 1, 130, -48, 60],
    ['3005', 2, -200, 0, 120],
  ]);
  await select(p, ids);
  const steps = await undo(p);
  await p.getByTestId('align').getByRole('button', { name: 'Left edges' }).click();
  expect(await undo(p)).toBe(steps + 1);
  const left = async (axis: number) =>
    p.evaluate(
      ([ids, k]) => {
        const a = (window as any).__app;
        return (ids as number[]).map(i => {
          const b = a.model.bricks.get(i);
          return Math.round((b.m[k as number] + a.lib.get(b.part).bd[k as number]) * 100) / 100;
        });
      },
      [ids, axis] as const,
    );
  expect(new Set(await left(0)).size).toBe(1);
  await p.getByTestId('align').getByRole('button', { name: 'Top edges' }).click();
  expect(new Set(await left(1)).size).toBe(1);
  await focusView(p);
  await p.keyboard.press('Control+z');
  await p.keyboard.press('Control+z');
  expect((await bricks(p)).map(b => b.m[0])).toEqual([0, 130, -200]);
});
