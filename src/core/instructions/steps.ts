/**
 * Building instructions: the order in which a model can really be put together. Sections follow the parts
 * that move against each other; inside a section the build goes from the bottom up and every new part
 * joins something already there.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { assemble } from '../sim/assemble.ts';
import { aabb } from '../math.ts';
export interface Step {
  section: number;
  /** parts added in this step */ add: number[];
  /** joins a finished section to the rest */ join?: boolean;
  /** some of the parts hold on to nothing yet */ loose?: boolean;
}
export interface Section {
  name: string;
  parts: number[];
}
export interface Manual {
  sections: Section[];
  steps: Step[];
  /** parts that have to be slid in between others */ tight: number;
}
export const autoStep = (n: number) => (n <= 40 ? 3 : n <= 150 ? 5 : n <= 500 ? 9 : n <= 1500 ? 14 : n <= 4000 ? 24 : 40);

export function manual(ps: Placed[], conns: Connection[], o: { perStep?: number; sections?: boolean } = {}): Manual {
  if (!ps.length) return { sections: [], steps: [], tight: 0 };
  const by = new Map(ps.map(p => [p.id, p]));
  const near = new Map<number, Set<number>>(ps.map(p => [p.id, new Set()]));
  for (const c of conns) {
    near.get(c.a)?.add(c.b);
    near.get(c.b)?.add(c.a);
  }
  const bd = new Map(ps.map(p => [p.id, aabb(p.m, p.def.bd)]));
  const max = Math.max(1, o.perStep ?? autoStep(ps.length));
  // sections: the larger rigid pieces; small ones such as wheels go with the piece they hang on
  let groups: number[][] = [ps.map(p => p.id)];
  if (o.sections !== false && ps.length > 24) {
    const isl = assemble(ps, conns).islands.map(i => i.parts.map(p => p.id).filter(i => i >= 0));
    const big = isl
      .filter(l => l.length >= Math.max(8, ps.length * 0.02))
      .sort((a, b) => b.length - a.length)
      .slice(0, 24);
    if (big.length > 1) {
      const of = new Map<number, number>();
      const floor = (l: number[]) => Math.max(...l.map(i => bd.get(i)![4]));
      const weight = (l: number[]) => l.reduce((s, i) => s + by.get(i)!.def.mass, 0);
      const ground = Math.max(...big.map(floor));
      const heavy = Math.max(...big.map(weight));
      const root = big.reduce((a, b) =>
        (floor(b) > ground - 60 ? 1 : 0) + weight(b) / heavy > (floor(a) > ground - 60 ? 1 : 0) + weight(a) / heavy ? b : a,
      );
      big.splice(big.indexOf(root), 1);
      big.unshift(root);
      big.forEach((l, g) => l.forEach(i => of.set(i, g)));
      let wave = [...of.keys()];
      const rest = new Set(ps.map(p => p.id).filter(i => !of.has(i)));
      while (wave.length) {
        const next: number[] = [];
        for (const i of wave)
          for (const k of near.get(i)!)
            if (rest.has(k)) {
              rest.delete(k);
              of.set(k, of.get(i)!);
              next.push(k);
            }
        wave = next;
      }
      for (const i of rest) of.set(i, 0);
      groups = big.map(() => []);
      for (const p of ps) groups[of.get(p.id)!].push(p.id);
      // order the sections so that each one joins those already built
      const link = groups.map(() => new Set<number>());
      for (const c of conns) {
        const a = of.get(c.a)!,
          b = of.get(c.b)!;
        if (a !== b) {
          link[a].add(b);
          link[b].add(a);
        }
      }
      const order = [0];
      const left = new Set(groups.keys());
      left.delete(0);
      while (left.size) {
        const n =
          [...left].filter(g => [...link[g]].some(k => order.includes(k))).sort((a, b) => floor(groups[b]) - floor(groups[a]))[0] ??
          [...left][0];
        left.delete(n);
        order.push(n);
      }
      groups = order.map(g => groups[g]);
    }
  }
  const steps: Step[] = [];
  let tight = 0;
  const sections: Section[] = [];
  groups.forEach((ids, g) => {
    const inside = new Set(ids);
    const built = new Set<number>();
    const wait = new Set(ids);
    const level = (i: number) => Math.round(bd.get(i)![4] / 4);
    let last = [0, 0];
    const mid = (i: number) => [(bd.get(i)![0] + bd.get(i)![3]) / 2, (bd.get(i)![2] + bd.get(i)![5]) / 2];
    const open = new Set<number>();
    const pick = (from: Iterable<number>) => {
      let best = -1,
        top = -Infinity;
      for (const i of from) {
        const m = mid(i);
        const s = level(i) * 1e5 - Math.hypot(m[0] - last[0], m[1] - last[1]);
        if (s > top) {
          top = s;
          best = i;
        }
      }
      return best;
    };
    let cur: number[] = [],
      here = 0,
      alone = false;
    const flush = () => {
      if (cur.length) steps.push({ section: g, add: cur, ...(alone ? { loose: true } : {}) });
      cur = [];
      alone = false;
    };
    while (wait.size) {
      let i = pick(open);
      let fresh = false;
      if (i < 0) {
        i = pick(wait);
        fresh = built.size > 0;
      }
      const lv = level(i);
      const stacked = cur.some(k => near.get(i)!.has(k));
      if (
        cur.length >= max ||
        (cur.length && fresh) ||
        (cur.length >= Math.max(2, max / 2) && Math.abs(lv - here) > 1) ||
        (stacked && cur.length >= Math.max(1, max / 3))
      )
        flush();
      if (fresh) alone = true;
      if (!cur.length) here = lv;
      let above = false,
        below = false;
      for (const k of near.get(i)!)
        if (built.has(k)) {
          const a = bd.get(k)!,
            b = bd.get(i)!;
          if (a[4] <= b[1] + 1) above = true;
          if (a[1] >= b[4] - 1) below = true;
        }
      if (above && below) tight++;
      cur.push(i);
      built.add(i);
      wait.delete(i);
      open.delete(i);
      last = mid(i);
      for (const k of near.get(i)!) if (inside.has(k) && !built.has(k)) open.add(k);
    }
    flush();
    if (g > 0) steps.push({ section: g, add: [], join: true });
    sections.push({ name: g ? `Section ${g + 1}` : groups.length > 1 ? 'Base' : 'Model', parts: ids });
  });
  return { sections, steps, tight };
}
/** what is on the table at a step: the parts of the current section, or everything finished so far once it is joined */
export function visible(m: Manual, n: number): { ids: number[]; fresh: Set<number> } {
  const s = m.steps[Math.max(0, Math.min(n, m.steps.length - 1))];
  if (!s) return { ids: [], fresh: new Set() };
  const ids: number[] = [];
  if (s.join) {
    for (let g = 0; g <= s.section; g++) ids.push(...m.sections[g].parts);
    return { ids, fresh: new Set(m.sections[s.section].parts) };
  }
  for (let i = 0; i <= n; i++) if (m.steps[i].section === s.section) ids.push(...m.steps[i].add);
  return { ids, fresh: new Set(s.add) };
}
