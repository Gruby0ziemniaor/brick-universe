import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import { drive } from '../drive.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build, type BuildResult } from '../../src/core/ai/build.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { brace, gearSwaps, improve, merge, type Improvement, type Item } from '../../src/core/analysis/improve.ts';
import { insight, remarks } from '../../src/core/analysis/insight.ts';
import { selfWeight } from '../../src/core/analysis/structure.ts';
import { initPhysics } from '../../src/core/sim/simulation.ts';
import { settle } from '../../src/core/sim/settle.ts';
import type { Mat } from '../../src/core/math.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});
const at = (x: number, y: number, z: number, turned = false): Mat => [
  x,
  y,
  z,
  ...(turned ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1]),
];
const set = (l: [string, Mat, number?][]): Item[] => l.map(([part, m, color = 4], i) => ({ id: i + 1, part, color, m }));
const place = async (l: Item[]): Promise<Placed[]> => {
  await L.ensure(l.map(b => b.part));
  return l.map(b => ({ id: b.id, def: L.must(b.part), m: b.m }));
};
const items = (r: BuildResult): Item[] => r.items.map((b, i) => ({ id: i + 1, part: b.part, color: b.color, m: b.m, g: b.g }));
/** the model after a proposal, with the controls still on their motors */
const applied = (r: BuildResult, p: Improvement): BuildResult => {
  const gone = new Set(p.remove);
  const kept = items(r).filter(b => !gone.has(b.id));
  const l = [...kept, ...p.add.map((b, i) => ({ ...b, id: 1e6 + i }))];
  return { ...r, items: l, controls: r.controls.map(c => ({ ...c, index: kept.findIndex(b => b.id === c.index + 1) })) };
};
const topSpeed = (r: BuildResult, t = 2) => {
  const { go, at, set } = drive(L, r);
  go(0.5);
  set({ drive: 1 });
  go(t);
  const a = at();
  go(0.5);
  return (at()[2] - a[2]) / 0.5;
};

