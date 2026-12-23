/**
 * The virtual world as plain functions of position: height, road network and surfaces. Rendering, physics
 * and the map all read the same functions. Units are centimetres, Y is up; the world is 24 m square.
 */
import { SURFACES, type Surface } from '../sim/simulation.ts';
export const HALF = 1200,
  WATER = -7;
type P = [number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---- noise --------------------------------------------------------------------
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number): number {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;
  const s = u * u * u * (u * (u * 6 - 15) + 10),
    t = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash(i, j),
    b = hash(i + 1, j),
    c = hash(i, j + 1),
    d = hash(i + 1, j + 1);
  return (a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t) * 2 - 1;
}

// ---- roads --------------------------------------------------------------------
export const TRACK_W = 37,
  ROAD_W = 28;
const LOOP: P[] = [
  [-180, -260],
  [-176, -620],
  [-330, -880],
  [-620, -900],
  [-770, -740],
  [-610, -600],
  [-490, -480],
  [-640, -370],
  [-890, -300],
  [-910, -130],
  [-700, -46],
  [-420, -96],
];
/** closed smooth curve through the points, sampled evenly */
function spline(p: P[], step: number): P[] {
  const out: P[] = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    const k = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step);
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const f = (q: 0 | 1) =>
        0.5 *
        (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  return out;
}
export const TRACK = spline(LOOP, 14);
export const START = { x: -180, z: -430, yaw: Math.PI };
const seg = (l: P[], w: number, track = false) => {
  const out: Seg[] = [];
  let s = 0;
  for (let i = 0; i + 1 < l.length; i++) {
    const [x, z] = l[i],
      [u, v] = l[i + 1];
    const L = Math.hypot(u - x, v - z);
    out.push({ x, z, dx: (u - x) / L, dz: (v - z) / L, L, w, s, track });
    s += L;
  }
  return out;
};
interface Seg {
  x: number;
  z: number;
  dx: number;
  dz: number;
  L: number;
  w: number;
  s: number;
  track: boolean;
}
const TOWN_X = [300, 520, 740],
  TOWN_Z = [-240, 0, 240];
const STREETS: P[][] = [
  [
    [0, 0],
    [740, 0],
  ],
  [
    [300, -240],
    [740, -240],
  ],
  [
    [300, 240],
    [740, 240],
  ],
  ...TOWN_X.map(
    x =>
      [
        [x, -240],
        [x, 240],
      ] as P[],
  ),
  [
    [0, 0],
    [-181, -300],
  ],
  [
    [0, 0],
    [0, 470],
    [90, 590],
  ],
  [
    [740, 240],
    [860, 520],
  ],
  [
    [740, -240],
    [722, -450],
  ],
  [
    [0, 300],
    [-240, 300],
  ],
  [
    [-180, 300],
    [-420, 560],
  ],
];
export const SEGS: Seg[] = [...seg([...TRACK, TRACK[0]], TRACK_W, true), ...STREETS.flatMap(l => seg(l, ROAD_W))];
const BIN = 100;
const bins = new Map<number, Seg[]>();
for (const s of SEGS) {
  const r = 96;
  for (let i = Math.floor((Math.min(s.x, s.x + s.dx * s.L) - r) / BIN); i <= Math.floor((Math.max(s.x, s.x + s.dx * s.L) + r) / BIN); i++)
    for (
      let j = Math.floor((Math.min(s.z, s.z + s.dz * s.L) - r) / BIN);
      j <= Math.floor((Math.max(s.z, s.z + s.dz * s.L) + r) / BIN);
      j++
    ) {
      const k = (i + 100) * 1000 + j + 100;
      (bins.get(k) ?? bins.set(k, []).get(k)!).push(s);
    }
}
export interface RoadHit {
  /** distance outside the edge; negative on the road */ d: number;
  /** signed distance to the centre line */ side: number;
  s: number;
  track: boolean;
  w: number;
  /** two streets cross here */ cross: boolean;
}
export function road(x: number, z: number): RoadHit | null {
  let best: RoadHit | null = null,
    second = Infinity;
  for (const g of bins.get((Math.floor(x / BIN) + 100) * 1000 + Math.floor(z / BIN) + 100) ?? []) {
    const u = x - g.x,
      v = z - g.z;
    const t = clamp(u * g.dx + v * g.dz, 0, g.L);
    const px = u - g.dx * t,
      pz = v - g.dz * t;
    const r = Math.hypot(px, pz);
    const d = r - g.w;
    if (!best || d < best.d) {
      if (best && !(g.track && best.track)) second = Math.min(second, best.d);
      best = { d, side: r * (g.dx * v - g.dz * u >= 0 ? 1 : -1), s: g.s + t, track: g.track, w: g.w, cross: false };
    } else if (!(g.track && best.track)) second = Math.min(second, d);
  }
  if (best) best.cross = second < 4 || (!best.track && best.s < 6 && Math.hypot(x, z) < 90);
  return best;
}

