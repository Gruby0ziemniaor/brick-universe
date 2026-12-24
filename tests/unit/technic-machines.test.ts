import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import { drive } from '../drive.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { notTechnic } from '../../src/core/parts/technic.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build } from '../../src/core/ai/build.ts';
import { initPhysics } from '../../src/core/sim/simulation.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});
const made = async (text: string) => {
  const r = await build(L, planOffline(text, 1, true));
  // the promise of the mode: not one brick or plate, nothing that overlaps, nothing that lies there loose, no seized gears
  expect([
    ...notTechnic(
      r.items.map(i => i.part),
      L,
    ).keys(),
  ]).toEqual([]);
  expect(r.items.filter(i => /^(Brick|Plate|Tile|Slope)/.test(L.must(i.part).name))).toEqual([]);
  expect(r.checks).toMatchObject({ clashes: 0, pieces: 1, gearsLocked: 0 });
  expect(r.checks.worstUse).toBeLessThan(0.6);
  return r;
};
describe('constructions made only of Technic', () => {
  it.each(['czerwony supersamochód', 'wyścigówka 4x4', 'terenówka', 'pickup z miękkim zawieszeniem', 'wywrotka', 'traktor'])(
    'a %s drives and steers',
    async text => {
      const r = await made(text);
      const { go, at, set, yaw, c } = drive(L, r);
      go(0.5);
      const p0 = at();
      set({ drive: 1 });
      go(1.2);
      expect(at()[2] - p0[2]).toBeGreaterThan(15);
      const y0 = yaw();
      set({ drive: 1, turn: 1 });
      go(1);
      expect(Math.abs(yaw() - y0)).toBeGreaterThan(8);
      expect(c.broken.length).toBe(0);
    },
    120000,
  );
  it.each(['koparka', 'dźwig', 'czołg', 'robot', 'spychacz'])(
    'a %s runs on its tracks and turns on the spot',
    async text => {
      const r = await made(text);
      const { go, at, set, yaw, c } = drive(L, r);
      expect(c.mech.belts.length).toBe(2);
      go(0.4);
      const p0 = at();
      set({ drive: 1 });
      go(0.8);
      expect(at()[2] - p0[2]).toBeGreaterThan(6);
      set({ turn: 1 });
      const y0 = yaw();
      go(0.8);
      expect(Math.abs(yaw() - y0)).toBeGreaterThan(10);
      expect(c.broken.length).toBe(0);
    },
    120000,
  );
  // every control on its own: the rod of its actuator has to move the arm there and back
  const arms: [string, string, number][] = [
    ['koparka', 'Boom', 6],
    ['koparka', 'Stick', 6],
    ['koparka', 'Bucket', 15],
    ['dźwig', 'Boom', 6],
    ['czołg', 'Gun', 2],
    ['robot', 'Gripper', 8],
    ['spychacz', 'Blade', 2],
    ['wywrotka', 'Bed', 20],
  ];
  it.each(arms)(
    'a %s: the actuator "%s" moves its arm by at least %d degrees and back',
    async (text, name, least) => {
      const r = await made(text);
      const { s, c, go, set } = drive(L, r);
      const q = r.controls.find(k => k.name === name)!;
      go(0.3);
      const pose = () => c.mech.rams.map(m => (c.hingeAngle[m.main] * 180) / Math.PI);
      const a = pose();
      const far = (b: number[]) => Math.max(...b.map((v, i) => Math.abs(v - a[i])));
      // one of both directions is blocked, because the rod starts all the way in or out
      let most = 0,
        way = 1;
      for (const w of [1, -1]) {
        set({ [String(q.pos)]: w });
        go(2);
        if (far(pose()) > most) [most, way] = [far(pose()), w];
        if (most > least) break;
      }
      expect(most).toBeGreaterThan(least);
      set({ [String(q.pos)]: -way });
      go(1.8);
      expect(far(pose())).toBeLessThan(most * 0.8);
      expect(c.broken.length).toBe(0);
      s.free();
    },
    120000,
  );
  it('the arm on a stand turns and does not tip over', async () => {
    const r = await made('ramię robota');
    const { s, c, go, set } = drive(L, r);
    go(0.3);
    set({ slew: 1 });
    go(1.5);
    const i = r.controls.find(k => k.name === 'Slew')!.index;
    expect(Math.abs(s.motors(c).find(m => m.brick === i)!.angle)).toBeGreaterThan(1);
    expect(c.broken.length).toBe(0);
  }, 60000);
  it('a motorcycle rides on its chain', async () => {
    const r = await made('motocykl');
    const { c, go, at, set } = drive(L, r);
    expect(c.mech.belts.length).toBe(1);
    go(0.4);
    const z = at()[2];
    set({ drive: 1 });
    go(1.2);
    expect(at()[2] - z).toBeGreaterThan(30);
    expect(at()[1]).toBeGreaterThan(7);
  }, 60000);
  it('the gear levers of the gearbox give three speeds', async () => {
    const r = await made('skrzynia biegów');
    const { s, c, go } = drive(L, r);
    const ctl = (n: string) => r.controls.find(k => k.name === n)!.index;
    const axle = (tag: string) => {
      const g = r.groups.find(q => q.name === tag)!.id;
      return c.mech.hinges.findIndex(h =>
        [h.a, h.b].some(i => c.mech.islands[i].parts.some(p => r.items[p.id].g === g && L.must(r.items[p.id].part).role.axle)),
      );
    };
    const [a, b] = [axle('Input shaft'), axle('Output shaft')];
    const ratio = () => {
      go(1);
      const x = [c.hingeAngle[a], c.hingeAngle[b]];
      go(0.4);
      return (c.hingeAngle[b] - x[1]) / (c.hingeAngle[a] - x[0]);
    };
    s.setInput(c, ctl('Input'), 1, 'speed', 1);
    const press = (n: string, v: number) => {
      for (let i = 0; i < 2; i++) {
        s.setInput(c, ctl(n), v, 'speed', 1);
        go(0.1);
        s.setInput(c, ctl(n), 0, 'speed', 1);
        go(0.1);
      }
    };
    expect(ratio()).toBeCloseTo(0.6, 1);
    press('Lever 2', 1);
    expect(ratio()).toBeCloseTo(1, 1);
    press('Lever 1', -1);
    expect(ratio()).toBeCloseTo(1.667, 1);
  }, 60000);
  it('the crankshaft moves the four pistons, two up and two down', async () => {
    const r = await made('silnik tłokowy');
    const { s, c, go, set } = drive(L, r);
    expect(c.mech.pistons.length).toBe(4);
    const heights = () =>
      c.links.filter(l => l.t.piston).map(l => s.linkShape(l).find(q => L.must(r.items[q.id].part).id === '2851')!.m[1]);
    set({ spin: 1 });
    const seen: number[][] = [];
    for (let i = 0; i < 30; i++) {
      go(0.05);
      seen.push(heights());
    }
    for (let k = 0; k < 4; k++) {
      const v = seen.map(h => h[k]);
      // a crank of half a module lifts by one module, 20 units
      expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(17);
      expect(Math.max(...v) - Math.min(...v)).toBeLessThan(21);
    }
    for (const h of seen) expect(Math.abs(h[0] - h[2])).toBeLessThan(0.5);
  }, 60000);
  it('the pump jack turns its crank and rocks its beam', async () => {
    const r = await made('kiwon');
    const { c, go, set } = drive(L, r);
    set({ spin: 1 });
    const y: number[] = [];
    const beam = r.items.findIndex(i => r.groups.find(g => g.id === i.g)?.name === 'Walking beam' && L.must(i.part).id === '32278');
    for (let i = 0; i < 30; i++) {
      go(0.1);
      const q = c.partBody.get(beam)!.body.rb.rotation();
      y.push((2 * Math.atan2(Math.hypot(q.x, q.y, q.z), q.w) * 180) / Math.PI);
    }
    expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(5);
    expect(c.broken.length).toBe(0);
  }, 60000);
  it('refuses what cannot be made of Technic instead of using bricks', async () => {
    const p = planOffline('dom z dwoma piętrami', 1, true);
    expect(p.refused).toBeTruthy();
    await expect(build(L, p)).rejects.toThrow(/TECHNIC ONLY/);
  });
});
