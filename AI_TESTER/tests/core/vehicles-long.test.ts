import { describe, expect, it } from 'vitest';
import { pos, run } from './help.ts';
import { stand } from './stand.ts';

describe('driving for a long time', () => {
  it('[VEH-03] full power for thirty seconds with changing orders: nothing breaks, nothing becomes invalid', async () => {
    const { s, c, set, up } = await stand('red_supercar');
    const orders: Record<string, number>[] = [
      { drive: 1 },
      { drive: 1, turn: 1 },
      { drive: -1 },
      { drive: 1, turn: -1 },
      { drive: -1, turn: 1 },
      { drive: 0, turn: 1 },
    ];
    for (let i = 0; i < 30; i++) {
      set(orders[i % orders.length]);
      run(s, 1);
      expect(pos(s, c).every(Number.isFinite)).toBe(true);
    }
    expect(up()).toBeGreaterThan(0.9);
    expect(c.broken.length).toBe(0);
    s.free();
  });
});
