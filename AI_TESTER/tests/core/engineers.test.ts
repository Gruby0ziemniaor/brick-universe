/**
 * The AI as a team of engineers. Nothing here trusts what the team says about its own work: the machines are taken apart, set down
 * and driven once more with the tester's own measurements, and the numbers are compared.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartsLibrary } from '../../../src/core/parts/library.ts';
import { planOffline } from '../../../src/core/ai/plan.ts';
import { designOf } from '../../../src/core/ai/technicplan.ts';
import { Cancelled } from '../../../src/core/ai/build.ts';
import { develop, type Developed } from '../../../src/core/engineer/develop.ts';
import { explain } from '../../../src/core/engineer/explain.ts';
import type { Mode } from '../../../src/core/ai/design.ts';
import type { Study, Trial } from '../../../src/core/engineer/team.ts';
import { lessonsOf } from '../../../src/core/brain/lessons.ts';
import { bindControl } from '../../../src/core/model/model.ts';
import { findConnections } from '../../../src/core/connect/connect.ts';
import { assemble } from '../../../src/core/sim/assemble.ts';
import { createProject, parseProject } from '../../../src/core/project/project.ts';
import { Simulation } from '../../../src/core/sim/simulation.ts';
import { mix } from '../../../src/core/control/control.ts';
import { clashes, floor, inside, library, pos, put, random, run, speed, standing } from './help.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await library();
});
const simulation = async () => ({
  trials: await import('../../../src/core/engineer/trials.ts'),
  physics: await import('../../../src/core/sim/simulation.ts'),
});
const make = (text: string, mode: Mode = 'engineering', trials = false, seed = 1) =>
  develop(L, planOffline(text, seed, true, { mode }), {}, trials ? { trials: simulation } : {});
/** sets a machine down on a flat floor of its own */
async function down(r: Developed) {
  const ps = await put(L, r.result.items);
  const s = new Simulation();
  floor(s);
  const c = s.addConstruct(ps, findConnections(ps), [0, standing(ps) + 0.1, 0], { breakable: true });
  const controls = r.result.controls.map(x => bindControl(x, i => i));
  const set = (o: Record<string, number>) => {
    for (const k of controls) s.setInput(c, k.brick, mix(k.pos, o) * (k.invert ? -1 : 1), k.mode, k.speed, k.gears);
  };
  return { ps, s, c, controls, set };
}

