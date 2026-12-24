import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { breakdown, offsets, stage, type Breakdown, type System } from '../../src/core/analysis/assemblies.ts';
import { removals, strip } from '../../src/core/analysis/dismantle.ts';
import { build } from '../../src/core/ai/build.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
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

/** a LEGO Technic model made by the builder; its groups can be left out, as in a file from somewhere else */
async function technic(text: string, named = true) {
  const r = await build(L, planOffline(text, 1));
  await L.ensure(r.items.map(i => i.part));
  const ps: Placed[] = r.items.map((i, id) => ({ id, def: L.must(i.part), m: i.m }));
  const names = new Map(r.groups.map(g => [g.id, g.name]));
  const groups = new Map<number, string>();
  if (named) r.items.forEach((i, id) => i.g !== undefined && names.has(i.g) && groups.set(id, names.get(i.g)!));
  const cs = findConnections(ps);
  return { ps, cs, b: breakdown(ps, cs, groups) };
}
describe('LEGO Technic models', () => {
  it('a car comes apart into chassis, both suspensions, engine, drive, steering, bodywork, wheels and electrics', async () => {
    const { b, ps } = await technic('samochód terenowy LEGO Technic 4x4');
    const has = new Set(b.assemblies.map(a => a.system));
    for (const s of [
      'chassis',
      'body',
      'cabin',
      'engine',
      'electrics',
      'drive',
      'differential',
      'steering',
      'suspension',
      'wheels',
    ] as const)
      expect(has.has(s), s).toBe(true);
    expect(b.assemblies.map(a => a.name)).toEqual(expect.arrayContaining(['Front suspension', 'Rear suspension']));
    expect(of(b, 'wheels')).toHaveLength(4);
    // the frame is what is left without the bodywork, not the whole car
    expect(of(b, 'chassis')[0].parts.length).toBeLessThan(ps.length * 0.2);
    expect(new Set(b.assemblies.flatMap(a => a.parts)).size).toBe(ps.length);
  });
  it('the bodywork is found without any names as well', async () => {
    const { b, ps } = await technic('samochód terenowy LEGO Technic 4x4', false);
    const outside = [...of(b, 'body'), ...of(b, 'cabin')].flatMap(a => a.parts);
    expect(outside.length).toBeGreaterThan(100);
    const panels = ps.filter(p => /^Technic Panel/.test(p.def.name)).map(p => p.id);
    expect(panels.filter(i => outside.includes(i)).length).toBeGreaterThan(panels.length * 0.6);
    // nothing that carries a wheel or a motor went with it
    for (const i of outside) expect(ps[i].def.role.motor ?? ps[i].def.role.spring).toBeUndefined();
  });
  it('a gearbox and a piston engine are assemblies of their own', async () => {
    const g = await technic('skrzynia biegów LEGO Technic');
    const box = of(g.b, 'gearbox');
    expect(box).toHaveLength(1);
    expect(box[0].parts.filter(i => g.ps[i].def.role.ring).length).toBe(2);
    expect(box[0].parts.filter(i => g.ps[i].def.role.clutch).length).toBe(4);
    const e = await technic('silnik tłokowy LEGO Technic');
    const pistons = of(e.b, 'pistons');
    expect(pistons).toHaveLength(1);
    expect(pistons[0].parts.filter(i => /Piston/.test(e.ps[i].def.name)).length).toBe(4);
    expect(of(e.b, 'engine')[0].parts.every(i => e.ps[i].def.role.motor)).toBe(true);
  });
  it('an excavator has two tracks, each on its own side, that leave with the undercarriage', async () => {
    const { b, ps } = await technic('koparka gąsienicowa LEGO Technic');
    const left = b.assemblies.find(a => a.name === 'Left track')!,
      right = b.assemblies.find(a => a.name === 'Right track')!;
    for (const t of [left, right]) {
      expect(t.parts.every(i => ps[i].def.role.tread)).toBe(true);
      expect(t.parent).toBe('module-Undercarriage');
    }
    expect(left.centre[0]).toBeGreaterThan(right.centre[0]);
    expect(b.assemblies.map(a => a.name)).toEqual(expect.arrayContaining(['Boom', 'Stick', 'Undercarriage', 'Drive motors']));
  });
});
describe('one step at a time', () => {
  it('everything comes off once, what carries another takes it along, and one piece stays', async () => {
    const { b, ps, cs } = await technic('samochód terenowy LEGO Technic 4x4');
    const l = removals(b.assemblies, ps, cs);
    const gone = l.flatMap(r => [r.key, ...r.with]);
    expect(new Set(gone).size).toBe(gone.length);
    expect(gone.length).toBe(b.assemblies.length - 1);
    expect(b.assemblies.find(a => !gone.includes(a.key))!.system).toBe('chassis');
    // the roof hangs on real pins, counted once each
    const roof = l.find(r => r.key === 'cabin')!;
    expect(roof.pins).toBeGreaterThan(3);
    expect(roof.to).toContain('Bodywork');
    // wheels are gone before the suspension that carries them
    const at = (k: string) => l.findIndex(r => r.key === k);
    expect(at('wheel-front-left')).toBeLessThan(at('suspension-front'));
  });
  it('an assembly is stripped down to its last part', async () => {
    const { b, ps, cs } = await technic('samochód terenowy LEGO Technic 4x4');
    const a = b.assemblies.find(x => x.key === 'suspension-front')!;
    const lots = strip(a.parts, ps, cs);
    expect(lots.flat().sort((x, y) => x - y)).toEqual([...a.parts].sort((x, y) => x - y));
    expect(Math.max(...lots.map(x => x.length))).toBeLessThanOrEqual(2);
  });
});
