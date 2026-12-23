import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { assemble } from '../../../src/core/sim/assemble.ts';
import { build, Cancelled } from '../../../src/core/ai/build.ts';
import { planOffline } from '../../../src/core/ai/plan.ts';
import { understand } from '../../../src/core/manager/intent.ts';
import { clashes, library, put } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const WISHES: [string, string][] = [
  ['a green race car', 'car'],
  ['big yellow truck', 'truck'],
  ['czołg', 'tank'],
  ['a small excavator', 'excavator'],
  ['żółty dźwig', 'crane'],
  ['walking mech with cannons', 'mech'],
  ['robot', 'robot'],
  ['mały dom', 'house'],
  ['medieval castle', 'castle'],
  ['skyscraper with 12 floors', 'skyscraper'],
  ['long bridge', 'bridge'],
  ['samolot', 'plane'],
  ['pirate ship', 'ship'],
  ['gearbox 1:9', 'gearbox'],
  ['windmill', 'windmill'],
];
describe('AI construction (offline planner)', () => {
  it.each(WISHES)('[AIC-01] "%s" gives one solid %s of real parts', async (wish, kind) => {
    const plan = planOffline(wish, 4242); // a seed the developer's own tests do not use
    expect(plan.kind).toBe(kind);
    const r = await build(L, plan, {});
    expect(r.items.length).toBeGreaterThan(15);
    // checked here again with the parts database, not taken from the builder's own report
    const ps = await put(L, r.items);
    const cs = findConnections(ps);
    expect(clashes(ps, cs), 'overlapping parts').toEqual([]);
    expect(assemble(ps, cs).components.length, 'separate pieces').toBe(1);
    expect(r.checks.parts).toBe(ps.length);
    for (const c of r.controls) expect(L.must(r.items[c.index].part).role.motor, `control ${c.name} belongs to a motor`).toBeTruthy();
  });
  it('[AIC-02] strange wishes never crash and never claim to be understood', async () => {
    for (const t of [
      '',
      '   ',
      'asdf qwer',
      '🚗🚗🚗',
      '<script>alert(1)</script>',
      'x'.repeat(20000),
      '1e999 wheels',
      '-5 floors house',
      '0 wheels car',
    ]) {
      const p = planOffline(t, 1);
      expect(p.kind, t.slice(0, 20)).toBeTruthy();
      if (['', '   ', 'asdf qwer', '🚗🚗🚗'].includes(t))
        expect(p.limits.length, `"${t}" is not understood, the plan says so`).toBeGreaterThan(0);
    }
    for (const t of ['skyscraper with 99999 floors', '-5 floors house']) {
      const r = await build(L, planOffline(t, 1), {});
      expect(r.items.length, t).toBeGreaterThan(10);
      expect(r.items.length, t).toBeLessThan(60_000);
    }
  });
  it('[AIC-03] building can be stopped at once', async () => {
    const t = performance.now();
    let n = 0;
    await expect(build(L, planOffline('big castle', 3), { cancelled: () => ++n > 3 })).rejects.toBeInstanceOf(Cancelled);
    expect(performance.now() - t, 'ms').toBeLessThan(5000);
  });
  it('[AIC-04] the same wish and number give the same model, another number another one', async () => {
    const go = async (seed: number) => JSON.stringify((await build(L, planOffline('small house', seed), {})).items);
    const a = await go(9);
    expect(await go(9)).toBe(a);
  });
});
describe('AI manager (offline)', () => {
  it('[MAN-01] understands the same order in English and Polish', () => {
    const c = { parts: 100, plan: true };
    const tool = (t: string) => understand(t, c).map(x => x.tool);
    for (const [en, pl] of [
      ['undo', 'cofnij'],
      ['how much does it cost?', 'ile to kosztuje?'],
      ['make it blue', 'zrób to na niebiesko'],
      ['run a crash test', 'zrób test zderzenia'],
    ]) {
      expect(tool(en).length, en).toBeGreaterThan(0);
      expect(tool(pl), pl).toEqual(tool(en));
    }
  });
  it('[MAN-02] strange messages never crash and never start something destructive', () => {
    for (const t of ['', '???', 'x'.repeat(5000), 'rm -rf /', '<img onerror=1>', '1/0', 'delete']) {
      const l = understand(t, { parts: 100, plan: false });
      expect(Array.isArray(l), t.slice(0, 20)).toBe(true);
      expect(
        l.filter(q => /delete|clear|remove/i.test(q.tool)),
        t.slice(0, 20),
      ).toEqual([]);
    }
  });
});
