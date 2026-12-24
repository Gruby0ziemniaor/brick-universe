import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build } from '../../src/core/ai/build.ts';
import { bindControl, gearsOf } from '../../src/core/model/model.ts';
import { followers } from '../../src/core/control/control.ts';
import { Automatic, motorFor } from '../../src/core/control/automatic.ts';
import { findConnections } from '../../src/core/connect/connect.ts';
import { initPhysics, Simulation, SURFACES } from '../../src/core/sim/simulation.ts';
import * as trials from '../../src/core/engineer/trials.ts';
import { subjectOf } from '../subject.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});

describe('one lever for a whole gearbox', () => {
  it('six speeds turn the output as their teeth say, evenly spaced', async () => {
    const t = await subjectOf(L, 'skrzynia sześciobiegowa');
    const r = (await trials.gears(t, {}))!;
    expect(r.verdict).toBe('passed');
    const v = Object.values(r.figures);
    expect(v.length).toBe(6);
    const steps = v.slice(1).map((x, i) => x / v[i]);
    for (const s of steps) {
      expect(s).toBeGreaterThan(1.3);
      expect(s).toBeLessThan(2.3);
    }
  }, 60000);

  it('the rings that only follow are not offered as levers of their own', async () => {
    const t = await subjectOf(L, 'supersamochód z pięciobiegową automatyczną skrzynią');
    const lever = t.controls.find(k => k.gears)!;
    expect(lever.gears!.length).toBe(5);
    const f = followers(t.controls);
    expect(f.size).toBeGreaterThan(0);
    expect(f.has(lever.brick)).toBe(false);
  }, 60000);

  it('an automatic gearbox starts low, goes up when the motor runs freely, and back when it stands', async () => {
    const r = await build(L, planOffline('supersamochód z czterobiegową automatyczną skrzynią', 1, true));
    const ps = r.items.map((b, id) => ({ id, def: L.must(b.part), m: b.m }));
    const controls = r.controls.map(c => bindControl(c, i => i));
    const lever = controls.find(k => k.gears)!,
      motor = motorFor(controls)!;
    const s = new Simulation();
    s.addFloor(SURFACES.asphalt);
    const c = s.addConstruct(ps, findConnections(ps), [0, 6, 0], { breakable: true });
    const auto = new Automatic();
    const seen: number[] = [];
    const run = (t: number, drive: number) => {
      for (const k of controls.filter(k => !k.gears && k.pos?.includes('drive')))
        s.setInput(c, k.brick, drive * (k.invert ? -1 : 1), k.mode, k.speed);
      for (let i = 0; i < t * 240; i++) {
        s.step();
        if (i % 4 === 0) seen.push(auto.step(s, c, lever.gears!, motor, 4 / 240));
      }
    };
    run(0.8, 0);
    expect(seen.at(-1)).toBe(0);
    run(5, 1);
    expect(Math.max(...seen)).toBeGreaterThanOrEqual(1);
    // one speed after the other, never a jump
    for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i] - seen[i - 1])).toBeLessThanOrEqual(1);
    run(3, 0);
    expect(seen.at(-1)).toBe(0);
    expect(c.broken.length).toBe(0);
  }, 120000);

  it('a lever from a damaged file is dropped', () => {
    const known = (n: number) => n < 5;
    expect(gearsOf([[[1, 1]], [[1, -1]]], known).gears).toBeTruthy();
    for (const bad of [undefined, 'x', [], [[[1, 4]]], [[[9, 1]]], [[['1', 1]]], [[]]])
      expect(gearsOf(bad, known).gears, JSON.stringify(bad)).toBeUndefined();
  });
});