// ---- places -------------------------------------------------------------------
export const PLAZA = { x: 0, z: 0, r: 105 },
  MOUNTAIN = { x: 722, z: -800, r: 350, h: 150, turns: 3, w: 26 },
  LAKE = { x: 330, z: 800, rx: 310, rz: 220, deep: 48 },
  OFFROAD = { x: -690, z: 660, r: 390 },
  YARD = { x0: 780, x1: 1050, z0: 470, z1: 730 },
  QUARRY = { x: 930, z: 880, r: 95, deep: 9 },
  GROUND = { x0: -480, x1: -80, z0: 130, z1: 470 };
export interface Place {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number;
  /** starts afloat */ water?: boolean;
}
export const PLACES: Place[] = [
  { id: 'plaza', name: 'Workshop', x: 0, z: 30, yaw: 0 },
  { id: 'track', name: 'Race track', ...START },
  { id: 'town', name: 'Town', x: 420, z: -14, yaw: Math.PI / 2 },
  { id: 'ground', name: 'Test ground', x: -145, z: 354, yaw: -Math.PI / 2 },
  { id: 'offroad', name: 'Off-road', x: -430, z: 570, yaw: -2.2 },
  { id: 'mountain', name: 'Mountain road', x: 722, z: -405, yaw: Math.PI },
  { id: 'lake', name: 'Lake shore', x: 96, z: 640, yaw: 1.1 },
  { id: 'water', name: 'On the water', x: 330, z: 790, yaw: 1.1, water: true },
  { id: 'yard', name: 'Industrial yard', x: 850, z: 545, yaw: 0.2 },
  { id: 'quarry', name: 'Quarry', x: 930, z: 800, yaw: 0 },
];
const lakeD = (x: number, z: number) => {
  const a = (x - LAKE.x) / LAKE.rx,
    b = (z - LAKE.z) / LAKE.rz;
  return (Math.hypot(a, b) + noise(x / 130, z / 130) * 0.07 - 1) * 230;
};
const rectD = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }) =>
  Math.max(r.x0 - x, x - r.x1, r.z0 - z, z - r.z1);
