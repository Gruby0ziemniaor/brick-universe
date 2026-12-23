import { beforeAll, describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { manual, visible } from '../../../src/core/instructions/steps.ts';
import { costs, csv, partsList, table } from '../../../src/core/pricing/bom.ts';
import { wantedList } from '../../../src/core/pricing/bricklink.ts';
import type { Currency } from '../../../src/core/pricing/estimate.ts';
import { xlsx } from '../../../src/core/pricing/xlsx.ts';
import { library, MODELS, put, saved } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const load = async (n: string) => {
  const items = saved(n).items;
  const ps = await put(L, items);
  return { items, ps, bricks: items.map((b, id) => ({ id, part: b.part, color: b.color })) };
};
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

describe('building instructions', () => {
  it.each(MODELS)('[INS-01] %s: every part appears in exactly one step', async n => {
    const { ps } = await load(n);
    const m = manual(ps, findConnections(ps));
    const all = m.steps.flatMap(s => s.add);
    expect(all.length, 'parts in the steps').toBe(ps.length);
    expect(new Set(all).size, 'different parts').toBe(ps.length);
    expect(new Set(visible(m, m.steps.length - 1).ids).size, 'the last page shows the whole model').toBe(ps.length);
    for (const s of m.steps) expect(s.add.length > 0 || s.join, 'no empty step').toBe(true);
  });
  it('[INS-02] one part, no part and two separate piles are handled', async () => {
    expect(manual([], []).steps).toEqual([]);
    const { ps } = await load('house');
    expect(manual(ps.slice(0, 1), []).steps.length).toBe(1);
    const two = [ps[0], { ...ps[0], id: 9999, m: [5000, ...ps[0].m.slice(1)] }];
    expect(manual(two, []).steps.flatMap(s => s.add).length).toBe(2);
  });
});

describe('parts list and cost', () => {
  it.each(MODELS)('[CNT-01] %s: the list holds exactly the parts of the model', async n => {
    const { bricks } = await load(n);
    const lots = partsList(bricks, id => L.get(id));
    // counted here a second time, without the program's own list
    const own = new Map<string, number>();
    for (const b of bricks) own.set(`${L.resolve(b.part)}|${b.color}`, (own.get(`${L.resolve(b.part)}|${b.color}`) ?? 0) + 1);
    expect(sum(lots.map(l => l.qty))).toBe(bricks.length);
    expect(new Map(lots.map(l => [`${L.resolve(l.part)}|${l.color}`, l.qty]))).toEqual(own);
    expect(sum(lots.map(l => l.mass * l.qty)) / sum(bricks.map(b => L.must(b.part).mass)), 'weight').toBeCloseTo(1, 6);
  });
  it.each(['EUR', 'PLN', 'USD', 'GBP', 'CZK'] as Currency[])(
    '[CNT-02] cost in %s equals quantity times price and is marked as an estimate',
    async cur => {
      const { bricks } = await load('red_supercar');
      const lots = partsList(bricks, id => L.get(id), { currency: cur });
      const c = costs(lots, cur);
      expect(c.total).toBeCloseTo(sum(lots.map(l => l.qty * l.price.unit)), 1);
      expect(c.bySource.estimate.pieces, 'no price pretends to come from a shop').toBe(bricks.length);
      expect(lots.every(l => l.price.unit > 0 && l.price.currency === cur && l.price.source === 'estimate')).toBe(true);
    },
  );
  it('[CNT-03] CSV, Excel and wanted list agree with the model', async () => {
    const { bricks } = await load('excavator');
    const lots = partsList(bricks, id => L.get(id));
    const t = table(lots);
    const q = t[0].indexOf('Quantity') >= 0 ? t[0].indexOf('Quantity') : t[0].findIndex(h => /qty|quantity|pieces/i.test(String(h)));
    expect(q, `a quantity column in ${t[0]}`).toBeGreaterThanOrEqual(0);
    expect(sum(t.slice(1, lots.length + 1).map(r => Number(r[q])))).toBe(bricks.length);
    expect(csv(t).trim().split('\n').length).toBe(t.length);
    const z = unzipSync(xlsx([{ name: 'Parts', rows: t }]));
    expect(Object.keys(z)).toContain('xl/workbook.xml');
    const w = wantedList(lots);
    const n = sum([...w.xml.matchAll(/<MINQTY>(\d+)<\/MINQTY>/g)].map(m => +m[1]));
    expect(n + sum(w.skipped.map(l => l.qty)), 'wanted plus skipped').toBe(bricks.length);
  });
  it('[SEC-07] text from a file cannot become a formula or a tag in an exported table', () => {
    const evil = ['=1+1', '+1', '-1+1', '@SUM(A1)', '\t=1', '\r=1', '<b>&"\'', '=HYPERLINK("http://x")'];
    for (const l of csv([evil]).replace('\ufeff', '').split(',')) expect(l, 'starts like a formula').not.toMatch(/^"?[=+\-@\t\r]/);
    const sheet = strFromU8(Object.entries(unzipSync(xlsx([{ name: 'a<b', rows: [evil] }]))).find(([k]) => /sheet1\.xml/.test(k))![1]);
    expect(sheet).not.toContain('<f>');
    expect(sheet).not.toContain('<b>');
    expect(sheet).toContain('&lt;b&gt;');
  });
});
