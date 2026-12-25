/**
 * The coordinator. It goes through the work of a constructor step by step: understand, choose the type, lay down sizes and systems,
 * let every engineer decide, build, try out, repair, present. Drafts are kept, so nothing is worked out twice, and the simulation is
 * asked only where a calculation cannot tell.
 */
import { BASE_NAMES, settle, signature, type Design } from '../ai/design.ts';
import { Cancelled, type BuildHooks, type BuildResult } from '../ai/build.ts';
import { finishTechnic, technicDesign } from '../ai/machinery.ts';
import type { BuildPlan } from '../ai/plan.ts';
import { designOf, withDesign } from '../ai/technicplan.ts';
import type { Pair } from '../ai/wheeled.ts';
import { engineer, type Physics } from '../analysis/engineer.ts';
import type { Placed } from '../connect/connect.ts';
import type { Note } from '../brain/brain.ts';
import { recall } from '../brain/lessons.ts';
import { bindControl } from '../model/model.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { count } from '../text.ts';
import {
  checkParts,
  checkStructure,
  designChassis,
  designDrive,
  designGearbox,
  designSteering,
  efficiency,
  type Advice,
  type Brief,
} from './agents.ts';
import { survey, type Facts } from './facts.ts';
import { designSuspension, SPRING_NAMES, springsOf, type SpringChoice } from './suspension.ts';
import { aimsOf, STEPS, text, type Answer, type Decision, type Study, type Trial, type Variant } from './team.ts';
import type * as Lab from './trials.ts';

const { one, whole, pct } = text;
export type Trials = typeof Lab;
export interface DevelopOptions {
  /** what earlier work has taught, see brain/lessons.ts */ notes?: Note[];
  /** brings the simulation; without it nothing is called tried out */ trials?: () => Promise<{ trials: Trials; physics: Physics }>;
}
export interface Developed {
  plan: BuildPlan;
  result: BuildResult;
  study: Study;
}
interface Draft {
  design: Design;
  plan: BuildPlan;
  k: ReturnType<typeof technicDesign>;
  ps: Placed[];
  facts: Facts;
  subject: Lab.Subject;
}
/** more parts than this take too long to simulate while someone waits */
const TOO_MANY = 1000;