const townD = (x: number, z: number) => rectD(x, z, { x0: 250, x1: 800, z0: -300, z1: 300 });
/** distance to the spiral road and its height, on the mountain */
function spiral(x: number, z: number): { d: number; h: number } | null {
  const M = MOUNTAIN;
  const u = x - M.x,
    v = z - M.z;
  const r = Math.hypot(u, v);
  if (r > M.r + 40) return null;
  const turn = (((Math.atan2(u, v) / (2 * Math.PI)) % 1) + 1) % 1;
  let best: { d: number; h: number } | null = null;
  const top = 46;
  for (let k = 0; k <= M.turns; k++) {
    const t = (turn + k) / M.turns;
    const at = Math.min(1, t);
    if (k === M.turns && turn > 0.02) break;
    const R = M.r - (M.r - top) * at;
    const d = Math.abs(r - R);
    if (!best || d < best.d) best = { d, h: M.h * at };
  }
  if (r < top) return { d: 0, h: M.h };
  return best;
}
/** level clearings: every starting place, and the foot of the mountain road */
const CLEAR: { x: number; z: number; r: number; h: number }[] = [];
export function height(x: number, z: number): number {
  let h = natural(x, z);
  for (const c of CLEAR) {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < c.r * 1.9) {
      const k = smooth(c.r * 1.9, c.r, d);
      h = h * (1 - k) + c.h * k;
    }
  }
  return h;
}
function natural(x: number, z: number): number {
  const rd = road(x, z);
  const away = rd ? smooth(6, 80, rd.d) : 1;
  const flatTown = smooth(0, 90, townD(x, z));
  const plaza = smooth(PLAZA.r, PLAZA.r + 90, Math.hypot(x, z));
  const yard = smooth(0, 70, rectD(x, z, YARD));
  const gd = smooth(0, 60, rectD(x, z, GROUND));
  const free = flatTown * plaza * yard * gd;
  let h = 0;
  h += (noise(x / 210, z / 210) * 6 + noise(x / 74 + 9, z / 74) * 1.8) * free * away;
  // the track rises and falls with the land around it
  const west = smooth(-210, -420, x) * smooth(-60, -300, z);
  h += (noise(x / 420 + 3.3, z / 420) * 15 + 5) * west;
  const o = Math.hypot(x - OFFROAD.x, z - OFFROAD.z);
  const off = smooth(OFFROAD.r, OFFROAD.r - 130, o);
  h += off * (noise(x / 95, z / 95 + 7) * 13 + noise(x / 38, z / 38) * 4.2 + Math.max(0, noise(x / 17, z / 17)) * 1.3);
  const M = MOUNTAIN;
  const mr = Math.hypot(x - M.x, z - M.z);
  if (mr < M.r + 60) {
    const cone = M.h * Math.pow(clamp(1 - mr / (M.r + 10)), 0.94);
    const sp = spiral(x, z);
    let m = cone + (noise(x / 60, z / 60) * 9 + noise(x / 23, z / 23) * 3.4) * smooth(M.r + 40, M.r - 60, mr);
    if (sp) {
      const k = smooth(M.w + 30, M.w, sp.d);
      m = m * (1 - k) + sp.h * k;
    }
    h = h * smooth(M.r - 20, M.r + 60, mr) + m * smooth(M.r + 60, M.r - 20, mr);
  }
  const l = lakeD(x, z);
  if (l < 90) {
    const shore = smooth(90, 0, l);
    h = h * (1 - shore) - 1.5 * shore;
    if (l < 0) h = -1.5 - LAKE.deep * smooth(0, -170, l);
  }
  const q = Math.hypot(x - QUARRY.x, z - QUARRY.z);
  if (q < QUARRY.r + 70) {
    h = h * smooth(QUARRY.r, QUARRY.r + 70, q);
    h -= QUARRY.deep * smooth(QUARRY.r, QUARRY.r - 60, q);
  }
  const e = Math.max(Math.abs(x), Math.abs(z));
  if (e > 1040) h += smooth(1040, HALF + 40, e) * (95 + noise(x / 150, z / 150) * 45);
  return h;
}
CLEAR.push(
  { x: 724, z: -445, r: 58, h: 0 },
  ...PLACES.filter(p => !p.water && ['offroad', 'lake', 'mountain'].includes(p.id)).map(p => ({
    x: p.x,
    z: p.z,
    r: 40,
    h: natural(p.x, p.z),
  })),
);
export type SurfaceId = 'asphalt' | 'concrete' | 'grass' | 'dirt' | 'sand' | 'ice' | 'rock' | 'snow';
export const WORLD_SURFACES: Record<SurfaceId, Surface> = {
  asphalt: SURFACES.asphalt,
  concrete: SURFACES.concrete,
  grass: SURFACES.grass,
  dirt: SURFACES.dirt,
  sand: SURFACES.sand,
  ice: SURFACES.ice,
  rock: { name: 'rock', friction: 0.8, drag: 0.02 },
  snow: { name: 'snow', friction: 0.28, drag: 0.05 },
};
export const ICE = { x0: -470, x1: -330, z0: 360, z1: 460 },
  SAND_STRIP = { x0: -300, x1: -200, z0: 380, z1: 460 };
