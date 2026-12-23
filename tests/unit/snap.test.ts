import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { SceneIndex, snap } from '../../src/core/connect/snap.ts';
import { at, axisAngle, IDENT, mul, RY, RZ, type V3 } from '../../src/core/math.ts';
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
  await L.ensure(['41897', '41896', '32524', '2780', '3705', '3649', '4070', '3701']);
});
const I = IDENT.slice(3);
const scene = (...p: [string, number[]][]) => {
  const s = new SceneIndex();
  p.forEach(([id, m], i) => s.add({ id: i + 1, def: L.must(id), m }));
  return s;
};
const one = (id: string) => [{ def: L.must(id), m: IDENT }];
const up: V3 = [0, -1, 0];

describe('snapping', () => {
  it('seats a brick on the studs nearest the pointer', () => {
    const r = snap(scene(['3001', at(0, -24, 0)]), one('3001'), I, { p: [3, -24, 2], n: up });
    expect(r).toMatchObject({ kind: 'connector', connections: 8, clash: false });
    expect(r.m.slice(0, 3).map(v => Math.round(v))).toEqual([0, -48, 0]);
  });
  it('follows the pointer stud by stud', () => {
    const r = snap(scene(['3001', at(0, -24, 0)]), one('3003'), I, { p: [28, -24, 0], n: up });
    expect(Math.round(r.m[0])).toBe(20);
    expect(r.connections).toBe(4);
  });
  it('hangs a brick under another one', () => {
    const r = snap(scene(['3001', at(0, -100, 0)]), one('3001'), I, { p: [0, -76, 0], n: [0, 1, 0] });
    expect(r.kind).toBe('connector');
    expect(Math.round(r.m[1])).toBe(-76);
    expect(r.connections).toBe(8);
  });
  it('turns a pin into the hole it is pointed at', () => {
    const r = snap(scene(['32524', at(0, -20, 0)]), one('2780'), I, { p: [0, -30, 0], n: up });
    expect(r).toMatchObject({ kind: 'connector', clash: false, rotated: true });
    expect(r.connections).toBe(1);
  });
  it('pushes a gear onto an axle, at any axle angle', () => {
    const R = axisAngle([0, 0, 1], Math.PI / 2);
    for (const a of [0, 0.3]) {
      const m = mul([0, -80, 0, ...axisAngle([1, 0, 0], a)], at(0, 0, 0, I));
      void R;
      const r = snap(scene(['3705', m]), one('3649'), I, { p: [20, -86, 0], n: up });
      expect(r.kind).toBe('connector');
      expect(r.connections).toBe(1);
      expect(r.clash).toBe(false);
    }
  });
  it('attaches sideways to a side stud', () => {
    const r = snap(scene(['4070', at(0, -24, 0)]), one('3023'), I, { p: [0, -14, -14], n: [0, 0, -1] });
    expect(r.kind).toBe('connector');
    expect(r.rotated).toBe(true);
    expect(r.clash).toBe(false);
  });
  it('puts a tyre on its rim', () => {
    const r = snap(scene(['41896', at(0, -70, 0, RY(1))]), one('41897'), I, { p: [20, -70, 0], n: [1, 0, 0] });
    expect(r).toMatchObject({ kind: 'connector', clash: false });
    expect(r.connections).toBeGreaterThan(0);
  });
  it('rests on the ground grid when nothing is near', () => {
    const r = snap(scene(), one('3001'), I, { p: [13, 0, 4], n: up, ground: true });
    expect(r.kind).toBe('ground');
    expect(r.m.slice(0, 3)).toEqual([20, -24, 0]);
  });
  it('never reports a clean placement that overlaps another brick', () => {
    const s = scene(['3001', at(0, -24, 0)]);
    for (let x = -70; x <= 70; x += 7)
      for (const [p, n] of [
        [[x, -24, 5], up],
        [[x, 0, 5], up],
        [
          [x, -10, -20],
          [0, 0, -1],
        ],
      ] as [V3, V3][]) {
        const r = snap(s, one('3003'), RZ(0), { p, n, ground: p[1] === 0 });
        if (!r.clash) expect(s.clashes({ id: 9, def: L.must('3003'), m: r.m })).toEqual([]);
      }
  });
  it('moves an assembly as one', () => {
    const held = [
      { def: L.must('3001'), m: IDENT },
      { def: L.must('3001'), m: at(0, -24, 0) },
    ];
    const r = snap(scene(['3001', at(0, -24, 0)]), held, I, { p: [0, -24, 0], n: up }, { focus: 0 });
    expect(r.connections).toBe(8);
    expect(r.clash).toBe(false);
  });
});
