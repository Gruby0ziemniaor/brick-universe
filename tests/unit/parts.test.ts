import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});

describe('parts database', () => {
  it('holds the full official library', () => {
    expect(L.rows.length).toBeGreaterThan(14000);
  });
  it('never invents a part', async () => {
    expect(L.has('999999999')).toBe(false);
    expect(L.get('not-a-part')).toBeUndefined();
    expect(await L.ensure(['999999999'])).toEqual(['999999999']);
  });
  it('follows renamed part numbers', () => {
    const from = Object.keys(L.alias).find(k => L.resolve(k))!;
    expect(L.resolve(from)).toBeTruthy();
    expect(L.resolve(from)).not.toBe(from);
  });
  it.each([
    ['3001', 80, 24, 40, 8],
    ['3003', 40, 24, 40, 4],
    ['3024', 20, 8, 20, 1],
    ['3031', 80, 8, 80, 16],
  ] as const)('%s has the right body size and stud count', (id, x, y, z, studs) => {
    const d = L.must(id);
    expect([d.bd[3] - d.bd[0], d.bd[4] - d.bd[1], d.bd[5] - d.bd[2]].map(Math.round)).toEqual([x, y, z]);
    expect(d.con.filter(c => c.k === 'c' && c.g === 'M' && c.len <= 5 && c.s?.[0][0] === 'R').length).toBe(studs);
  });
  it.each([
    ['3001', 2.3],
    ['3003', 1.2],
    ['3005', 0.43],
    ['3020', 1.3],
    ['32524', 1.7],
    ['2780', 0.19],
  ])('%s weighs about what the real part does', (id, g) => {
    const m = L.must(id as string).mass;
    expect(m).toBeGreaterThan((g as number) * 0.75);
    expect(m).toBeLessThan((g as number) * 1.3);
  });
  it('knows mechanical roles', () => {
    expect(L.must('3649').role.gear?.teeth).toBe(40);
    expect(L.must('4716').role.gear?.kind).toBe('worm');
    expect(L.must('99499').role.motor?.stall).toBe(18);
    expect(L.must('44309').role.wheel).toBe('tyre');
    expect(L.must('2780').role.pin).toBe('friction');
    expect(L.must('3673').role.pin).toBe('free');
  });
  it('finds parts by words, size and number', () => {
    expect(
      L.search('brick 2 x 4')
        .slice(0, 5)
        .map(r => r.id),
    ).toContain('3001');
    expect(L.search('3001')[0].id).toBe('3001');
    expect(L.search('zzzz qqqq').length).toBe(0);
  });
  it('loads a rarely used part on demand', async () => {
    const r = L.rows.find(r => r.shard > 100)!;
    expect(await L.ensure([r.id])).toEqual([]);
    expect(L.get(r.id)!.mesh.idx.length).toBeGreaterThan(0);
  });
});
