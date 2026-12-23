/** Ways to make a model cheaper without changing how it goes together. */
import type { Placed } from '../connect/connect.ts';
import type { PartDef, PartsLibrary } from '../parts/library.ts';
import { aabb } from '../math.ts';
import colors from '../parts/colors.json' with { type: 'json' };
import { rarity } from './estimate.ts';
type ColorRow = { code: number; name: string; hex: string; alpha?: number; finish?: string };
const C = new Map((colors as ColorRow[]).map(c => [c.code, c]));

/** Parts that cannot be seen from outside: air is let in from all sides and never reaches them. Clear parts let light through. */
export function hiddenParts(items: { p: Placed; color: number }[]): Set<number> {
  const see = (c: number) => !!C.get(c)?.alpha;
  const boxes: { id: number; b: number[] }[] = [];
  const clear = new Set(items.filter(i => see(i.color)).map(i => i.p.id));
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const { p } of items)
    for (const q of p.def.box) {
      const b = aabb(p.m, [q[0] - q[3], q[1] - q[4], q[2] - q[5], q[0] + q[3], q[1] + q[4], q[2] + q[5]]);
      boxes.push({ id: p.id, b });
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], b[k]);
        hi[k] = Math.max(hi[k], b[k + 3]);
      }
    }
  if (!boxes.length) return new Set();
  let s = [10, 8, 10];
  let n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / s[k]) + 3);
  while (n[0] * n[1] * n[2] > 3e7) {
    s = s.map(v => v * 1.5);
    n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / s[k]) + 3);
  }
  const g = new Uint8Array(n[0] * n[1] * n[2]);
  const at = (x: number, y: number, z: number) => x + n[0] * (y + n[1] * z); // a cell is solid when its centre lies inside a part
  const span = (b: number[], k: number) => {
    const a = Math.ceil((b[k] - lo[k]) / s[k] - 0.5 - 1e-6) + 1,
      z = Math.floor((b[k + 3] - lo[k]) / s[k] - 0.5 + 1e-6) + 1;
    return [a, z];
  };
  for (const { id, b } of boxes) {
    if (clear.has(id)) continue;
    const [x0, x1] = span(b, 0),
      [y0, y1] = span(b, 1),
      [z0, z1] = span(b, 2);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[at(x, y, z)] = 1;
  }
  const q = new Int32Array(g.length);
  let head = 0,
    tail = 0;
  q[tail++] = 0;
  g[0] = 2;
  const step = [1, -1, n[0], -n[0], n[0] * n[1], -n[0] * n[1]];
  while (head < tail) {
    const i = q[head++];
    const x = i % n[0],
      y = Math.floor(i / n[0]) % n[1],
      z = Math.floor(i / (n[0] * n[1]));
    const ok = [x < n[0] - 1, x > 0, y < n[1] - 1, y > 0, z < n[2] - 1, z > 0];
    for (let k = 0; k < 6; k++)
      if (ok[k] && g[i + step[k]] === 0) {
        g[i + step[k]] = 2;
        q[tail++] = i + step[k];
      }
  }
  const seen = new Set<number>(clear);
  for (const { id, b } of boxes) {
    if (seen.has(id)) continue;
    const [x0, x1] = span(b, 0),
      [y0, y1] = span(b, 1),
      [z0, z1] = span(b, 2);
    if (x1 < x0 || y1 < y0 || z1 < z0) {
      seen.add(id);
      continue;
    }
    /* too thin to judge */ out: for (let z = z0 - 1; z <= z1 + 1; z++)
      for (let y = y0 - 1; y <= y1 + 1; y++)
        for (let x = x0 - 1; x <= x1 + 1; x++)
          if (g[at(Math.max(0, Math.min(n[0] - 1, x)), Math.max(0, Math.min(n[1] - 1, y)), Math.max(0, Math.min(n[2] - 1, z)))] === 2) {
            seen.add(id);
            break out;
          }
  }
  return new Set(items.map(i => i.p.id).filter(i => !seen.has(i)));
}
const rgb = (h: string) =>
  [1, 3, 5].map(i => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
const lab = (h: string) => {
  const [r, g, b] = rgb(h);
  const f = (v: number) => Math.cbrt(v);
  const l = f(0.4122 * r + 0.5363 * g + 0.0515 * b),
    m = f(0.2119 * r + 0.6807 * g + 0.1074 * b),
    s = f(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
};
/** the closest easily found colour of the same kind (solid or clear) */
export function closestCommon(code: number): { code: number; difference: number } | null {
  const c = C.get(code);
  if (!c) return null;
  const a = lab(c.hex);
  let best: { code: number; difference: number } | null = null;
  for (const o of C.values()) {
    if (rarity(o.code) !== 'common' || !!o.alpha !== !!c.alpha || o.code === 256 || o.code === code || o.code === 7 || o.code === 8)
      continue;
    const b = lab(o.hex);
    const d = Math.hypot((a[0] - b[0]) * 0.5, a[1] - b[1], a[2] - b[2]);
    /* staying in the same hue matters more than the same brightness */ if (!best || d < best.difference)
      best = { code: o.code, difference: d };
  }
  return best;
}

const sign = (d: PartDef) =>
  d.con
    .map(
      c =>
        `${c.k}${c.g}|${c.p.map(v => Math.round(v * 2) + 0)}|${c.a.map(v => Math.round(v * 20) + 0)}|${c.s ? c.s.map(s => `${s[0]}${Math.round(s[1] * 4)}/${Math.round(s[2])}`) : ''}`,
    )
    .sort();
/** Parts that fit in the same place: same outline and every connection of the original at the same spot. Compared in the parts database, not by name. */
export async function twins(lib: PartsLibrary, id: string, limit = 60): Promise<{ id: string; name: string; same: boolean }[]> {
  const d = lib.get(id);
  const r = lib.byId.get(lib.resolve(id) ?? '');
  if (!d || !r) return [];
  const near = lib.rows
    .filter(q => q.id !== r.id && !q.hidden && q.cat === r.cat && q.size.every((v, k) => Math.abs(v - r.size[k]) <= 2))
    .slice(0, limit);
  await lib.ensure(near.map(q => q.id));
  const mine = sign(d);
  const out = [];
  for (const q of near) {
    const e = lib.get(q.id);
    if (!e || e.bd.some((v, k) => Math.abs(v - d.bd[k]) > 1)) continue;
    const theirs = new Set(sign(e));
    if (mine.length && mine.every(s => theirs.has(s))) out.push({ id: e.id, name: e.name, same: theirs.size === new Set(mine).size });
  }
  return out.sort((a, b) => a.name.length - b.name.length);
}
export interface Saving {
  kind: 'hidden' | 'colour';
  from: number;
  to: number;
  ids: number[];
  difference?: number;
}
/** hidden parts in dear colours, and dear colours with a close common one */
export function savings(items: { p: Placed; color: number }[]): Saving[] {
  const out: Saving[] = [];
  const hid = hiddenParts(items);
  const tally = new Map<number, number>();
  for (const i of items)
    if (rarity(i.color) === 'common' && !C.get(i.color)?.alpha && i.color !== 256) tally.set(i.color, (tally.get(i.color) ?? 0) + 1);
  const main = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 71;
  const by = (f: (i: { p: Placed; color: number }) => boolean) => {
    const m = new Map<number, number[]>();
    for (const i of items)
      if (rarity(i.color) !== 'common' && !/^(Technic|Electric|Tyre|Wheel)/.test(i.p.def.name) && f(i))
        (m.get(i.color) ?? m.set(i.color, []).get(i.color)!).push(i.p.id);
    return m;
  };
  for (const [from, ids] of by(i => hid.has(i.p.id))) out.push({ kind: 'hidden', from, to: main, ids });
  for (const [from, ids] of by(i => !hid.has(i.p.id))) {
    const c = closestCommon(from);
    if (c && c.difference < 0.075) out.push({ kind: 'colour', from, to: c.code, ids, difference: c.difference });
  }
  return out;
}
