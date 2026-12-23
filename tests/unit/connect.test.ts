import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { ConnectorIndex, findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { at, RX, RY, RZ } from '../../src/core/math.ts';
import { turn, X, Z } from '../../src/core/ai/kit.ts';
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});
const P = (id: number, part: string, x: number, y: number, z: number, r?: number[]): Placed => ({
  id,
  def: L.must(part),
  m: at(x, y, z, r),
});
const clash = (ps: Placed[]) => findClashes(ps, new Set(findConnections(ps).map(c => pairKey(c.a, c.b))));

describe('connections', () => {
  it('stacks bricks on studs', () => {
    const c = findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 0, -24, 0)]);
    expect(c.length).toBe(8);
    expect(c.every(q => q.kind === 'stud' && q.dof === 'fixed')).toBe(true);
  });
  it('counts only the studs that overlap', () => {
    expect(findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 60, -24, 0)]).length).toBe(2);
    expect(findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 0, -24, 0, RY(1))]).length).toBe(4);
  });
  it('does not connect parts that merely touch or sit off the grid', () => {
    expect(findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 80, 0, 0)]).length).toBe(0);
    expect(findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 5, -24, 0)]).length).toBe(0);
    expect(findConnections([P(1, '3001', 0, 0, 0), P(2, '3001', 0, -26, 0)]).length).toBe(0);
  });
  it('fits 1-wide parts, whose sockets are square', () => {
    expect(findConnections([P(1, '3010', 0, 0, 0), P(2, '3710', 0, -8, 0)]).length).toBe(4);
  });
  it('lets a pin turn in a beam and holds an axle in an axle hole', () => {
    const pin = findConnections([P(1, '32524', 0, 0, 0), P(2, '2780', 0, 10, 0, RZ(1))]);
    expect(pin.length).toBe(1);
    expect(pin[0]).toMatchObject({ kind: 'pin', dof: 'hinge', friction: true });
    const ax = findConnections([P(1, '3649', 0, 0, 0), P(2, '3705', 0, 0, 0, turn(X, Z))]);
    expect(ax.filter(c => c.kind === 'axle').length).toBe(1);
    expect(ax[0].dof).toBe('fixed');
    const free = findConnections([P(1, '32524', 0, 0, 0), P(2, '3705', 0, 0, 0, RZ(1))]);
    expect(free[0]).toMatchObject({ kind: 'axleFree', dof: 'hinge' });
  });
  it('refuses an axle at the wrong angle', () => {
    const r = RX(0);
    const c = Math.SQRT1_2;
    const m = [1, 0, 0, 0, c, -c, 0, c, c];
    void r;
    const t = turn(X, Z);
    const q = [0, 1, 2].flatMap(i => [0, 1, 2].map(j => t[i * 3] * m[j] + t[i * 3 + 1] * m[3 + j] + t[i * 3 + 2] * m[6 + j]));
    expect(findConnections([P(1, '3649', 0, 0, 0), P(2, '3705', 0, 0, 0, q)]).filter(c => c.kind === 'axle').length).toBe(0);
  });
  it('seats tyres on matching rims', () => {
    expect(findConnections([P(1, '56145', 0, 0, 0), P(2, '44309', 0, 0, 0)]).length).toBeGreaterThan(0);
    expect(findConnections([P(1, '56145', 0, 0, 0), P(2, '44309', 0, 0, 40)]).length).toBe(0);
  });
  it('index gives the same answer as a full search after edits', () => {
    const ps = [P(1, '3001', 0, 0, 0), P(2, '3001', 0, -24, 0), P(3, '3001', 40, -48, 0)];
    const ix = new ConnectorIndex();
    ps.forEach(p => ix.add(p));
    ix.remove(2);
    ix.add(ps[1]);
    expect(ix.of(ps[1]).length).toBe(findConnections(ps).length);
  });
});
describe('clashes', () => {
  it('sees overlapping bricks but not neighbours or stacked ones', () => {
    expect(clash([P(1, '3001', 0, 0, 0), P(2, '3001', 20, 0, 0)]).length).toBe(1);
    expect(clash([P(1, '3001', 0, 0, 0), P(2, '3001', 80, 0, 0)]).length).toBe(0);
    expect(clash([P(1, '3001', 0, 0, 0), P(2, '3001', 0, -24, 0)]).length).toBe(0);
  });
  it('allows a pin in its hole', () => {
    expect(clash([P(1, '32524', 0, 0, 0), P(2, '2780', 0, 10, 0, RZ(1)), P(3, '32524', 0, 20, 0)]).length).toBe(0);
  });
});
