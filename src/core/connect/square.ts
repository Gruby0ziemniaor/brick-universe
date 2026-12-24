/**
 * Puts right what files of digital models often have a little wrong: a bush turned a few degrees on its axle, a pin half a millimetre
 * beside its hole. Only a part that is joined to nothing is moved, by less than a millimetre or by up to an eighth of a turn about its
 * axle, and only to where it does join.
 */
import { cross, dot, mulS, norm, rotAbout, sub, unit, type Mat, type V3 } from '../math.ts';
import { ConnectorIndex, findConnections, LINK_GIVE, worldConnectors, type Placed, type WorldConnector } from './connect.ts';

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

/**
 * A steering link or push rod that a file draws at a slightly wrong angle: it holds onto one ball and its other ring stands up to
 * 3 mm beside the second. It is turned until it points at that ball, if it has the length for it.
 */
export function aimLinks(parts: Placed[]): Map<number, Mat> {
  const out = new Map<number, Mat>();
  const links = parts.filter(p => p.def.role.link);
  if (!links.length) return out;
  const conns = findConnections(parts);
  const taken = new Set(conns.flatMap(c => [`${c.a}:${c.ca}`, `${c.b}:${c.cb}`]));
  const balls = parts.flatMap(p => worldConnectors(p).filter(w => w.c.k === 's' && w.c.g === 'M' && !w.c.grp));
  for (const p of links) {
    const own = conns.filter(c => c.a === p.id || c.b === p.id);
    if (own.length !== 1 || own[0].kind !== 'ball') continue;
    const rings = worldConnectors(p).filter(w => w.c.k === 's' && w.c.g === 'F');
    const [mine, other] = own[0].a === p.id ? [own[0].ca, own[0]] : [own[0].cb, own[0]];
    const on = rings.find(w => w.ci === mine),
      off = rings.find(w => w.ci !== mine);
    if (!on || !off) continue;
    const free = balls
      .filter(b => Math.abs(b.c.r! - off.c.r!) < 0.8 && !taken.has(`${b.owner}:${b.ci}`))
      .map(b => ({ b, d: norm(sub(b.p, off.p)) }))
      .sort((x, y) => x.d - y.d)[0];
    if (!free || free.d > 8) continue;
    const from = other.p,
      was = sub(off.p, on.p),
      way = sub(free.b.p, from);
    const short = norm(way) - norm(was);
    if (Math.abs(short) > 2 * LINK_GIVE - 0.02) continue;
    const u = unit(was),
      v = unit(way);
    const turn = cross(u, v),
      sin = norm(turn);
    // first the ring on its ball, then the turn about that ball, then half of what the length is out at each end
    let m: Mat = [p.m[0] + from[0] - on.p[0], p.m[1] + from[1] - on.p[1], p.m[2] + from[2] - on.p[2], ...p.m.slice(3)];
    if (sin > 1e-6) m = rotAbout(m, from, turn, Math.atan2(sin, dot(u, v)));
    m = [m[0] + (v[0] * short) / 2, m[1] + (v[1] * short) / 2, m[2] + (v[2] * short) / 2, ...m.slice(3)];
    out.set(p.id, m);
    taken.add(`${free.b.owner}:${free.b.ci}`);
  }
  return out;
}
