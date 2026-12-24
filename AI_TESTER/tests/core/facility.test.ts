import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { DISTANCE, LabRun, TESTS, type LabReport, type TestId } from '../../../src/core/lab/lab.ts';
import { Channel, Flood, type FloodKind } from '../../../src/core/lab/water.ts';
import { Simulation } from '../../../src/core/sim/simulation.ts';
import { library, put, ROT, saved } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
/** runs a test and lets the caller look at every step */
const go = async (
  ps: Placed[],
  id: TestId,
  params: Record<string, number>,
  each?: (r: LabRun, s: Simulation) => void,
): Promise<LabReport> => {
  const s = new Simulation();
  const r = new LabRun(s, ps, findConnections(ps), [], id, params);
  s.afterStep = () => each?.(r, s);
  for (let n = 0; n < 40_000 && !r.done; n++) {
    s.step();
    if (n % 20 === 0) await new Promise(q => setImmediate(q));
  }
  const rep = r.report;
  r.stop();
  s.free();
  if (!rep) throw new Error(`${id} did not finish`);
  return rep;
};
const row = (r: LabReport, k: string) => r.rows.find(x => x[0] === k)?.[1] ?? '';
const value = (r: LabReport, k: string) => parseFloat(row(r, k).replace(/,/g, ''));
/** a small loose-jointed block of bricks, 6.4 cm long, that gives short tests */
const block = () =>
  put(
    L,
    [0, 1, 2, 3].flatMap(c =>
      (c % 2 ? [-20, 20] : [-20, 20]).map(x => ({ part: '3001', m: [x, -c * 24, 0, ...(c % 2 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : ROT)] })),
    ),
  );

