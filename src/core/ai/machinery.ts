/**
 * Technic constructions from a plan. Every design here is made of Technic parts alone: there is no brick filling, the shape comes
 * from beams, frames and panels that hold the mechanics. The pins are found afterwards from the holes that line up (see studless.ts).
 */
import { SHOCKS } from './technic.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { notTechnic } from '../parts/technic.ts';
import type { BuildPlan } from './plan.ts';
import { low } from './technicplan.ts';
import * as M from './machines.ts';
import { Tech } from './studless.ts';
import { carBase, carBody, tractorBody } from './wheeled.ts';
import { engine, gearbox, motorcycle, pumpjack } from './works.ts';

/** pins and axles that `fasten` may add to whatever is placed */
export const FASTENERS = ['2780', '6558', '32556'];

export function technicDesign(p: BuildPlan): Tech {
  if (p.refused) throw new Error(p.refused);
  const k = new Tech();
  const c: M.Paint = { main: p.colors.main, frame: p.colors.second, accent: p.colors.accent };
  const tracked = (turns: boolean) => {
    M.trackedBase(k, c);
    return turns ? M.slewingDeck(k, c).y : M.fixedDeck(k, c).y;
  };
  switch (p.kind) {
    case 'excavator': {
      const y = tracked(true);
      M.diggingArm(k, c, y);
      M.superstructure(k, c, y);
      break;
    }
    case 'crane': {
      const y = tracked(true);
      M.craneBoom(k, c, y);
      M.superstructure(k, c, y);
      break;
    }
    case 'tank':
      M.gunTurret(k, c, tracked(true));
      break;
    case 'robot': {
      const y = tracked(true);
      M.diggingArm(k, c, y, 'gripper');
      M.armBattery(k, c, y);
      M.robotHead(k, c, y);
      break;
    }
    case 'bulldozer': {
      const y = tracked(false);
      M.superstructure(k, c, y, 'base');
      M.dozerBlade(k, c, y);
      break;
    }
    case 'arm': {
      M.standBase(k, c);
      const { y } = M.slewingDeck(k, c);
      M.diggingArm(k, c, y, 'gripper');
      M.armBattery(k, c, y);
      break;
    }
    case 'car':
    case 'truck':
    case 'tractor': {
      const has = (f: string) => p.features.includes(f);
      carBase(k, c, {
        low: low(p),
        drive: has('rwd') ? 'rear' : has('fwd') ? 'front' : 'all',
        solid: p.kind !== 'car',
        small: p.kind === 'tractor',
        shock: has('hard') ? SHOCKS.hard : SHOCKS.soft,
      });
      if (p.kind === 'tractor') tractorBody(k, c);
      else carBody(k, c, p.kind === 'truck' ? 'truck' : p.style);
      break;
    }
    case 'motorcycle':
      motorcycle(k, c);
      break;
    case 'engine':
      engine(k, c);
      break;
    case 'gearbox':
      gearbox(k, c);
      break;
    case 'machine':
      pumpjack(k, c);
      break;
    default:
      throw new Error('There is no Technic design of this subject.');
  }
  return k;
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