/** from one mechanism on a bench to a hall with four robots */
const TASKS: [level: number, text: string, mode: Mode, least: number][] = [
  [1, 'silnik czterocylindrowy', 'engineering', 40],
  [2, 'skrzynia biegów z sześcioma przełożeniami', 'engineering', 60],
  [3, 'most o ośmiu przęsłach', 'engineering', 300],
  [4, 'spychacz', 'engineering', 150],
  [5, 'terenówka z napędem na cztery koła i skrętną tylną osią', 'engineering', 250],
  [6, 'ciężarówka z trzema osiami', 'engineering', 250],
  [7, 'supersamochód z pięciobiegową automatyczną skrzynią', 'engineering', 300],
  [8, 'dźwig samojezdny z trzema osiami', 'extreme', 350],
  [9, 'wielka koparka gąsienicowa', 'extreme', 250],
  [10, 'fabryka z czterema stanowiskami', 'extreme', 1500],
];
describe('tasks of rising difficulty', () => {
  it.each(TASKS)(
    '[ENG-02] level %i: %s',
    async (_, text, mode, least) => {
      const r = await make(text, mode);
      const { ps, s, c, controls, set } = await down(r);
      expect(ps.length).toBeGreaterThan(least);
      expect(
        ps.filter(p => /^[~=_|]*(Brick|Plate|Tile|Slope|Minifig)\b/.test(p.def.name)).map(p => p.def.name),
        'nothing but Technic',
      ).toEqual([]);
      expect(clashes(ps).length, 'parts inside each other').toBe(0);
      expect(assemble(ps, findConnections(ps)).components.length, 'separate pieces').toBe(1);
      run(s, 0.8);
      expect(c.broken.length, 'joints that opened when it was set down').toBe(0);
      // every motor turns what it is meant to turn; it is tried on its own
      const still: string[] = [];
      for (const k of controls.filter(k => !k.gears && !k.pos?.includes('gear')).slice(0, 9)) {
        const h = c.mech.hinges.find(h => h.motor?.brick === k.brick);
        if (!h) continue;
        const a = c.hingeAngle?.[h.id] ?? 0;
        s.setInput(c, k.brick, 1, k.mode, k.speed);
        let most = 0;
        run(s, 0.35, () => (most = Math.max(most, Math.abs(c.hingeRate[h.id]), Math.abs((c.hingeAngle?.[h.id] ?? 0) - a))));
        s.setInput(c, k.brick, 0, k.mode, k.speed);
        if (most < 0.05) still.push(k.name);
      }
      expect(still, 'motors that do not turn').toEqual([]);
      expect(c.broken.length, 'joints that opened while it moved').toBe(0);
      const stuck = inside(s, c);
      if (['wheels', 'tracks'].includes(designOf(r.plan).base)) {
        // (it may still be rolling from the motor that was tried last)
        set({ drive: 1 });
        run(s, 0.8);
        const from = pos(s, c);
        run(s, 1);
        expect(Math.hypot(pos(s, c)[0] - from[0], pos(s, c)[2] - from[2]), 'way in a second').toBeGreaterThan(5);
        stuck.push(...inside(s, c));
      }
      // (a shock absorber is measured at its full length here although it gets shorter, and a sprocket reaches into its chain)
      expect(
        stuck.filter(x => !/Sprocket.*Chain/.test(x)),
        'moving pieces inside each other',
      ).toEqual([]);
    },
    180000,
  );
});

describe('trials', () => {
  it.each(['terenówka z napędem na cztery koła', 'koparka'])(
    '[ENG-05] what the team reports about %s is what the tester measures',
    async text => {
      const r = await make(text, 'engineering', true);
      const t = r.study.trials.find(t => t.id === 'drive')!;
      expect(t.verdict).toBe('passed');
      const { s, c, set } = await down(r);
      run(s, 1);
      const a = pos(s, c);
      set({ drive: 1 });
      run(s, 2.5);
      const b = pos(s, c);
      const way = Math.hypot(b[0] - a[0], b[2] - a[2]);
      expect(Math.abs(way / t.figures.way - 1), `${way.toFixed(0)} cm here, ${t.figures.way.toFixed(0)} cm reported`).toBeLessThan(0.15);
      expect(t.text).toContain(String(Math.round(t.figures.way)));
    },
    180000,
  );
  it('[ENG-06] nothing is called tried out or verified without a trial that went well', async () => {
    const r = await make('ładowarka kołowa');
    expect(r.study.trials).toEqual([]);
    expect(r.study.decisions.filter(d => d.basis === 'simulated')).toEqual([]);
    expect(JSON.stringify(r.study)).not.toMatch(/\bpassed\b/i);
    const d = designOf(r.plan),
      R = random(4);
    // whatever the trials say, one that did not go well is enough
    for (let i = 0; i < 200; i++) {
      const verdicts = Array.from({ length: Math.floor(R() * 6) }, () => (['passed', 'weak', 'failed'] as const)[Math.floor(R() * 2.4)]);
      const trials = verdicts.map((verdict, n): Trial => ({
        id: (['stand', 'drive', 'steer', 'tilt', 'climb', 'rough'] as const)[n],
        verdict,
        text: 'x.',
        figures: {},
        time: 1,
      }));
      const [n] = lessonsOf(d, { ...r.study, trials } as Study);
      if (n.proof === 'verified') expect(trials.length > 1 && verdicts.every(v => v === 'passed'), verdicts.join()).toBe(true);
    }
  }, 60000);
  it('[ENG-07] a design can be stopped in the middle of its trials', async () => {
    let stop = false,
      at = 0;
    const p = develop(
      L,
      planOffline('wywrotka', 1, true),
      { cancelled: () => stop, stage: i => { if (i >= 12 && !stop) { stop = true; at = Date.now(); } } }, // prettier-ignore
      { trials: simulation },
    );
    await expect(p).rejects.toBeInstanceOf(Cancelled);
    expect(Date.now() - at).toBeLessThan(3000);
  }, 60000);
});