export async function develop(lib: PartsLibrary, plan: BuildPlan, hooks: BuildHooks = {}, o: DevelopOptions = {}): Promise<Developed> {
  const t0 = Date.now();
  if (plan.refused) throw new Error(plan.refused);
  const log: string[] = [];
  const stop = () => {
    if (hooks.cancelled?.()) throw new Cancelled();
  };
  const step = async (i: number, note: string) => {
    stop();
    log.push(`${STEPS[i]}: ${note}`);
    hooks.stage?.(i, note);
    await new Promise(r => setTimeout(r, 0));
  };
  const mode = plan.mode ?? 'engineering';
  const fixed = new Set(plan.fixed ?? []);
  const decisions: Decision[] = [];
  const drafts = new Map<string, Draft>();
  const draft = async (d: Design): Promise<Draft> => {
    const key = signature(d);
    const old = drafts.get(key);
    if (old) return old;
    stop();
    const p = withDesign(plan, d);
    const k = await finishTechnic(technicDesign(p), lib);
    const ps: Placed[] = k.items.map((b, i) => ({ id: i, def: lib.must(b.part), m: b.m }));
    const facts = survey(ps);
    const out = new Set(k.groups.filter(g => /Output shaft/.test(g.name)).map(g => g.id));
    const made: Draft = {
      design: d,
      plan: p,
      k,
      ps,
      facts,
      subject: {
        ps,
        cs: facts.cs,
        controls: k.controls.map(c => bindControl(c, i => i)),
        design: d,
        ...(out.size ? { output: new Set(k.items.flatMap((b, i) => (b.g !== undefined && out.has(b.g) ? [i] : []))) } : {}),
      },
    };
    drafts.set(key, made);
    await new Promise(r => setTimeout(r, 0));
    return made;
  };

  // ---- 1 to 6: what it is and what it needs -------------------------------------------------------
  await step(0, plan.title);
  let now = await draft(designOf(plan));
  const d0 = now.design;
  decisions.push({
    agent: 'chief',
    topic: 'Task',
    choice: plan.title,
    why: [
      fixed.size
        ? 'What you asked for stays exactly as you said. The engineers decide only about the rest.'
        : 'You left the mechanics open, so the engineers choose what suits the task best.',
      mode === 'creative'
        ? 'Creative mode: unusual mechanics and colours come first.'
        : mode === 'extreme'
          ? 'Extreme detail: as many working mechanisms as fit together.'
          : 'Engineering mode: function, stability and precision come first.',
    ],
    basis: 'rule',
  });
  await step(1, BASE_NAMES[d0.base]);
  const f0 = now.facts;
  await step(2, `about ${one(f0.report.size[0])} by ${one(f0.report.size[2])} cm, ${one(f0.report.size[1])} cm high`);
  const systems = (
    [
      [f0.report.motors.length, 'motor'],
      [f0.m.meshes.length, 'gear pair'],
      [f0.ps.filter(p => p.def.role.differential).length, 'differential'],
      [f0.m.springs.length, 'shock absorber'],
      [f0.m.belts.length, 'chain or track', 'chains or tracks'],
      [f0.m.rams.length, 'linear actuator'],
      [f0.m.pistons.length, 'piston'],
      [f0.m.shifts.length, 'driving ring'],
    ] as [number, string, string?][]
  ).filter(([n]) => n);
  await step(3, systems.length ? systems.map(([n, w, m]) => count(n, w, m)).join(', ') : 'No moving parts');
  await step(4, `${new Set(f0.ps.map(p => p.def.id)).size} kinds of LEGO Technic parts, no bricks or plates`);
  await step(5, `${count(now.k.groups.length, 'assembly', 'assemblies')}, each a unit of its own`);

  // ---- 7 to 11: the engineers ----------------------------------------------------------------------
  const aims = aimsOf(d0, plan.aims);
  const brief = (d: Draft): Brief => ({ design: d.design, aims, fixed, facts: d.facts, lib });
  let change: Partial<Design> = {};
  const take = (a: Advice | null) => {
    if (!a) return;
    decisions.push(a.decision);
    change = { ...change, ...a.change };
  };
  const chassis = designChassis(brief(now));
  await step(6, chassis.decision.choice);
  await step(7, `${f0.cs.length} connections, all pins sit in holes that line up`);
  const drive = designDrive(brief(now)),
    box = designGearbox(brief(now));
  take(drive);
  take(box);
  await step(8, [drive.decision.choice, box?.decision.choice].filter(Boolean).join(', '));
  let sets: SpringChoice[] = [];
  const steering = designSteering(brief(now));
  if (d0.base === 'wheels' && f0.axles.length > 1) {
    const s = designSuspension(d0, {
      springs: await springsOf(lib),
      front: f0.axles[0].load / f0.axles[0].wheels.length,
      rear: f0.axles[1].load / f0.axles[1].wheels.length,
      aims,
      fixed,
      clearance: f0.clearance,
    });
    if (s) {
      sets = s.sets;
      take({ decision: s.decision, change: s.best });
      await step(9, s.decision.choice);
    }
  } else await step(9, d0.base === 'tracks' ? 'Tracks steer by turning at different speeds' : 'Not needed for this construction');
  take(steering);
  let chosen = settle({ ...d0, ...change }).design;
  // an earlier trial of the same combination went wrong: start from what helped then
  const learned = recall(o.notes ?? [], chosen, fixed);
  if (learned) chosen = settle({ ...chosen, ...learned.change }).design;
  now = await draft(chosen);
  // chassis and strength are judged on what the others have chosen
  decisions.splice(1, 0, designChassis(brief(now)).decision);
  const strength = checkStructure(brief(now)).decision;
  await step(10, strength.choice);

  // ---- 12: the model ---------------------------------------------------------------------------------
  const lay = async (d: Draft) => {
    const l = d.k.items;
    for (let n = 0; n < l.length; n += Math.max(8, Math.ceil(l.length / 24))) {
      stop();
      hooks.preview?.(l.slice(0, n));
      hooks.progress?.(n / l.length);
      await new Promise(r => setTimeout(r, 0));
    }
    hooks.preview?.(l);
  };
  await step(11, `${now.ps.length} parts`);
  await lay(now);

  // ---- 13: trials --------------------------------------------------------------------------------------
  let trials: Trial[] = [],
    untested: string | undefined;
  const variants: Variant[] = [],
    rounds: Study['rounds'] = [];
  let tools: { trials: Trials; physics: Physics } | undefined;
  if (!o.trials) untested = 'The simulation was switched off, so nothing here has been tried out yet.';
  else {
    await step(12, 'Loading the physics engine');
    tools = await o.trials();
    await tools.trials.ready();
  }
  const T = tools?.trials;
  // the run over the bumps is the longest trial, so each design makes it only once
  const runs = new Map<Draft, Awaited<ReturnType<Trials['bumps']>>>();
  const overBumps = async (d: Draft, w: Lab.Watch) => {
    if (!runs.has(d)) runs.set(d, await T!.bumps(d.subject, w));
    return runs.get(d)!;
  };
  const nameOf = (d: Draft) => (i: number) => d.k.controls.find(c => c.index === i)?.name ?? '';
  /** what is put into the simulation: one station stands for all, because they are equal */
  const small = async (d: Draft): Promise<Draft | null> => {
    if (d.design.base === 'line' && (d.design.stations ?? 1) > 1) {
      untested = 'All stations are equal, so one of them was tried out alone.';
      return draft({ ...d.design, stations: 1 });
    }
    if (d.ps.length <= TOO_MANY) return d;
    untested = `With ${count(d.ps.length, 'part')} the trials would take too long here. Run them in the test lab.`;
    return null;
  };
  const tryAll = async (d: Draft): Promise<Trial[]> => {
    if (!T) return [];
    const m = await small(d);
    if (!m) return [];
    const s = m.subject,
      b = m.design.base,
      full = mode !== 'creative';
    const jobs: [string, (w: Lab.Watch) => Promise<Trial[] | Trial | null>][] = [
      ['Standing and driving', w => T.road(s, w)],
      ...(m.facts.m.shifts.length ? [['Changing gears', (w: Lab.Watch) => T.gears(s, w)] as (typeof jobs)[number]] : []),
      ['Moving parts', w => T.arms(s, w, nameOf(m))],
      ...(full && b === 'wheels'
        ? ([
            ['Uneven track', async w => ((r: Awaited<ReturnType<typeof overBumps>>) => r && T.rough(r))(await overBumps(m, w))],
            ['Climbing a slope', w => T.climb(s, w)],
          ] as typeof jobs)
        : []),
      ...(full && ['wheels', 'tracks', 'stand', 'tower', 'line'].includes(b)
        ? [['Tilting table', (w: Lab.Watch) => T.tilt(s, w)] as (typeof jobs)[number]]
        : []),
      ...(b === 'tower' ? [['Earthquake', (w: Lab.Watch) => T.quake(s, w)] as (typeof jobs)[number]] : []),
      ...(b === 'bridge' ? [['Load in the middle of the bridge', (w: Lab.Watch) => T.span(s, w)] as (typeof jobs)[number]] : []),
    ];
    const out: Trial[] = [];
    for (const [i, [note, job]] of jobs.entries()) {
      const r = await job({ stop, progress: (f, n) => hooks.progress?.((i + f) / jobs.length, n || note) });
      if (r) out.push(...(Array.isArray(r) ? r : [r]));
    }
    return out;
  };

  let compared: Study['compared'];
  if (sets.length > 1 && !fixed.has('spring')) {
    const l = sets.slice(0, mode === 'extreme' ? 3 : 2);
    if (T && mode !== 'creative' && now.ps.length <= TOO_MANY) {
      // the springs that look best on paper drive over the same bumps
      await step(12, `Comparing ${l.length} designs on an uneven track`);
      compared = 'simulated';
      const tried: { v: Variant; d: Draft }[] = [];
      const ways: number[] = [];
      for (const [i, s] of l.entries()) {
        const run = async () => {
          const d = await draft(settle({ ...now.design, ...springs(s, now.design) }).design);
          return { d, r: await overBumps(d, { stop, progress: (f, n) => hooks.progress?.((i + f) / l.length, n) }) };
        };
        let { d, r } = await run();
        // it shakes itself apart: the springs are not to blame, the speed is
        for (
          let slower = SLOWER[now.design.pair ?? 'slow'];
          !i && r?.broken && slower && !now.design.speeds && !fixed.has('pair');
          slower = SLOWER[slower]
        ) {
          rounds.push({ text: LOOSE, kept: true, from: d.design, change: { pair: slower } });
          now = await draft(settle({ ...now.design, pair: slower }).design);
          ({ d, r } = await run());
        }
        if (!r) continue;
        const g = r.figures;
        const score =
          r.verdict === 'failed' || r.broken
            ? 0
            : Math.max(
                1,
                Math.min(
                  100,
                  100 -
                    60 * (g.shake ?? 0) -
                    2 * (g.lean ?? 0) -
                    Math.max(0, (g.deepest ?? 0) - 0.9) * 300 +
                    12 * aims.rough * Math.min(1, (g.stroke ?? 0) / 0.4),
                ),
              );
        ways.push(g.way ?? 0);
        tried.push({
          d,
          v: {
            design: d.design,
            name: label(s, now.design),
            figures: [
              `Shaking of the body ${(g.shake ?? 0).toFixed(2)} g`,
              `Springs pressed in by up to ${pct(g.deepest ?? 0)}`,
              `Lean up to ${one(g.lean ?? 0)}°`,
              `${whole(g.way ?? 0)} cm driven`,
            ],
            score,
          },
        });
      }
      // a car that hardly gets over the bumps is shaken less, which is no merit of its springs
      const far = Math.max(1, ...ways);
      for (const [i, x] of tried.entries()) if (x.v.score) x.v.score = Math.max(1, x.v.score - 60 * (1 - Math.max(0, ways[i]) / far));
      const best = [...tried].sort((a, b) => b.v.score - a.v.score)[0];
      if (best) {
        best.v.chosen = true;
        now = best.d;
        const s = decisions.find(x => x.agent === 'suspension');
        const i = tried.indexOf(best);
        if (s?.options) {
          s.options.forEach(x => delete x.chosen);
          const hit = s.options.find(x => x.name === label(l[i], now.design));
          if (hit) hit.chosen = true;
          s.choice = now.design.rear === 'pendulum' ? s.choice : `${label(l[i], now.design)}, double wishbones`;
          s.basis = 'simulated';
          s.why.push(
            tried.length > 1
              ? `${tried.length} sets of springs drove over the same bumps. This one did best for its task.`
              : 'It was driven over bumps.',
          );
        }
      }
      variants.push(...tried.map(x => x.v));
    } else {
      compared = 'calculated';
      variants.push(
        ...l.map((s, i) => ({
          design: settle({ ...now.design, ...springs(s, now.design) }).design,
          name: label(s, now.design),
          figures: [`${one(s.f.sag)} cm down at rest`, `${one(s.f.left)} cm left`],
          score: Math.max(0, s.score),
          ...(i ? {} : { chosen: true as const }),
        })),
      );
    }
  }
  if (T) {
    await step(12, 'Driving, steering, moving every part');
    trials = await tryAll(now);
    // ---- 14: repairs ------------------------------------------------------------------------------------
    for (let n = 0; n < 2; n++) {
      const bad = trials.filter(t => t.verdict !== 'passed').sort((a, b) => RANK[a.verdict] - RANK[b.verdict]);
      const fix = bad.map(t => ({ t, r: remedy(now.design, t, fixed) })).find(x => x.r);
      if (!fix?.r) break;
      await step(13, fix.r.text);
      const next = await draft(settle({ ...now.design, ...fix.r.change }).design);
      if (next === now || next.facts.report.clashes.length) break;
      const again = await tryAll(next);
      const kept = sum(again) > sum(trials);
      rounds.push({ text: fix.r.text, kept, from: now.design, change: fix.r.change });
      if (!kept) break;
      now = next;
      trials = again;
    }
  }
  if (!rounds.length)
    await step(
      13,
      trials.length
        ? trials.every(t => t.verdict === 'passed')
          ? 'Every trial went well, nothing to repair'
          : 'The weak points left are named in the report'
        : 'Nothing was tried out',
    );
  if (now.k.items.length && variants.length + rounds.length) await lay(now);

  // what was changed after a trial is explained anew, from the model as it is now
  const said = (a: Advice | null) => {
    const i = decisions.findIndex(x => x.agent === a?.decision.agent && x.topic === a.decision.topic);
    if (a && i >= 0) decisions[i] = a.decision;
  };
  if (learned || rounds.some(r => r.kept)) {
    const b = { ...brief(now), decided: true };
    said(designDrive(b));
    said(designGearbox(b));
    said(designSteering(b));
    said(designChassis(b));
  }

  // ---- 15: the report ------------------------------------------------------------------------------------
  hooks.progress?.(0, 'Checking the finished model');
  const servos = new Map(now.k.controls.filter(c => c.mode === 'servo').map(c => [c.index, c.speed]));
  const e = engineer(
    now.k.items.map((b, i) => ({ id: i, part: b.part, m: b.m })),
    lib,
    { technic: true, servos, ...(tools && mode !== 'creative' && now.ps.length <= TOO_MANY ? { physics: tools.physics } : {}) },
  );
  decisions.push(checkStructure(brief(now)).decision, checkParts(brief(now)).decision);
  if (trials.length)
    decisions.push({
      agent: 'physics',
      topic: 'Trials',
      choice: `${trials.filter(t => t.verdict === 'passed').length} of ${trials.length} trials passed`,
      why: trials.map(t => t.text),
      basis: 'simulated',
    });
  const f = now.facts;
  const review = selfReview(now, e, trials);
  const w = f.report.strength?.worst ?? 0;
  decisions.push({
    agent: 'optimizer',
    topic: 'Optimization',
    choice:
      rounds.some(r => r.kept) || learned
        ? 'Improved after the trials'
        : variants.length > 1
          ? 'The best of several designs'
          : 'Kept as designed',
    why: [
      variants.length > 1
        ? compared === 'simulated'
          ? `${variants.length} designs were compared in the simulation, and the best one was kept.`
          : `${variants.length} designs were compared by calculation, and the best one was kept.`
        : 'The request left no choice that would make a measurable difference.',
      ...(learned ? ['An earlier trial of the first choice went wrong, so it started from what helped then.'] : []),
      ...rounds.map(r => (r.kept ? `Changed: ${r.text}` : `Tried and dropped, because it was no better: ${r.text}`)),
    ],
    basis: compared === 'simulated' || rounds.length ? 'simulated' : 'calculated',
  });
  const order = ['chief', 'chassis', 'suspension', 'drivetrain', 'gearbox', 'structure', 'parts', 'physics', 'optimizer'];
  decisions.sort((a, b) => order.indexOf(a.agent) - order.indexOf(b.agent));
  const checks: BuildResult['checks'] = {
    parts: now.ps.length,
    mass: f.report.mass,
    clashes: f.report.clashes.length,
    pieces: f.report.pieces.length,
    motors: f.report.motors.length,
    gearsLocked: f.trains.filter(t => t.locked).length,
    worstUse: w,
    weakest: '',
    leftOut: 0,
    rounds: 1 + rounds.length,
  };
  const final = { ...now.plan, title: plan.title };
  await step(
    14,
    `${checks.parts} parts, ${(checks.mass / 1000).toFixed(2)} kg, busiest joint at ${Math.round(w * 100)}% of its strength at rest`,
  );
  const study: Study = {
    mode,
    decisions,
    trials,
    ...(untested ? { untested } : {}),
    variants,
    ...(compared ? { compared } : {}),
    rounds,
    review,
    ...(learned ? { recalled: learned.title } : {}),
    ms: Date.now() - t0,
  };
  return {
    plan: final,
    study,
    result: { items: now.k.items, groups: now.k.groups, controls: now.k.controls, checks, notes: [...now.k.notes, ...final.limits], log },
  };
}
const springs = (s: SpringChoice, d: Design): Partial<Design> => ({
  spring: s.front,
  rearSpring: d.rear === 'pendulum' || s.rear === s.front ? undefined : s.rear,
});
const label = (s: SpringChoice, d: Design) =>
  d.rear === 'pendulum' ? (s.front === 'soft' ? 'Soft springs in front' : 'Hard springs in front') : SPRING_NAMES[`${s.front} ${s.rear}`];
