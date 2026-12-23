import { mkdirSync, writeFileSync } from 'node:fs';
import { count, expect, focusView, fresh, go, load, saved, test } from './lib.ts';
const out: Record<string, unknown> = {};
test.afterAll(() => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/perf-${Object.keys(out)[0] ?? 'none'}.json`, JSON.stringify(out, null, 1));
});
const heap = async (p: any) => {
  const c = await p.context().newCDPSession(p);
  await c.send('HeapProfiler.collectGarbage');
  const { metrics } = await c.send('Performance.enable').then(() => c.send('Performance.getMetrics'));
  await c.detach();
  return Math.round(metrics.find((m: any) => m.name === 'JSHeapUsedSize').value / 1e6);
};
test('ten thousand parts: draw, edit, undo, save and open again', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'house');
  const r = await p.evaluate(async () => {
    const a = (window as any).__app;
    const t = (f: () => void) => {
      const s = performance.now();
      f();
      return Math.round(performance.now() - s);
    };
    const base = [...a.model.bricks.values()].map((b: any) => ({ part: b.part, color: b.color, m: b.m }));
    const all: any[] = [];
    for (let i = 0; i < 11; i++)
      for (const b of base) all.push({ ...b, m: [b.m[0] + (i % 4) * 900, b.m[1], b.m[2] + Math.floor(i / 4) * 900, ...b.m.slice(3)] });
    const fill = t(() => a.model.replaceAll(all, [], [], 'Many'));
    const frames: number[] = [];
    const e = a.engine;
    a.editor.frame(false);
    e.continuous = true;
    await new Promise<void>(ok => {
      let last = performance.now(),
        n = 0;
      const f = () => {
        const now = performance.now();
        if (n++) frames.push(now - last);
        last = now;
        n < 25 ? requestAnimationFrame(f) : ok();
      };
      requestAnimationFrame(f);
    });
    e.continuous = false;
    const ids = [...a.model.bricks.keys()];
    const selectAll = t(() => a.editor.selectAll());
    const paint = t(() => a.editor.paint(1));
    const undo = t(() => a.editor.undo());
    a.editor.select(ids.slice(0, 1));
    const move = t(() => a.editor.nudge([0, -8, 0]));
    return {
      parts: a.model.bricks.size,
      fill,
      selectAll,
      paint,
      undo,
      move,
      frameMs: Math.round(frames.sort((x, y) => x - y)[12]),
      gpu: e.gpu,
      triangles: e.renderer.info.render.triangles,
      calls: e.renderer.info.render.calls,
    };
  });
  expect(r.parts).toBeGreaterThan(10000);
  await p.keyboard.press('Control+s');
  const t0 = Date.now();
  await expect.poll(() => p.evaluate(() => (window as any).__app.app.state.dirty), { timeout: 40000 }).toBe(false);
  const save = Date.now() - t0;
  const mb = await heap(p);
  await p.reload();
  await p.waitForSelector('[data-testid=project-card]');
  const t1 = Date.now();
  await p.getByTestId('project-card').click();
  await p.waitForSelector('.tools');
  await expect.poll(() => count(p), { timeout: 40000 }).toBe(r.parts);
  Object.assign(out, { large: { ...r, saveMs: save, openMs: Date.now() - t1, heapMB: mb } });
  for (const k of ['selectAll', 'paint', 'undo', 'move'] as const) expect(r[k], k).toBeLessThan(1500);
});
test('opening and leaving the world, lab and manual gives the memory back', async ({ page: p }) => {
  await fresh(p);
  await load(p, 'excavator');
  await saved(p);
  const l: unknown[] = [];
  const info = () =>
    p.evaluate(() => {
      const i = (window as any).__app.engine.renderer.info.memory;
      return { geometries: i.geometries, textures: i.textures };
    });
  for (let i = 0; i < 4; i++) {
    await go(p, 'World');
    await p.waitForSelector('[data-testid=hud]', { timeout: 60000 });
    await go(p, 'Test lab');
    await p.waitForFunction(() => (window as any).__app.lab !== null || document.querySelector('.labl'), null, { timeout: 60000 });
    await p.waitForTimeout(1200);
    await go(p, 'Manual');
    await expect(p.getByLabel('Step', { exact: true })).toBeVisible({ timeout: 60000 });
    await go(p, 'Build');
    await p.waitForSelector('.tools');
    await focusView(p);
    await p.waitForTimeout(400);
    l.push({ heapMB: await heap(p), ...(await info()) });
  }
  Object.assign(out, { visits: l });
  const a = l[1] as any,
    b = l[3] as any;
  expect(b.heapMB - a.heapMB).toBeLessThan(25);
  expect(b.geometries - a.geometries).toBeLessThan(12);
  expect(b.textures - a.textures).toBeLessThan(2);
});
