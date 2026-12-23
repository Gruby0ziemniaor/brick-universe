import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import type { ControlBinding } from '../../../src/core/model/model.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { LabRun, TESTS, type TestId } from '../../../src/core/lab/lab.ts';
import { Simulation } from '../../../src/core/sim/simulation.ts';
import { library, put, ROT, saved } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const go = async (ps: Placed[], id: TestId, params: Record<string, number> = {}, controls: ControlBinding[] = []) => {
  const s = new Simulation();
  const r = new LabRun(s, ps, findConnections(ps), controls, id, params);
  for (let n = 0; n < 60_000 && !r.done; n++) {
    s.step();
    if (n % 20 === 0) await new Promise(q => setImmediate(q));
  }
  const rep = r.report;
  r.stop();
  s.free();
  if (!rep) throw new Error(`${id} did not finish within 250 simulated seconds`);
  return rep;
};
const wall = (courses: number) =>
  put(
    L,
    Array.from({ length: courses }, (_, c) =>
      (c % 2 ? [-40, 40] : [-80, 0, 80]).map(x => ({ part: '3001', m: [x, -c * 24, 0, ...ROT] })),
    ).flat(),
  );

describe('destruction laboratory', () => {
  it.each(TESTS.map(t => t.id))('[LAB-01] %s: a small wall gives a complete report with sound numbers', async id => {
    const r = await go(await wall(4), id, { time: 4, hail: 8 });
    expect(['held', 'damaged', 'failed', 'unsure']).toContain(r.verdict);
    expect(r.headline.length).toBeGreaterThan(4);
    // a wall has nothing that turns, so the endurance test must say that it cannot run instead of inventing numbers
    if (id === 'endurance') {
      expect(r.verdict).toBe('unsure');
      expect(r.headline).toMatch(/motor/i);
    } else expect(r.rows.length).toBeGreaterThan(1);
    for (const v of [r.peakForce, r.peakUse, r.simTime]) expect(Number.isFinite(v) && v >= 0, String(v)).toBe(true);
    for (const [k, v] of r.rows) expect(v, k).not.toMatch(/NaN|undefined|Infinity|null/);
  });
  it('[LAB-02] a harder test never does less damage: drop from 5 cm against 5 m', async () => {
    const ps = await wall(6);
    const low = await go(ps, 'drop', { height: 5 }),
      high = await go(ps, 'drop', { height: 500 });
    expect(high.peakForce).toBeGreaterThan(low.peakForce);
    expect(low.verdict, 'from 5 cm').toBe('held');
    expect(high.verdict, 'from 5 m').not.toBe('held');
  });
  it('[LAB-03] the same test twice gives the same result', async () => {
    const m = saved('house');
    const ps = await put(L, m.items);
    const a = await go(ps, 'drop', { height: 60 }),
      b = await go(ps, 'drop', { height: 60 });
    expect([b.verdict, b.peakForce, b.simTime]).toEqual([a.verdict, a.peakForce, a.simTime]);
  });
});
