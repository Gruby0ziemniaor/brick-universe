/**
 * Turns a coloured volume into a buildable, interlocked brick structure using only verified parts.
 * Cells are one stud wide and one plate high. Layers alternate direction and seams are placed over
 * brick middles; weakly attached pieces are then re-laid until the structure holds together.
 */
import type { Brick } from '../model/model.ts';
import { RY } from '../math.ts';

/** `plain` keeps thin details (wings, barrels) free of slopes and tiles, which would cost them their studs */
export type Cell = { c: number; tile?: boolean; plain?: boolean };
export const ck = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
export const unck = (k: number): [number, number, number] => [
  Math.floor(k / 1048576) - 512,
  (Math.floor(k / 1024) % 1024) - 512,
  (k % 1024) - 512,
];

export class Volume {
  cells = new Map<number, Cell>();
  get(x: number, y: number, z: number) {
    return this.cells.get(ck(x, y, z));
  }
  set(x: number, y: number, z: number, c: number, tile?: boolean) {
    if (Math.abs(x) < 500 && Math.abs(y) < 500 && Math.abs(z) < 500) this.cells.set(ck(x, y, z), tile ? { c, tile } : { c });
  }
  del(x: number, y: number, z: number) {
    this.cells.delete(ck(x, y, z));
  }
}

const BRICK: Record<string, string> = {
  '1x1': '3005',
  '1x2': '3004',
  '1x3': '3622',
  '1x4': '3010',
  '1x6': '3009',
  '1x8': '3008',
  '2x2': '3003',
  '2x3': '3002',
  '2x4': '3001',
  '2x6': '2456',
  '2x8': '3007',
};
const PLATE: Record<string, string> = {
  '1x1': '3024',
  '1x2': '3023',
  '1x3': '3623',
  '1x4': '3710',
  '1x6': '3666',
  '1x8': '3460',
  '2x2': '3022',
  '2x3': '3021',
  '2x4': '3020',
  '2x6': '3795',
  '2x8': '3034',
  '4x4': '3031',
  '4x6': '3032',
  '4x8': '3035',
  '6x6': '3958',
  '6x8': '3036',
  '2x10': '3832',
  '4x10': '3030',
};
const TILE: Record<string, string> = {
  '1x1': '3070b',
  '1x2': '3069b',
  '1x3': '63864',
  '1x4': '2431',
  '1x6': '6636',
  '1x8': '4162',
  '2x2': '3068b',
  '2x4': '87079',
};
export const BRICKIFY_PARTS = [...Object.values(BRICK), ...Object.values(PLATE), ...Object.values(TILE)];

