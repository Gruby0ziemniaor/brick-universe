import { expect, test as base, type Page } from '@playwright/test';
/** every test fails when the page logs an error */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const bad: string[] = [];
    page.on('pageerror', e => bad.push(String(e.stack ?? e)));
    page.on('console', m => {
      if (m.type() === 'error') bad.push(m.text());
    });
    await use(page);
    expect(bad, 'errors in the console').toEqual([]);
  },
});
export { expect };
export const home = async (p: Page) => {
  await p.goto('/');
  await p.waitForSelector('.home', { timeout: 60000 });
};
export const fresh = async (p: Page) => {
  await home(p);
  await p.getByRole('button', { name: 'New project', exact: true }).click();
  await p.waitForSelector('.tools');
};
export type Part = [part: string, color: number, x: number, y: number, z: number];
/** puts parts straight into the model */
export const put = (p: Page, l: Part[]) =>
  p.evaluate(async l => {
    const a = (window as any).__app;
    await a.lib.ensure(l.map(x => x[0]));
    const n = new Set(a.model.bricks.keys());
    a.model.add(l.map(([part, color, x, y, z]) => ({ part, color, m: [x, y, z, 1, 0, 0, 0, 1, 0, 0, 0, 1] })));
    return [...a.model.bricks.keys()].filter(k => !n.has(k)) as number[];
  }, l);
export const count = (p: Page) => p.evaluate(() => (window as any).__app.model.bricks.size as number);
export const bricks = (p: Page) =>
  p.evaluate(() =>
    [...(window as any).__app.model.bricks.values()].map((b: any) => ({
      id: b.id,
      part: b.part,
      color: b.color,
      m: b.m,
      hide: b.hide,
      lock: b.lock,
      g: b.g,
    })),
  ) as Promise<{ id: number; part: string; color: number; m: number[]; hide?: boolean; lock?: boolean; g?: number }[]>;
export const select = (p: Page, ids: number[]) => p.evaluate(ids => (window as any).__app.editor.select(ids), ids);
export const saved = (p: Page) => expect(p.locator('.save')).toHaveText('Saved', { timeout: 20000 });
/** builds with the offline planner through the panel */
export const build = async (p: Page, text: string) => {
  await p.getByRole('tab', { name: 'AI build' }).click();
  await p.getByLabel('Describe the model').fill(text);
  await p.getByRole('button', { name: 'Build it' }).click();
  await p.waitForFunction(
    () => {
      const a = (window as any).__app;
      return (
        (a.model.bricks.size > 20 &&
          !a.editor.fx.busy &&
          document.querySelector('[data-testid=ai-progress]') &&
          /ready/.test(document.querySelector('.toasts')?.textContent ?? '')) ||
        a.app.state.project?.job?.state === 'done'
      );
    },
    null,
    { timeout: 90000 },
  );
};
export const focusView = (p: Page) => p.locator('.gl canvas').focus();
/** presses a button that opens the file window and picks a file there */
export const pickFile = async (p: Page, press: () => Promise<unknown>, name: string, data: Buffer | string) => {
  const [c] = await Promise.all([p.waitForEvent('filechooser'), press()]);
  await c.setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });
};
import { readFileSync } from 'node:fs';
/** loads a finished model from tests/models (made once with the AI builder) */
export const load = async (p: Page, name: string) => {
  const r = JSON.parse(readFileSync(`tests/models/${name}.json`, 'utf8'));
  await p.evaluate(async r => {
    const a = (window as any).__app;
    await a.lib.ensure(r.items.map((i: any) => i.part));
    a.model.replaceAll(r.items, r.groups ?? [], r.controls ?? [], 'Test');
    a.editor.frame(false);
  }, r);
};
export const go = (p: Page, screen: 'Build' | 'World' | 'Test lab' | 'Manual') =>
  p.locator('nav').getByRole('button', { name: screen }).click();
export const drive = async (p: Page, model: string) => {
  await fresh(p);
  await load(p, model);
  await go(p, 'World');
  await p.waitForSelector('[data-testid=hud]', { timeout: 60000 });
};
export const place = async (p: Page, name: string) => {
  await p.getByRole('button', { name: 'Go to a place' }).click();
  await p.getByRole('menuitem', { name, exact: true }).click();
  await p.waitForTimeout(500);
};
export interface State {
  p: number[];
  speed: number;
  up: number;
  broken: number;
  carrying: number;
}
export const state = (p: Page) =>
  p.evaluate(() => {
    const w = (window as any).__app.world,
      s = w.arena.state();
    return { p: s.p, speed: s.speed, up: s.up, broken: w.arena.construct.broken.length, carrying: w.carrying };
  }) as Promise<State>;
/** simulated seconds pass at once: the same frame function as on screen, without waiting for the slow software drawing */
export const simulate = (p: Page, seconds: number) =>
  p.evaluate(async s => {
    const a = (window as any).__app.world.arena;
    const t0 = a.sim.time;
    const end = performance.now() + 60000;
    let n = 0;
    while (a.sim.time - t0 < s && performance.now() < end) {
      a.frame(1 / 30);
      if (++n % 4 === 0 || a.hold?.()) await new Promise(r => setTimeout(r, 0));
    }
    if (a.sim.time - t0 < s) throw new Error(`only ${a.sim.time - t0} s simulated`);
    return a.sim.time - t0;
  }, seconds);
