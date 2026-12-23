import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build } from '../../src/core/ai/build.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});

describe('AI builder: machines', () => {
  it.each(['plane', 'cargo ship', 'excavator', 'police car', 'bus', 'mech suit'])(
    '%s is one sound piece',
    async text => {
      const r = await build(L, planOffline(text), {}, { rounds: 1 });
      expect(r.checks).toMatchObject({ clashes: 0, pieces: 1, gearsLocked: 0 });
      expect(r.checks.parts).toBeGreaterThan(20);
      expect(r.checks.leftOut / r.checks.parts).toBeLessThan(0.08);
      for (const c of r.controls) expect(L.must(r.items[c.index].part).role.motor).toBeTruthy();
    },
    60000,
  );
});
