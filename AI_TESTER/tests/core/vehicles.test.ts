import { describe, expect, it } from 'vitest';
import { qrot } from '../../../src/core/sim/simulation.ts';
import { pos, run } from './help.ts';
import { stand, turned } from './stand.ts';

describe('driving', () => {
  it.each(['red_supercar', 'tank', 'excavator', 'robot'])('[VEH-01] %s drives forward, backward and stops', async n => {
    const { s, c, set, up } = await stand(n);
    const go = (drive: number, t: number) => {
      const f = qrot(s.main(c).rb.rotation(), [0, 0, 1]),
        a = pos(s, c);
      set({ drive });
      run(s, t);
      const b = pos(s, c);
      return (b[0] - a[0]) * f[0] + (b[2] - a[2]) * f[2];
    };
    expect(go(1, 2), 'cm forward').toBeGreaterThan(8);
    set({ drive: 0 });
    run(s, 2);
    const a = pos(s, c);
    run(s, 1);
    const b = pos(s, c);
    expect(Math.hypot(b[0] - a[0], b[2] - a[2]), 'cm rolled in the third second after braking').toBeLessThan(0.5);
    expect(go(-1, 2), 'cm backward').toBeLessThan(-8);
    expect(up(), 'still upright').toBeGreaterThan(0.95);
    expect(c.broken.length, 'broken joints').toBe(0);
    s.free();
  });
  it.each(['red_supercar', 'tank', 'robot'])('[VEH-02] %s turns the way it is steered, equally to both sides', async n => {
    const by = async (turn: number) => {
      const { s, c, set, yaw, up } = await stand(n);
      set({ drive: 0.6, turn });
      const a = yaw();
      run(s, 1.2);
      const d = turned(a, yaw());
      expect(up()).toBeGreaterThan(0.9);
      expect(c.broken.length).toBe(0);
      s.free();
      return d;
    };
    const r = await by(1),
      l = await by(-1);
    expect(r, 'steering right turns clockwise seen from above').toBeLessThan(-0.08);
    expect(l).toBeGreaterThan(0.08);
    expect(Math.abs(r + l) / (Math.abs(r) + Math.abs(l)), 'difference between left and right').toBeLessThan(0.25);
  });
});
