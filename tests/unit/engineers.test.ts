import { beforeAll, describe, expect, it } from 'vitest';
import { lib } from '../lib.ts';
import type { PartsLibrary } from '../../src/core/parts/library.ts';
import { continues, modifyPlan, planOffline, type BuildPlan } from '../../src/core/ai/plan.ts';
import { designOf, inMode } from '../../src/core/ai/technicplan.ts';
import { everyDesign, signature } from '../../src/core/ai/design.ts';
import { develop, remedy } from '../../src/core/engineer/develop.ts';
import { explain } from '../../src/core/engineer/explain.ts';
import { AGENTS, isStudy, STEPS, type Study, type Trial } from '../../src/core/engineer/team.ts';
import { knownOf, lessonsOf, recall } from '../../src/core/brain/lessons.ts';
import { Cancelled, type BuildResult } from '../../src/core/ai/build.ts';
import { bindControl } from '../../src/core/model/model.ts';
import { LAYOUTS } from '../../src/core/engineer/suspension.ts';
import { NOTES } from '../../src/core/brain/brain.ts';

let L: PartsLibrary;
beforeAll(async () => {
  L = await lib();
});
const simulation = async () => ({
  trials: await import('../../src/core/engineer/trials.ts'),
  physics: await import('../../src/core/sim/simulation.ts'),
});
const plan = (t: string, o = {}) => planOffline(t, 1, true, o);
const say = (p: BuildPlan, ...texts: string[]) =>
  texts.reduce((q, t) => {
    expect(continues(q, t), t).toBe(true);
    return modifyPlan(q, t).plan;
  }, p);

describe('understanding everyday Polish', () => {
  it.each([
    ['Zrób mi wielkiego terenowego potwora.', { base: 'wheels', body: 'suv', drive: 'all' }],
    ['Zrób skrzynię biegów z sześcioma przełożeniami.', { bench: 'sixspeed' }],
    ['silnik', { bench: 'engine' }],
    ['duży żuraw wieżowy', { base: 'tower', rig: 'crane' }],
    ['most z ośmioma przęsłami', { base: 'bridge', bays: 8 }],
    ['linia produkcyjna z trzema stanowiskami', { base: 'line', stations: 3 }],
    ['wózek widłowy', { rig: 'forks' }],
    ['ładowarka kołowa', { base: 'wheels', rig: 'bucket' }],
    ['koparko-ładowarka', { base: 'wheels', rig: 'digger' }],
    ['maszyna do drążenia tuneli', { rig: 'cutter' }],
    ['bolid formuły 1', { body: 'formula' }],
    ['autobus', { body: 'bus' }],
    ['pompa kiwakowa', { bench: 'pumpjack' }],
    ['szyb naftowy', { bench: 'pumpjack' }],
    ['pojazd opancerzony', { base: 'wheels', rig: 'gun' }],
    ['ciężarówka z trzema osiami', { body: 'truck', tandem: true }],
    ['supersamochód z pięciobiegową automatyczną skrzynią', { body: 'super', speeds: 5, auto: true }],
    ['fabryka', { base: 'line', rig: 'gripper' }],
  ])('%s', (text, want) => expect(designOf(plan(text))).toMatchObject(want));

  it('says openly when only the nearest machine can be built, and refuses what has no design at all', () => {
    for (const t of ['betoniarka', 'walec drogowy', 'wóz strażacki'])
      expect(plan(t).limits.join(' '), t).toMatch(/no tested design for exactly this/);
    for (const t of ['statek', 'dom', 'zamek']) expect(plan(t).refused, t).toBeTruthy();
  });

  it('invents a combination that is not in the library yet, and another one when that is known', () => {
    const t = 'Zbuduj mi coś, czego jeszcze nie ma w bibliotece.';
    const known: string[] = [];
    for (let i = 0; i < 12; i++) known.push(signature(designOf(planOffline(t, i, true, { known }))));
    expect(new Set(known).size).toBe(12);
  });
});