describe('explanation', () => {
  it('[ENG-08] the speed it names is the speed the tester measures on the road', async () => {
    const r = await make('terenówka z napędem na cztery koła');
    const { ps, s, c, set, controls } = await down(r);
    const names = new Map(r.result.groups.map(g => [g.id, g.name]));
    const e = explain(ps, {
      groups: new Map(r.result.items.flatMap((b, i) => (b.g !== undefined ? [[i, names.get(b.g)!] as [number, string]] : []))),
      controls,
      study: r.study,
      limits: r.plan.limits,
    });
    const text = e.advanced.flatMap(x => x.lines.map(l => l.text)).join('\n');
    const m = /At a wheel radius of ([\d.]+) cm this gives ([\d,]+) cm\/s/.exec(text)!;
    expect(m, text).toBeTruthy();
    const said = +m[2].replace(/,/g, '');
    run(s, 0.8);
    set({ drive: 1 });
    run(s, 3.5);
    const is = speed(s, c);
    // it is the free speed of the motor: the road takes a part of it, and nothing can be faster
    expect(is).toBeLessThan(said * 1.06);
    expect(is).toBeGreaterThan(said * 0.6);
    // the parts it points to exist, and what is not there is not explained
    for (const x of [...e.simple, ...e.advanced]) for (const l of x.lines) for (const id of l.parts ?? []) expect(ps[id]).toBeTruthy();
    expect(e.simple.map(x => x.id)).not.toContain('gearbox');
    expect(e.simple.map(x => x.id)).not.toContain('arms');
  }, 60000);
  it.each([
    ['supersamochód', false],
    ['terenówka ze skrętną tylną osią', true],
    ['ciągnik rolniczy', false],
  ])(
    '[ENG-08] %s: the turning circle in the report is the one the tester drives, and the calculated one is near it',
    async (wish, all) => {
      const r = await make(wish, 'engineering', true);
      const said = +/radius of about ([\d.]+) cm at/.exec(r.study.trials.find(t => t.id === 'steer')!.text)![1];
      const why = r.study.decisions.find(d => d.topic === 'Steering')!.why.join('\n');
      const calculated = +(/from about [\d.]+ to ([\d.]+) cm/.exec(why) ?? /radius of about ([\d.]+) cm/.exec(why))![1];
      const { s, c, set } = await down(r);
      set({ drive: 1, turn: 1 });
      run(s, 2);
      // three points of the way are enough for a circle
      const at = [pos(s, c)];
      for (let i = 0; i < 2; i++) {
        run(s, 0.5);
        at.push(pos(s, c));
      }
      const side = (i: number, k: number) => Math.hypot(at[i][0] - at[k][0], at[i][2] - at[k][2]);
      const [a, b, d] = [side(0, 1), side(1, 2), side(0, 2)];
      const h = (a + b + d) / 2;
      const radius = (a * b * d) / 4 / Math.sqrt(h * (h - a) * (h - b) * (h - d));
      expect(Math.abs(said / radius - 1), `${said} cm said, ${radius} cm measured`).toBeLessThan(0.15);
      expect(radius / calculated, `${calculated} cm calculated`).toBeGreaterThan(1);
      expect(radius / calculated).toBeLessThan(1.5);
      // of the springs that were compared, those with which it gets stuck do not win
      const way = (v: { figures: string[] }) => +(/([\d,]+) cm driven/.exec(v.figures.join('\n'))?.[1] ?? '0').replace(/,/g, '');
      const compared = r.study.variants.filter(v => way(v) > 0);
      if (compared.length > 1) expect(way(compared.find(v => v.chosen)!)).toBeGreaterThan(Math.max(...compared.map(way)) * 0.6);
      // the words fit the mechanism: there is no rack in it
      expect(r.result.items.some(b => /Gear Rack/.test(L.must(b.part).name))).toBe(false);
      expect(why).not.toMatch(/rack/i);
      expect(/shrinks/.test(why)).toBe(all);
    },
    60000,
  );
});