const LOOSE = 'A slower pair of gears, because joints opened on the bumps at this speed';
const SLOWER: Record<Pair, Pair | undefined> = { fast: 'middle', middle: 'slow', slow: undefined };
const RANK = { failed: 0, weak: 1, passed: 2 };
const sum = (l: Trial[]) => l.reduce((s, t) => s + RANK[t.verdict], 0) / Math.max(1, l.length);

/** what an engineer would change after a trial like this; nothing that the request laid down */
export function remedy(d: Design, t: Trial, fixed: Set<string>): { change: Partial<Design>; text: string } | null {
  const may = (k: string) => !fixed.has(k);
  if (d.base === 'tower' && (t.id === 'tilt' || t.id === 'quake') && may('storeys') && (d.storeys ?? 2) > 2)
    return { change: { storeys: d.storeys! - 1 }, text: 'One storey less, so that it does not tip over so easily' };
  if (d.base !== 'wheels') return null;
  if (t.id === 'climb' || t.id === 'drive' || t.id === 'rough') {
    const slower = SLOWER[d.pair ?? 'slow'];
    if (t.figures.broken && slower && may('pair')) return { change: { pair: slower }, text: LOOSE };
    if (t.id !== 'rough' && slower && may('pair'))
      return { change: { pair: 'slow' }, text: 'A slower pair of gears, for more force at the wheels' };
    if (t.id === 'rough' && t.figures.deepest > 0.98 && d.spring === 'soft' && may('spring'))
      return { change: { spring: 'hard', rearSpring: undefined }, text: 'Harder springs, because the soft ones hit their end' };
    if (d.drive !== 'all' && may('drive')) return { change: { drive: 'all' }, text: 'All wheels driven, for more grip' };
  }
  if (t.id === 'tilt' && d.spring === 'soft' && may('spring'))
    return { change: { spring: 'hard', rearSpring: undefined }, text: 'Harder springs, so that it leans less' };
  if ((t.id === 'tilt' || t.id === 'arms') && d.rig && !d.tandem && may('tandem') && !['bucket', 'forks'].includes(d.rig))
    return { change: { tandem: true }, text: 'A third axle, for a longer base under the arm' };
  return null;
}

