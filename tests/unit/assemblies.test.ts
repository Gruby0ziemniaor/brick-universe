import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { breakdown, offsets, stage, type Breakdown, type System } from '../../src/core/analysis/assemblies.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { aabb } from '../../src/core/math.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});
async function take(name: string): Promise<{ b: Breakdown; ps: Placed[] }> {
  const r = JSON.parse(readFileSync(`tests/models/${name}.json`, 'utf8'));
  await L.ensure(r.items.map((i: any) => i.part));
  const ps: Placed[] = r.items.map((i: any, id: number) => ({ id, def: L.must(i.part), m: i.m }));
  const names = new Map((r.groups ?? []).map((g: any) => [g.id, g.name]));
  const groups = new Map<number, string>();
  r.items.forEach((i: any, id: number) => names.has(i.g) && groups.set(id, names.get(i.g) as string));
  return { b: breakdown(ps, findConnections(ps), groups), ps };
}
const of = (b: Breakdown, s: System) => b.assemblies.filter(a => a.system === s);

describe('taking a model apart', () => {
  it('finds every assembly of a four-wheel-drive car', async () => {
    const { b, ps } = await take('offroad');
    expect(b.assemblies.map(a => a.name).sort()).toEqual(
      [
        'Battery and electrics',
        'Bodywork, lower part',
        'Cabin and roof',
        'Chassis',
        'Drive shaft and gears',
        'Engine',
        'Front differential and half shafts',
        'Front suspension',
        'Rear differential and half shafts',
        'Rear suspension',
        'Steering',
        'Wheel, front left',
        'Wheel, front right',
        'Wheel, rear left',
        'Wheel, rear right',
      ].sort(),
    );
    const name = (i: number) => ps[i].def.name;
    // each axle has its four shock absorbers, and a servo only sits in the steering
    for (const a of of(b, 'suspension')) expect(a.parts.filter(i => ps[i].def.role.spring).length).toBe(4);
    expect(of(b, 'steering')[0].parts.some(i => ps[i].def.role.motor?.servo)).toBe(true);
    expect(of(b, 'engine')[0].parts.every(i => ps[i].def.role.motor && !ps[i].def.role.motor!.servo)).toBe(true);
    for (const a of of(b, 'differential')) expect(a.parts.filter(i => ps[i].def.role.differential).length).toBe(1);
    for (const a of of(b, 'wheels')) expect(a.parts.some(i => /Tyre|Wheel/.test(name(i)))).toBe(true);
    // left is left: the front of a car points to -z, and with up at -y its left side is at +x
    const at = (n: string) => b.assemblies.find(a => a.name === n)!.centre;
    expect(at('Wheel, front left')[0]).toBeGreaterThan(0);
    expect(at('Wheel, front left')[2]).toBeLessThan(at('Wheel, rear left')[2]);
  });
  it.each(['offroad', 'red_supercar', 'crane', 'excavator', 'robot', 'tank', 'house', 'warship'])(
    '%s: every part is in exactly one assembly and nothing overlaps once it is apart',
    async n => {
      const { b, ps } = await take(n);
      const all = b.assemblies.flatMap(a => a.parts);
      expect(all.length).toBe(ps.length);
      expect(new Set(all).size).toBe(ps.length);
      expect(b.assemblies.length).toBeGreaterThan(1);
      const at = offsets(b.assemblies, 1);
      const boxes = b.assemblies.map(a => {
        const o = at.get(a.key)!;
        const r = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        for (const i of a.parts) {
          const x = aabb(ps[i].m, ps[i].def.bb);
          for (let k = 0; k < 3; k++) {
            r[k] = Math.min(r[k], x[k] + o[k]);
            r[k + 3] = Math.max(r[k + 3], x[k + 3] + o[k]);
          }
        }
        return r;
      });
      const hits: string[] = [];
      boxes.forEach((p, i) =>
        boxes.slice(i + 1).forEach((q, j) => {
          if ([0, 1, 2].every(k => p[k] < q[k + 3] - 0.5 && p[k + 3] > q[k] + 0.5))
            hits.push(`${b.assemblies[i].name} / ${b.assemblies[i + 1 + j].name}`);
        }),
      );
      expect(hits).toEqual([]);
    },
  );
  it('starts and ends where the model is, and can leave some assemblies in place', async () => {
    const { b } = await take('offroad');
    for (const v of offsets(b.assemblies, 0).values()) expect(v.every(x => x === 0)).toBe(true);
    const only = new Set(b.assemblies.map(a => a.key).filter(k => k !== 'suspension-front'));
    const at = offsets(b.assemblies, 1, only);
    expect(at.get('suspension-front')![2]).toBeLessThan(-100);
    // its wheels go along; the rear stays
    expect(at.get('wheel-front-left')).toEqual(at.get('suspension-front'));
    expect(at.get('suspension-rear')).toEqual([0, 0, 0]);
  });
  it('takes the roof off before the wheels, and the chassis stays to the end', async () => {
    const { b } = await take('offroad');
    const t = (s: System) => stage(of(b, s)[0], 0.4);
    expect(t('cabin')).toBeGreaterThan(t('wheels'));
    expect(t('wheels')).toBeGreaterThan(t('steering'));
    expect(t('suspension')).toBe(0);
  });
});
