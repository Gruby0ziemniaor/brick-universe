/** Every test of the laboratory in Polish: what it says while it runs, its report and the saved text file. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import type { ControlBinding } from '../../../src/core/model/model.ts';
import { tr } from '../../../src/app/i18n/i18n.ts';
import { polish } from '../../../src/app/i18n/pl.ts';
import { findConnections, type Placed } from '../../../src/core/connect/connect.ts';
import { allParams, LabRun, TESTS, type TestId } from '../../../src/core/lab/lab.ts';
import { Simulation } from '../../../src/core/sim/simulation.ts';
import colours from '../../../src/core/parts/colors.json' with { type: 'json' };
import { leftovers, size } from '../english.ts';
import { library, MODELS, put, ROT, saved } from './help.ts';

let L: PartsLibrary, wall: Placed[], car: Placed[], controls: ControlBinding[];
beforeAll(async () => {
  polish();
  L = await library();
  wall = await put(
    L,
    [0, 1, 2, 3].flatMap(c => (c % 2 ? [-40, 40] : [-80, 0, 80]).map(x => ({ part: '3001', m: [x, -c * 24, 0, ...ROT] }))),
  );
  const m = saved('offroad');
  car = await put(L, m.items);
  controls = m.controls as unknown as ControlBinding[];
});
/** runs one test and collects every text a person can see */
async function said(ps: Placed[], id: TestId, params: Record<string, number>, c: ControlBinding[] = []) {
  const s = new Simulation();
  const r = new LabRun(s, ps, findConnections(ps), c, id, params);
  const out = new Set<string>();
  for (let n = 0; n < 40_000 && !r.done; n++) {
    s.step();
    if (n % 12 === 0) {
      out.add(r.note);
      for (const p of r.props) if (p.label) out.add(p.label);
      await new Promise(q => setImmediate(q));
    }
  }
  const rep = r.report;
  r.stop();
  s.free();
  if (!rep) throw new Error(`${id} did not finish`);
  for (const t of [rep.headline, ...rep.rows.flat(), ...(rep.setup ?? []).flat(), rep.curve.name, ...(rep.more ?? []).map(x => x.name)])
    out.add(t);
  return [...out].filter(Boolean);
}
const check = (l: string[]) => [
  ...new Set(
    l
      .map(t => [t, tr(t)])
      .filter(([, pl]) => leftovers(pl).length)
      .map(x => x.join(' => ')),
  ),
];

describe('the laboratory in Polish', () => {
  it('[LNG-05] the check itself finds one forgotten English word', () => {
    expect(size).toBeGreaterThan(800);
    expect(leftovers('4 cm od celu: wall')).toEqual(['wall']);
    expect(leftovers('4 cm od ściany')).toEqual([]);
  });
  it('[LNG-05] names, explanations and settings of all tests', () => {
    const l = TESTS.flatMap(t => [
      t.name,
      ...Object.values(t).filter((x): x is string => typeof x === 'string' && x !== t.id && x.includes(' ')),
      ...allParams(t.id).flatMap(p => [p.name, ...(p.options ?? []).map(o => String(o[1]))]),
    ]);
    expect(l.length).toBeGreaterThan(100);
    expect(check(l)).toEqual([]);
  });
  it.each(TESTS.map(t => t.id))('[LNG-05] %s: no English word while it runs or in its report', async id => {
    const l = await said(wall, id, { time: 4, hail: 8 });
    // the vehicle only where wheels and motors have something to say; it takes longer
    if (['crash', 'rough', 'jump', 'tilt', 'endurance'].includes(id)) l.push(...(await said(car, id, { time: 4 }, controls)));
    expect(l.length).toBeGreaterThan(5);
    expect(check(l)).toEqual([]);
  });
  it('[LNG-05] kinds of parts, colours and the parts of the built-in models', () => {
    const kinds = [...new Set(L.rows.filter(r => !r.hidden).map(r => r.cat))];
    const used = [...new Set(MODELS.flatMap(n => saved(n).items.map(i => i.part)).concat(saved('offroad').items.map(i => i.part)))];
    const names = used.flatMap(u => L.byId.get(u)?.name ?? []);
    expect(kinds.length).toBeGreaterThan(60);
    expect(names.length).toBeGreaterThan(80);
    const all = [...kinds, ...names, ...colours.map(c => c.name)];
    expect(check(all)).toEqual([]);
    // product lines, and words that are the same in both languages
    const same = ['Technic', 'Panel', 'Znap', 'Scala', 'Homemaker', 'Belville', 'Clikits', 'Constraction', 'Duplo', 'Modulex', 'Quatro'];
    expect(all.filter(t => tr(t) === t && !same.includes(t))).toEqual([]);
  });
  it.each([1, 2, 3])('[LNG-05] crash into obstacle %i, and only with a part of the front', async obstacle => {
    expect(check(await said(wall, 'crash', { obstacle, overlap: 1, angle: 20 }))).toEqual([]);
  });
  it.each([1, 2])('[LNG-05] collision of kind %i', async other => {
    expect(check(await said(wall, 'collision', { other }))).toEqual([]);
  });
});
