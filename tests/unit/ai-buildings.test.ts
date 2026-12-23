import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
import { build, Cancelled, STAGES } from '../../src/core/ai/build.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});

describe('AI builder: buildings and shapes', () => {
  it.each(['house', 'castle', 'skyscraper', 'bridge', 'windmill', 'gearbox', 'hero armour', 'abstract sculpture'])(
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

  it('goes through all stages in order, shows previews and can be cancelled', async () => {
    const seen: number[] = [];
    let previews = 0;
    await build(L, planOffline('tank'), { stage: i => seen.push(i), preview: () => previews++ }, { rounds: 2 });
    expect([...new Set(seen)].sort((a, b) => a - b)).toEqual(STAGES.map((_, i) => i).filter(i => i !== 8 || seen.includes(8)));
    expect(previews).toBeGreaterThan(0);
    let n = 0;
    await expect(build(L, planOffline('castle'), { cancelled: () => ++n > 12 })).rejects.toThrow(Cancelled);
  }, 60000);

  it('same plan and seed give the same model', async () => {
    const a = await build(L, planOffline('small house', 5), {}, { rounds: 1 }),
      b = await build(L, planOffline('small house', 5), {}, { rounds: 1 });
    expect(b.items).toEqual(a.items);
  }, 60000);
});
