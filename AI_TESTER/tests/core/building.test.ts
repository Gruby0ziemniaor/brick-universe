import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { SceneIndex, snap, type SnapResult } from '../../../src/core/connect/snap.ts';
import { Model } from '../../../src/core/model/model.ts';
import type { V3 } from '../../../src/core/math.ts';
import { clashes, library, one, random, ROT } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
  await L.ensure(COMMON);
});
const COMMON = [
  '3001',
  '3003',
  '3004',
  '3005',
  '3010',
  '3020',
  '3021',
  '3022',
  '3023',
  '3024',
  '3032',
  '3068b',
  '3069b',
  '3040b',
  '3039',
  '3701',
  '32524',
  '6141',
];

describe('parts library', () => {
  it('[LIB-01] every row has a name, a category, a size and a weight, and no number twice', () => {
    expect(L.rows.length).toBeGreaterThan(14_000);
    expect(new Set(L.rows.map(r => r.id)).size).toBe(L.rows.length);
    // a sticker is flat, so one side may be zero, never two
    const bad = L.rows.filter(
      r => !r.name.trim() || !r.cat || !(r.mass > 0) || r.size.filter(v => v > 0).length < 2 || r.size.some(v => !(v >= 0 && v < 5000)),
    );
    expect(bad.map(r => `${r.id} ${r.name} ${r.size} ${r.mass}`).slice(0, 10)).toEqual([]);
  });
  it('[LIB-02] a part that is not in the database is never made up', async () => {
    for (const id of ['99999999', 'not-a-part', '', '../../etc/passwd', '__proto__', 'constructor', 'toString']) {
      expect(L.resolve(id), id).toBeUndefined();
      expect(L.get(id), id).toBeUndefined();
      expect(await L.ensure([id]), id).toEqual([id]);
    }
    expect(() => L.must('99999999')).toThrow(/not in the verified/);
  });
  it('[LIB-03] search finds the part by number, name and size, best match first', () => {
    expect(L.search('3001')[0].id).toBe('3001');
    expect(L.search('brick 2 x 4')[0].id).toBe('3001');
    expect(L.search('BRICK 2x4')[0].id).toBe('3001');
    expect(
      L.search('plate 1x1')
        .slice(0, 5)
        .map(r => r.id),
    ).toContain('3024');
    expect(L.search('technic beam 5')[0].id, 'technic beam 5').toBe('32316');
    expect(L.search('plate 6 x 8')[0].id, 'plate 6 x 8').toBe('3036');
    expect(L.search('zzzzqqq')).toEqual([]);
    for (const q of ['(', '[', '\\', '*', '.+', '%', '"', '<b>', '   ', '\u0000', 'ł', '🙂']) expect(() => L.search(q), q).not.toThrow();
  });
  it('[LIB-04] known bricks have their real size', () => {
    for (const [id, w, h, d] of [
      ['3001', 80, 24, 40],
      ['3003', 40, 24, 40],
      ['3010', 80, 24, 20],
      ['3020', 80, 8, 40],
      ['3024', 20, 8, 20],
      ['3032', 120, 8, 80],
    ] as const) {
      const p = L.must(id);
      const s = [0, 1, 2].map(k => Math.round(p.bd[k + 3] - p.bd[k]));
      expect([Math.max(s[0], s[2]), s[1], Math.min(s[0], s[2])], id).toEqual([w, h, d]);
    }
  });
  it('[LIB-06] known bricks weigh what they weigh on a scale, within 12 percent', () => {
    // grams, from the item pages of bricklink.com, read on 2026-12-23
    const off = Object.entries({ 3001: 2.32, 3003: 1.35, 3010: 1.64, 3020: 1.2, 3024: 0.2, 3032: 3.3 }).map(([id, g]) => ({
      id,
      percent: Math.round((L.must(id).mass / g - 1) * 100),
    }));
    expect(off.filter(o => Math.abs(o.percent) > 12)).toEqual([]);
  });
  it('[LIB-05] a sample of parts from the whole database can be opened and has a sound shape', async () => {
    const R = random(11);
    const l = Array.from({ length: 120 }, () => L.rows[Math.floor(R() * L.rows.length)].id);
    await L.ensure(l);
    for (const id of l) {
      const p = L.must(id);
      const n = p.mesh.pos.length / 3;
      expect(n, id + ' has points').toBeGreaterThan(2);
      expect(p.mesh.idx.length % 3, id).toBe(0);
      let top = 0;
      for (const i of p.mesh.idx) top = Math.max(top, i);
      expect(top, id + ' refers to its own points').toBeLessThan(n);
      expect([...p.bb, ...p.com, ...p.inertia].every(Number.isFinite), id).toBe(true);
    }
  });
});

