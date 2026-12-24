/** LEGO Technic: the strength of real parts, and what the program says about machines. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { analyse } from '../../../src/core/analysis/report.ts';
import { findings } from '../../../src/core/analysis/findings.ts';
import { aabb, at } from '../../../src/core/math.ts';
import { library, put } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
describe('suspension', () => {
  it('[SUS-08] the grey and the yellow shock absorber have the strength that builders measured', async () => {
    await L.ensure(['76138', '76537']);
    const grams = (id: string) => {
      const s = L.must(id).role.spring!;
      return (s.k * (s.preload + s.travel) * 0.04) / 0.00981;
    };
    expect(grams('76138'), 'grey').toBeGreaterThan(430);
    expect(grams('76138'), 'grey').toBeLessThan(650);
    expect(grams('76537'), 'yellow').toBeGreaterThan(1050);
    expect(grams('76537'), 'yellow').toBeLessThan(1350);
  });
  it('[SUS-09] a model whose wheels are not all at the same height leans onto them', async () => {
    const ps = await put(L, [
      { part: '3001', m: at(0, -60, 0) },
      ...[-1, 1].flatMap(s => [
        { part: '3483', m: at(s * 80, 0, 200) },
        { part: '3483', m: at(s * 80, -12, -200) },
      ]),
    ]);
    // the bare shape of a tyre lies in the plane of its turning; both pairs stand on their treads
    const y = ps.slice(1).map(p => aabb(p.m, p.def.bd)[4]);
    expect(Math.max(...y) - Math.min(...y)).toBeCloseTo(12, 1);
    const r = analyse(ps);
    expect(r.stability!.stable, 'it has a wheel at every corner').toBe(true);
    expect(r.stability!.lean, 'atan(12 / 400)').toBeCloseTo(1.72, 1);
    expect(findings(r).some(f => f.title === 'Falls over')).toBe(false);
  });
});
