import { beforeAll, describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { findConnections, type Placed } from '../../src/core/connect/connect.ts';
import { manual, visible } from '../../src/core/instructions/steps.ts';
import { costs, csv, partsList, table, convert } from '../../src/core/pricing/bom.ts';
import { estimate, rarity } from '../../src/core/pricing/estimate.ts';
import { BL_COLOR, wantedList } from '../../src/core/pricing/bricklink.ts';
import { closestCommon, hiddenParts, savings, twins } from '../../src/core/pricing/savings.ts';
import { col, xlsx } from '../../src/core/pricing/xlsx.ts';
import { build } from '../../src/core/ai/build.ts';
import { planOffline } from '../../src/core/ai/plan.ts';
let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const put = async (l: [string, number, number, number][]): Promise<Placed[]> => {
  await L.ensure(l.map(e => e[0]));
  return l.map(([p, x, y, z], i) => ({ id: i + 1, def: L.must(p), m: [x, y, z, ...I] }));
};
const made = async (t: string, seed = 1) => {
  const r = await build(L, planOffline(t, seed), {});
  await L.ensure(r.items.map(b => b.part));
  return { r, ps: r.items.map((b, i): Placed => ({ id: i + 1, def: L.must(b.part), m: b.m })) };
};

describe('building instructions', () => {
  it('starts at the bottom and never leaves a part out', async () => {
    const ps = await put([
      ['3001', 0, -48, 0],
      ['3001', 0, -24, 0],
      ['3001', 0, 0, 0],
    ]);
    const m = manual(ps, findConnections(ps), { perStep: 1 });
    expect(m.steps.map(s => s.add)).toEqual([[3], [2], [1]]);
    expect(visible(m, 1).ids).toEqual([3, 2]);
    expect([...visible(m, 1).fresh]).toEqual([2]);
    expect(manual([], [])).toEqual({ sections: [], steps: [], tight: 0 });
  });
  for (const t of ['small house', 'red race car', 'yellow excavator', 'robot'])
    it(`gives a buildable order for a ${t}`, async () => {
      const { ps } = await made(t);
      const conns = findConnections(ps);
      const near = new Map<number, number[]>(ps.map(p => [p.id, []]));
      for (const c of conns) {
        near.get(c.a)!.push(c.b);
        near.get(c.b)!.push(c.a);
      }
      const m = manual(ps, conns);
      const all = m.steps.flatMap(s => s.add);
      expect(all.length).toBe(ps.length);
      expect(new Set(all).size).toBe(ps.length);
      const max = Math.max(...m.steps.map(s => s.add.length));
      expect(max).toBeLessThanOrEqual(24);
      // every part joins something in its section that is already there, unless the step says otherwise
      for (const [g] of m.sections.entries()) {
        const built = new Set<number>();
        for (const s of m.steps.filter(s => s.section === g && !s.join)) {
          if (built.size && !s.loose)
            for (const i of s.add) {
              expect(
                near.get(i)!.some(k => built.has(k)),
                `${t}: part ${i}`,
              ).toBe(true);
              built.add(i);
            }
          else s.add.forEach(i => built.add(i));
        }
      }
      expect(m.steps.filter(s => s.loose).length).toBeLessThan(m.steps.length * 0.25);
      expect(m.tight).toBeLessThan(ps.length * 0.2);
      expect(visible(m, m.steps.length - 1).ids.length).toBe(ps.length);
    }, 60000);
});
describe('parts list and prices', () => {
  const some = [
    { id: 1, part: '3001', color: 4 },
    { id: 2, part: '3001', color: 4 },
    { id: 3, part: '3001', color: 0 },
    { id: 4, part: 'no-such-part', color: 0 },
  ];
  it('counts by part and colour and says where prices come from', async () => {
    await L.ensure(['3001']);
    const l = partsList(some, id => L.get(id), { currency: 'PLN', known: { '3001|0': { unit: 0.5, currency: 'PLN', source: 'yours' } } });
    expect(l.map(x => [x.part, x.color, x.qty, x.price.source])).toEqual([
      ['3001', 0, 1, 'yours'],
      ['3001', 4, 2, 'estimate'],
    ]);
    const c = costs(l, 'PLN');
    expect(c.bySource.yours.total).toBe(0.5);
    expect(c.total).toBeCloseTo(0.5 + 2 * l[1].price.unit, 6);
    expect(l[1].legoColor).toBe(21);
    expect(l[1].blColor).toBe(5);
  });
  it('converts currencies both ways', () => {
    const p = convert({ unit: 4.3, currency: 'PLN', source: 'yours' }, 'EUR');
    expect(p.unit).toBeCloseTo(1, 3);
  });
  it('estimates more for motors and rare colours', async () => {
    await L.ensure(['3001', '3023', '58120c01']);
    expect(estimate(L.must('3001'), 0)).toBeGreaterThan(estimate(L.must('3023'), 0));
    expect(estimate(L.must('58120c01'), 0)).toBeGreaterThan(5);
    expect(estimate(L.must('3001'), 383)).toBeGreaterThan(estimate(L.must('3001'), 0) * 5);
    expect(rarity(4)).toBe('common');
    expect(rarity(118)).toBe('rare');
  });
  it('writes CSV that spreadsheets read safely', async () => {
    const t = csv([
      ['Name', 'n'],
      ['Say "hi", then', 2],
      ['=1+1', 3],
    ]);
    expect(t).toBe('\ufeffName,n\r\n"Say ""hi"", then",2\r\n\'=1+1,3\r\n');
    const l = partsList(some, id => L.get(id));
    expect(table(l)[0]).toHaveLength(15);
    expect(table(l)[1]).toHaveLength(15);
  });
  it('writes a valid Excel workbook', () => {
    const z = unzipSync(
      xlsx([
        {
          name: 'Parts/list',
          rows: [
            ['Part', 'Qty', 'Price'],
            ['3001 & <3002>', 2, 0.5],
            ['x', 3, 1.25],
          ],
          sum: [1, 2],
          money: [2],
          widths: [20, 8, 8],
        },
      ]),
    );
    const s = strFromU8(z['xl/worksheets/sheet1.xml']);
    expect(s).toContain('3001 &amp; &lt;3002&gt;');
    expect(s).toContain('<f>SUM(B2:B3)</f><v>5</v>');
    expect(strFromU8(z['xl/workbook.xml'])).toContain('name="Parts list"');
    expect(Object.keys(z)).toContain('[Content_Types].xml');
    expect([col(0), col(25), col(26), col(51), col(52)]).toEqual(['A', 'Z', 'AA', 'AZ', 'BA']);
  });
  it('writes a BrickLink wanted list and reports what it cannot list', async () => {
    const l = partsList([...some, { id: 9, part: '3001', color: 353 }], id => L.get(id));
    const w = wantedList(l);
    expect(w.xml).toContain('<ITEMID>3001</ITEMID><COLOR>5</COLOR><MINQTY>2</MINQTY>');
    expect(w.skipped.map(s => s.color)).toEqual([353]);
    expect(new Set(Object.keys(BL_COLOR)).size).toBeGreaterThan(100);
  });
  it('finds parts that nobody can see', async () => {
    const l: [string, number, number, number][] = [];
    for (let y = 0; y < 3; y++) for (const x of [-20, 20, 60]) for (const z of [-20, 20, 60]) l.push(['3003', x, -y * 24, z]);
    const ps = await put(l);
    const inner = ps.find(p => p.m[0] === 20 && p.m[1] === -24 && p.m[2] === 20)!;
    expect([...hiddenParts(ps.map(p => ({ p, color: 4 })))]).toEqual([inner.id]);
    expect(hiddenParts(ps.map(p => ({ p, color: 47 }))).size).toBe(0);
    const s = savings(ps.map(p => ({ p, color: p.id === inner.id ? 118 : 4 })));
    expect(s).toEqual([{ kind: 'hidden', from: 118, to: 4, ids: [inner.id] }]);
  });
  it('suggests a close common colour', () => {
    expect(closestCommon(191)!.code).toBe(14);
    expect(closestCommon(10)!.code).toBe(2);
    expect(closestCommon(47)!.code).not.toBe(47);
  });
  it('finds parts that fit in the same place', async () => {
    await L.ensure(['3001']);
    const t = await twins(L, '3001', 400);
    expect(t.every(x => x.id !== '3001')).toBe(true);
    for (const x of t) {
      const a = L.must('3001'),
        b = L.must(x.id);
      expect(b.con.filter(c => c.k === 's').length).toBeGreaterThanOrEqual(a.con.filter(c => c.k === 's').length);
    }
  });
});