describe('snapping', () => {
  const rot = [ROT, [0, 0, 1, 0, 1, 0, -1, 0, 0], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, -1, 0, 1, 0, 1, 0, 0]];
  const grow = (seed: number, n: number) => {
    const R = random(seed);
    const ix = new SceneIndex();
    const ps: Placed[] = [one(L, '3001', 0, -24, 0, 1)];
    ix.add(ps[0]);
    const seen: { r: SnapResult; part: Placed; before: Placed[] }[] = [];
    for (let i = 2; i < n; i++) {
      const id = COMMON[Math.floor(R() * COMMON.length)];
      const on = ps[Math.floor(R() * ps.length)];
      const b = on.def.bd;
      const p: V3 = [on.m[0] + (R() - 0.5) * (b[3] - b[0]), on.m[1] + b[1], on.m[2] + (R() - 0.5) * (b[5] - b[2])];
      const r = snap(ix, [{ def: L.must(id), m: [0, 0, 0, ...ROT] }], rot[Math.floor(R() * 4)], { p, n: [0, -1, 0] });
      const part = { id: i, def: L.must(id), m: r.m };
      seen.push({ r, part, before: [...ps] });
      if (!r.clash) {
        ps.push(part);
        ix.add(part);
      }
    }
    return { ps, seen };
  };
  it('[SNP-01] 600 random placements: every promised connection is real', async () => {
    expect(await L.ensure(COMMON)).toEqual([]);
    let checked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6])
      for (const { r, part, before } of grow(seed, 102).seen) {
        if (r.kind !== 'connector' || r.clash) continue;
        const real = findConnections([...before, part]).filter(c => c.a === part.id || c.b === part.id).length;
        expect(real, `${part.def.id} at ${part.m.slice(0, 3)}`).toBe(r.connections);
        checked++;
      }
    expect(checked).toBeGreaterThan(150);
  });
  it('[SNP-02] a placement shown as free never overlaps another brick', async () => {
    await L.ensure(COMMON);
    for (const seed of [11, 12, 13]) expect(clashes(grow(seed, 102).ps), `seed ${seed}`).toEqual([]);
  });
  it('[SNP-03] bricks off the grid, too high or beside each other are not joined', () => {
    const a = one(L, '3001', 0, 0, 0, 1);
    for (const [x, y, z] of [
      [4, -24, 0],
      [0, -25.5, 0],
      [0, -30, 0],
      [80, 0, 0],
      [10, -24, 10],
    ])
      expect(findConnections([a, one(L, '3001', x, y, z, 2)]).length, `${x} ${y} ${z}`).toBe(0);
  });
  it('[SNP-04] overlapping bricks are always noticed, also when one hides inside the other', () => {
    const a = one(L, '3001', 0, 0, 0, 1);
    for (const [x, y, z] of [
      [0, 0, 0],
      [20, 0, 0],
      [0, -8, 0],
      [0, 0, 20],
      [60, 0, 20],
    ])
      expect(clashes([a, one(L, '3001', x, y, z, 2)]).length, `${x} ${y} ${z}`).toBe(1);
    expect(clashes([one(L, '3001', 0, 0, 0, 1), one(L, '3024', 10, 8, 10, 2)]).length, 'a small plate inside a brick').toBe(1);
  });
});

describe('model and undo', () => {
  it('[EDT-01] 500 random changes: undo everything returns the start, redo everything the end', () => {
    const R = random(5);
    const m = new Model();
    const shot = () => JSON.stringify([...m.bricks.values()].sort((a, b) => a.id - b.id).map(b => [b.id, b.part, b.color, b.m]));
    m.add([{ part: '3001', color: 4, m: [0, 0, 0, ...ROT] }]);
    const start = shot();
    let n = 0;
    for (let i = 0; i < 500; i++) {
      const ids = [...m.bricks.keys()];
      const pick = ids[Math.floor(R() * ids.length)];
      const before = shot();
      if (R() < 0.6 || ids.length < 3)
        m.add([{ part: '3003', color: Math.floor(R() * 15), m: [Math.floor(R() * 40) * 20, 0, Math.floor(R() * 40) * 20, ...ROT] }]);
      else m.remove([pick]);
      if (shot() !== before) n++;
    }
    const end = shot();
    let undone = 0;
    while (shot() !== start && undone < 2000) {
      m.undo();
      undone++;
    }
    expect(shot(), `after ${undone} steps back`).toBe(start);
    for (let i = 0; i < undone; i++) m.redo();
    expect(shot()).toBe(end);
    expect(undone).toBe(n);
  });
});
