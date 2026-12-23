import { describe, expect, it } from 'vitest';
import { checkPlan, modifyPlan, planOffline } from '../../src/core/ai/plan.ts';
import { questionsFor, withAnswers } from '../../src/core/ai/questions.ts';
import { addNeeds, checkNeed, readNeeds } from '../../src/core/manager/needs.ts';
describe('offline planner', () => {
  it.each([
    ['Build me a red supercar', 'car', 'super', 4],
    ['something like a Bugatti', 'car', 'hyper', 1],
    ['a yellow excavator with a big bucket', 'excavator', 'standard', 14],
    ['Zbuduj niebieską koparkę', 'excavator', 'standard', 1],
    ['mobile crane', 'crane', 'standard', 14],
    ['a friendly robot', 'robot', 'standard', 71],
    ['Iron Man inspired armour', 'armour', 'standard', 320],
    ['mech suit I can drive', 'mech', 'standard', 72],
    ['three storey house with a chimney', 'house', 'gable', 19],
    ['czarny czołg', 'tank', 'standard', 0],
    ['two speed gearbox', 'gearbox', 'standard', 71],
    ['dump truck in green', 'truck', 'dump', 2],
    ['biały samochód terenowy', 'car', 'suv', 15],
    ['medieval castle', 'castle', 'standard', 71],
    ['suspension bridge', 'bridge', 'standard', 71],
    ['propeller plane', 'plane', 'standard', 15],
    ['pirate ship', 'ship', 'sail', 4],
    ['old windmill', 'windmill', 'standard', 15],
    ['wieżowiec', 'skyscraper', 'standard', 71],
  ])('%s', (text, kind, style, color) => {
    const p = planOffline(text);
    expect([p.kind, p.style, p.colors.main]).toEqual([kind, style, color]);
  });
  it('reads floors, size and features', () => {
    const p = planOffline('huge 5 floor house with a garden');
    expect(p).toMatchObject({ floors: 5, size: 1.45 });
    expect(p.features).toContain('garden');
    expect(planOffline('three storey house').floors).toBe(3);
  });
  it('says so when it does not understand', () => {
    const p = planOffline('a philosophical concept');
    expect(p.kind).toBe('sculpture');
    expect(p.limits[0]).toMatch(/did not recognise/);
  });
  it('is honest about physics', () => {
    expect(planOffline('flying robot').limits.join()).toMatch(/cannot fly/);
  });
  it('applies changes to an existing plan', () => {
    const a = planOffline('red supercar');
    const b = modifyPlan(a, 'make it blue with a spoiler');
    expect(b.plan.kind).toBe('car');
    expect(b.plan.style).toBe('super');
    expect(b.plan.colors.main).toBe(1);
    expect(b.plan.features).toContain('spoiler');
    expect(modifyPlan(planOffline('house'), 'one more floor please').plan.floors).toBe(3);
    expect(modifyPlan(a, 'turn it into a tank').plan.kind).toBe('tank');
    expect(modifyPlan(b.plan, 'remove the spoiler').plan.features).not.toContain('spoiler');
  });
  it('rejects or repairs outside plans', () => {
    const ok = (c: number) => c < 500;
    expect(() => checkPlan({ kind: 'dragon' }, ok)).toThrow();
    expect(() => checkPlan({ kind: 'sculpture', shapes: [{ op: 'box', at: [0, 0], size: [1, 1, 1] }] }, ok)).toThrow(/no usable shapes/);
    const p = checkPlan(
      {
        kind: 'sculpture',
        size: 99,
        colors: { main: 99999 },
        shapes: [
          { op: 'box', at: [0, 0, 0], size: [4, 4, 4], color: 4 },
          { op: 'box', at: [0, NaN, 0], size: [4, 4, 4], color: 4 },
        ],
      },
      ok,
    );
    expect(p.size).toBe(1.8);
    expect(p.colors.main).toBe(1);
    expect(p.shapes!.length).toBe(1);
  });
});

