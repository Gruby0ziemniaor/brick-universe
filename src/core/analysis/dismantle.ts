/**
 * Taking a model apart step by step, and putting it together again: which assembly comes off next, what holds it, and in what
 * order the parts inside it come apart. The order is the one in which the pieces carry each other; whether a pin can be reached
 * with a finger is not something a drawing knows.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { manual } from '../instructions/steps.ts';
import type { Assembly } from './assemblies.ts';

export interface Hold {
  /** pins to pull */ pins: number;
  /** axles to pull out or push through */ axles: number;
  /** studs to take off */ studs: number;
  /** ball joints, clips, hinges and gears that only touch are left out */ other: number;
  /** names of the assemblies it is fixed to */ to: string[];
}
export interface Removal extends Hold {
  key: string;
  /** comes off together with it */ with: string[];
}

/** the assemblies in the order in which they come off, down to the one that stays, and what holds each at that moment */
export function removals(list: Assembly[], ps: Placed[], cs: Connection[]): Removal[] {
  const by = new Map(ps.map(p => [p.id, p]));
  const of = new Map<number, string>();
  for (const a of list) for (const i of a.parts) of.set(i, a.key);
  const name = new Map(list.map(a => [a.key, a.name]));
  const order = [...list].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'en', { numeric: true }));
  const here = new Set(list.map(a => a.key));
  const joints = cs.flatMap(c => {
    const a = of.get(c.a),
      b = of.get(c.b);
    return a && b && a !== b ? [{ a, b, c }] : [];
  });
  const out: Removal[] = [];
  const children = (k: string): string[] => list.filter(a => a.parent === k && here.has(a.key)).flatMap(a => [a.key, ...children(a.key)]);
  for (const x of order.slice(0, -1)) {
    if (!here.has(x.key)) continue;
    const mates = children(x.key);
    const mine = new Set([x.key, ...mates]);
    const pins = new Set<number>(),
      axles = new Set<number>(),
      to = new Map<string, number>();
    let studs = 0,
      other = 0;
    for (const j of joints) {
      const inA = mine.has(j.a),
        inB = mine.has(j.b);
      if (inA === inB || !here.has(inA ? j.b : j.a)) continue;
      const far = inA ? j.b : j.a;
      to.set(far, (to.get(far) ?? 0) + 1);
      // a pin that goes through several beams is pulled once
      const p = [j.c.a, j.c.b].map(i => by.get(i)!);
      const pin = p.find(q => q.def.role.pin),
        axle = p.find(q => q.def.role.axle);
      if (pin) pins.add(pin.id);
      else if (axle) axles.add(axle.id);
      else if (j.c.kind === 'stud') studs++;
      else other++;
    }
    out.push({
      key: x.key,
      with: mates,
      pins: pins.size,
      axles: axles.size,
      studs,
      other,
      to: [...to].sort((a, b) => b[1] - a[1]).map(([k]) => name.get(k)!),
    });
    for (const k of mine) here.delete(k);
  }
  return out;
}

/** the parts of one assembly in the order in which they come off, a few at a time; the first list goes first */
export function strip(ids: number[], ps: Placed[], cs: Connection[]): number[][] {
  const mine = new Set(ids);
  const l = ps.filter(p => mine.has(p.id));
  const per = l.length <= 12 ? 1 : l.length <= 60 ? 2 : l.length <= 200 ? 4 : 10;
  return manual(
    l,
    cs.filter(c => mine.has(c.a) && mine.has(c.b)),
    { sections: false, perStep: per },
  )
    .steps.filter(s => s.add.length)
    .map(s => s.add)
    .reverse();
}
