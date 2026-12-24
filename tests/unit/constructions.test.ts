import { beforeAll, describe, expect, test } from 'vitest';
import { findClashes, pairKey } from '../../src/core/analysis/collide.ts';
import { findConnections } from '../../src/core/connect/connect.ts';
import { fromFile, isConstructions, KINDS, makeTemplate, TEMPLATES, toFile } from '../../src/core/library/constructions.ts';
import { Model } from '../../src/core/model/model.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { notTechnic } from '../../src/core/parts/technic.ts';
import { assemble } from '../../src/core/sim/assemble.ts';
import { buildTrains } from '../../src/core/sim/drivetrain.ts';
import { rankTexts } from '../../src/core/text.ts';
import { APP_PL } from '../../src/app/i18n/pl-app.ts';
import { CORE_PL } from '../../src/app/i18n/pl-core.ts';
import { parse } from '../../src/app/i18n/i18n.ts';
import { lib } from '../lib.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});

describe('built-in constructions', () => {
  test.each(TEMPLATES.map(t => [t.id, t] as const))('%s holds together, turns and overlaps nowhere', async (id, t) => {
    const p = (await makeTemplate(id, L))!;
    expect(KINDS.some(k => k[0] === t.kind)).toBe(true);
    expect(await L.ensure(p.bricks.map(b => b.part))).toEqual([]);
    const ps = p.bricks.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));
    const cs = findConnections(ps);
    const a = assemble(ps, cs);
    expect(a.components).toHaveLength(1);
    expect(findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b))))).toHaveLength(0);
    expect(buildTrains(a).filter(x => x.locked)).toHaveLength(0);
    // something in it moves
    expect(a.hinges.length).toBeGreaterThan(id.startsWith('tech-') ? 0 : 3);
    // every motor or servo it brings has a control, on that very part; levers and cylinders may have one too
    const operated = new Set(p.controls.map(c => c.index));
    for (const x of ps) if (x.def.role.motor) expect(operated.has(x.id), x.def.name).toBe(true);
    if (!id.startsWith('tech-')) for (const c of p.controls) expect(L.must(p.bricks[c.index].part).name).toMatch(/motor/i);
    // the assemblies for LEGO Technic models contain nothing else
    if (id.startsWith('tech-'))
      expect([
        ...notTechnic(
          p.bricks.map(b => b.part),
          L,
        ).keys(),
      ]).toEqual([]);
  });
});

describe('constructions in a file', () => {
  let p: NonNullable<Awaited<ReturnType<typeof makeTemplate>>>, c: { id: string; name: string; about: string; made: number } & typeof p;
  beforeAll(async () => {
    p = (await makeTemplate('road', L))!;
    c = { id: 'a', name: 'Podwozie „A”', about: '', made: 5, ...p };
  });
  test('come back as they were', () => {
    const t = toFile([c]);
    expect(isConstructions(t)).toBe(true);
    const [r] = fromFile(t);
    expect(r.name).toBe(c.name);
    expect(r.bricks).toEqual(JSON.parse(JSON.stringify(p.bricks)));
    expect(r.groups).toEqual(p.groups);
    expect(r.controls).toHaveLength(p.controls.length);
  });
  test('are refused when they are something else or damaged', () => {
    expect(() => fromFile('nothing')).toThrow('not a file of constructions');
    expect(() => fromFile('{"format":"brick-universe"}')).toThrow('not a file of constructions');
    const bad = (x: object) => fromFile(JSON.stringify({ format: 'brick-constructions', version: 1, items: [{ ...c, ...x }] }));
    expect(bad({ bricks: [] })).toEqual([]);
    expect(bad({ bricks: [{ part: '3001', color: 4, m: [1, 2] }] })).toEqual([]);
    expect(bad({ controls: [{ index: 99999, mode: 'speed', speed: 1 }] })[0].controls).toEqual([]);
    expect(bad({ thumb: 'javascript:alert(1)' })[0].thumb).toBeUndefined();
  });
});

describe('adding a construction to a model', () => {
  test('is one step, and its groups and controls do not mix with those already there', async () => {
    const m = new Model();
    const p = (await makeTemplate('platform', L))!;
    const a = m.add(p.bricks, 'Add', p);
    const b = m.add(p.bricks, 'Add', p);
    expect(m.undoStack).toHaveLength(2);
    expect(m.groups.map(g => g.name)).toEqual([...p.groups, ...p.groups].map(g => g.name));
    expect(new Set(m.groups.map(g => g.id)).size).toBe(p.groups.length * 2);
    const of = (ids: number[]) => new Set(ids.map(i => m.bricks.get(i)!.g));
    for (const g of of(a)) expect(of(b).has(g)).toBe(false);
    expect(m.controls).toHaveLength(p.controls.length * 2);
    expect(b).toContain(m.controls.at(-1)!.brick);
    m.undo();
    expect([m.bricks.size, m.groups.length, m.controls.length]).toEqual([p.bricks.length, p.groups.length, p.controls.length]);
    m.redo();
    expect(m.controls).toHaveLength(p.controls.length * 2);
  });
});

describe('looking for a construction by words', () => {
  const pl = new Map(parse(APP_PL + '\n' + CORE_PL));
  const find = (q: string) =>
    rankTexts([...TEMPLATES], q, t => {
      const k = KINDS.find(x => x[0] === t.kind)![1];
      return [[k, pl.get(k)].join(' '), [t.name, pl.get(t.name)].join(' '), [t.about, pl.get(t.about)].join(' ')];
    }).map(t => t.id);
  test('Polish cases and English words lead to the same place', () => {
    for (const q of ['zawieszenie', 'zawieszenia', 'suspension']) {
      const l = find(q);
      expect(TEMPLATES.find(t => t.id === l[0])!.kind, q).toBe('suspension');
      expect(l.length, q).toBeGreaterThanOrEqual(4);
      // "without suspension" is no hit
      expect(l, q).not.toContain(TEMPLATES.find(t => /without suspension|no suspension/i.test(t.about))!.id);
    }
    expect(find('')).toHaveLength(TEMPLATES.length);
    expect(find('teleskop kosmiczny')).toEqual([]);
  });
});
