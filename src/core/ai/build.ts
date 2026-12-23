/**
 * The whole path from a plan to a finished model, in ten stages. Every stage does real work and can be
 * cancelled between (and inside) steps; the caller sees previews while bricks are being laid.
 */
import type { PartsLibrary } from '../parts/library.ts';
import type { Group } from '../model/model.ts';
import { findConnections, type Connection, type Placed } from '../connect/connect.ts';
import { findClashes, pairKey } from '../analysis/collide.ts';
import { selfWeight, type Interface } from '../analysis/structure.ts';
import { assemble } from '../sim/assemble.ts';
import { buildTrains } from '../sim/drivetrain.ts';
import type { V3 } from '../math.ts';
import { generate } from './generators.ts';
import { compose, COMPOSE_PARTS, type Composed } from './compose.ts';
import { BRICKIFY_PARTS } from './brickify.ts';
import type { Item, KitControl } from './kit.ts';
import type { BuildPlan } from './plan.ts';

export const STAGES = [
  'Understand the request',
  'Plan the model',
  'Choose parts',
  'Set dimensions',
  'Design the mechanics',
  'Check the connections',
  'Lay the bricks',
  'Check collisions and strength',
  'Improve weak points',
  'Finish the project',
] as const;
/** A joint above this share of its strength at rest leaves too little for bumps and landings. */
export const TARGET_USE = 0.3;
export class Cancelled extends Error {
  constructor() {
    super('Cancelled');
    this.name = 'Cancelled';
  }
}
export interface BuildHooks {
  stage?: (index: number, note: string) => void;
  progress?: (f: number, note?: string) => void;
  preview?: (items: Item[]) => void;
  cancelled?: () => boolean;
}
export interface BuildChecks {
  parts: number;
  mass: number;
  clashes: number;
  pieces: number;
  motors: number;
  gearsLocked: number;
  worstUse: number;
  weakest: string;
  leftOut: number;
  rounds: number;
}
export interface BuildResult {
  items: Item[];
  groups: Group[];
  controls: KitControl[];
  checks: BuildChecks;
  notes: string[];
  log: string[];
}

const placed = (lib: PartsLibrary, items: Item[]): Placed[] => items.map((b, i) => ({ id: i, def: lib.must(b.part), m: b.m }));
const pull = (l: Interface[]) => l[0]?.use ?? 0;

export async function build(
  lib: PartsLibrary,
  plan: BuildPlan,
  hooks: BuildHooks = {},
  opts: { rounds?: number } = {},
): Promise<BuildResult> {
  const log: string[] = [];
  const stop = () => {
    if (hooks.cancelled?.()) throw new Cancelled();
  };
  const step = async (i: number, note: string) => {
    stop();
    log.push(`${STAGES[i]}: ${note}`);
    hooks.stage?.(i, note);
    hooks.progress?.(0, note);
    await new Promise(r => setTimeout(r, 0));
    stop();
  };
  await step(0, plan.understood.join(', ') || plan.title);
  await step(1, `${plan.title}${plan.style !== 'standard' ? `, ${plan.style} style` : ''}`);
  let d = generate(plan);
  const ids = [...new Set([...BRICKIFY_PARTS, ...COMPOSE_PARTS, ...d.kit.items.map(i => i.part)])];
  await step(
    2,
    `${new Set(d.kit.items.map(i => i.part)).size} mechanical part types and ${BRICKIFY_PARTS.length + COMPOSE_PARTS.length} body part types from the library`,
  );
  const missing = await lib.ensure(ids);
  if (missing.length) throw new Error(`These parts are not in the library: ${missing.join(', ')}`);
  const vol = d.bodies.reduce((n, b) => n + b.vol.cells.size, 0);
  await step(3, vol ? `${vol.toLocaleString('en')} plate-sized cells to fill` : 'sizes follow from the mechanics');
  const kp = placed(lib, d.kit.items),
    kc = findConnections(kp),
    km = assemble(kp, kc);
  const motors = d.kit.controls.length;
  await step(
    4,
    motors
      ? `${motors} motor${motors > 1 ? 's' : ''}, ${km.meshes.length} gear pair${km.meshes.length === 1 ? '' : 's'}, ${km.hinges.length} turning joint${km.hinges.length === 1 ? '' : 's'}`
      : 'no moving parts needed',
  );
  const kClash = findClashes(kp, new Set(kc.map(c => pairKey(c.a, c.b)))).length;
  const locked = buildTrains(km).filter(t => t.locked).length;
  await step(
    5,
    kp.length
      ? `${kc.length} connections hold ${kp.length} mechanical parts${locked || kClash ? `; ${locked} locked gear train(s), ${kClash} clash(es)` : ', nothing locked or clashing'}`
      : 'a brick-built model needs none',
  );
  let best: { r: Composed; use: number; weak: Interface[]; ps: Placed[]; cs: Connection[] } | undefined;
  const dense: V3[] = [];
  const rounds = opts.rounds ?? 4;
  let n = 0,
    stale = 0;
  const fixable = (w: Interface) => Math.max(w.a, w.b) >= kp.length;
  for (; n < rounds; n++) {
    if (n) {
      d = generate(plan);
      d.dense = dense;
      await step(
        8,
        `round ${n}: strengthening around ${best!.weak.filter(w => w.use > TARGET_USE && fixable(w)).length} heavily loaded joints (${Math.round(best!.use * 100)}% used at rest)`,
      );
    } else await step(6, 'filling the shape with bricks');
    const r = compose(lib, d, plan.seed + n * 101, { cancelled: hooks.cancelled, progress: hooks.progress, preview: hooks.preview });
    stop();
    const ps = placed(lib, r.items),
      cs = findConnections(ps);
    if (!n) await step(7, `${ps.length} parts, ${cs.length} connections`);
    else hooks.progress?.(0.9, 'checking strength');
    const weak = selfWeight(ps, cs).interfaces;
    const use = pull(weak);
    if (!best || use + r.loose / 2000 < best.use + best.r.loose / 2000 - 0.005) {
      best = { r, use, weak, ps, cs };
      stale = 0;
    } else stale++;
    if (stale > 1 || use <= TARGET_USE || !weak.some(w => w.use > TARGET_USE && fixable(w))) {
      n++;
      break;
    }
    for (const w of weak.slice(0, 60)) if (w.use > TARGET_USE * 0.8 && fixable(w)) dense.push(w.joints[0].conn.p as V3);
  }
  const { r, ps, cs, use, weak } = best!;
  const mech = assemble(ps, cs);
  const w = weak[0];
  const name = (i: number) => ps[i].def.name;
  const checks: BuildChecks = {
    parts: ps.length,
    mass: ps.reduce((s, p) => s + p.def.mass, 0),
    clashes: findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))).length,
    pieces: mech.components.length,
    motors,
    gearsLocked: buildTrains(mech).filter(t => t.locked).length,
    worstUse: use,
    weakest: w ? `${name(w.a)} on ${name(w.b)}` : '',
    leftOut: r.loose + r.removed,
    rounds: n,
  };
  await step(
    9,
    `${checks.parts} parts, ${(checks.mass / 1000).toFixed(2)} kg, busiest joint at ${Math.round(use * 100)}% of its strength at rest`,
  );
  return { items: r.items, groups: r.groups, controls: r.controls, checks, notes: [...d.notes, ...plan.limits], log };
}