/** a ready-made part (slope, window, door) that occupies cells; studs and socks list the cells it can join at the top and bottom */
export interface Fixed {
  cells: number[];
  studs: number[];
  socks: number[];
}
interface Piece {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  h: number;
  c: number;
  kind: 'b' | 'p' | 't' | 'f';
  f?: { i: number; cells: number[]; studs: Set<number>; socks: Set<number> };
}
export interface BrickifyOptions {
  hollow?: number;
  seed?: number;
  onProgress?: (f: number) => void;
  cancelled?: () => boolean;
  /** studs already present below cells (from mechanical parts) */ anchor?: Set<number>;
  anchorTop?: Set<number>;
  fixed?: Fixed[];
}

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** y grows upward here: layer 0 is the lowest plate layer. */
export function brickify(
  vol: Volume,
  opts: BrickifyOptions = {},
): {
  pieces: Piece[];
  bricks: Omit<Brick, 'id'>[];
  loose: number;
  fixed: number[];
  /** cells of the pieces that could not be attached, one list per cluster */ lost: number[][];
} {
  const R = rng(opts.seed ?? 7);
  const cells = new Map<number, Cell & { any?: boolean }>();
  for (const [k, v] of vol.cells) cells.set(k, { ...v });
  if (!cells.size && !opts.fixed?.length) return { pieces: [], bricks: [], loose: 0, fixed: [], lost: [] };
  const at = (x: number, y: number, z: number) => cells.get(ck(x, y, z));
  const N6 = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
    [0, -1, 0],
  ];
  // hidden cells may take any colour, which lets larger bricks bridge colour changes
  for (const [k, v] of cells) {
    const [x, y, z] = unck(k);
    if (N6.every(d => vol.cells.has(ck(x + d[0], y + d[1], z + d[2])))) v.any = true;
  }
  if (opts.hollow) {
    // distance from the surface; the inner volume is removed but keeps a grid of internal ribs
    const t = opts.hollow;
    const dist = new Map<number, number>();
    let q: number[] = [];
    for (const [k, v] of cells)
      if (!v.any) {
        dist.set(k, 0);
        q.push(k);
      }
    while (q.length) {
      const n: number[] = [];
      for (const k of q) {
        const [x, y, z] = unck(k);
        const dd = dist.get(k)!;
        for (const d of N6) {
          const kk = ck(x + d[0], y + d[1], z + d[2]);
          if (cells.has(kk) && !dist.has(kk)) {
            dist.set(kk, dd + 1);
            n.push(kk);
          }
        }
      }
      q = n;
    }
    for (const [k, d] of dist) {
      const [x, y, z] = unck(k);
      if (
        d >= Math.max(t, 2) &&
        !(((x % 8) + 8) % 8 < 2 && ((z % 8) + 8) % 8 < 8 && ((z % 8) + 8) % 8 < 2) &&
        d >= 3 &&
        ((y % 18) + 18) % 18 > 0
      )
        cells.delete(k);
    }
  }
  const ys = [...new Set([...cells.keys(), ...(opts.fixed ?? []).flatMap(f => f.cells)].map(k => unck(k)[1]))];
  const y0 = ys.reduce((a, b) => Math.min(a, b)),
    y1 = ys.reduce((a, b) => Math.max(a, b));
  const base = opts.anchor?.size ? Math.min(...[...opts.anchor].map(k => unck(k)[1])) : y0;
  const byLayer = new Map<number, [number, number, Cell & { any?: boolean }][]>();
  for (const [k, v] of cells) {
    const [x, y, z] = unck(k);
    (byLayer.get(y) ?? byLayer.set(y, []).get(y)!).push([x, z, v]);
  }
  const owner = new Map<number, Piece>();
  const pieces = new Set<Piece>();
  const claim = (p: Piece) => {
    pieces.add(p);
    if (p.f) {
      for (const k of p.f.cells) owner.set(k, p);
      return;
    }
    for (let i = 0; i < p.w; i++) for (let j = 0; j < p.d; j++) for (let k = 0; k < p.h; k++) owner.set(ck(p.x + i, p.y + k, p.z + j), p);
  };
  const drop = (p: Piece) => {
    pieces.delete(p);
    if (p.f) {
      for (const k of p.f.cells) owner.delete(k);
      return;
    }
    for (let i = 0; i < p.w; i++) for (let j = 0; j < p.d; j++) for (let k = 0; k < p.h; k++) owner.delete(ck(p.x + i, p.y + k, p.z + j));
  };
  (opts.fixed ?? []).forEach((f, i) =>
    claim({
      x: 0,
      y: 0,
      z: 0,
      w: 0,
      d: 0,
      h: 0,
      c: 0,
      kind: 'f',
      f: { i, cells: f.cells, studs: new Set(f.studs), socks: new Set(f.socks) },
    }),
  );

  const lay = (y: number, h: 1 | 3, todo: Set<number>, noise: number) => {
    // todo: x,z keys (ck with y) still to fill at this height
    const sizes = Object.keys(h === 3 ? BRICK : PLATE).map(s => s.split('x').map(Number));
    const list = [...todo].map(k => unck(k));
    const alt = Math.floor(y / 3) % 2 === 0;
    list.sort((a, b) => (alt ? a[2] - b[2] || a[0] - b[0] : a[0] - b[0] || a[2] - b[2]));
    for (const [x, , z] of list) {
      if (!todo.has(ck(x, y, z))) continue;
      const seed = at(x, y, z)!;
      let best: Piece | null = null,
        bs = -1e9;
      const tileHere = h === 1 && seed.tile;
      const set = tileHere ? Object.keys(TILE).map(s => s.split('x').map(Number)) : sizes;
      for (const [a, b] of set)
        for (const [w, d] of a === b
          ? [[a, b]]
          : [
              [a, b],
              [b, a],
            ]) {
          // the seed cell may sit at either end of the piece
          for (const [ox, oz] of [
            [0, 0],
            [w - 1, 0],
            [0, d - 1],
            [w - 1, d - 1],
          ] as [number, number][]) {
            const px = x - ox,
              pz = z - oz;
            let c = -1,
              ok = true,
              n = 0;
            for (let i = 0; i < w && ok; i++)
              for (let j = 0; j < d && ok; j++) {
                if (!todo.has(ck(px + i, y, pz + j))) {
                  ok = false;
                  break;
                }
                for (let k = 0; k < h; k++) {
                  const v = at(px + i, y + k, pz + j)!;
                  if (h === 1 && !!v.tile !== !!tileHere) {
                    ok = false;
                    break;
                  }
                  if (!v.any) {
                    if (c < 0) c = v.c;
                    else if (v.c !== c) {
                      ok = false;
                      break;
                    }
                  }
                }
                n++;
              }
            if (!ok) continue;
            const below = new Set<Piece>();
            let anchored = 0;
            for (let i = 0; i < w; i++)
              for (let j = 0; j < d; j++) {
                const q = owner.get(ck(px + i, y - 1, pz + j));
                if (q && q.kind !== 't') below.add(q);
                if (opts.anchor?.has(ck(px + i, y, pz + j))) anchored++;
                const u = owner.get(ck(px + i, y + h, pz + j));
                if (u) below.add(u);
              }
            const long = alt ? w >= d : d >= w;
            const s = n * 1.0 + below.size * 2.2 + Math.min(anchored, 4) * 1.5 + (long ? 1.2 : 0) + (n === 1 ? -3 : 0) + R() * noise;
            if (s > bs) {
              bs = s;
              best = { x: px, z: pz, w, d, y, h, c: c < 0 ? seed.c : c, kind: tileHere ? 't' : h === 3 ? 'b' : 'p' };
            }
          }
        }
      if (!best) continue;
      claim(best);
      for (let i = 0; i < best.w; i++) for (let j = 0; j < best.d; j++) todo.delete(ck(best.x + i, y, best.z + j));
    }
  };
  const fillGroup = (g: number, only: Set<number> | null, noise: number) => {
    const y = base + g * 3;
    const cols = new Map<number, number>();
    for (let k = 0; k < 3; k++)
      for (const [x, z] of byLayer.get(y + k) ?? []) {
        const id = ck(x, y, z);
        if (only && !only.has(id)) continue;
        cols.set(id, (cols.get(id) ?? 0) | (1 << k));
      }
    const tall = new Set<number>();
    const plates: Set<number>[] = [new Set(), new Set(), new Set()];
    // while repairing, full columns next to partial ones are laid as plates so that thin floors can reach into the walls
    const mixed = (x: number, z: number) => {
      if (noise < 1) return false;
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          const q = [0, 1, 2].reduce((n, k) => n + (cells.has(ck(x + i, y + k, z + j)) ? 1 : 0), 0);
          if (q === 1 || q === 2) return true;
        }
      return false;
    };
    for (const [id, m] of cols) {
      const [x, , z] = unck(id);
      if (m === 7 && !mixed(x, z)) {
        const v = [0, 1, 2].map(k => at(x, y + k, z)!);
        const cs = new Set(v.filter(q => !q.any).map(q => q.c));
        if (cs.size <= 1 && !v.some(q => q.tile)) {
          tall.add(id);
          continue;
        }
      }
      for (let k = 0; k < 3; k++) if (m & (1 << k)) plates[k].add(ck(x, y + k, z));
    }
    lay(y, 3, tall, noise);
    for (let k = 0; k < 3; k++) if (plates[k].size) lay(y + k, 1, plates[k], noise);
  };
  const g0 = Math.floor((y0 - base) / 3),
    g1 = Math.floor((y1 - base) / 3);
  for (let g = g0; g <= g1; g++) {
    if (opts.cancelled?.()) break;
    fillGroup(g, null, 0.4);
    opts.onProgress?.(((g - g0 + 1) / (g1 - g0 + 1)) * 0.6);
  }

  const up = (k: number) => k + 1024,
    down = (k: number) => k - 1024;
  const joinsBelow = (q: Piece | undefined, k: number) => !!q && (q.f ? q.f.socks.has(k) : unck(k)[1] === q.y);
  const joinsAbove = (q: Piece | undefined, k: number) => !!q && (q.f ? q.f.studs.has(k) : q.kind !== 't' && unck(k)[1] === q.y + q.h - 1);
  const faces = (p: Piece): { top: Iterable<number>; bottom: Iterable<number> } => {
    if (p.f) return { top: p.f.studs, bottom: p.f.socks };
    const top: number[] = [],
      bottom: number[] = [];
    for (let i = 0; i < p.w; i++)
      for (let j = 0; j < p.d; j++) {
        if (p.kind !== 't') top.push(ck(p.x + i, p.y + p.h - 1, p.z + j));
        bottom.push(ck(p.x + i, p.y, p.z + j));
      }
    return { top, bottom };
  };
  const neighbours = (p: Piece) => {
    const s = new Set<Piece>();
    const f = faces(p);
    for (const k of f.top) {
      const u = owner.get(up(k));
      if (joinsBelow(u, up(k))) s.add(u!);
    }
    for (const k of f.bottom) {
      const b = owner.get(down(k));
      if (joinsAbove(b, down(k))) s.add(b!);
    }
    return s;
  };
  const anchoredPiece = (p: Piece) => {
    const f = faces(p);
    if (opts.anchor) for (const k of f.bottom) if (opts.anchor.has(k)) return true;
    if (opts.anchorTop) for (const k of f.top) if (opts.anchorTop.has(k)) return true;
    return false;
  };
  const components = () => {
    const comp = new Map<Piece, number>();
    const lists: Piece[][] = [];
    for (const p of pieces) {
      if (comp.has(p)) continue;
      const l: Piece[] = [p];
      comp.set(p, lists.length);
      for (let i = 0; i < l.length; i++)
        for (const q of neighbours(l[i]))
          if (!comp.has(q)) {
            comp.set(q, lists.length);
            l.push(q);
          }
      lists.push(l);
    }
    return { comp, lists };
  };
  const groupsOf = () => {
    const { lists } = components();
    if (opts.anchor?.size || opts.anchorTop?.size) {
      const main: Piece[] = [],
        rest: Piece[][] = [];
      for (const l of lists) l.some(anchoredPiece) ? main.push(...l) : rest.push(l);
      return { main, rest };
    }
    lists.sort((a, b) => b.length - a.length);
    return { main: lists[0] ?? [], rest: lists.slice(1) };
  };
  let state = groupsOf();
  const size = (r: Piece[][]) => r.reduce((n, l) => n + l.length, 0);
  /** all pieces touching p, including side by side */
  const around = (p: Piece, f: (q: Piece) => void) => {
    if (p.f) {
      for (const k of p.f.cells)
        for (const d of [1024, -1024, 1, -1, 1048576, -1048576]) {
          const q = owner.get(k + d);
          if (q && q !== p) f(q);
        }
      return;
    }
    for (let i = -1; i <= p.w; i++)
      for (let j = -1; j <= p.d; j++)
        for (let k = -1; k <= p.h; k++) {
          const q = owner.get(ck(p.x + i, p.y + k, p.z + j));
          if (q && q !== p) f(q);
        }
  };
  /** lay the given pieces again with some randomness; undone when more pieces end up loose */
  const relay = (redo: Set<Piece>, noise: number, borrow: Piece[]) => {
    for (const p of borrow)
      if (!p.f)
        for (let i = 0; i < p.w; i++)
          for (let j = 0; j < p.d; j++)
            for (let k = 0; k < p.h; k++) {
              if (R() > 0.45) continue;
              const v = cells.get(ck(p.x + i, p.y + k, p.z + j));
              if (v && !v.tile) v.any = true;
            }
    const save = [...redo].filter(p => !p.f);
    const before = size(state.rest);
    const byG = new Map<number, Set<number>>();
    const had = new Set(pieces);
    for (const p of save) {
      drop(p);
      const g = Math.floor((p.y - base) / 3);
      const s = byG.get(g) ?? byG.set(g, new Set()).get(g)!;
      for (let i = 0; i < p.w; i++) for (let j = 0; j < p.d; j++) s.add(ck(p.x + i, base + g * 3, p.z + j));
    }
    // cells of partly kept columns must not be laid twice
    for (const [g, s] of [...byG].sort((a, b) => a[0] - b[0])) {
      const y = base + g * 3;
      const free = new Set<number>();
      const part: Set<number>[] = [new Set(), new Set(), new Set()];
      for (const id of s) {
        const [x, , z] = unck(id);
        if (![0, 1, 2].some(k => owner.has(ck(x, y + k, z)))) free.add(id);
        else for (let k = 0; k < 3; k++) if (cells.has(ck(x, y + k, z)) && !owner.has(ck(x, y + k, z))) part[k].add(ck(x, y + k, z));
      }
      for (let k = 0; k < 3; k++) if (part[k].size) lay(y + k, 1, part[k], noise);
      fillGroup(g, free, noise);
    }
    const n = groupsOf();
    if (size(n.rest) <= before) {
      const better = size(n.rest) < before;
      state = n;
      return better;
    }
    for (const p of [...pieces]) if (!had.has(p)) drop(p);
    for (const p of save) claim(p);
    state = groupsOf();
    return false;
  };
  for (let it = 0; it < 10 && state.rest.length && !opts.cancelled?.(); it++) {
    // first the neighbourhood of every loose cluster at once
    const redo = new Set<Piece>();
    for (const l of state.rest)
      for (const p of l.slice(0, 40)) {
        redo.add(p);
        around(p, q => redo.add(q));
      }
    relay(redo, 3 + it * 0.4, it >= 6 ? state.rest.flat() : []);
    opts.onProgress?.(0.6 + 0.02 * (it + 1));
  }
  // then one cluster at a time, working on the seam between it and its neighbours
  const tried = new Map<Piece, number>();
  const count = (l: Piece[]) => l.reduce((n, p) => Math.max(n, tried.get(p) ?? 0), 0);
  for (let it = 0; it < 420 && !opts.cancelled?.(); it++) {
    let l: Piece[] | null = null,
      ls = Infinity;
    for (const c of state.rest) {
      const n = count(c);
      if (n > 9) continue;
      const s = n - Math.min(c.length, 60) * 0.06;
      if (s < ls) {
        ls = s;
        l = c;
      }
    }
    if (!l) break;
    const mine = new Set(l);
    const n = count(l) + 1;
    const redo = new Set<Piece>();
    for (const p of l)
      around(p, q => {
        if (!mine.has(q)) {
          redo.add(q);
          redo.add(p);
        }
      });
    if (!redo.size) {
      for (const p of l) tried.set(p, 99);
      continue;
    }
    if (n > 4) for (const p of [...redo]) around(p, q => redo.add(q));
    relay(redo, 2 + n * 0.8, n > 2 ? [...redo] : []);
    for (const c of state.rest)
      for (const p of c) if (mine.has(p) || !tried.has(p)) tried.set(p, mine.has(p) ? n : Math.max(tried.get(p) ?? 0, it ? n : 0));
    if (it % 8 === 0) opts.onProgress?.(0.8 + (0.2 * it) / 420);
  }
  // whatever still floats cannot be built, so it is left out and reported
  let loose = 0;
  const lost: number[][] = [];
  for (const l of state.rest) {
    const cs: number[] = [];
    for (const p of l) {
      if (p.f) cs.push(...p.f.cells);
      else for (let i = 0; i < p.w; i++) for (let j = 0; j < p.d; j++) for (let k = 0; k < p.h; k++) cs.push(ck(p.x + i, p.y + k, p.z + j));
      drop(p);
      loose++;
    }
    lost.push(cs);
  }
  const fixed = [...pieces].filter(p => p.f).map(p => p.f!.i);
  const list = [...pieces].filter(p => !p.f).sort((a, b) => a.y - b.y || a.z - b.z || a.x - b.x);
  return { pieces: list, loose, bricks: list.map(toBrick), fixed, lost };
}
function toBrick(p: Piece): Omit<Brick, 'id'> {
  const a = Math.min(p.w, p.d),
    b = Math.max(p.w, p.d);
  const id = (p.kind === 'b' ? BRICK : p.kind === 'p' ? PLATE : TILE)[a + 'x' + b];
  return { part: id, color: p.c, m: [(p.x + p.w / 2) * 20, -(p.y + p.h) * 8, (p.z + p.d / 2) * 20, ...(p.w >= p.d ? RY(0) : RY(1))] };
}
