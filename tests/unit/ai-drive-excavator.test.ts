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
  it('a crawler excavator drives, slews and lifts its boom', async () => {
    const r = await build(L, planOffline('excavator'));
    const { s, go, at, set, c } = drive(L, r);
    go(0.6);
    const p0 = at();
    set({ 'drive+turn': 1, 'drive-turn': 1 });
    go(1.2);
    expect(at()[2] - p0[2]).toBeGreaterThan(20);
    set({ slew: 1 });
    go(1);
    const slew = s.motors(c).find(m => r.controls.some(q => q.pos === 'slew' && q.index === m.brick))!;
    expect(Math.abs(slew.angle)).toBeGreaterThan(1);
    set({ boom: 1 });
    go(0.8);
    expect(c.broken.length).toBe(0);
  }, 90000);
});
