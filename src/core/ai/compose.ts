/**
 * Joins hand-designed mechanics with brick-built bodywork. Body volumes are cut away wherever the
 * mechanics need room, stepped edges become real slopes, and the rest is laid as interlocking bricks
 * that hold on to the studs of the chassis.
 */
import type { PartDef, PartsLibrary } from '../parts/library.ts';
import type { Brick, Group } from '../model/model.ts';
import { filled, findClashes, pairKey, solidOf } from '../analysis/collide.ts';
import { findConnections, isStud, type Placed } from '../connect/connect.ts';
import { aabb, dot, sub, xd, xf, xfi, type V3 } from '../math.ts';
import { brickify, ck, unck, Volume, type Fixed } from './brickify.ts';
import { Kit, turn, type Item, type KitControl } from './kit.ts';

export type KeepOut = { p: V3; axis: V3; r: number; len: number } | { min: V3; max: V3 };
export interface FixedItem extends Fixed {
  items: Item[];
}
export interface Body {
  vol: Volume;
  /** LDU position of cell corner 0,0,0 */ off: V3;
  group: string;
  /** the group whose studs carry it, if that is another one */ on?: string;
  /** finish exposed tops with slopes and tiles */ smooth?: 'none' | 'tile' | 'curve' | 'car';
  roof?: boolean;
  shell?: { wall: number; roof: number; rib: number };
  fixed?: FixedItem[];
}
export interface Design {
  kit: Kit;
  /** points (LDU) around which the bodywork stays solid */ dense?: V3[];
  bodies: Body[];
  keepOut: KeepOut[];
  notes: string[];
  mirrored?: boolean;
}
export interface Hooks {
  progress?: (f: number, note?: string) => void;
  cancelled?: () => boolean;
  preview?: (items: Item[]) => void;
}
export interface Composed {
  items: Item[];
  groups: Group[];
  controls: KitControl[];
  loose: number;
  removed: number;
}

const SLOPE45: [number, string][] = [
    [4, '3037'],
    [3, '3038'],
    [2, '3039'],
    [1, '3040b'],
  ],
  SLOPE33: [number, string][] = [
    [4, '3297'],
    [2, '3298'],
    [1, '4286'],
  ],
  CURVE: [number, string][] = [
    [2, '15068'],
    [1, '11477'],
  ];
export const COMPOSE_PARTS = [
  '3297',
  '3298',
  '4286',
  '3037',
  '3038',
  '3039',
  '3040b',
  '15068',
  '11477',
  '60594',
  '60592',
  '60593',
  '60596',
  '60616a',
  '60601',
  '60602',
  '60603',
];
/** sample positions across one stud, close enough to catch thin walls */
const FINE = [1, 3.4, 5.8, 8.2, 10.6, 13, 15.4, 17, 19];
const DIRS: [number, number][] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];
const spin = (dx: number, dz: number) =>
  (dz === -1
    ? [1, 0, 0, 0, 1, 0, 0, 0, 1]
    : dz === 1
      ? [-1, 0, 0, 0, 1, 0, 0, 0, -1]
      : dx === -1
        ? [0, 0, 1, 0, 1, 0, -1, 0, 0]
        : [0, 0, -1, 0, 1, 0, 1, 0, 0]
  ).map(v => v + 0);