describe('testing facility', () => {
  it.each(DISTANCE.map((m, i) => [m, i]))(
    '[LAB-08] crash: %d m of track lie before the wall and all of it is driven',
    async (m, i) => {
      const ps = await block();
      let z0 = NaN,
        nose = NaN,
        half = 0,
        last = 0,
        jump = 0,
        hit = NaN;
      const r = await go(ps, 'crash', { distance: i, speed: 4 }, (q, s) => {
        const z = s.main(q.c).rb.worldCom().z;
        if (Number.isNaN(z0)) {
          z0 = last = z;
          nose = q.track!.start - z;
          half = q.size[2] / 2;
          expect(q.track!.end - q.track!.start).toBeCloseTo(m * 100, 3);
        }
        if (!q.moment) jump = Math.max(jump, Math.abs(z - last));
        else if (Number.isNaN(hit)) hit = z - z0;
        last = z;
      });
      expect(nose, 'the nose stands on the start line').toBeCloseTo(half, 1);
      expect(jump, 'largest way in one step, cm: nothing is moved by hand').toBeLessThan((4 * 100) / 240 + 0.2);
      expect(hit, 'way at the moment of the blow, cm').toBeGreaterThan(m * 100 - 6);
      expect(hit).toBeLessThan(m * 100 + 2);
      expect(value(r, 'Speed at impact')).toBeCloseTo(4, 0);
    },
    90_000,
  );

  it('[LAB-09] crash: the energy fits the speed, and a faster car takes more damage', async () => {
    const m = saved('house');
    const ps = await put(L, m.items);
    const kg = ps.reduce((q, p) => q + p.def.mass, 0) / 1000;
    const a = await go(ps, 'crash', { speed: 1 }),
      b = await go(ps, 'crash', { speed: 4 });
    for (const r of [a, b]) {
      const v = value(r, 'Speed at impact');
      expect(value(r, 'Energy at impact') / (0.5 * kg * v * v)).toBeGreaterThan(0.95);
      expect(value(r, 'Energy at impact') / (0.5 * kg * v * v)).toBeLessThan(1.05);
    }
    expect(b.broken).toBeGreaterThan(a.broken);
  }, 100_000);

  it('[LAB-10] head-on with a twin is as hard as a wall at the same speed', async () => {
    const ps = await put(L, saved('house').items);
    const w = await go(ps, 'crash', { speed: 2, obstacle: 1 }),
      t = await go(ps, 'collision', { speed: 2, other: 0 });
    expect(value(t, 'Closing speed')).toBeCloseTo(4, 0);
    expect(value(t, 'Energy at impact') / value(w, 'Energy at impact')).toBeCloseTo(2, 0);
    // the same energy per model: the same order of damage
    expect(t.broken).toBeGreaterThan(w.broken * 0.25);
    expect(t.broken).toBeLessThan(w.broken * 4 + 20);
  }, 110_000);

  it.each([0, 1, 2, 3, 4] as FloodKind[])('[LAB-11] flood %d: the water reaches every corner of the hall', kind => {
    const R = 420;
    const f = new Flood(new Channel(kind, { depth: 20, current: 40, waves: kind === 4 ? 6 : 0, time: 20, from: -R, to: R }), 110);
    let first = 0;
    for (let n = 0; n < 120 * 20; n++) {
      f.step(1 / 120);
      if (!first && f.at(0, 0).h > 0.5) first = n / 120;
      if (n === 30) expect(f.at(0, 0).h, 'dry before the front comes').toBe(0);
    }
    expect(first, 'the front needs time for the way').toBeGreaterThan(0.6);
    let min = Infinity,
      max = 0;
    for (let x = 1 - R; x < R; x += 17)
      for (let z = 1 - R; z < R; z += 17) {
        const h = f.at(x, z).h;
        min = Math.min(min, h);
        max = Math.max(max, h);
      }
    expect(min, 'shallowest place, cm').toBeGreaterThan(kind === 4 ? 11 : 15);
    expect(max, 'deepest place, cm').toBeLessThan(kind === 4 ? 32 : 27);
  });
  it('[LAB-12] flood: water is neither made nor lost, piles up before an obstacle and flows round it', () => {
    const still = new Channel(1, { depth: 20, current: 0, waves: 0, time: 12, from: -420, to: 420 });
    const f = new Flood(new Channel(3, { depth: 20, current: 150, waves: 0, time: 12, from: -300, to: 300 }), 110, 80);
    for (let i = 34; i < 46; i++) for (let j = 34; j < 46; j++) f.block[i * 80 + j] = 0.95;
    let before = 0,
      behind = 0,
      beside = 0,
      lee = 0;
    for (let n = 0; n < 240; n++) f.step(1 / 120);
    for (let n = 0; n < 60; n++) {
      f.step(1 / 120);
      before += f.at(0, -20).h / 60;
      behind += f.at(0, 20).h / 60;
      const s = f.at(24, 0);
      beside += (Math.hypot(s.vx, s.vz) * s.h) / 60;
      const o = f.at(0, 20);
      lee += (Math.hypot(o.vx, o.vz) * o.h) / 60;
    }
    expect(before, 'level before and behind').toBeGreaterThan(behind + 2);
    expect(beside, 'the stream goes round').toBeGreaterThan(lee * 2);
    // a long still hall comes to rest at the level that was asked for
    for (let n = 0; n < 120 * 40; n++) still.step(1 / 120);
    const h = [...still.depth];
    expect(Math.min(...h)).toBeGreaterThan(18.5);
    expect(Math.max(...h)).toBeLessThan(21.5);
  });
  it('[LAB-18] flood: a dam that breaks gives the profile of the exact solution', () => {
    // Ritter 1892: water of depth H behind a dam at x = 0, dry floor before it: h = (2·√(gH) − x/t)² / 9g between −√(gH)·t and 2·√(gH)·t
    const H = 20,
      T = 0.8,
      c0 = Math.sqrt(981 * H);
    const c = new Channel(1, { depth: 0, current: 0, waves: 0, time: 12, from: -600, to: 600, gully: 0 });
    for (let i = 0; i < c.n; i++) c.depth[i] = (i + 0.5) * c.cell < 600 ? H : 0;
    for (let n = 0; n < 120 * T; n++) c.step(1 / 120);
    let err = 0,
      n = 0;
    for (let x = -250; x < 2 * c0 * T; x += 4) {
      const exact = x < -c0 * T ? H : (2 * c0 - x / T) ** 2 / (9 * 981);
      err += Math.abs(c.at(x).h - exact);
      n++;
    }
    expect(err / n, 'mean error, cm').toBeLessThan(0.6);
    expect(c.at(2 * c0 * T + 20).h, 'nothing runs faster than theory allows').toBe(0);
  });
  it('[LAB-13] flood: a hollow model floats, a filled one goes down', async () => {
    const ps = await put(L, saved('house').items);
    const dry = await go(ps, 'flood', { depth: 40, kind: 1, time: 8, current: 0, waves: 0, leak: 0, quality: 0 });
    const wet = await go(ps, 'flood', { depth: 40, kind: 1, time: 40, current: 0, waves: 0, leak: 2, quality: 0 });
    expect(row(dry, 'Floats from')).toMatch(/cm/);
    expect(value(dry, 'Highest water')).toBeGreaterThan(36);
    expect(value(wet, 'Water got into')).toBeGreaterThan(60);
    expect(wet.headline).toMatch(/sank|sunk|filled/i);
  }, 110_000);

  it.each([0, 1])(
    '[LAB-14] no test lets anything fall through the floor or out of the hall (place %d)',
    async env => {
      const ps = await block();
      for (const t of TESTS) {
        let low = Infinity,
          far = 0,
          floor = 0;
        let n = 0;
        await go(ps, t.id, { env, time: 8, hail: 10, distance: 0, speed: t.id === 'crash' ? 8 : 3 }, (r, s) => {
          if (n++ % 8) return;
          floor = r.room.floor;
          s.world.forEachRigidBody(b => {
            if (!b.isDynamic()) return;
            const p = b.translation();
            low = Math.min(low, p.y - floor);
            if (!env) far = Math.max(far, Math.abs(p.x) - r.room.half, p.z - r.room.z1, r.room.z0 - p.z);
          });
        });
        // a test that does not suit the model ends before the first step
        if (low < Infinity) expect(low, `${t.id}: lowest point, cm above the floor`).toBeGreaterThan(-1);
        expect(far, `${t.id}: way behind a wall, cm`).toBeLessThan(1);
      }
    },
    110_000,
  );

  it('[LAB-15] suspension track: shock absorbers work, a stiff model is told that it has none', async () => {
    const r = await go(await put(L, saved('red_supercar').items), 'rough', { course: 2, quality: 0 });
    expect(row(r, 'Suspension')).toMatch(/none/);
  }, 90_000);
  it('[LAB-16] durability: more load wears a joint out sooner', async () => {
    const ps = await put(L, saved('house').items);
    const few = await go(ps, 'durability', { load: 0.5, cycles: 3 });
    const heavy = await go(ps, 'durability', { load: 50, cycles: 3 });
    expect(few.verdict).toBe('held');
    expect(heavy.verdict).not.toBe('held');
  }, 90_000);
  it('[LAB-20] load: the plate stays on top of a pitched roof', async () => {
    const ps = await put(L, saved('house').items);
    let side = 0,
      low = Infinity,
      top = 0;
    const r = await go(ps, 'load', { max: 5 }, q => {
      const p = q.props.find(x => x.kind === 'press')!;
      const t = p.rb.translation();
      side = Math.max(side, Math.hypot(t.x, t.z));
      top = Math.max(top, t.y);
      low = Math.min(low, t.y);
    });
    expect(side, 'way of the plate to the side, cm').toBeLessThan(0.1);
    expect(top - low, 'way down before the roof carries it, cm').toBeLessThan(6);
    expect(value(r, 'Carries at least')).toBeGreaterThan(0.5);
  }, 60_000);
  it.each([
    ['offroad', 'crash', 4, { speed: 4 }],
    ['tank', 'drop', Math.sqrt(2 * 9.81 * 1), { height: 100 }],
  ] as const)(
    '[LAB-21] %s, %s: no force is higher than the momentum of the model allows',
    async (model, id, v, params) => {
      const ps = await put(L, saved(model).items);
      const r = await go(ps, id, params);
      const kg = ps.reduce((q, p) => q + p.def.mass, 0) / 1000;
      expect(r.broken, 'something breaks').toBeGreaterThan(50);
      // stopped and thrown back at full speed within one step of 1/240 s: harder is not possible
      expect(r.peakForce).toBeLessThan(kg * 2 * v * 240 + kg * 9.81);
      expect(r.peakForce).toBeGreaterThan(kg * 9.81);
    },
    170_000,
  );
  it('[LAB-17] the numbers in the report are the numbers of the simulation', async () => {
    const ps = await block();
    let v = 0;
    const r = await go(ps, 'crash', { speed: 5, distance: 0 }, (q, s) => {
      if (q.time > 0.05) v = Math.max(v, Math.hypot(...(Object.values(s.main(q.c).rb.linvel()) as number[])) / 100);
    });
    expect(value(r, 'Highest speed')).toBeCloseTo(v, 1);
    expect(r.more?.map(m => m.name)).toContain('Acceleration');
    const speed = r.curve;
    expect(speed.name).toBe('Speed');
    expect(Math.max(...speed.pts.map(p => p[1]))).toBeCloseTo(5, 0);
    expect(speed.pts[0][1], 'starts from rest').toBeLessThan(0.5);
    expect(r.setup?.find(x => x[0] === 'Distance to the wall')?.[1]).toBe('5 m');
  }, 60_000);
});
