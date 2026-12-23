import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build } from '../../src/core/ai/build.ts';
import { initPhysics } from '../../src/core/sim/simulation.ts';
import { drive } from '../drive.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await initPhysics();
});

describe('generated vehicles in physics', () => {
  it('a car drives forward, steers right and stays in one piece', async () => {
    const r = await build(L, planOffline('red supercar'));
    const { go, at, yaw, set, c } = drive(L, r);
    go(0.6);
    const p0 = at();
    set({ drive: 1 });
    go(1.4);
    const p1 = at();
    expect(p1[2] - p0[2]).toBeGreaterThan(80);
    const y0 = yaw();
    set({ drive: 0.6, turn: 1 });
    go(0.6); // with full lock the car needs little more than a second for half a circle
    expect(yaw() - y0).toBeLessThan(-30);
    expect(c.broken.length).toBe(0);
    expect(c.unsolved).toBe(0);
  }, 90000);
});
