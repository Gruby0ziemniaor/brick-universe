import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { build } from '../../../src/core/ai/build.ts';
import { planOffline } from '../../../src/core/ai/plan.ts';
import { Simulation, type Construct } from '../../../src/core/sim/simulation.ts';
import { floor, inside, library, put, random, run, saved, standing, type Control } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
/** `held`: without floor and weight, as if somebody held the machine in the air; a long arm would push itself off the floor and fall */
const machine = (ps: Placed[], held = false) => {
  const s = new Simulation(held ? 0 : undefined);
  if (!held) floor(s);
  const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
  run(s, 0.5);
  return { s, c };
};
const order = (s: Simulation, c: Construct, k: Control, v: number) => s.setInput(c, k.index, v, k.mode, k.speed);
const DEG = 180 / Math.PI;
/** how far the large pieces of the machine have turned against each other, in degrees: arm, stick, turret; wheels are not looked at */
const turned = (c: Construct, axis: 'arm' | 'turret') =>
  Math.max(
    ...c.mech.hinges
      .filter(h => c.joints[h.id] && (axis === 'turret') === Math.abs(h.axis[1]) > 0.9)
      .filter(h => [h.a, h.b].every(i => c.mech.islands[i].parts.length > 9))
      .map(h => Math.abs(c.hingeAngle[h.id]) * DEG),
  );

describe('moving parts and their own machine', () => {
  it.each([
    ['excavator', 'Boom', 1],
    ['excavator', 'Boom', -1],
    ['excavator', 'Stick', 1],
    ['excavator', 'Stick', -1],
    ['crane', 'Boom', 1],
    ['crane', 'Boom', -1],
  ])('[MEC-06] %s, %s %i: the arm moves, stops at the machine and comes back', async (n, name, dir) => {
    const m = saved(n);
    const { s, c } = machine(await put(L, m.items), n === 'crane' && dir < 0);
    const k = m.controls.find(q => q.name === name)!;
    order(s, c, k, dir);
    let far = 0;
    for (let i = 0; i < 24; i++) {
      run(s, 0.5);
      far = Math.max(far, turned(c, 'arm'));
      expect(inside(s, c), `after ${(i + 1) / 2} s`).toEqual([]);
    }
    expect(far, 'degrees moved').toBeGreaterThan(15);
    expect(s.constructs.length, 'pieces').toBe(1);
    expect(c.broken.length, 'connections that came apart').toBe(0);
    const at = turned(c, 'arm');
    order(s, c, k, -dir);
    run(s, 1.5);
    expect(Math.abs(turned(c, 'arm') - at), 'degrees moved back').toBeGreaterThan(5);
  });
  it.each(['excavator', 'crane', 'tank', 'robot'])(
    '[MEC-07] %s: the upper part turns all the way round, both ways, and touches nothing',
    async n => {
      const m = saved(n);
      const { s, c } = machine(await put(L, m.items));
      const k = m.controls.find(q => q.name === 'Slew')!;
      for (const dir of [1, -1]) {
        order(s, c, k, dir);
        let far = 0;
        const from = c.hingeAngle.slice();
        for (let i = 0; i < 20 && far < 380; i++) {
          run(s, 0.25);
          expect(inside(s, c), `after ${(i + 1) / 4} s`).toEqual([]);
          far = Math.max(
            ...c.mech.hinges
              .filter(h => c.joints[h.id] && Math.abs(h.axis[1]) > 0.9)
              .map(h => Math.abs(c.hingeAngle[h.id] - from[h.id]) * DEG),
          );
        }
        expect(far, 'degrees turned').toBeGreaterThan(360);
      }
    },
  );
  it.each(['excavator', 'crane'])(
    '[MEC-08] %s: twenty seconds of changing orders to all arms at once, nothing passes through the machine',
    async n => {
      const m = saved(n);
      const { s, c } = machine(await put(L, m.items));
      const rnd = random(20);
      const arms = m.controls.filter(q => /Slew|Boom|Stick/.test(q.name));
      for (let i = 0; i < 40; i++) {
        if (i % 5 === 0) for (const k of arms) order(s, c, k, rnd() < 0.2 ? 0 : rnd() < 0.5 ? 1 : -1);
        run(s, 0.5);
        expect(inside(s, c), `after ${(i + 1) / 2} s`).toEqual([]);
      }
      expect(c.broken.length, 'connections that came apart').toBe(0);
    },
  );
  it('[MEC-07] a turret that really is blocked stops, and the program names the parts', async () => {
    const m = saved('robot_blocked'); // made by version 1.0.2: its legs stand one plate too high
    const { s, c } = machine(await put(L, m.items));
    const k = m.controls.find(q => q.name === 'Slew')!;
    order(s, c, k, 1);
    run(s, 3);
    expect(inside(s, c)).toEqual([]);
    expect(turned(c, 'turret'), 'degrees turned').toBeLessThan(60);
    expect(s.motors(c).find(q => q.brick === k.index)!.stopped).toMatch(/Plate .+ would hit .+|.+ would hit Plate .+/);
  });
  it.each(['czołg', 'robot', 'walking mech with cannons'])(
    '[AIC-12] a new "%s" from the AI builder can turn its upper part all the way',
    async wish => {
      const r = await build(L, planOffline(wish, 77), {});
      const { s, c } = machine(await put(L, r.items));
      const k = r.controls.find(q => q.name === 'Slew')!;
      s.setInput(c, k.index, 1, k.mode, k.speed);
      for (let i = 0; i < 20 && turned(c, 'turret') < 370; i++) {
        run(s, 0.25);
        expect(inside(s, c), `after ${(i + 1) / 4} s`).toEqual([]);
      }
      expect(turned(c, 'turret'), 'degrees turned').toBeGreaterThan(360);
    },
  );
});