describe('a conversation about one machine', () => {
  it('keeps what was said before', () => {
    const p = say(
      plan('Zrób mi terenówkę'),
      'Dodaj mu napęd na cztery koła.',
      'Chcę, żeby miał skrętną tylną oś.',
      'Dodaj skrzynię biegów z trzema przełożeniami',
      'przemaluj na niebiesko',
    );
    expect(designOf(p)).toMatchObject({ body: 'suv', drive: 'all', crab: true, speeds: 3 });
    expect(p.colors.main).toBe(1);
  });
  it('a more advanced suspension is really another one, or it says why not', () => {
    const tractor = plan('traktor');
    expect(designOf(tractor).rear).toBe('pendulum');
    const t = 'Zmień zawieszenie na bardziej zaawansowane.';
    expect(modifyPlan(tractor, t).plan.limits.join(' ')).toMatch(/keeps its swinging rear axle/);
    const truck = plan('wywrotka');
    expect(designOf(truck).rear).toBe('pendulum');
    expect(designOf(modifyPlan(truck, t).plan).rear).toBe('wishbone');
    // the last step: nothing better is built, and the answer says so
    const best = say(plan('terenówka'), t);
    expect(modifyPlan(best, t).plan.limits.join(' ')).toMatch(/most advanced suspension/);
  });
  it('a new subject starts a new model', () => {
    const p = plan('Zrób mi terenówkę');
    for (const t of ['Zbuduj koparkę', 'Zrób nowy model: most', 'Zbuduj mi coś, czego jeszcze nie ma w bibliotece.'])
      expect(continues(p, t), t).toBe(false);
  });
  it('the plan that is changed stays as it was', () => {
    const p = plan('ciężarówka'),
      before = structuredClone(p);
    modifyPlan(p, 'dodaj skrzynię biegów');
    inMode(p, 'extreme');
    expect(p).toEqual(before);
  });
});

describe('modes', () => {
  it('take what was asked for and decide only about the rest', () => {
    for (const mode of ['creative', 'engineering', 'extreme'] as const) {
      const d = designOf(plan('terenówka z napędem na tył i miękkim zawieszeniem', { mode }));
      expect(d, mode).toMatchObject({ body: 'suv', drive: 'rear', spring: 'soft' });
    }
    expect(designOf(plan('supersamochód', { mode: 'extreme' })).speeds).toBeGreaterThanOrEqual(3);
    expect(designOf(plan('supersamochód', { mode: 'engineering' })).speeds).toBeUndefined();
  });
  it('can be switched with the machine kept', () => {
    const p = plan('terenówka z napędem na tył');
    const x = inMode(p, 'extreme').plan;
    expect(x.mode).toBe('extreme');
    expect(designOf(x)).toMatchObject({ base: 'wheels', body: 'suv', drive: 'rear' });
    expect(signature(designOf(inMode(x, 'engineering').plan))).toBe(signature(designOf(p)));
    // the same for a machine that was made in that mode, and for sizes
    for (const t of ['supersamochód', 'wieża widokowa', 'most', 'dźwig na kołach', 'ciężarówka']) {
      const rich = plan(t, { mode: 'extreme' });
      expect(signature(designOf(rich)), t).not.toBe(signature(designOf(plan(t))));
      expect(signature(designOf(inMode(rich, 'engineering').plan)), t).toBe(signature(designOf(plan(t))));
      expect(signature(designOf(inMode(plan(t), 'extreme').plan)), t).toBe(signature(designOf(rich)));
    }
    // what somebody asked for in between stays
    const asked = say(plan('supersamochód', { mode: 'extreme' }), 'daj skrzynię z trzema biegami');
    expect(designOf(inMode(asked, 'engineering').plan).speeds).toBe(3);
  });
});

const study = (over: Partial<Study> = {}): Study => ({
  mode: 'engineering',
  decisions: [],
  trials: [],
  variants: [],
  rounds: [],
  review: [],
  ms: 1,
  ...over,
});
const trial = (id: Trial['id'], verdict: Trial['verdict'], figures: Record<string, number> = {}): Trial => ({
  id,
  verdict,
  text: 'Text.',
  figures,
  time: 1,
});

