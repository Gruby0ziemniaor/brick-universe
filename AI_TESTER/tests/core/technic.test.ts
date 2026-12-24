/** LEGO Technic: the strength of real parts, and what the program says about machines. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { analyse } from '../../../src/core/analysis/report.ts';
import { findings } from '../../../src/core/analysis/findings.ts';
import { aabb, at } from '../../../src/core/math.ts';
import { build } from '../../../src/core/ai/build.ts';
import { planOffline } from '../../../src/core/ai/plan.ts';
import { initPhysics } from '../../../src/core/sim/simulation.ts';
import { drive } from '../../../tests/drive.ts';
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
describe('machines of LEGO Technic', () => {
  it.each(['koparka gąsienicowa LEGO Technic', 'spychacz LEGO Technic', 'samochód terenowy LEGO Technic', 'traktor LEGO Technic'])(
    '[MEC-11] %s turns to the side that was pressed',
    async text => {
      await initPhysics();
      const r = await build(L, planOffline(text, 1));
      await L.ensure(r.items.map(i => i.part));
      for (const side of [1, -1]) {
        const { go, at, set } = drive(L, r);
        go(0.4);
        const from = at();
        set({ drive: 1, turn: 0.6 * side });
        go(2);
        const to = at();
        expect(to[2] - from[2], 'forwards').toBeGreaterThan(8);
        // the front points to +z with up at +y, so the right hand is at -x
        expect((from[0] - to[0]) * side, side > 0 ? 'to the right' : 'to the left').toBeGreaterThan(0.5);
      }
      // what is called left lies on the left: +x in the frame of the parts as well
      const names = new Map(r.groups.map(g => [g.id, g.name]));
      for (const [word, sign] of [
        ['Left', 1],
        ['Right', -1],
      ] as const) {
        const l = r.items.filter(i => i.g !== undefined && names.get(i.g)?.startsWith(word + ' track'));
        if (l.length) expect(Math.sign(l.reduce((s, i) => s + i.m[0], 0) / l.length), word).toBe(sign);
      }
    },
    60_000,
  );
});

/** what a person may ask for, and the words of a part's name that show it is there */
const MACHINES: [wish: string, has: RegExp[]][] = [
  ['czerwony supersamochód', [/Differential/, /Shock Absorber/, /Universal Joint/, /Motor/, /Gear/]],
  ['wyścigówka', [/Differential/, /Shock Absorber/, /Motor/]],
  ['samochód terenowy 4x4', [/Differential/, /Shock Absorber/, /Universal Joint/, /Motor/]],
  ['wywrotka', [/Differential/, /Shock Absorber/, /Linear Actuator/, /Motor/]],
  ['ciągnik rolniczy', [/Differential/, /Shock Absorber/, /Motor/]],
  ['koparka z ramieniem hydraulicznym', [/Turntable/, /Linear Actuator/, /(Chain|Tread)/, /Bucket/, /Motor/]],
  ['dźwig', [/Turntable/, /Linear Actuator/, /(Chain|Tread)/, /Hook/, /Motor/]],
  ['spychacz', [/Linear Actuator/, /(Chain|Tread)/, /Motor/]],
  ['motocykl', [/Chain/, /Motorcycle/, /Motor\b/]],
  ['robot', [/Turntable/, /Linear Actuator/, /(Chain|Tread)/, /Motor/]],
  ['ramię robota z chwytakiem', [/Turntable/, /Linear Actuator/, /Motor/]],
  ['skrzynia biegów', [/Driving Ring/, /Gear/, /Axle/]],
  ['silnik tłokowy', [/Piston/, /Cylinder/, /Crank/]],
  ['maszyna przemysłowa', [/Gear/, /Motor/]],
];
describe('LEGO Technic only', () => {
  it.each(MACHINES)('[TEC-01] %s: Technic parts alone, every one of them an element of official sets', async (wish, has) => {
    const r = await build(L, planOffline(`Zbuduj ${wish} LEGO Technic`, 1));
    expect(r.items.length).toBeGreaterThan(50);
    const rows = [...new Set(r.items.map(i => L.resolve(i.part)))].map(id => L.byId.get(id!)!);
    // judged by the official name and the kind of part, without asking the program's own filter
    expect(rows.filter(x => !/^Technic /.test(x.name) && !['Wheel', 'Tyre', 'Electric'].includes(x.cat)).map(x => x.name)).toEqual([]);
    expect(rows.filter(x => /^(Technic )?(Brick|Plate|Tile|Slope)\b/.test(x.name)).map(x => x.name)).toEqual([]);
    // parts sold only put together (c01) are looked up under the number they are sold with
    const sold = (id: string) => [id, id + 'c01'].some(k => L.byId.get(k)?.uses?.sets);
    expect(rows.filter(x => !sold(x.id)).map(x => `${x.id} ${x.name}`)).toEqual([]);
    for (const rx of has) expect(rows.some(x => rx.test(x.name)) || String(rx) + ' is missing').toBe(true);
    // one machine, not a heap, and nothing inside anything else
    const ps = r.items.map((b, i) => ({ id: i, def: L.must(b.part), m: b.m }));
    const rep = analyse(ps);
    expect(rep.pieces.length).toBe(1);
    expect(rep.loose).toEqual([]);
  });
});
