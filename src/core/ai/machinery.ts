/**
 * Technic constructions from a plan. Every design here is made of Technic parts alone: there is no brick filling, the shape comes
 * from beams, frames and panels that hold the mechanics. The pins are found afterwards from the holes that line up (see studless.ts).
 */
import type { PartsLibrary } from '../parts/library.ts';
import { notTechnic } from '../parts/technic.ts';
import { draw } from './design.ts';
import type { BuildPlan } from './plan.ts';
import type { Tech } from './studless.ts';
import { designOf } from './technicplan.ts';

/** pins and axles that `fasten` may add to whatever is placed */
export const FASTENERS = ['2780', '6558', '32556'];

export function technicDesign(p: BuildPlan): Tech {
  if (p.refused) throw new Error(p.refused);
  return draw(designOf(p), { main: p.colors.main, frame: p.colors.second, accent: p.colors.accent });
}

/** Loads the parts, puts in the pins, and makes sure that nothing but Technic is in the design. */
export async function finishTechnic(k: Tech, lib: PartsLibrary) {
  const missing = await lib.ensure([...new Set([...FASTENERS, ...k.items.map(i => i.part)])]);
  if (missing.length) throw new Error(`These parts are not in the library: ${missing.join(', ')}`);
  k.fasten(id => lib.get(id));
  const odd = notTechnic(
    k.items.map(i => i.part),
    lib,
  );
  if (odd.size) throw new Error(`These parts do not belong to LEGO Technic: ${[...odd.keys()].join(', ')}`);
  return k;
}