describe('the team of engineers', () => {
  let car: BuildResult, s: Study, p: BuildPlan;
  const stages: number[] = [];
  beforeAll(async () => {
    const r = await develop(L, plan('supersamochód z trzybiegową skrzynią'), { stage: i => stages.push(i) }, { trials: simulation });
    [car, s, p] = [r.result, r.study, r.plan];
  }, 120000);

  it('goes through all steps in order', () => {
    expect(stages).toEqual([...stages].sort((a, b) => a - b));
    expect(new Set(stages).size).toBe(STEPS.length);
  });
  it('every engineer has something to say and gives reasons', () => {
    expect(new Set(s.decisions.map(d => d.agent)).size).toBeGreaterThanOrEqual(Object.keys(AGENTS).length - 1);
    for (const d of s.decisions) expect(d.why.length, d.topic).toBeGreaterThan(0);
  });
  it('tried it out in the simulation and kept to what was asked for', () => {
    expect(s.trials.map(t => t.id)).toEqual(expect.arrayContaining(['stand', 'drive', 'steer', 'gears']));
    expect(s.trials.filter(t => t.verdict === 'failed')).toEqual([]);
    const g = s.trials.find(t => t.id === 'gears')!.figures;
    [3 / 7, 5 / 7, 25 / 21].forEach((v, i) => expect(g[`speed${i + 1}`]).toBeCloseTo(v, 1));
    expect(designOf(p).speeds).toBe(3);
    expect(car.checks).toMatchObject({ clashes: 0, pieces: 1, gearsLocked: 0 });
  });
  it('compares variants by measurements and marks the one it took', () => {
    if (s.variants.length) expect(s.variants.filter(v => v.chosen).length).toBe(1);
    expect(s.review.map(a => a.question)).toEqual(
      expect.arrayContaining([
        'Is the chassis rigid enough?',
        'Is the drive efficient?',
        'Does the suspension work?',
        'Could it be lighter?',
        'Could it be simpler?',
      ]),
    );
  });
  it('explains the machine in plain words and with numbers', () => {
    const names = new Map(car.groups.map(g => [g.id, g.name]));
    const e = explain(
      car.items.map((b, id) => ({ id, def: L.must(b.part), m: b.m })),
      {
        groups: new Map(car.items.flatMap((b, i) => (b.g !== undefined ? [[i, names.get(b.g)!] as [number, string]] : []))),
        controls: car.controls.map(c => bindControl(c, i => i)),
        study: s,
        limits: p.limits,
      },
    );
    const ids = (l: typeof e.simple) => l.map(c => c.id);
    for (const l of [e.simple, e.advanced]) expect(ids(l)).toEqual(expect.arrayContaining(['force', 'suspension', 'steering', 'limits']));
    const all = JSON.stringify(e.advanced);
    expect(all).toContain('N·cm');
    expect(all).not.toMatch(/NaN|undefined|Infinity/);
    expect(JSON.stringify(e.simple)).not.toMatch(/NaN|undefined|N·cm/);
  });
  it('the study survives a file, a damaged one is dropped', () => {
    const copy = JSON.parse(JSON.stringify(s));
    expect(isStudy(copy)).toBe(true);
    for (const bad of [
      null,
      [],
      {},
      { ...copy, trials: [{ id: 'fly', verdict: 'passed', text: 'x' }] },
      { ...copy, decisions: [{ agent: '__proto__' }] },
      { ...copy, review: 'yes' },
    ])
      expect(isStudy(bad)).toBe(false);
  });
  it('without a simulation nothing is called tried out', async () => {
    const r = await develop(L, plan('wywrotka'));
    expect(r.study.trials).toEqual([]);
    expect(r.study.untested).toBeTruthy();
    const [note] = lessonsOf(designOf(r.plan), r.study);
    expect(note.proof).toBe('hypothesis');
    expect(note.text).toMatch(/Nobody has tried it out/);
  }, 60000);
  it('stops when it is told to, and refuses what was refused', async () => {
    await expect(develop(L, plan('koparka'), { cancelled: () => true })).rejects.toBeInstanceOf(Cancelled);
    await expect(develop(L, plan('statek'))).rejects.toThrow(/no tested design/);
  });
});

describe('learning from trials', () => {
  const fast = designOf({ ...plan('terenówka') });
  it('a repair never touches what the request laid down', () => {
    const d = { ...fast, pair: 'fast' as const, drive: 'rear' as const };
    const t = trial('climb', 'failed');
    expect(remedy(d, t, new Set())!.change).toEqual({ pair: 'slow' });
    expect(remedy(d, t, new Set(['pair']))!.change).toEqual({ drive: 'all' });
    expect(remedy(d, t, new Set(['pair', 'drive']))).toBeNull();
    expect(remedy({ base: 'tower', rig: 'crane', storeys: 4 }, trial('tilt', 'failed'), new Set())!.change).toEqual({ storeys: 3 });
  });
  it('what held becomes a verified pattern, what broke stays a hypothesis', () => {
    const good = study({ trials: [trial('stand', 'passed'), trial('drive', 'passed')] });
    const bad = study({ trials: [trial('stand', 'passed'), trial('drive', 'failed')] });
    expect(lessonsOf(fast, good)[0]).toMatchObject({ kind: 'pattern', proof: 'verified', team: true });
    expect(lessonsOf(fast, bad)[0]).toMatchObject({ kind: 'principle', proof: 'hypothesis' });
    expect(knownOf(lessonsOf(fast, good))).toEqual([signature(fast)]);
  });
  it('a lesson is used the next time, but not against the request', () => {
    const from = { ...fast, pair: 'fast' as const };
    const l = lessonsOf(
      fast,
      study({ rounds: [{ text: 'A slower pair', kept: true, from, change: { pair: 'slow' } } as Study['rounds'][number]] }),
    );
    expect(recall(l, from, new Set())?.change).toEqual({ pair: 'slow' });
    expect(recall(l, from, new Set(['pair']))).toBeNull();
    expect(recall(l, fast, new Set())).toBeNull();
  });
  it('suspensions that are not built are marked as such and have a note that says so', () => {
    for (const l of LAYOUTS) {
      const n = NOTES.find(x => x.id === l.note);
      expect(n, l.id).toBeTruthy();
      expect(n!.proof === 'hypothesis', l.id).toBe(!l.built);
    }
  });
  it('every combination has its own signature', () => expect(new Set(everyDesign().map(signature)).size).toBe(everyDesign().length));
});
