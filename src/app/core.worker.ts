/// <reference lib="webworker" />
/** Heavy work away from the window: AI construction, model check-ups and strength checks during simulation. */
import { PartsLibrary, type PartDef } from '../core/parts/library.ts';
import { build, type BuildHooks, type BuildResult } from '../core/ai/build.ts';
import type { BuildPlan } from '../core/ai/plan.ts';
import { analyse, type Report } from '../core/analysis/report.ts';
import { findFracture, type Standing, type Fracture, type SolverCache } from '../core/analysis/fracture.ts';
import type { Load } from '../core/analysis/structure.ts';
import { findConnections, type Connection, type Placed } from '../core/connect/connect.ts';
import { manual, type Manual } from '../core/instructions/steps.ts';
import { savings, twins, type Saving } from '../core/pricing/savings.ts';
import type { Mat } from '../core/math.ts';
import { bindControl, type ControlBinding, type Group } from '../core/model/model.ts';
import { insight, type Insight } from '../core/analysis/insight.ts';
import { engineer, type Engineering } from '../core/analysis/engineer.ts';
import type { Note } from '../core/brain/brain.ts';
import { develop } from '../core/engineer/develop.ts';
import { explain, type Explanation, type ExplainOptions } from '../core/engineer/explain.ts';
import type { Study } from '../core/engineer/team.ts';
import { improve, type Improvements } from '../core/analysis/improve.ts';
import { contrast, rebuild, type Contrast, type Step } from '../core/rebuild/rebuild.ts';
import type { Change } from '../core/rebuild/changes.ts';
import { partsSource } from './partsource.ts';
import { terrainData, type TerrainData } from '../core/world/terrain.ts';

