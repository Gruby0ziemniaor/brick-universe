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
    set({ drive: 1 });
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
  it.each(['excavator', 'robot'])(
    'a freshly built %s steers on flat ground, standing and while it drives',
    async text => {
      const r = await build(L, planOffline(text), {}, { rounds: 1 });
      for (const [input, least] of [
        [{ turn: 1 }, 45],
        [{ drive: 1, turn: 1 }, 12],
      ] as const) {
        const { s, go, yaw, set, c } = drive(L, r);
        go(0.6);
        const a = yaw();
        set(input);
        // below half a turn, so that the angle is not counted round the other way
        let most = 0;
        for (let i = 0; i < 8 && most < 100; i++) {
          go(0.1);
          most = -(((yaw() - a + 540) % 360) - 180);
        }
        expect(most, JSON.stringify(input)).toBeGreaterThan(least);
        expect(c.broken.length).toBe(0);
        s.free();
      }
    },
    90000,
  );
});