/** how much of each loose surface covers a point, 0…1; roads and concrete are handled apart */
export function cover(x: number, z: number): { sand: number; dirt: number; snow: number; ice: number; concrete: number } {
  const n = noise(x / 26, z / 26) * 7 + noise(x / 9, z / 9) * 2.5;
  const l = lakeD(x, z);
  const q = Math.hypot(x - QUARRY.x, z - QUARRY.z);
  const o = Math.hypot(x - OFFROAD.x, z - OFFROAD.z);
  const sp = spiral(x, z);
  const h = Math.hypot(x - MOUNTAIN.x, z - MOUNTAIN.z) < 200 ? height(x, z) : 0;
  const sand = Math.max(smooth(48, 34, l + n), smooth(QUARRY.r + 14, QUARRY.r, q + n), smooth(2, -2, rectD(x, z, SAND_STRIP)));
  const ice = smooth(1, -1, rectD(x, z, ICE));
  const offTrack = Math.abs(Math.hypot(x - OFFROAD.x, (z - OFFROAD.z) * 1.15) - 235 + noise(x / 120, z / 120) * 60);
  const dirt = Math.max(
    smooth(26, 18, offTrack + n * 0.6) * smooth(OFFROAD.r, OFFROAD.r - 40, o),
    sp ? smooth(MOUNTAIN.w, MOUNTAIN.w - 5, sp.d + n * 0.4) : 0,
    smooth(8, 0, rectD(x, z, { x0: QUARRY.x - 40, x1: QUARRY.x + 40, z0: 700, z1: 850 }) + n),
  );
  const snow = smooth(118, 128, h + n * 0.8);
  const concrete = Math.max(
    smooth(1, -1, Math.hypot(x, z) - PLAZA.r),
    smooth(1, -1, rectD(x, z, YARD)),
    smooth(1, -1, rectD(x, z, GROUND)) * (1 - ice),
  );
  return { sand, dirt, snow, ice, concrete };
}
export function surfaceAt(x: number, z: number): SurfaceId {
  const c = cover(x, z);
  if (c.ice > 0.5) return 'ice';
  if (c.concrete > 0.5 && c.sand < 0.5) return 'concrete';
  const r = road(x, z);
  if (r && r.d < 0) return 'asphalt';
  if (c.snow > 0.5) return 'snow';
  if (c.sand > 0.5) return 'sand';
  if (c.dirt > 0.5) return 'dirt';
  const e = 4;
  const s = Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
  return s > 0.55 ? 'rock' : 'grass';
}
export const TOWN = { xs: TOWN_X, zs: TOWN_Z };
/** heights on a regular grid of n × n cells, row by row along Z */
export function heights(n: number): Float32Array {
  const a = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) a[j * (n + 1) + i] = height(-HALF + (2 * HALF * i) / n, -HALF + (2 * HALF * j) / n);
  return a;
}
/** height read from the grid the physics uses, on the same triangles */
export function sampleGrid(a: Float32Array, n: number, x: number, z: number): number {
  const s = n / (2 * HALF);
  const u = clamp((x + HALF) * s, 0, n - 1e-6),
    v = clamp((z + HALF) * s, 0, n - 1e-6);
  const i = Math.floor(u),
    j = Math.floor(v),
    f = u - i,
    g = v - j;
  const q = (p: number, r: number) => a[(j + r) * (n + 1) + i + p];
  const [a00, a10, a01, a11] = [q(0, 0), q(1, 0), q(0, 1), q(1, 1)];
  return f + g <= 1 ? a00 + (a10 - a00) * f + (a01 - a00) * g : a11 + (a01 - a11) * (1 - f) + (a10 - a11) * (1 - g);
}
/** level of the lake at a point, or null on dry land; other hollows hold no water */
export const waterAt = (x: number, z: number): number | null => (lakeD(x, z) < 40 ? WATER : null);
export interface TerrainData {
  n: number;
  heights: Float32Array;
  m: number;
  /** signed road distance, dash phase, kind, concrete */ a: Float32Array;
  /** sand, dirt, snow, ice */ b: Uint8Array;
  /** distance to the centre of the nearest road */ r: Float32Array;
}
/** everything the renderer and the physics need, computed once (about a second, so it runs in a worker) */
export function terrainData(n = 400, m = 800): TerrainData {
  const a = new Float32Array(m * m * 4),
    b = new Uint8Array(m * m * 4),
    rr = new Float32Array(m * m);
  for (let j = 0; j < m; j++)
    for (let i = 0; i < m; i++) {
      const x = -HALF + ((i + 0.5) * 2 * HALF) / m,
        z = -HALF + ((j + 0.5) * 2 * HALF) / m;
      const k = (j * m + i) * 4;
      const r = road(x, z),
        c = cover(x, z);
      a[k] = r ? Math.max(-90, Math.min(90, r.side)) : 90;
      rr[k / 4] = r ? r.d + r.w : 125;
      a[k + 1] = r ? (r.cross ? -1 : Math.cos((2 * Math.PI * r.s) / (r.track ? 14 : 30))) : -1;
      a[k + 2] = r?.track ? 1 : 0;
      a[k + 3] = c.concrete;
      b[k] = c.sand * 255;
      b[k + 1] = c.dirt * 255;
      b[k + 2] = c.snow * 255;
      b[k + 3] = c.ice * 255;
    }
  return { n, heights: heights(n), m, a, b, r: rr };
}