describe('limits', () => {
  it('[ENG-09] a hall with eight robots, more than 3,000 parts, is designed and saved in good time', async () => {
    const t0 = Date.now();
    const r = await make('fabryka z ośmioma stanowiskami');
    const ms = Date.now() - t0;
    expect(r.result.items.length).toBeGreaterThan(3000);
    expect(r.result.checks).toMatchObject({ clashes: 0, pieces: 1, gearsLocked: 0 });
    expect(ms).toBeLessThan(30000);
    const p = createProject('Hall', '', {
      ...createProject('x').model,
      bricks: r.result.items.map((b, i) => ({ ...b, id: i + 1 })),
    } as never);
    p.job = { state: 'done', prompt: 'x', stage: 14, plan: r.plan, study: r.study, updated: 1 } as never;
    const back = parseProject(JSON.stringify(p));
    expect(back.model.bricks.length).toBe(r.result.items.length);
    expect(back.job?.study).toEqual(JSON.parse(JSON.stringify(r.study)));
  }, 90000);
  it('[ENG-10] a report of trials that somebody changed in the file does not get into the program', () => {
    const file = (study: unknown) => {
      const p = createProject('x');
      p.job = { state: 'done', prompt: 'x', stage: 14, plan: planOffline('koparka', 1, true), study, updated: 1 } as never;
      return parseProject(JSON.stringify(p));
    };
    const bad: unknown[] = [
      1,
      'passed',
      [],
      { trials: 'all passed' },
      { mode: 'engineering', decisions: [{ agent: 'constructor' }], trials: [], variants: [], rounds: [], review: [] },
      {
        mode: 'engineering',
        decisions: [],
        trials: [{ id: 'toString', verdict: 'passed', text: 'x' }],
        variants: [],
        rounds: [],
        review: [],
      },
      {
        mode: 'engineering',
        decisions: [],
        trials: Array(5000).fill({ id: 'stand', verdict: 'passed', text: 'x' }),
        variants: [],
        rounds: [],
        review: [],
      },
    ];
    for (const b of bad) expect(file(b).job?.study, JSON.stringify(b).slice(0, 80)).toBeUndefined();
  });
  it('[ENG-11] what is not built is said, not shown as if it were', () => {
    for (const [text, says] of [
      ['samochód z kolumnami MacPhersona', /strut|MacPherson/i],
      ['samochód z zawieszeniem wielowahaczowym', /multi-?link/i],
      ['koparka z pneumatycznymi siłownikami', /pneumat|air/i],
      ['walec drogowy', /no tested design for exactly this/],
      ['koparko-ładowarka', /one tool/],
      ['ciężarówka z sześciobiegową skrzynią', /five speeds|six speeds/i],
      ['wywrotka z czterema osiami', /asked for 4 axles.*three at most/],
      ['ciężarówka 8x8', /asked for 4 axles.*three at most/],
      ['pojazd z długim rozstawem osi', /distance between the axles follows/],
    ] as const) {
      const p = planOffline(text, 1, true);
      expect(p.refused, text).toBeUndefined();
      expect(p.limits.join('\n'), text).toMatch(says);
    }
  });
});