export interface Lite {
  id: number;
  part: string;
  m: Mat;
}
export type Tinted = Lite & { color: number; g?: number };
export interface Ops {
  build: { args: { plan: BuildPlan; trials?: boolean; notes?: Note[] }; out: BuildResult & { plan?: BuildPlan; study?: Study } };
  explain: {
    args: { bricks: (Lite & { g?: number })[]; groups: { id: number; name: string }[] } & Omit<ExplainOptions, 'groups'>;
    out: Explanation;
  };
  analyse: { args: { bricks: Lite[] }; out: Report };
  joints: { args: { key: string; bricks: Lite[]; conns: Connection[] }; out: null };
  fracture: { args: { key: string; loads: Load[]; gentle: boolean; strength: number; standing?: Standing }; out: Fracture };
  forget: { args: { key: string }; out: null };
  terrain: { args: object; out: TerrainData };
  manual: { args: { bricks: Lite[]; perStep?: number }; out: Manual };
  savings: { args: { bricks: (Lite & { color: number })[] }; out: Saving[] };
  insight: { args: { bricks: Tinted[]; groups: Group[] }; out: Insight };
  improve: { args: { bricks: Tinted[] }; out: Improvements };
  remake: {
    args: {
      bricks: Tinted[];
      technic: boolean;
      servos: [number, number][];
      changes: Change[];
      plan: BuildPlan | null;
      words: string[];
      file: boolean;
      trials?: boolean;
      notes?: Note[];
    };
    out: Contrast & {
      items: Tinted[];
      steps: Step[];
      built: { groups: Group[]; controls: ControlBinding[] } | null;
      plan?: BuildPlan;
      study?: Study;
    };
  };
  engineer: { args: { bricks: Lite[]; technic: boolean; servos: [number, number][]; file: boolean }; out: Engineering };
  twins: { args: { part: string }; out: { id: string; name: string; same: boolean }[] };
}
let lib: PartsLibrary;
let ready: Promise<unknown>;
const held = new Map<string, Promise<{ ps: Placed[]; conns: Connection[]; cache: SolverCache }>>();
const place = async (l: Lite[]): Promise<Placed[]> => {
  await lib.ensure(l.map(b => b.part));
  return l.flatMap(b => {
    const def = lib.get(b.part);
    return def ? [{ id: b.id, def, m: b.m }] : [];
  });
};
/** a design of Technic assemblies goes through the hands of the engineers, everything else is laid straight from its plan */
async function designed(a: Ops['build']['args'], hooks: BuildHooks): Promise<Ops['build']['out']> {
  if (!a.plan.technic || a.plan.refused) return build(lib, a.plan, hooks);
  const trials = async () => {
    const [trials, physics] = await Promise.all([import('../core/engineer/trials.ts'), import('../core/sim/simulation.ts')]);
    return { trials, physics };
  };
  const r = await develop(lib, a.plan, hooks, { notes: a.notes, ...(a.trials ? { trials } : {}) });
  return { ...r.result, plan: r.plan, study: r.study };
}
const run: { [K in keyof Ops]: (a: Ops[K]['args'], send: (e: object) => void) => Promise<Ops[K]['out']> } = {
  build: async (a, send) => {
    let last = 0;
    const hooks: BuildHooks = {
      stage: (stage, note) => send({ stage, note }),
      progress: (f, note) => {
        const t = performance.now();
        if (t - last > 80) {
          last = t;
          send({ progress: f, note });
        }
      },
      preview: items => send({ preview: items.map(({ part, color, m }) => ({ part, color, m })) }),
    };
    return designed(a, hooks);
  },
  explain: async ({ bricks, groups, ...o }) => {
    const ps = await place(bricks);
    const name = new Map(groups.map(g => [g.id, g.name]));
    return explain(ps, {
      ...o,
      groups: new Map(bricks.flatMap(b => (b.g !== undefined && name.has(b.g) ? [[b.id, name.get(b.g)!] as [number, string]] : []))),
    });
  },
  analyse: async (a, send) => analyse(await place(a.bricks), { progress: (progress, note) => send({ progress, note }) }),
  joints: async a => {
    /* kept at once: a blow may come in while the parts are still loading */ const p = place(a.bricks).then(ps => ({
      ps,
      conns: a.conns,
      cache: new Map() as SolverCache,
    }));
    held.set(a.key, p);
    await p;
    return null;
  },
  fracture: async a => {
    const h = await held.get(a.key);
    if (!h) throw new Error('unknown construction');
    return findFracture(h.ps, h.conns, a.loads, { strength: a.strength, gentle: a.gentle, cache: h.cache, ...a.standing });
  },
  forget: async a => {
    held.delete(a.key);
    return null;
  },
  terrain: async () => terrainData(),
  manual: async a => {
    const ps = await place(a.bricks);
    return manual(ps, findConnections(ps), { perStep: a.perStep });
  },
  savings: async a => {
    const ps = await place(a.bricks);
    const c = new Map(a.bricks.map(b => [b.id, b.color]));
    return savings(ps.map(p => ({ p, color: c.get(p.id)! })));
  },
  insight: async a => {
    const ps = await place(a.bricks);
    const by = new Map(a.bricks.map(b => [b.id, b])),
      name = new Map(a.groups.map(g => [g.id, g.name]));
    const groups = new Map(a.bricks.flatMap(b => (b.g !== undefined && name.has(b.g) ? [[b.id, name.get(b.g)!] as [number, string]] : [])));
    return insight(ps, findConnections(ps), i => by.get(i)!.color, groups);
  },
  improve: async (a, send) => {
    await lib.ensure(a.bricks.map(b => b.part));
    // the physics engine is large, so it is only loaded for models with shock absorbers
    const sprung = a.bricks.some(b => lib.get(b.part)?.role.spring);
    const settle = sprung
      ? await Promise.all([import('../core/sim/simulation.ts'), import('../core/sim/settle.ts')]).then(async ([s, m]) => {
          await s.initPhysics();
          return m.settle;
        })
      : undefined;
    return improve(lib, a.bricks, { settle, progress: (progress, note) => send({ progress, note }) });
  },
  remake: async (a, send) => {
    const physics = await import('../core/sim/simulation.ts');
    await physics.initPhysics();
    const was = { technic: a.technic, servos: new Map(a.servos), physics, file: a.file };
    let bricks = a.bricks,
      now = was,
      built = null as Ops['remake']['out']['built'],
      made: { plan?: BuildPlan; study?: Study } = {};
    const steps: Step[] = [];
    if (a.plan) {
      // a new design from the changed plan; it gets numbers of its own
      const r = await designed(
        { plan: a.plan, trials: a.trials, notes: a.notes },
        { stage: (stage, note) => send({ progress: (0.6 * stage) / (a.plan!.technic ? 15 : 10), note }) },
      );
      made = { plan: r.plan ?? a.plan, study: r.study };
      bricks = r.items.map((b, i) => ({ ...b, id: i + 1 }));
      const controls = r.controls.map(c => bindControl(c, i => i + 1));
      built = { groups: r.groups, controls };
      now = {
        ...was,
        file: false,
        technic: !!a.plan.technic,
        servos: new Map(controls.filter(c => c.mode === 'servo').map(c => [c.brick, c.speed])),
      };
      for (const w of a.words) steps.push({ title: w, done: true, text: '' });
      for (const n of r.notes) steps.push({ title: 'Note', done: false, text: n });
    }
    const from = a.plan ? 0.6 : 0;
    const r = a.changes.length
      ? await rebuild(lib, bricks, a.changes, { ...now, progress: (f, note) => send({ progress: from + (1 - from) * f * 0.9, note }) })
      : { items: bricks, steps: [] };
    send({ progress: 0.95, note: 'Comparing both versions' });
    // a new design has nothing to do with the numbers of the old parts
    const c = await contrast(lib, a.bricks, r.items, was, now);
    return { ...c, ...(a.plan ? { changed: [] } : {}), items: r.items, steps: [...steps, ...r.steps], built, ...made };
  },
  engineer: async (a, send) => {
    await lib.ensure(a.bricks.map(b => b.part));
    // the physics engine is large, so it is only loaded for models that have something to try out
    const lively = a.bricks.some(b => {
      const r = lib.get(b.part)?.role;
      return r?.spring || r?.wheel;
    });
    const physics = lively ? await import('../core/sim/simulation.ts') : undefined;
    await physics?.initPhysics();
    return engineer(a.bricks, lib, {
      technic: a.technic,
      servos: new Map(a.servos),
      file: a.file,
      physics,
      progress: (progress, note) => send({ progress, note }),
    });
  },
  twins: async a => {
    await lib.ensure([a.part]);
    return twins(lib, a.part);
  },
};
self.onmessage = async (e: MessageEvent) => {
  const { id, op, args } = e.data;
  try {
    if (op === 'init') {
      lib = new PartsLibrary(partsSource(args.base));
      ready = lib.init().then(() => {
        for (const d of args.custom as PartDef[]) if (!lib.has(d.id)) lib.addCustom(d);
      });
      await ready;
      postMessage({ id, ok: true });
      return;
    }
    await ready;
    const out = await (run as any)[op](args, (x: object) => postMessage({ id, event: x }));
    postMessage({ id, ok: true, out });
  } catch (x) {
    postMessage({ id, ok: false, error: String((x as Error).message || x) });
  }
};