/** shape of each slope family: height in plates, sloping studs, whether the high stud keeps studs and full depth */
const FAMILY = {
  45: { H: 3, D: 1, high: true, parts: SLOPE45 },
  33: { H: 3, D: 2, high: true, parts: SLOPE33 },
  curve: { H: 2, D: 1, high: false, parts: CURVE },
} as const;
export type SlopeKind = keyof typeof FAMILY;
/** Replace stepped edges by real slope parts: 45 needs three-plate steps, 33 the same over two studs, curve two-plate steps. */
export function slopes(
  vol: Volume,
  kind: SlopeKind,
  ok: (x: number, y: number, z: number) => boolean,
  busy = new Set<number>(),
): FixedItem[] {
  const out: FixedItem[] = [];
  const used = new Set<number>();
  const { H, D, high, parts } = FAMILY[kind];
  const full = (x: number, y: number, z: number) => {
    const k = ck(x, y, z);
    return vol.cells.has(k) || busy.has(k);
  };
  const get = (x: number, y: number, z: number) => {
    const k = ck(x, y, z);
    return used.has(k) ? undefined : vol.cells.get(k);
  };
  const tops = new Map<number, number>();
  for (const l of [vol.cells.keys(), busy])
    for (const k of l) {
      const [x, y, z] = unck(k);
      const c = ck(x, 0, z);
      if (y > (tops.get(c) ?? -999)) tops.set(c, y);
    }
  for (const [dx, dz] of DIRS) {
    const spots = new Map<number, number>();
    for (const [k, v] of vol.cells) {
      // (x, y, z) is the top cell of the outermost column; the high column a lies D studs further in
      const [x, y, z] = unck(k);
      if (v.tile || v.plain || tops.get(ck(x, 0, z)) !== y || get(x, y, z) !== v || !ok(x, y, z)) continue;
      const ax = x - dx * D,
        az = z - dz * D;
      let good = true;
      for (let q = 0; q <= D && good; q++) {
        const bx = x - dx * q,
          bz = z - dz * q;
        if (q < D && full(bx, y + 1, bz)) good = false;
        for (let h = 0; h < H && good; h++) {
          const b = get(bx, y - h, bz);
          if (!b || b.plain || b.c !== v.c || !ok(bx, y - h, bz)) good = false;
        }
      }
      for (let h = 0; h < H && good; h++) if (full(x + dx, y - h, z + dz)) good = false;
      if (!good || !vol.get(x, y - H, z)) continue;
      if (!high && (full(ax, y + 1, az) || !ok(ax, y + 1, az))) continue;
      spots.set(k, v.c);
    }
    const px = dz ? 1 : 0,
      pz = dx ? 1 : 0;
    for (const [k, c] of [...spots].sort((a, b) => a[0] - b[0])) {
      if (!spots.has(k)) continue;
      const [x, y, z] = unck(k);
      let n = 1;
      while (n < 4 && spots.get(ck(x + px * n, y, z + pz * n)) === c) n++;
      const [w, part] = parts.find(s => s[0] <= n)!;
      const cells: number[] = [],
        studs: number[] = [],
        socks: number[] = [];
      for (let i = 0; i < w; i++) {
        const bx = x + px * i,
          bz = z + pz * i,
          ax = bx - dx * D,
          az = bz - dz * D;
        for (let q = 0; q < D; q++) {
          for (let h = 0; h < H; h++) cells.push(ck(bx - dx * q, y - h, bz - dz * q));
          socks.push(ck(bx - dx * q, y - H + 1, bz - dz * q));
        }
        if (high) {
          for (let h = 0; h < H; h++) cells.push(ck(ax, y - h, az));
          studs.push(ck(ax, y, az));
          socks.push(ck(ax, y - H + 1, az));
        } else {
          cells.push(ck(ax, y, az));
          socks.push(ck(ax, y, az));
        }
      }
      const free = !cells.some(q => used.has(q));
      for (let i = 0; i < w; i++) spots.delete(ck(x + px * i, y, z + pz * i));
      if (!free) continue;
      for (const q of cells) used.add(q);
      const mx = (x + 0.5 + (px * (w - 1)) / 2) * 20,
        mz = (z + 0.5 + (pz * (w - 1)) / 2) * 20;
      const m = high ? [mx - dx * 20 * D, -(y + 1) * 8, mz - dz * 20 * D] : [mx - dx * 10, -(y - 1) * 8, mz - dz * 10];
      out.push({ cells, studs, socks, items: [{ part, color: c, m: [...m, ...spin(dx, dz)] }] });
    }
  }
  for (const k of used) {
    vol.cells.delete(k);
    busy.add(k);
  }
  return out;
}
/** Hollow a solid volume, leaving walls, a thick roof, a floor, posts that carry the roof, and everything painted plain. */
export function shell(
  vol: Volume,
  o: { wall: number; roof: number; rib: number },
  keep: (x: number, y: number, z: number) => boolean,
  inner = new Set<number>(),
) {
  const src = new Set(vol.cells.keys());
  const solid = (x: number, y: number, z: number) => {
    const k = ck(x, y, z);
    return src.has(k) || inner.has(k);
  };
  const cols = new Map<number, number>();
  for (const k of vol.cells.keys()) {
    const [x, y, z] = unck(k);
    const c = ck(x, 0, z);
    cols.set(c, Math.max(cols.get(c) ?? -999, y));
  }
  const del: number[] = [];
  const mod = (a: number) => ((a % o.rib) + o.rib) % o.rib < 2;
  for (const [k, cell] of vol.cells) {
    const [x, y, z] = unck(k);
    if (cell.plain || (mod(x) && mod(z)) || keep(x, y, z)) continue;
    let inside = true;
    for (let i = -o.wall; i <= o.wall && inside; i++)
      for (const [a, b] of [
        [i, 0],
        [0, i],
      ])
        if (!solid(x + a, y, z + b)) inside = false;
    if (!inside) continue;
    for (let h = 1; h <= o.roof && inside; h++) if (!solid(x, y + h, z)) inside = false;
    for (let h = 1; h <= 2 && inside; h++) if (!solid(x, y - h, z)) inside = false;
    if (inside) del.push(k);
  }
  for (const k of del) vol.cells.delete(k);
}