describe('mechanics in plain words', () => {
  const gear = (t: string) => planOffline(t).features.filter(f => ['independent', 'rwd', 'fwd', 'soft', 'hard'].includes(f));
  it.each([
    ['Zbuduj mi samochód terenowy 4x4 z niezależnym zawieszeniem i napędem na cztery koła', ['independent']],
    ['terenówka na miękkim zawieszeniu', ['independent', 'soft']],
    ['samochód z napędem na przednie koła i dyferencjałem', ['independent', 'fwd']],
    ['jeep, twarde amortyzatory, tylny napęd', ['independent', 'rwd', 'hard']],
    ['sportowe auto z napędem na tył', []],
    ['SUV bez zawieszenia', []],
    ['car with double wishbone suspension and rear wheel drive', ['independent', 'rwd']],
    ['ciężarówka 4x4', ['independent']],
    ['zwykła ciężarówka', []],
  ])('%s', (t, want) => expect(gear(t).sort()).toEqual([...want].sort()));
  it.each([
    ['zrób mi jakąś brykę', 'car', 'sedan'],
    ['bolid F1', 'car', 'formula'],
    ['samochód wyścigowy', 'car', 'race'],
    ['radiowóz', 'car', 'police'],
    ['Off-road truck', 'truck', 'box'],
    ['ford mustang', 'car', 'classic'],
    ['Mercedes ze skrzynią biegów', 'car', 'sedan'],
    ['skrzynia biegów do samochodu', 'gearbox', 'standard'],
    ['łódka', 'ship', 'cargo'],
    ['dom z garażem', 'house', 'gable'],
    ['żółty żuraw', 'crane', 'standard'],
    ['a random melody', 'sculpture', 'standard'],
  ])('%s → %s', (t, kind, style) => {
    const p = planOffline(t);
    expect([p.kind, p.style]).toEqual([kind, style]);
  });
  it('reads colours whose Polish names start with an accent', () => {
    expect(planOffline('żółte auto').colors.main).toBe(14);
    expect(planOffline('zolte auto').colors.main).toBe(14);
  });
  it('sets a length where it can and says so where it cannot', () => {
    expect(planOffline('most o długości 60 cm').length).toBe(75);
    expect(planOffline('statek 80 wypustek').length).toBe(80);
    const car = planOffline('samochód długi na 40 cm');
    expect(car.length).toBeUndefined();
    expect(car.limits.join()).toMatch(/size of this kind of model/);
    expect(planOffline('huge car').size).toBe(1);
  });
  it('names every wish it cannot fulfil', () => {
    const l = planOffline(
      'jeep ze sztywnymi mostami, silnikiem V8, otwieranymi drzwiami, wyciągarką, przyczepą, skrzynią biegów i 4 silnikami',
    ).limits.join('\n');
    for (const w of ['Solid axles', 'pistons', 'Doors', 'winch', 'trailer', 'gearbox to shift', '4 motors']) expect(l).toContain(w);
  });
  it('changes the running gear of a design and keeps the rest', () => {
    const a = planOffline('czerwona ciężarówka');
    const b = modifyPlan(a, 'daj jej napęd 4x4').plan;
    expect(b.features).toEqual(['independent', 'solid']);
    const c = modifyPlan(b, 'zmień zawieszenie na miękkie').plan;
    expect(c.features).toEqual(['independent', 'solid', 'soft']);
    const d = modifyPlan(c, 'napęd tylko na tył').plan;
    expect(d.features.sort()).toEqual(['independent', 'rwd', 'soft', 'solid']);
    expect(d.understood.filter(u => u.startsWith('Drive:'))).toEqual(['Drive: rear wheels, through a differential']);
    expect([d.kind, d.colors.main]).toEqual(['truck', 4]);
    const e = modifyPlan(d, 'make it bigger');
    expect(e.changes).toEqual([]);
    expect(e.plan.limits.join()).toMatch(/cannot be made longer/);
  });
});
describe('suspension by kind of vehicle', () => {
  it.each([
    ['ciężarówka 4x4', true],
    ['wywrotka z zawieszeniem', true],
    ['ciężarówka z niezależnym zawieszeniem', false],
    ['truck on double wishbones', false],
    ['ciężarówka ze sztywnym mostem', true],
    ['ciężarówka, niezależne zawieszenie', false],
    ['ciężarówka, zależne zawieszenie z tyłu', true],
    ['terenówka z zawieszeniem', false],
    ['jeep ze sztywnymi mostami', false],
  ])('%s: solid rear axle %s', (t, solid) => {
    const p = planOffline(t);
    expect(p.features).toContain('independent');
    expect(p.features.includes('solid')).toBe(solid);
    expect(p.understood.some(u => u.includes('solid axle that swings'))).toBe(solid);
  });
  it('says what of a wish for solid axles is not built', () => {
    expect(planOffline('jeep ze sztywnymi mostami').limits.join()).toMatch(/tested on trucks only/);
    expect(planOffline('ciężarówka ze sztywnymi mostami').limits.join()).toMatch(/Only the rear axle is solid/);
    expect(planOffline('ciężarówka 4x4').limits.join()).not.toMatch(/solid/);
  });
  it('goes back to springs on every wheel when asked', () => {
    const p = modifyPlan(planOffline('ciężarówka 4x4'), 'daj niezależne zawieszenie').plan;
    expect(p.features).toEqual(['independent']);
  });
  it('drops the word where it would promise too much', () => {
    const j = { kind: 'car', title: 'x', style: 'sedan', colors: { main: 4, second: 0, accent: 14 }, features: ['independent', 'solid'] };
    expect(checkPlan(j, () => true).features).toEqual(['independent']);
    expect(checkPlan({ ...j, kind: 'truck', style: 'box' }, () => true).features).toEqual(['independent', 'solid']);
    expect(checkPlan({ ...j, kind: 'truck', style: 'box', features: ['solid'] }, () => true).features).toEqual([]);
  });
});
describe('questions before building', () => {
  const ids = (t: string) => questionsFor(t).map(q => q.id);
  it('asks only when the main choice is open', () => {
    expect(ids('samochód')).toEqual(['style', 'colour']);
    expect(ids('dom')).toEqual(['style', 'floors', 'colour']);
    expect(ids('coś ładnego')).toEqual(['subject']);
    expect(ids('zielona terenówka z zawieszeniem')).toEqual(['drive', 'spring']);
    for (const t of [
      'small robot',
      'modern house with three floors',
      'a flying supercar',
      'tower with 4 floors',
      'Red supercar with a spoiler',
      'Zbuduj mi samochód terenowy 4x4 z niezależnym zawieszeniem, silnikiem, skrętnymi przednimi kołami i napędem na cztery koła.',
    ])
      expect(ids(t), t).toEqual([]);
  });
  it('every answer is understood by the planner', () => {
    for (const t of ['samochód', 'dom', 'coś ładnego', 'terenówka z zawieszeniem', 'ciężarówka', 'statek', 'robot', 'zamek']) {
      const qs = questionsFor(t);
      for (const q of qs) {
        const plans = q.options.map((_, i) => {
          const p = planOffline(withAnswers(t, qs, { [q.id]: i }));
          return JSON.stringify([p.kind, p.style, p.colors, p.size, p.floors, [...p.features].sort()]);
        });
        // the colour of "You choose" may be one of those on offer
        expect(new Set(plans).size, `${t}: ${q.id}`).toBeGreaterThanOrEqual(q.options.length - (q.id === 'colour' ? 1 : 0));
      }
    }
  });
});
describe('requirements', () => {
  const read = (t: string) => readNeeds(t).map(({ text: _, ...n }) => n);
  it('finds limits in a sentence', () => {
    expect(read('samochód do 1500 klocków, maksymalnie 2 kg i do 300 zł')).toEqual([
      { kind: 'parts', max: 1500 },
      { kind: 'mass', max: 2000 },
      { kind: 'price', max: 300, currency: 'PLN' },
    ]);
    expect(read('at most 1,200 parts and no more than 30 cm long')).toEqual([
      { kind: 'parts', max: 1200 },
      { kind: 'length', max: 30 },
    ]);
    expect(read('co najmniej 5 km/h')[0].min).toBeCloseTo(1.389, 2);
    expect(read('nie szerszy niż do 20 cm szerokości')).toEqual([{ kind: 'width', max: 20 }]);
    expect(read('red car with 4 motors')).toEqual([]);
  });
  it('are compared with the model, and words are never called fulfilled', () => {
    const f = { parts: 1800, mass: 1500, size: { length: 33, width: 20, height: 14 } };
    const [parts, mass] = addNeeds([], readNeeds('do 1500 klocków i do 2 kg'));
    expect(checkNeed(parts, f)).toEqual({ state: 'bad', title: 'Parts: at most 1,500', text: 'Now: 1,800' });
    expect(checkNeed(mass, f).state).toBe('ok');
    expect(checkNeed({ id: 9, kind: 'note', text: 'ma być ładny' }, f).state).toBe('unknown');
    const again = addNeeds([parts, mass], readNeeds('do 2000 klocków'));
    expect(again.length).toBe(2);
    expect(again[0]).toMatchObject({ id: parts.id, max: 2000 });
  });
});