/** the questions a design has to answer before it is shown */
function selfReview(d: Draft, e: ReturnType<typeof engineer>, trials: Trial[]): Answer[] {
  const f = d.facts;
  const get = (id: string) => e.checks.find(c => c.id === id);
  const ok = (...ids: string[]): boolean | null => {
    const l = ids.flatMap(i => get(i) ?? []);
    return l.length ? l.every(c => c.level === 'ok' || c.level === 'info') : null;
  };
  const say = (id: string) => get(id)?.text ?? '';
  const t = (id: string) => trials.find(x => x.id === id);
  const main = f.paths.find(p => p.wheels.length) ?? f.paths[0];
  const out: Answer[] = [];
  const ask = (question: string, good: boolean | null, words: string) => void out.push({ question, ok: good, text: words });
  ask('Is the chassis rigid enough?', ok('bracing', 'strength'), say('strength') || say('bracing'));
  ask('Are all joints made correctly?', ok('overlaps', 'pieces', 'grip'), say('overlaps'));
  if (main && main.steps.length)
    ask(
      'Is the drive efficient?',
      efficiency(main) > 0.6,
      `Pairs of gears between motor and output: ${main.steps.length}. By estimate ${pct(efficiency(main))} of the power arrives.`,
    );
  if (f.m.springs.length)
    ask('Does the suspension work?', ok('travel', 'room'), say('travel') || t('rough')?.text || 'It was not tried out.');
  const long = get('length');
  ask(
    'Is anything unnecessary?',
    long?.level !== 'warn',
    long?.level === 'info'
      ? say('length')
      : 'No part lies in another, no axle is longer than it needs to be, and every pin joins two parts.',
  );
  const body = d.k.items.reduce((s, b, i) => (BODY.test(d.k.groups.find(g => g.id === b.g)?.name ?? '') ? s + d.ps[i].def.mass : s), 0);
  ask(
    'Could it be lighter?',
    null,
    body > 1
      ? `The bodywork weighs ${whole(body)} g of ${whole(f.report.mass)} g. Leaving it off would make it lighter without touching the mechanics.`
      : 'Almost every part carries a load or moves something, so there is little to leave out.',
  );
  ask(
    'Could it be simpler?',
    null,
    d.design.speeds
      ? 'Yes, with one fixed gear instead of the gearbox. Then it would lose its different speeds.'
      : d.design.drive === 'all' && d.design.base === 'wheels'
        ? 'Yes, with only one driven axle. Then it would lose grip.'
        : 'Hardly. What it has is what the task needs.',
  );
  ask('Is the centre of mass in a good place?', ok('tipping', 'balance'), [say('tipping'), say('balance')].filter(Boolean)[0] ?? '');
  if (f.m.meshes.length) ask('Do the gears sit correctly?', ok('distance', 'locked', 'support'), say('distance'));
  return out.filter(x => x.text);
}
const BODY = /body|panel|mudguard|cab|bonnet|roof|window|bumper|wing|seat|railing|skirt|bed|tank and|nose|cockpit/i;