describe('improvements', () => {
  it('joins short bricks of one colour and leaves the others alone', async () => {
    const l = set([
      ['3001', at(0, 0, 0)],
      ['3001', at(80, 0, 0)],
      ['3001', at(160, 0, 0), 1],
      ['3007', at(80, 24, 0)],
    ]);
    const ps = await place(l);
    const r = merge(L, l, ps, findConnections(ps));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ part: '3007', color: 4 });
    expect(r[0].ids.sort()).toEqual([1, 2]);
    expect(r[0].m.slice(0, 3)).toEqual([40, 0, 0]);
  });
  it('puts a plate across a weak joint', async () => {
    // a broad foot carries an arm of two long bricks that meet end to end, with one small plate over the gap
    const l = set([
      ...[72, 48, 24, -24].map(y => ['3007', at(0, y, 0)] as [string, Mat]),
      ['3007', at(40, 0, 0)],
      ['3007', at(200, 0, 0)],
      ['3023', at(120, -8, 10)],
      ...Array.from({ length: 20 }, (_, i) => ['3007', at(220, -24 - 24 * i, 0)] as [string, Mat]),
    ]);
    const ps = await place(l);
    await L.ensure(['3710', '3666', '3460', '3020', '3795', '3034']);
    const cs = findConnections(ps);
    const before = selfWeight(ps, cs).interfaces[0].use;
    const r = brace(L, l, ps, cs);
    expect(before).toBeGreaterThan(0.25);
    expect(r).not.toBeNull();
    const more = await place([...l, { ...r!.add, id: 99 }]);
    expect(selfWeight(more, findConnections(more)).interfaces[0].use).toBeLessThan(before * 0.86);
  });
  it('gears a car down: the simulation shows the speed that was promised, and nothing breaks', async () => {
    const r = await build(L, planOffline('red supercar'));
    const l = items(r);
    const copy = JSON.stringify(l);
    const x = await improve(L, l);
    expect(JSON.stringify(l)).toBe(copy); // the original is never touched
    const p = x.list.find(i => i.kind === 'stronger')!;
    expect(p.after.pull!).toBeGreaterThan(p.before.pull! * 1.5);
    expect(p.remove).toHaveLength(4); // both sides alike
    const now = topSpeed(r),
      then = topSpeed(applied(r, p));
    expect(then / now).toBeGreaterThan((p.after.speed! / p.before.speed!) * 0.85);
    expect(then / now).toBeLessThan((p.after.speed! / p.before.speed!) * 1.15);
  }, 60000);
  it('softer shock absorbers sink further, as measured', async () => {
    const r = await build(L, planOffline('off-road car'), {}, { rounds: 1 });
    const x = await improve(L, items(r), { settle });
    const p = x.list.find(i => i.kind === 'shocks')!;
    expect(p.add.every(b => b.part === '76138' && b.color === 71)).toBe(true);
    expect(p.after.press!).toBeGreaterThan(p.before.press! * 1.8);
    expect(p.after.press!).toBeLessThan(0.6);
    // the calculated speed through both differentials is the one it drives at
    const v = topSpeed(r);
    expect(v / x.now.speed!).toBeGreaterThan(0.85);
    expect(v / x.now.speed!).toBeLessThan(1.05);
  }, 60000);
  it('finds parts that lie there twice and loose ones', async () => {
    const l = set([
      ['3001', at(0, 0, 0)],
      ['3001', at(0, 24, 0)],
      ['3001', at(0, 24, 0)],
      ...[48, 72, 96, 120, 144, 168].map(y => ['3001', at(0, y, 0)] as [string, Mat]),
      ['3003', at(400, 168, 0)],
    ]);
    await place(l);
    const x = await improve(L, l);
    expect(x.list.find(i => i.kind === 'double')?.remove).toEqual([3]);
    expect(x.list.find(i => i.kind === 'loose')?.remove).toEqual([10]);
  });
  it('knows that the third gear of a row would lose its partner', async () => {
    const X = (x: number, z: number): Mat => [x, 0, z, 1, 0, 0, 0, 1, 0, 0, 0, 1];
    const l = set([
      ['3648b', X(0, 0)],
      ['3648b', X(60, 0)],
      ['3648b', X(120, 0)],
    ]);
    const ps = await place(l);
    expect(gearSwaps(ps, findConnections(ps))).toEqual([]);
  });
});
describe('what is known about a model', () => {
  it('shares the weight between the wheels and finds the mirror image', async () => {
    const r = await build(L, planOffline('off-road car'), {}, { rounds: 1 });
    const l = items(r);
    const ps = await place(l);
    const x = insight(ps, findConnections(ps), i => l[i - 1].color);
    expect(x.balance!.left).toBeGreaterThan(0.45);
    expect(x.balance!.left).toBeLessThan(0.55);
    expect(x.balance!.front).toBeGreaterThan(0.35);
    expect(x.balance!.front).toBeLessThan(0.6);
    expect(x.symmetry!.share).toBeGreaterThan(0.85);
    expect(x.missing).toEqual([]);
    // without its tyres on one side the weight seems to lie on the other, and the tyres are missed
    const bare = ps.filter(p => !(p.def.role.wheel === 'tyre' && p.m[0] > 0 && p.m[2] > 0));
    expect(insight(bare, findConnections(bare), i => l[i - 1].color).missing.map(m => m.what)).toContain('tyre');
  }, 60000);
  it('measures how far the arms of an excavator can go', async () => {
    const r = await build(L, planOffline('excavator'), {}, { rounds: 1 });
    const l = items(r);
    const ps = await place(l);
    const x = insight(
      ps,
      findConnections(ps),
      i => l[i - 1].color,
      new Map(l.map(b => [b.id, r.groups.find(g => g.id === b.g)?.name ?? ''])),
    );
    const boom = x.reach.find(q => q.name === 'Boom')!;
    expect(boom.back! + boom.forth!).toBeGreaterThan(90);
    expect(boom.back! + boom.forth!).toBeLessThan(330);
    expect(x.reach.some(q => q.back === null && q.forth === null)).toBe(true); // the platform turns all the way
    expect(remarks(x).map(f => f.title)).toContain('Reach: Boom');
  }, 60000);
});
