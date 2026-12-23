import { describe, expect, test } from 'vitest';
import { build } from '../../src/core/ai/build.ts';
import { checkPlan, modifyPlan, planOffline } from '../../src/core/ai/plan.ts';
import { questionsFor } from '../../src/core/ai/questions.ts';
import { compare, namedVehicle, REAL, scaled, searchVehicles, vehicle, WHEELBASE } from '../../src/core/ai/vehicles.ts';
import { modelBounds } from '../../src/core/model/model.ts';
import { lib } from '../lib.ts';

describe('real vehicles', () => {
  test('every entry has a source and dimensions that fit a car', () => {
    expect(new Set(REAL.map(v => v.id)).size).toBe(REAL.length);
    for (const v of REAL) {
      expect(v.source, v.id).toMatch(/^https:\/\//);
      const s = scaled(v);
      expect(s.length, v.id).toBeGreaterThan(30);
      expect(s.length, v.id).toBeLessThan(45);
      expect(s.width, v.id).toBeLessThan(s.length / 2);
    }
  });
  test.each([
    ['Zbuduj mi Bugatti Chiron', 'chiron'],
    ['build a Porsche 911 GT3 RS', 'gt3rs'],
    ['niebieskie porsche 911', 'gt3rs'],
    ['Lamborghini Sián', 'sian'],
    ['maluch', 'fiat126'],
    ['Fiat 126p', 'fiat126'],
    ['stary garbus', 'beetle'],
    ['mercedes klasy g', 'gclass'],
    ['Mercedes-AMG', 'amggt'],
    ['Audi R8', 'r8'],
    ['mini cooper', 'mini'],
    ['Nissan GT-R', 'gtr'],
    ['tesla cybertruck', 'cybertruck'],
    ['mclaren p1', 'p1'],
    ['Ferrari F2004', 'f2004'],
  ])('%s', (text, id) => expect(namedVehicle(text)?.id).toBe(id));
  test.each(['a mini castle', 'mały dom', 'robot R8 z chwytakiem', 'bolid formuły 1', 'krzesło ogrodowe', 'a red supercar'])(
    'no vehicle in "%s"',
    text => expect(namedVehicle(text)).toBeUndefined(),
  );
  test('search finds them by name, make, year, kind and Polish nickname', () => {
    const ids = (q: string) => searchVehicles(q).map(v => v.id);
    expect(ids('')).toHaveLength(REAL.length);
    expect(ids('ferrari').sort()).toEqual(['f2004', 'f40', 'sp3']);
    expect(ids('Lamborghini Sian')).toEqual(['sian']);
    expect(ids('formuła 1')).toContain('f2004');
    expect(ids('garbus')).toEqual(['beetle']);
    expect(ids('2016')).toContain('chiron');
    expect(ids('xyzzy')).toEqual([]);
  });

  test('a named car gets the proportions of the original, and what differs is said', async () => {
    const L = await lib();
    for (const [text, high] of [
      ['zielone Lamborghini Sián', false],
      ['Fiat 126p', false],
      ['Jeep Wrangler', true],
      ['Ferrari F2004', false],
    ] as const) {
      const p = planOffline(text);
      expect(p.kind).toBe('car');
      const v = vehicle(p.real!.id)!;
      expect(p.features.includes('independent')).toBe(high);
      expect(p.title).toBe(`In the style of the ${v.name}`);
      expect(p.understood.some(u => u.includes(`wheelbase ${v.wheelbase} mm`))).toBe(true);
      expect(p.limits.some(l => /decides the width/.test(l))).toBe(true);
      const r = await build(L, p);
      expect(r.checks).toMatchObject({ clashes: 0, pieces: 1, gearsLocked: 0 });
      expect(r.checks.worstUse).toBeLessThan(0.9);
      const b = modelBounds(r.items.map((i, id) => ({ id, def: L.must(i.part), m: i.m as never })));
      const said = compare(v, high);
      expect((b[5] - b[2]) / 25).toBeCloseTo(said.model.length, 0);
      // studs on the roof and the frame's bumper bar add a little
      expect((b[4] - b[1]) / 25).toBeGreaterThan(said.model.height - 0.2);
      expect((b[4] - b[1]) / 25).toBeLessThan(said.model.height + 0.9);
      expect(Math.abs(said.model.length - said.real.length)).toBeLessThan(said.real.length * 0.13);
      const tyres = r.items.filter(i => /tyre|tire/i.test(L.must(i.part).name)).map(i => i.m[2]);
      expect(Math.max(...tyres) - Math.min(...tyres)).toBeCloseTo((high ? WHEELBASE.high : WHEELBASE.low) * 20, -1);
    }
  }, 60_000);

  test('the drive of the original is respected or the difference is named', () => {
    const chiron = planOffline('Bugatti Chiron');
    expect(chiron.limits.some(l => l.startsWith('The real one drives all four wheels'))).toBe(true);
    const all = modifyPlan(chiron, 'napęd na cztery koła').plan;
    expect(all.features).toContain('independent');
    expect(all.real?.id).toBe('chiron');
    expect(all.limits.some(l => l.startsWith('The real one drives'))).toBe(false);
    expect(all.understood.filter(u => u.startsWith('Proportions of'))).toHaveLength(1);
    expect(planOffline('Ferrari F40').limits.some(l => l.startsWith('The real one drives'))).toBe(false);
    expect(planOffline('garaż na malucha').kind).toBe('house');
  });
  test('another car replaces the proportions of the first', () => {
    const p = modifyPlan(planOffline('Bugatti Chiron'), 'a jednak Porsche 911 GT3 RS').plan;
    expect(p.real?.id).toBe('gt3rs');
    expect(p.understood.filter(u => u.startsWith('Proportions of')).join()).toContain('Porsche');
  });
  test('no question about the kind of car when a real one is named', () => {
    expect(questionsFor('Polonez').map(q => q.id)).not.toContain('style');
  });
  test('a plan from outside can only name a vehicle of the list; its numbers come from here', () => {
    const plan = { kind: 'car', title: 'X', style: 'super', colors: {}, size: 1, features: [], understood: [], limits: [] };
    const p = checkPlan({ ...plan, vehicle: 'countach', body: { z0: -99, z1: 99, roof: 99 } }, () => true);
    expect(p.real).toMatchObject({ id: 'countach', name: 'Lamborghini Countach' });
    expect(p.body!.z1).toBeLessThan(25);
    expect(checkPlan({ ...plan, vehicle: 'batmobile' }, () => true).real).toBeUndefined();
  });
});
