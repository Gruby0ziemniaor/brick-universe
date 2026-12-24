/**
 * Puts right what files of digital models often have a little wrong: a bush turned a few degrees on its axle, a pin half a millimetre
 * beside its hole. Only a part that is joined to nothing is moved, by less than a millimetre or by up to an eighth of a turn about its
 * axle, and only to where it does join.
 */
import { cross, dot, mulS, norm, rotAbout, sub, type Mat, type V3 } from '../math.ts';
import { ConnectorIndex, findConnections, worldConnectors, type Placed, type WorldConnector } from './connect.ts';

/** LDU, 0.88 mm */
const FAR = 2.2;
const cross4 = (w: WorldConnector) => w.c.k === 'c' && w.c.s!.some(s => s[0] === 'A');

export function squareUp(parts: Placed[]): Map<number, Mat> {
  const held = new Set(findConnections(parts).flatMap(c => [c.a, c.b]));
  const ix = new ConnectorIndex();
  for (const p of parts) ix.add(p);
  const moved = new Map<number, Mat>();
  for (const p of parts) {
    if (held.has(p.id) || p.def.role.tread) continue;
    let best: { m: Mat; n: number; way: number } | undefined;
    for (const w of worldConnectors(p)) {
      const mid = [0, 1, 2].map(i => w.p[i] + (w.a[i] * w.c.len) / 2) as V3;
      for (const o of ix.near(mid, w.c.len / 2 + 12, w.c.g === 'F' ? 'M' : 'F')) {
        if (o.owner === p.id) continue;
        const to = sub(o.p, w.p);
        const ball = w.c.k === 's' && o.c.k === 's';
        if (!ball && Math.abs(dot(w.a, o.a)) < 0.9994) continue;
        const by = ball ? to : sub(to, mulS(w.a, dot(to, w.a)));
        const way = norm(by);
        if (way > FAR) continue;
        const at = [p.m[0] + by[0], p.m[1] + by[1], p.m[2] + by[2], ...p.m.slice(3)];
        const tries = [at];
        if (cross4(w) && cross4(o)) {
          let t = Math.atan2(dot(cross(w.x, o.x), w.a), dot(w.x, o.x));
          t -= Math.round(t / (Math.PI / 2)) * (Math.PI / 2);
          tries.push(rotAbout(at, o.p, w.a, t));
        }
        for (const [k, m] of tries.entries()) {
          const n = ix.of({ ...p, m }).filter(c => c.a !== c.b).length;
          if (n && (!best || n > best.n || (n === best.n && way + k < best.way))) best = { m, n, way: way + k };
        }
      }
    }
    if (!best) continue;
    moved.set(p.id, best.m);
    ix.remove(p.id);
    ix.add({ ...p, m: best.m });
    held.add(p.id);
  }
  return moved;
}