/** test hook: receives the cells that could not be attached */
export const trace: {
  cells?: (group: string, before: number, after: number, posts: number) => void;
  clash?: (a: Item, b: Item, v: number) => void;
  lost?: (cells: number[], group: string) => void;
} = {};
export function compose(lib: PartsLibrary, d: Design, seed = 7, hooks: Hooks = {}): Composed {
  const items: Item[] = [...d.kit.items];
  const groups = [...d.kit.groups];
  const kit: Placed[] = d.kit.items.map((b, i) => ({ id: i, def: lib.must(b.part), m: b.m }));
  let loose = 0,
    removed = 0;
  const bodyIds = new Set<number>();
  const gid = (n: string) => {
    let g = groups.find(g => g.name === n);
    if (!g) groups.push((g = { id: Math.max(0, ...groups.map(g => g.id)) + 1, name: n }));
    return g.id;
  };
  d.bodies.forEach((B, bi) => {
    if (hooks.cancelled?.()) return;
    const { vol, off } = B;
    const own = gid(B.group),
      base = B.on === undefined ? own : gid(B.on);
    const cellOf = (p: V3): V3 => [(p[0] - off[0]) / 20 - 0.5, -(p[1] - off[1]) / 8, (p[2] - off[2]) / 20 - 0.5];
    const anchor = new Set<number>(),
      anchorTop = new Set<number>(),
      blocked = new Set<number>();
    const near = (v: number) => Math.abs(v - Math.round(v)) < 0.03;
    // 1. studs and sockets of the same rigid group that line up with the body grid
    for (const p of kit)
      if (d.kit.items[p.id].g === base)
        for (const c of p.def.con) {
          if (c.k !== 'c' || !c.s) continue;
          const q = xf(p.m, c.p),
            a = xd(p.m, c.a);
          if (c.g === 'M' && isStud(c) && a[1] < -0.99) {
            const v = cellOf(q);
            if (v.every(near)) anchor.add(ck(Math.round(v[0]), Math.round(v[1]), Math.round(v[2])));
          }
          if (c.g === 'F' && Math.abs(a[1]) > 0.99 && Math.abs(c.s[0][1] - 6) < 0.6 && c.s[0][0] !== 'A') {
            const o: V3 = a[1] < 0 ? q : [q[0] + a[0] * c.len, q[1] + a[1] * c.len, q[2] + a[2] * c.len];
            const v = cellOf(o);
            if (v.every(near) && Math.abs(o[1] - aabb(p.m, p.def.bd)[4]) < 5)
              anchorTop.add(ck(Math.round(v[0]), Math.round(v[1]) - 1, Math.round(v[2])));
          }
        }
    // 2. room for the mechanics
    const cut = (x: number, y: number, z: number) => {
      blocked.add(ck(x, y, z));
      vol.del(x, y, z);
    };
    for (const p of kit) {
      const mar = p.def.role.gear ? 2 : 0;
      const b = aabb(p.m, p.def.bb);
      const lo = cellOf([b[0] - mar, b[4] + mar, b[2] - mar]),
        hi = cellOf([b[3] + mar, b[1] - mar, b[5] + mar]);
      const s = solidOf(p.def);
      const studs = p.def.con
        .filter(isStud)
        .map(c => ({ p: xf(p.m, c.p), a: xd(p.m, c.a) }))
        .filter(c => c.a[1] < -0.99);
      for (let x = Math.floor(lo[0]); x <= Math.ceil(hi[0]); x++)
        for (let z = Math.floor(lo[2]); z <= Math.ceil(hi[2]); z++)
          for (let y = Math.floor(lo[1]) - 1; y <= Math.ceil(hi[1]); y++) {
            const k = ck(x, y, z);
            if (blocked.has(k)) continue;
            const X = off[0] + x * 20,
              Y = off[1] - y * 8,
              Zz = off[2] + z * 20;
            let hit = false;
            if (mar)
              hit =
                b[0] - mar < X + 20 && b[3] + mar > X && b[2] - mar < Zz + 20 && b[5] + mar > Zz && b[1] - mar < Y && b[4] + mar > Y - 8;
            else
              for (const yy of [0.6, 2.4, 4.8, 7.4]) {
                if (hit) break;
                for (const xx of FINE) {
                  if (hit) break;
                  for (const zz of FINE) {
                    const w: V3 = [X + xx, Y - yy, Zz + zz];
                    if (!filled(s, xfi(p.m, w))) continue;
                    if (
                      yy < 4.1 &&
                      studs.some(c => Math.hypot(c.p[0] - w[0], c.p[2] - w[2]) < 8 && Math.abs(c.p[1] - Y) < 0.6) &&
                      anchor.has(k)
                    )
                      continue;
                    hit = true;
                    break;
                  }
                }
              }
            if (hit) cut(x, y, z);
          }
    }
    const inner = new Set(blocked);
    const dense = new Set<number>();
    for (const p of d.dense ?? []) {
      const c = cellOf(p).map(Math.round);
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let h = -7; h <= 7; h++) dense.add(ck(c[0] + i, c[1] + h, c[2] + j));
    }
    for (const o of d.keepOut)
      for (const k of [...vol.cells.keys()]) {
        const [x, y, z] = unck(k);
        const c: V3 = [off[0] + (x + 0.5) * 20, off[1] - (y + 0.5) * 8, off[2] + (z + 0.5) * 20];
        if ('min' in o) {
          if (
            c[0] + 9 > o.min[0] &&
            c[0] - 9 < o.max[0] &&
            c[1] + 3 > o.min[1] &&
            c[1] - 3 < o.max[1] &&
            c[2] + 9 > o.min[2] &&
            c[2] - 9 < o.max[2]
          )
            cut(x, y, z);
          continue;
        }
        const w = sub(c, o.p);
        const t = dot(w, o.axis);
        if (Math.abs(t) > o.len / 2 + 8) continue;
        const r = Math.sqrt(Math.max(0, dot(w, w) - t * t));
        if (r < o.r + 7) cut(x, y, z);
      }
    const openings: FixedItem[] = [];
    for (const f of B.fixed ?? []) {
      if (f.cells.some(k => blocked.has(k))) continue;
      for (const k of f.cells) vol.cells.delete(k);
      openings.push(f);
    }
    // 3. shaping and laying; when pieces cannot be attached, support columns go back in below them and the body is laid again
    const solid = (x: number, y: number, z: number) => !blocked.has(ck(x, y, z)) && !anchorTop.has(ck(x, y, z));
    const posts = new Set<number>();
    let r!: ReturnType<typeof brickify>,
      fixed: FixedItem[] = [];
    const tries = B.shell ? 3 : 1;
    for (let t = 0; t < tries; t++) {
      const v = t === tries - 1 ? vol : new Volume();
      if (v !== vol) for (const [k, c] of vol.cells) v.cells.set(k, c);
      fixed = [...openings];
      const c0 = v.cells.size;
      if (B.shell)
        shell(
          v,
          B.shell,
          (x, y, z) => {
            if (posts.has(ck(x, 0, z)) || dense.has(ck(x, y, z))) return true;
            for (let i = -1; i <= 1; i++)
              for (let j = -1; j <= 1; j++) for (let h = 0; h < 4; h++) if (anchor.has(ck(x + i, y - h, z + j))) return true;
            return false;
          },
          inner,
        );
      trace.cells?.(B.group, c0, v.cells.size, posts.size);
      const busy = new Set(openings.flatMap(f => f.cells));
      const kinds: SlopeKind[] = B.smooth === 'car' ? [33, 45, 'curve'] : B.smooth === 'curve' ? [45, 'curve'] : B.roof ? [45] : [];
      for (const q of kinds) fixed.push(...slopes(v, q, solid, busy));
      const taken = new Set(fixed.flatMap(f => f.cells));
      const sky = new Map<number, number>();
      for (const l of [v.cells.keys(), taken])
        for (const k of l) {
          const [x, y, z] = unck(k);
          const c = ck(x, 0, z);
          if (y > (sky.get(c) ?? -999)) sky.set(c, y);
        }
      const seen = (k: number) => {
        const [x, y, z] = unck(k);
        return sky.get(ck(x, 0, z)) === y;
      };
      for (const [k, c] of v.cells) {
        const above = k + 1024;
        if (v.cells.has(above) || taken.has(above) || anchorTop.has(k)) continue;
        const under = k - 1024;
        const held = v.cells.has(under) || anchor.has(k);
        if (held && (blocked.has(above) || (B.smooth && B.smooth !== 'none' && !c.plain && seen(k)))) v.cells.set(k, { ...c, tile: true });
        else if (blocked.has(above)) v.cells.delete(k);
      }
      r = brickify(v, {
        seed: seed + bi,
        anchor: anchor.size ? anchor : undefined,
        anchorTop: anchorTop.size ? anchorTop : undefined,
        fixed,
        cancelled: hooks.cancelled,
        onProgress: f =>
          hooks.progress?.(
            (bi + (t + f) / tries) / d.bodies.length,
            t ? `Adding supports to the ${B.group.toLowerCase()}` : `Laying ${B.group.toLowerCase()} bricks`,
          ),
      });
      if (!r.lost.length) break;
      const n = posts.size;
      for (const l of r.lost) {
        // a two-stud post under every loose cluster, more under large ones
        const cols = [
          ...new Set(
            l.map(k => {
              const [x, , z] = unck(k);
              return ck(x, 0, z);
            }),
          ),
        ].sort((a, b) => a - b);
        const step = Math.max(1, Math.ceil(cols.length / Math.max(1, Math.round(cols.length / 14))));
        for (let i = (step >> 1) + t; i < cols.length + (step >> 1) + t; i += step) {
          const [x, , z] = unck(cols[i % cols.length]);
          for (const [a, b] of t
            ? [
                [0, 0],
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
              ]
            : [
                [0, 0],
                [1, 0],
                [0, 1],
              ])
            posts.add(ck(x + a, 0, z + b));
        }
      }
      if (posts.size === n) break;
    }
    loose += r.loose;
    if (trace.lost) trace.lost(r.lost.flat(), B.group);
    const place = (i: Item) => {
      bodyIds.add(items.length);
      items.push({ ...i, g: own, m: [i.m[0] + off[0], i.m[1] + off[1], i.m[2] + off[2], ...i.m.slice(3)] });
    };
    for (const b of r.bricks) place(b);
    for (const i of r.fixed) for (const x of fixed[i].items) place(x);
    hooks.preview?.(items);
  });
  // 4. final check with exact geometry: body bricks give way to mechanics, unattached ones are left out
  const dead = new Set<number>();
  for (let pass = 0; pass < 4; pass++) {
    const ps: Placed[] = items.flatMap((b, i) => (dead.has(i) ? [] : [{ id: i, def: lib.must(b.part) as PartDef, m: b.m }]));
    const cs = findConnections(ps);
    let n = 0;
    const kill = (i: number) => {
      if (!dead.has(i) && bodyIds.has(i)) {
        dead.add(i);
        n++;
        return true;
      }
      return false;
    };
    for (const c of findClashes(ps, new Set(cs.map(c => pairKey(c.a, c.b)))))
      (trace.clash?.(items[c.a], items[c.b], c.volume), kill(Math.max(c.a, c.b)) || kill(Math.min(c.a, c.b)));
    const adj = new Map<number, number[]>();
    for (const c of cs)
      if (!dead.has(c.a) && !dead.has(c.b))
        for (const [a, b] of [
          [c.a, c.b],
          [c.b, c.a],
        ])
          (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    const seen = new Set<number>();
    let main: number[] = [];
    for (const p of ps) {
      if (seen.has(p.id) || dead.has(p.id)) continue;
      const l = [p.id];
      seen.add(p.id);
      for (let i = 0; i < l.length; i++)
        for (const q of adj.get(l[i]) ?? [])
          if (!seen.has(q)) {
            seen.add(q);
            l.push(q);
          }
      if (l.length > main.length) main = l;
    }
    const M = new Set(main);
    for (const p of ps) if (!M.has(p.id)) kill(p.id);
    removed += n;
    if (!n) break;
  }
  const map = new Map<number, number>();
  const outItems = items.filter((_, i) => {
    if (dead.has(i)) return false;
    map.set(i, map.size);
    return true;
  });
  return { items: outItems, groups, controls: d.kit.controls.map(c => ({ ...c, index: map.get(c.index)! })), loose, removed };
}
export type { Brick };
export { turn };
