/** Everything that stands in the world: buildings, ramps, trees, crates. Shapes are shared by physics and rendering. */
import { rng } from '../ai/brickify.ts';
import { GROUND, height, MOUNTAIN, OFFROAD, PLACES, QUARRY, road, START, surfaceAt, TOWN, TRACK, waterAt, YARD } from './terrain.ts';
export type Mat =
  | 'red'
  | 'white'
  | 'yellow'
  | 'blue'
  | 'green'
  | 'grey'
  | 'dark'
  | 'tan'
  | 'orange'
  | 'wood'
  | 'metal'
  | 'concrete'
  | 'pave'
  | 'glass'
  | 'checker'
  | 'stripe'
  | 'containerA'
  | 'containerB'
  | 'containerC'
  | `wall-${number}`;
/** p is the centre of the base; s is width (X), height, depth (Z) before turning by yaw. A wedge rises towards −Z. */
export interface Solid {
  shape: 'box' | 'wedge' | 'cyl' | 'pipe';
  p: [number, number, number];
  s: [number, number, number];
  yaw?: number;
  mat: Mat;
  /** drawn but not solid */ ghost?: boolean;
  top?: Mat;
}
export interface Loose {
  kind: 'crate' | 'block' | 'cone' | 'ball' | 'pin' | 'grain';
  p: [number, number, number];
  s: [number, number, number];
  yaw?: number;
  mass: number;
  mat: Mat;
  /** has a loop for a crane hook */ eye?: boolean;
}
export interface Tree {
  p: [number, number, number];
  s: number;
  kind: 0 | 1;
}
export interface Rock {
  p: [number, number, number];
  r: number;
  seed: number;
}
export interface Layout {
  solids: Solid[];
  loose: Loose[];
  trees: Tree[];
  rocks: Rock[];
  seesaw: { p: [number, number, number]; s: [number, number, number] };
}
const PI = Math.PI;
export function layout(seed = 5): Layout {
  const R = rng(seed);
  const solids: Solid[] = [],
    loose: Loose[] = [],
    trees: Tree[] = [],
    rocks: Rock[] = [];
  const add = (s: Solid) => solids.push(s);
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: Mat, o: Partial<Solid> = {}) =>
    add({ shape: 'box', p: [x, y, z], s: [w, h, d], mat, ...o });
  // workshop: a hall with an open front towards the plaza
  {
    const [x, z, w, d, h] = [38, -84, 112, 64, 40];
    box(x, 0, z - d / 2, w, h, 2, 'wall-1');
    for (const q of [-1, 1]) box(x + (q * (w - 2)) / 2, 0, z, 2, h, d, 'wall-1');
    box(x, h, z, w + 6, 2.4, d + 6, 'dark');
    box(x, h - 7, z + d / 2, w, 7, 2, 'yellow', { ghost: true });
    for (const q of [-1, 1]) box(x + q * 18, 0, z + d / 2, 2.4, h, 2.4, 'grey');
    box(x - 36, 0, z - 22, 26, 9, 10, 'wood');
    box(x + 40, 0, z - 14, 9, 26, 26, 'red');
    box(x, 0, z, w - 4, 0.3, d - 2, 'concrete');
  }
  // town: two buildings in each block and low houses on the outside of the outer streets
  let k = 0;
  const house = (x: number, z: number, w: number, d: number, floors: number, yaw = 0) => {
    const h = 10 + floors * 11;
    const v = k++ % 6;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const at = (u: number, q: number): [number, number] => [x + u * c + q * s, z - u * s + q * c];
    box(x, 0, z, w + 10, 0.5, d + 10, 'pave', { yaw });
    box(x, 0.5, z, w, h, d, `wall-${v}`, { yaw, top: 'dark' });
    box(x, h + 0.5, z, w + 2.4, 1.6, d + 2.4, 'white', { yaw });
    if (floors > 3) {
      const [a, b] = at(w * 0.2, -d * 0.15);
      box(a, h + 2, b, 12, 7, 10, 'grey', { yaw });
    }
    const [a, b] = at(0, d / 2 + 1.6);
    box(a, 10.4, b, w * 0.7, 1, 6, (['red', 'blue', 'green', 'orange', 'yellow'] as const)[v % 5], { yaw, ghost: true });
  };
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const cx = (TOWN.xs[i] + TOWN.xs[i + 1]) / 2,
        cz = (TOWN.zs[j] + TOWN.zs[j + 1]) / 2;
      for (const [u, v] of [
        [-42, -46],
        [42, -46],
        [-42, 46],
        [42, 46],
      ]) {
        if (i === 1 && j === 0) continue;
        house(cx + u, cz + v, 56 + R() * 10, 54 + R() * 10, 1 + Math.floor(R() * 6), v < 0 ? PI : 0);
      }
    }
  {
    const cx = 630,
      cz = -120;
    for (let i = 0; i < 9; i++) trees.push({ p: [cx - 60 + R() * 120, 0, cz - 70 + R() * 140], s: 1 + R() * 0.5, kind: 0 });
    box(cx, 0, cz, 34, 3, 34, 'white');
    box(cx, 3, cz, 26, 2.4, 26, 'blue', { ghost: true });
    add({ shape: 'cyl', p: [cx, 3, cz], s: [6, 14, 6], mat: 'white' });
  }
  for (const x of TOWN.xs) for (const z of [-150, -90, 90, 150]) lamp(solids, x + 33, z, -1);
  for (const x of [120, 190, 410, 630]) lamp(solids, x, 33, 0);
  // race track: gate, barriers outside the bends, cones
  {
    const { x, z } = START;
    const y = height(x, z);
    for (const q of [-1, 1]) box(x + q * 44, height(x + q * 44, z) - 2, z, 4, 34, 4, 'dark');
    box(x, y + 30, z, 92, 9, 3, 'checker', { ghost: true });
    for (let i = 0; i < 4; i++) box(x + 62, height(x + 62, z - 60 + i * 34), z - 60 + i * 34, 16, 6 + i, 30, i % 2 ? 'white' : 'red');
  }
  const n = TRACK.length;
  for (let i = 0; i < n; i += 1) {
    const a = TRACK[(i + n - 3) % n],
      b = TRACK[i],
      c = TRACK[(i + 3) % n];
    const u = [b[0] - a[0], b[1] - a[1]],
      v = [c[0] - b[0], c[1] - b[1]];
    const t = (u[0] * v[1] - u[1] * v[0]) / (Math.hypot(...(u as [number, number])) * Math.hypot(...(v as [number, number])));
    if (Math.abs(t) < 0.2) continue;
    const L = Math.hypot(...(v as [number, number]));
    const s = t > 0 ? 1 : -1;
    const px = b[0] + (v[1] / L) * s * 50,
      pz = b[1] - (v[0] / L) * s * 50;
    const r = road(px, pz);
    if (r && r.d < 8) continue;
    box(px, height(px, pz) - 1.5, pz, 3, 6, 15.4, i % 2 ? 'red' : 'white', { yaw: Math.atan2(v[0], v[1]) });
  }
  for (let i = 0; i < 6; i++) {
    const x = START.x - 12 + (i % 2) * 24,
      z = START.z - 90 - i * 26;
    loose.push({ kind: 'cone', p: [x, height(x, z), z], s: [3, 4.6, 3], mass: 4, mat: 'orange' });
  }
  // test ground
  const G = GROUND;
  const wedge = (x: number, z: number, w: number, h: number, d: number, yaw: number, mat: Mat) =>
    add({ shape: 'wedge', p: [x, 0, z], s: [w, h, d], yaw, mat });
  wedge(-200, 172, 50, 11, 52, PI / 2, 'yellow');
  wedge(-318, 172, 50, 11, 52, -PI / 2, 'yellow');
  for (const [i, h] of [12, 20, 30].entries()) {
    wedge(-440, 160 + i * 42, 38, h, 52, -PI / 2, (['green', 'orange', 'red'] as const)[i]);
    box(-440 + 26 + 13, 0, 160 + i * 42, 0.1, 0.1, 0.1, 'grey', { ghost: true });
  }
  for (let i = 0; i < 14; i++) add({ shape: 'pipe', p: [-150 - i * 8, -0.9, 244], s: [2.6, 2.6, 46], mat: 'grey' });
  for (let i = 0; i < 5; i++) box(-300 - i * 9, 0, 300, 9.02, 0.8 * (i + 1), 44, i % 2 ? 'white' : 'blue');
  box(-349, 0, 300, 9.02, 4, 44, 'white');
  for (let y = 0; y < 5; y++)
    for (let i = 0; i < 7; i++)
      loose.push({
        kind: 'block',
        p: [-116, y * 4.02, 392 + (i - 3) * 8.1 + (y % 2) * 2],
        s: [4, 4, 8],
        mass: 24,
        mat: (['red', 'white', 'yellow', 'blue'] as const)[(i + y) % 4],
      });
  for (let r = 0; r < 4; r++)
    for (let i = 0; i <= r; i++)
      loose.push({ kind: 'pin', p: [-360 - r * 5, 0, 330 + (i - r / 2) * 5.4], s: [2, 6.4, 2], mass: 9, mat: 'white' });
  loose.push(
    { kind: 'ball', p: [-250, 0, 330], s: [9, 9, 9], mass: 110, mat: 'red' },
    { kind: 'ball', p: [-60, 0, 60], s: [11, 11, 11], mass: 60, mat: 'white' },
  );
  // industrial yard
  const Y = YARD;
  for (const [x, z, y, q, m] of [
    [800, 500, 0, 0, 'containerA'],
    [800, 500, 14, 0, 'containerB'],
    [800, 540, 0, 0, 'containerC'],
    [1030, 500, 0, PI / 2, 'containerB'],
    [1000, 480, 0, PI / 2, 'containerA'],
  ] as [number, number, number, number, Mat][])
    box(x, y, z, 15, 14, 36, m, { yaw: q });
  for (const [i, m] of [60, 120, 220, 400].entries())
    loose.push({
      kind: 'crate',
      p: [905 + (i % 2) * 34, 0, 575 + Math.floor(i / 2) * 36],
      s: [7 + i, 6 + i, 7 + i],
      mass: m,
      mat: 'wood',
      eye: true,
    });
  box(1010, 0, 620, 40, 12, 40, 'concrete', { top: 'stripe' });
  box(1010, 0, 700, 40, 26, 30, 'metal');
  for (let i = 0; i < 3; i++) add({ shape: 'pipe', p: [820 + i * 7, 0, 690], s: [7, 7, 60], mat: 'metal' });
  add({ shape: 'pipe', p: [823.5, 6, 690], s: [7, 7, 60], mat: 'metal' });
  // loose material in the quarry, heaped against the far side
  {
    const cy = height(QUARRY.x, QUARRY.z);
    let i = 0;
    for (let l = 0; l < 6 && i < 150; l++)
      for (let a = -4; a <= 4 && i < 150; a++)
        for (let b = -3; b <= 3 && i < 150; b++) {
          if (Math.abs(a) + Math.abs(b) > 7 - l) continue;
          loose.push({
            kind: 'grain',
            p: [QUARRY.x + a * 2.1 + R() * 0.3, cy + 0.4 + l * 2, QUARRY.z + b * 2.1 + R() * 0.3],
            s: [1.6, 1.6, 1.6],
            mass: 1.1,
            mat: (['grey', 'dark', 'tan'] as const)[i % 3],
          });
          i++;
        }
  }
  // nature
  const clear = (x: number, z: number, m: number) => {
    const r = road(x, z);
    return (
      (!r || r.d > m) &&
      waterAt(x, z) === null &&
      surfaceAt(x, z) === 'grass' &&
      !PLACES.some(p => Math.hypot(x - p.x, z - p.z) < 70) &&
      !(x > 230 && x < 820 && Math.abs(z) < 320) &&
      !(x > G.x0 - 20 && x < G.x1 + 20 && z > G.z0 - 20 && z < G.z1 + 20) &&
      !(x > Y.x0 - 30 && x < Y.x1 + 30 && z > Y.z0 - 30 && z < Y.z1 + 30) &&
      Math.hypot(x, z) > 170
    );
  };
  for (let i = 0; i < 1500 && trees.length < 250; i++) {
    const x = (R() * 2 - 1) * 1060,
      z = (R() * 2 - 1) * 1060;
    if (!clear(x, z, 24)) continue;
    const m = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) < MOUNTAIN.r + 60;
    trees.push({ p: [x, height(x, z), z], s: 0.75 + R() * 0.75, kind: m || R() < 0.45 ? 1 : 0 });
  }
  for (let i = 0; i < 900 && rocks.length < 80; i++) {
    const off = R() < 0.7;
    const c = off ? OFFROAD : MOUNTAIN;
    const a = R() * 2 * PI,
      q = Math.sqrt(R()) * c.r;
    const x = c.x + Math.cos(a) * q,
      z = c.z + Math.sin(a) * q;
    const s = surfaceAt(x, z);
    if ((s !== 'grass' && s !== 'rock') || PLACES.some(p => Math.hypot(x - p.x, z - p.z) < 60)) continue;
    const r = road(x, z);
    if (r && r.d < 14) continue;
    rocks.push({ p: [x, height(x, z), z], r: 2.5 + R() * R() * 11, seed: i });
  }
  return { solids, loose, trees, rocks, seesaw: { p: [-240, 0, 300], s: [64, 1.2, 40] } };
}
function lamp(l: Solid[], x: number, z: number, side: number) {
  l.push(
    { shape: 'cyl', p: [x, 0, z], s: [1.6, 30, 1.6], mat: 'dark' },
    { shape: 'box', p: [x + side * 5, 30, z + (side ? 0 : -5)], s: side ? [12, 1.2, 1.6] : [1.6, 1.2, 12], mat: 'dark', ghost: true },
    { shape: 'box', p: [x + side * 10, 29, z + (side ? 0 : -10)], s: [3, 1, 3], mat: 'yellow', ghost: true },
  );
}
/** is there something standing within `r` of this point, between the heights `lo` and `hi`? */
const taken = (l: Solid[], x: number, y: number, z: number, r: number, up: number) =>
  l.some(s => {
    if (s.s[1] < 1.2 || y - r > s.p[1] + s.s[1] || y + up < s.p[1]) return false;
    const c = Math.cos(s.yaw ?? 0),
      n = Math.sin(s.yaw ?? 0);
    const dx = x - s.p[0],
      dz = z - s.p[2];
    return Math.abs(dx * c - dz * n) < s.s[0] / 2 + r && Math.abs(dx * n + dz * c) < s.s[2] / 2 + r;
  });
