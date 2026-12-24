/** Will a construction work in this model? Looked at before it is put in: parts, joints, controls, power and size. */
import { findClashes, pairKey } from '../analysis/collide.ts';
import { channelsOf, channel, operated } from '../control/control.ts';
import { findConnections, type Placed } from '../connect/connect.ts';
import { joins, pointKind, taken, type PointKind } from '../connect/suggest.ts';
import { worldConnectors } from '../connect/connect.ts';
import { aabb } from '../math.ts';
import type { ControlBinding } from '../model/model.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { notTechnic } from '../parts/technic.ts';
import { assemble } from '../sim/assemble.ts';
import { count } from '../text.ts';
import type { Parts } from './constructions.ts';

export type Verdict = 'ok' | 'note' | 'bad';
export interface Compat {
  id: 'parts' | 'technic' | 'whole' | 'joints' | 'controls' | 'power' | 'air' | 'size';
  verdict: Verdict;
  text: string;
}
const NAMES: Partial<Record<PointKind, string>> = {
  pin: 'pins',
  pinHole: 'pin holes',
  axle: 'axles',
  axleHole: 'axle holes',
  stud: 'studs',
  tube: 'tubes below',
  ball: 'balls',
  socket: 'ball sockets',
};
/** connection points that nothing takes yet, one of each sort */
function free(ps: Placed[]) {
  const used = taken(findConnections(ps));
  const out = new Map<string, { c: Placed['def']['con'][number]; d: Placed['def']; kind: PointKind; n: number }>();
  for (const p of ps)
    for (const w of worldConnectors(p)) {
      if ((w.c.k === 'c' && !w.c.s) || (used.has(w.owner + ':' + w.ci) && !(w.c.k === 'c' && w.c.g === 'M' && w.c.len > 20))) continue;
      const kind = pointKind(w.c, p.def);
      const k = kind + JSON.stringify([w.c.k, w.c.g, w.c.s, w.c.len, w.c.r, w.c.grp]);
      const e = out.get(k);
      if (e) e.n++;
      else out.set(k, { c: w.c, d: p.def, kind, n: 1 });
    }
  return [...out.values()];
}

export function compatibility(
  p: Parts,
  into: { placed: Placed[]; controls: ControlBinding[]; technic: boolean },
  lib: PartsLibrary,
): Compat[] {
  const out: Compat[] = [];
  const known = p.bricks.filter(b => lib.get(b.part));
  const gone = p.bricks.length - known.length;
  out.push(
    gone
      ? {
          id: 'parts',
          verdict: 'bad',
          text: `${count(gone, 'part')} of it ${gone === 1 ? 'is' : 'are'} not in the parts database and will be left out.`,
        }
      : { id: 'parts', verdict: 'ok', text: `All ${count(known.length, 'part')} are in the verified parts database.` },
  );
  if (into.technic) {
    const odd = [
      ...notTechnic(
        known.map(b => b.part),
        lib,
      ).values(),
    ].reduce((a, b) => a + b, 0);
    out.push(
      odd
        ? {
            id: 'technic',
            verdict: 'bad',
            text: `${count(odd, 'part')} of it ${odd === 1 ? 'is' : 'are'} not LEGO Technic, and this model takes nothing else.`,
          }
        : { id: 'technic', verdict: 'ok', text: 'It is made of LEGO Technic alone.' },
    );
  }
  const ps: Placed[] = known.map((b, i) => ({ id: i + 1, def: lib.must(b.part), m: b.m }));
  if (ps.length && ps.length <= 3000) {
    const cs = findConnections(ps);
    const pieces = assemble(ps, cs).components.length;
    const clash = findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))).length;
    out.push(
      clash || pieces > 1
        ? {
            id: 'whole',
            verdict: 'bad',
            text: [pieces > 1 ? `It falls into ${pieces} pieces.` : '', clash ? `Parts of it overlap in ${count(clash, 'place')}.` : '']
              .filter(Boolean)
              .join(' '),
          }
        : { id: 'whole', verdict: 'ok', text: 'It holds together by itself, and nothing in it overlaps.' },
    );
  }
  if (into.placed.length) {
    const mine = free(ps),
      theirs = free(into.placed.slice(0, 4000));
    const by = new Map<string, number>();
    for (const a of mine)
      if (NAMES[a.kind] && theirs.some(b => joins(a.c, a.d, b.c, b.d))) by.set(NAMES[a.kind]!, (by.get(NAMES[a.kind]!) ?? 0) + a.n);
    const holes = mine.some(m => m.kind === 'pinHole') && theirs.some(m => m.kind === 'pinHole');
    out.push(
      by.size
        ? {
            id: 'joints',
            verdict: 'ok',
            text: `It can be joined directly: ${[...by].map(([k, n]) => `${k} (${n})`).join(', ')}.`,
          }
        : holes
          ? { id: 'joints', verdict: 'note', text: 'Both sides have free pin holes. Join them with pins: put hole on hole.' }
          : { id: 'joints', verdict: 'bad', text: 'It has no connection point in common with this model.' },
    );
  }
  const has = (f: (r: Placed['def']['role']) => unknown) => ps.some(x => f(x.def.role)) || into.placed.some(x => f(x.def.role));
  const busy = new Set(into.controls.flatMap(c => channelsOf(c.pos)));
  const twice = [...new Set(p.controls.flatMap(c => channelsOf(c.pos)))].filter(c => busy.has(c));
  if (p.controls.length)
    out.push(
      twice.length
        ? {
            id: 'controls',
            verdict: 'note',
            text: `The model already uses these controls: ${twice.map(c => channel(c)!.name).join(', ')}. Both would move together until you change one of them under Controls.`,
          }
        : { id: 'controls', verdict: 'ok', text: 'Its controls are free in this model.' },
    );
  if (ps.some(x => operated(x.def.role) === 'motor') && !has(r => r.battery))
    out.push({ id: 'power', verdict: 'note', text: 'Its motors need a battery box or a hub, and there is none yet.' });
  if (ps.some(x => operated(x.def.role) === 'cylinder') && !has(r => r.pump))
    out.push({ id: 'air', verdict: 'note', text: 'Its cylinders need a pump, and there is none yet.' });
  if (into.placed.length && ps.length) {
    const box = (l: Placed[]) => {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const x of l) aabb(x.m, x.def.bb).forEach((v, i) => (b[i] = i < 3 ? Math.min(b[i], v) : Math.max(b[i], v)));
      return Math.max(b[3] - b[0], b[5] - b[2]);
    };
    const a = box(ps),
      b = box(into.placed);
    if (a > b * 1.6)
      out.push({ id: 'size', verdict: 'note', text: `It is ${(a / b).toFixed(1)} times as long as the model it goes into.` });
  }
  return out;
}