/**
 * Where a model starts at a place. `size` is the longer side of what it covers, `span` its diagonal, cm. A large one would stand in a wall, or have one between itself and the camera
 * behind it; it starts at the nearest spot where neither is so.
 */
export function startAt(
  plan: Layout,
  q: { x: number; z: number; yaw: number; water?: boolean },
  size: number,
  span = size * 1.2,
): { x: number; z: number } {
  if (q.water) return q;
  const [fx, fz] = [Math.sin(q.yaw), Math.cos(q.yaw)];
  const near = plan.solids.filter(s => Math.hypot(s.p[0] - q.x, s.p[2] - q.z) < 200 + span * 3 + s.s[0] + s.s[2]);
  const things: Solid[] = plan.loose.map(l => ({
    shape: 'box',
    p: l.p,
    s: [l.s[0], Math.max(l.s[1], 1.2), l.s[2]],
    yaw: l.yaw,
    mat: l.mat,
  }));
  const h0 = height(q.x, q.z);
  const free = (x: number, z: number) => {
    const h = height(x, z);
    if (Math.abs(h - h0) > 2 || taken(near, x, h + size * 0.62, z, size * 0.6, 0) || taken(things, x, h + size * 0.62, z, size * 0.5, 0))
      return false;
    // the camera looks from 1.84 lengths behind and 0.59 above, and not from under a roof
    const [cx, cz] = [x - fx * span * 1.84, z - fz * span * 1.84];
    if (near.some(s => s.p[1] > h + 10 && Math.abs(cx - s.p[0]) < s.s[0] / 2 && Math.abs(cz - s.p[2]) < s.s[2] / 2)) return false;
    for (let t = 0.3; t <= 1.9; t += 0.05)
      if (
        taken(
          near,
          x - fx * span * t,
          h + span * (0.1 + 0.32 * t),
          z - fz * span * t,
          1 + size * 0.45 * (1 - t / 1.9),
          1 + span * 0.15 * (1 - t / 1.9),
        )
      )
        return false;
    return true;
  };
  if (free(q.x, q.z)) return q;
  for (let r = 10; r <= 160; r += 10)
    for (let k = 0; k < 16; k++) {
      const a = q.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
      const x = q.x + Math.sin(a) * r,
        z = q.z + Math.cos(a) * r;
      if (free(x, z)) return { x, z };
    }
  return q;
}
