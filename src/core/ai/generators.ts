/** Turns a plan into a design: checked mechanics plus body volumes on a common stud grid. */
import { at, axisAngle, type V3 } from '../math.ts';
import { ck, rng, Volume } from './brickify.ts';
import type { Body, Design, FixedItem, KeepOut } from './compose.ts';
import { basis, boom, boomBase, carChassis, Kit, skidChassis, slewPlatform, stick, turn, WHEELS, X, Y, Z, type Item } from './kit.ts';
import type { BuildPlan } from './plan.ts';
import { SHOCKS, trailChassis } from './technic.ts';
import type { CarBody } from './vehicles.ts';

const TRANS = { black: 40, clear: 47, red: 36, orange: 57, blue: 43, lightBlue: 41 };
const lerp = (pts: [number, number][], t: number) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (t <= pts[i][0]) {
      const [a, x] = pts[i - 1],
        [b, y] = pts[i];
      return x + ((y - x) * (t - a)) / (b - a || 1);
    }
  return pts[pts.length - 1][1];
};
type Paint = number | ((x: number, y: number, z: number) => number);
/** half-open box of cells; paint may return -1 to leave a cell empty */
export function box(v: Volume, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: Paint, plain = false) {
  for (let x = Math.round(x0); x < Math.round(x1); x++)
    for (let y = Math.round(y0); y < Math.round(y1); y++)
      for (let z = Math.round(z0); z < Math.round(z1); z++) {
        const q = typeof c === 'number' ? c : c(x, y, z);
        if (q >= 0) {
          v.set(x, y, z, q);
          if (plain) v.get(x, y, z)!.plain = true;
        }
      }
}
const clear = (v: Volume, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
  for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) v.del(x, y, z);
};
const design = (kit = new Kit()): Design => ({ kit, bodies: [], keepOut: [], notes: [] });
const wheelRoom = (g: { wheels: { x: number; y: number; z: number; r: number; w: number; steer?: boolean }[] }): KeepOut[] =>
  g.wheels.flatMap(w => {
    const s = Math.sign(w.x);
    const inner = w.steer ? 100 : Math.abs(w.x) - w.w / 2 - 7;
    const outer = Math.abs(w.x) + w.w / 2 + 8;
    return [
      { p: [(s * (inner + outer)) / 2, w.y, w.z], axis: X, r: w.r + (w.steer ? 13 : 7), len: outer - inner - 16 },
      { min: [s > 0 ? inner : -outer, w.y, w.z - w.r - 2], max: [s > 0 ? outer : -inner, w.y + w.r + 40, w.z + w.r + 2] },
    ] as KeepOut[];
  });

/** room that a turning platform needs: its motor and ring inside, and the corners of its two layers of plates with a gap for studs */
const sweep = (top: number): KeepOut[] => [
  { p: [0, top + 40, 0], axis: Y, r: 122, len: 66 },
  { p: [0, top + 10, 0], axis: Y, r: 158, len: 4 },
];

// ---- windows and doors --------------------------------------------------------
type Side = 'n' | 's' | 'w' | 'e';
const FACE: Record<Side, { r: number[]; ux: number; uz: number }> = {
  n: { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], ux: 1, uz: 0 },
  s: { r: [-1, 0, 0, 0, 1, 0, 0, 0, -1], ux: 1, uz: 0 },
  w: { r: [0, 0, 1, 0, 1, 0, -1, 0, 0], ux: 0, uz: 1 },
  e: { r: [0, 0, -1, 0, 1, 0, 1, 0, 0], ux: 0, uz: 1 },
};
/** a 4-stud window or door whose lowest corner cell is x, y, z; the leaf faces the given side */
function opening(kind: 'window' | 'door', x: number, y: number, z: number, side: Side, frame: number, leaf: number): FixedItem {
  const h = kind === 'window' ? 9 : 18;
  const f = FACE[side];
  const cells: number[] = [],
    studs: number[] = [],
    socks: number[] = [];
  for (let i = 0; i < 4; i++) {
    const cx = x + f.ux * i,
      cz = z + f.uz * i;
    for (let k = 0; k < h; k++) cells.push(ck(cx, y + k, cz));
    studs.push(ck(cx, y + h - 1, cz));
    socks.push(ck(cx, y, cz));
  }
  const px = (x + (f.ux ? 2 : 0.5)) * 20,
    pz = (z + (f.uz ? 2 : 0.5)) * 20,
    py = -(y + h) * 8;
  const o = (dx: number, dy: number, dz: number): number[] => [
    px + f.r[0] * dx + f.r[2] * dz,
    py + dy,
    pz + f.r[6] * dx + f.r[8] * dz,
    ...f.r,
  ];
  const items: Item[] =
    kind === 'window'
      ? [
          { part: '60594', color: frame, m: o(0, 0, 0) },
          { part: '60603', color: leaf, m: o(0, 8, 5) },
        ]
      : [
          { part: '60596', color: frame, m: o(0, 0, 0) },
          { part: '60616a', color: leaf, m: o(-32, 0, 5) },
        ];
  return { cells, studs, socks, items };
}

// ---- cars and trucks ----------------------------------------------------------
interface CarShape {
  z0: number;
  z1: number;
  hood: [number, number][];
  fender: [number, number][];
  /** foot of the windscreen, start and end of the roof */ ws: number;
  roof1: number;
  roofH: number;
  belt: number;
  rear: 'fast' | 'notch' | 'box';
  nose: number;
  low: number;
  side: 45 | 90;
}
const CARS: Record<string, CarShape> = {
  super: {
    z0: -23,
    z1: 18,
    hood: [
      [-23, 5],
      [-15, 11],
      [-9, 12],
      [8, 15],
      [18, 13],
    ],
    fender: [
      [-23, 5],
      [-17, 11],
      [-13, 13],
      [-8, 12],
      [2, 13],
      [7, 15],
      [13, 15],
      [18, 13],
    ],
    ws: -8,
    roof1: 4,
    roofH: 22,
    belt: 13,
    rear: 'fast',
    nose: 4,
    low: -7,
    side: 45,
  },
  hyper: {
    z0: -23,
    z1: 18,
    hood: [
      [-23, 7],
      [-17, 11],
      [-9, 13],
      [8, 16],
      [18, 13],
    ],
    fender: [
      [-23, 7],
      [-17, 13],
      [-12, 14],
      [-8, 13],
      [2, 14],
      [7, 16],
      [14, 16],
      [18, 13],
    ],
    ws: -8,
    roof1: 4,
    roofH: 23,
    belt: 14,
    rear: 'fast',
    nose: 5,
    low: -7,
    side: 45,
  },
  race: {
    z0: -24,
    z1: 18,
    hood: [
      [-24, 2],
      [-16, 10],
      [-9, 11],
      [6, 13],
      [18, 11],
    ],
    fender: [
      [-24, 2],
      [-17, 11],
      [-12, 13],
      [-8, 9],
      [3, 9],
      [7, 14],
      [13, 14],
      [18, 11],
    ],
    ws: -7,
    roof1: 2,
    roofH: 20,
    belt: 11,
    rear: 'fast',
    nose: 2,
    low: -7,
    side: 45,
  },
  sedan: {
    z0: -21,
    z1: 19,
    hood: [
      [-21, 8],
      [-18, 11],
      [-8, 13],
      [13, 14],
      [19, 13],
    ],
    fender: [
      [-21, 8],
      [-18, 11],
      [-8, 13],
      [13, 14],
      [19, 13],
    ],
    ws: -8,
    roof1: 7,
    roofH: 26,
    belt: 14,
    rear: 'notch',
    nose: 1,
    low: -7,
    side: 45,
  },
  classic: {
    z0: -21,
    z1: 20,
    hood: [
      [-21, 11],
      [-18, 15],
      [-8, 15],
      [12, 15],
      [20, 11],
    ],
    fender: [
      [-21, 9],
      [-17, 11],
      [13, 12],
      [20, 9],
    ],
    ws: -7,
    roof1: 6,
    roofH: 27,
    belt: 15,
    rear: 'notch',
    nose: 2,
    low: -7,
    side: 45,
  },
  suv: {
    z0: -21,
    z1: 18,
    hood: [
      [-21, 12],
      [-19, 15],
      [18, 16],
    ],
    fender: [
      [-21, 12],
      [-19, 15],
      [18, 16],
    ],
    ws: -8,
    roof1: 16,
    roofH: 31,
    belt: 16,
    rear: 'box',
    nose: 1,
    low: -7,
    side: 90,
  },
  pickup: {
    z0: -21,
    z1: 19,
    hood: [
      [-21, 12],
      [-19, 15],
      [19, 16],
    ],
    fender: [
      [-21, 12],
      [-19, 15],
      [19, 16],
    ],
    ws: -8,
    roof1: 3,
    roofH: 31,
    belt: 16,
    rear: 'box',
    nose: 1,
    low: -7,
    side: 90,
  },
};
CARS.police = CARS.sedan;
/** the same body with lower sides and roof, for a chassis that stands much higher */
const lifted = (S: CarShape): CarShape => ({ ...S, low: -7, roofH: S.roofH - 3 });
/** a body stretched to the proportions of a real vehicle; heights stay above the wheels and the battery */
function fitted(S: CarShape, b: CarBody): CarShape {
  const top = S.belt + Math.ceil((S.roofH - S.belt) / 3) * 3;
  const k = b.roof / top;
  const rise = Math.max(6, Math.round((b.roof - S.belt * k) / 3) * 3);
  const z = (v: number) =>
    v <= S.ws ? b.z0 + ((v - S.z0) / (S.ws - S.z0)) * (S.ws - b.z0) : S.ws + ((v - S.ws) / (S.z1 - S.ws)) * (b.z1 - S.ws);
  const line = (l: [number, number][], min: number): [number, number][] =>
    l.map(([p, h]) => [z(p), p === S.z0 || p === S.z1 ? Math.max(2, h * k) : Math.max(min, h * k)]);
  return {
    ...S,
    z0: b.z0,
    z1: b.z1,
    hood: line(S.hood, 9),
    fender: line(S.fender, 10),
    belt: b.roof - rise,
    roofH: b.roof,
    rear: b.tail ?? S.rear,
  };
}
/** a 2 x 4 plate laid across, with its first cell at x, z */
function plank(x: number, y: number, z: number, color: number): FixedItem {
  const cells: number[] = [];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) cells.push(ck(x + i, y, z + j));
  return {
    cells,
    studs: cells,
    socks: cells,
    items: [{ part: '3020', color, m: [(x + 2) * 20, -(y + 1) * 8, (z + 1) * 20, 1, 0, 0, 0, 1, 0, 0, 0, 1] }],
  };
}
/** the chassis on wishbones, as the plan wants it; returns the height of its deck */
function trailBase(d: Design, p: BuildPlan) {
  const { main, accent } = p.colors;
  const g = trailChassis(d.kit, {
    color: accent === main ? 4 : accent,
    drive: p.features.includes('rwd') ? 'rear' : p.features.includes('fwd') ? 'front' : 'all',
    shock: p.features.includes('soft') ? SHOCKS.soft : undefined,
    solid: p.features.includes('solid'),
  });
  d.keepOut.push(...g.room);
  return g.deck;
}
function trailNotes(d: Design, p: BuildPlan) {
  d.notes.push(
    p.features.includes('solid')
      ? 'The rear axle is one stiff piece on a hinge in the middle: when one wheel goes up, the other goes down, and both stay on the ground. The front wheels hang on two arms each, with shock absorbers.'
      : 'Every wheel hangs on its own two arms with two shock absorbers, so one can go over a stone while the others stay on the ground.',
    p.features.includes('rwd') || p.features.includes('fwd')
      ? 'One motor turns the driven wheels through a 3:1 gear pair, a drive shaft and a differential.'
      : 'One motor turns all four wheels through a 3:1 gear pair, a drive shaft and a differential on each axle.',
    'A servo steers the front wheels through a crank, a cross link and two tie rods.',
  );
}
/** An open racing car: a narrow nose and cockpit, side pods between the free-standing wheels, wings at both ends. */
function formula(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const g = carChassis(d.kit, { frame: 0, rim: 0, spec: WHEELS.street, fast: !p.features.includes('torque') });
  d.keepOut.push(...wheelRoom(g), ...g.gears, TIE_ROD);
  const z0 = p.body?.z0 ?? -19,
    z1 = p.body?.z1 ?? 17;
  const v = new Volume();
  const plan: [number, number][] = [
    [z0, 2],
    [-13, 3],
    [-7, 4],
    [-6, 8],
    [-3, 9],
    [4, 9],
    [6, 7],
    [7, 6],
    [z1, 5],
  ];
  // the nose passes over the steering and comes down in front of it
  const low = (z: number) => (z < -15 ? -4 : z < -10 ? 7 : 0);
  const top = (z: number, ax: number) => {
    const deck = lerp(
      [
        [z0, 4],
        [z0 + 2, 10],
        [-13, 12],
        [-5, 12],
        [-4, 9],
        [5, 8],
        [z1, 5],
      ],
      z,
    );
    // the cover over the battery, with the air intake behind the driver's head
    const cover =
      z < -5
        ? 0
        : ax <= 1 && z < -1
          ? 17
          : ax <= 3
            ? lerp(
                [
                  [-5, 14],
                  [5, 14],
                  [z1 - 3, 7],
                ],
                z,
              )
            : 0;
    return Math.max(ax <= 4 ? deck : Math.min(deck, 7), cover);
  };
  for (let z = z0; z <= z1; z++)
    for (let x = -9; x <= 9; x++) {
      const ax = Math.abs(x);
      if (ax > lerp(plan, z)) continue;
      const h = 2 * Math.round(top(z, ax) / 2) + (ax <= 1 && z >= -5 && z < -1 ? 1 : 0);
      for (let y = low(z); y < h; y++) {
        let c = main;
        if (y < 2 && z > -11) c = 0;
        else if (ax >= 5) c = y >= h - 2 ? second : z === -6 || (z === -5 && ax >= 8) ? 0 : main;
        else if (z >= -5 && ax <= 1 && y >= 15 && z === -5) c = 0;
        else if (ax === 0 && z < -9) c = second;
        v.set(x, y, z, c);
        // the nose carries the front wing: plain bricks hold it better than slopes
        if (z < -9) v.get(x, y, z)!.plain = true;
      }
    }
  // the open cockpit with a steering wheel's place, a seat and a head rest
  clear(v, -1, 2, 4, 40, -9, -5);
  box(v, -1, 2, 3, 4, -9, -5, 72);
  box(v, -1, 2, 4, 9, -6, -5, 0);
  // front wing under the nose, rear wing on two posts, both with end plates
  box(v, -9, 10, -4, -3, z0, z0 + 3, 0, true);
  box(v, -9, 10, -3, -2, z0, z0 + 3, accent, true);
  for (const s of [-1, 1]) {
    box(v, s > 0 ? 8 : -9, s > 0 ? 10 : -7, -2, 1, z0, z0 + 3, main, true);
    box(v, s > 0 ? 2 : -3, s > 0 ? 4 : -1, 4, 13, z1 - 2, z1, 0, true);
    box(v, s > 0 ? 6 : -7, s > 0 ? 8 : -5, 9, 13, z1 - 2, z1 + 1, main, true);
  }
  box(v, -7, 8, 13, 15, z1 - 2, z1 + 1, accent, true);
  battery(d.kit, 'Drive chassis', 10, -16, 0);
  d.bodies.push({ vol: v, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'car', shell: { wall: 1, roof: 3, rib: 8 } });
  d.notes.push(
    'Rear wheels have one motor each, so they can turn at different speeds in corners without a differential.',
    'A servo steers the front wheels through a bevel gear and tie rod.',
  );
  return d;
}
function car(p: BuildPlan): Design {
  if (p.style === 'formula' && !p.features.includes('independent')) return formula(p);
  const d = design();
  const trail = p.features.includes('independent');
  const style = CARS[p.style] ?? (trail ? CARS.suv : CARS.sedan);
  const body = p.body ? fitted(style, p.body) : style;
  const S = trail ? lifted(body) : body;
  const spec = p.wheels === 'offroad' ? WHEELS.offroad : WHEELS.street;
  const { main, second, accent } = p.colors;
  let deck = -16;
  if (trail) {
    deck = trailBase(d, p);
  } else {
    const g = carChassis(d.kit, { frame: 0, rim: p.style === 'race' ? accent : 71, spec, fast: !p.features.includes('torque') });
    d.keepOut.push(...wheelRoom(g), ...g.gears, TIE_ROD);
  }
  const v = new Volume();
  const flat = p.style === 'suv' || p.style === 'pickup';
  const half = (z: number) => {
    const f = z - S.z0,
      r = S.z1 - z;
    return 10 - Math.max(0, S.nose - f * 0.9) - Math.max(0, S.nose * 0.6 - r * 0.8);
  };
  // heights change in two-plate steps every two studs, so that curved slopes fit the steps
  const line = (pts: [number, number][], z: number) =>
    2 * Math.round(lerp(pts, S.z0 + 2 * Math.floor((z - S.z0) / 2) + 1) / 2) - (S.belt % 2);
  const rise = Math.ceil((S.roofH - S.belt) / 3) * 3;
  const roofTop = S.belt + rise;
  const run = (rise / 3) * 2;
  const roof0 = S.ws + run - 2;
  const fall = S.rear === 'box' ? 0 : run;
  const roofAt = (z: number) =>
    z < S.ws
      ? 0
      : z < roof0
        ? S.belt + 3 * (Math.floor((z - S.ws) / 2) + 1)
        : z <= S.roof1
          ? roofTop
          : z <= S.roof1 + fall
            ? roofTop - 3 * (Math.floor((z - S.roof1 - 1) / 2) + (S.rear === 'fast' ? 0 : 1))
            : 0;
  const end = S.roof1 + fall;
  for (let z = S.z0; z <= S.z1; z++)
    for (let x = -10; x <= 10; x++) {
      const ax = Math.abs(x);
      const w = half(z);
      if (ax > w + 0.01) continue;
      const base = Math.max(S.low + 5, ax >= 7 ? line(S.fender, z) : line(S.hood, z));
      const roof = roofAt(z);
      let top = base;
      const gw = (y: number) => (S.side === 90 ? (y >= roofTop - 1 ? 8 : 9) : 9 - Math.floor((y - S.belt) / 3));
      for (let y = base; y < roof; y++) if (ax <= gw(y)) top = y + 1;
      const low = S.low + (z - S.z0 < 2 ? 1 : 0) + (S.z1 - z < 2 ? 1 : 0);
      for (let y = low; y < top; y++) {
        let c = main;
        const front = z === S.z0 || !(ax <= half(z - 1) + 0.01),
          back = z === S.z1;
        const cabin = y >= S.belt && y >= base && z >= S.ws && z <= end;
        if (y < low + 2) c = p.style === 'race' ? accent : flat ? 72 : 0;
        if (cabin) {
          const row = Math.floor((y - S.belt) / 3);
          const lastRow = y >= roofTop - 3;
          const pillar = z === roof0 + 4 || (flat && (z === roof0 + 11 || z >= S.roof1 - 1));
          c =
            (lastRow && z >= roof0 - 1 && z <= S.roof1 + 1) ||
            (pillar && ax >= gw(y) - 1) ||
            (S.rear === 'notch' && z > S.roof1 - 1 && z < S.roof1 + 2 && ax >= gw(y))
              ? p.style === 'hyper'
                ? second
                : main
              : TRANS.black;
          void row;
        } else if (p.style === 'hyper' && z > S.ws + 2 && ax >= 7 && y > 0) c = second;
        else if (p.style === 'classic' && y > 5 && y < 8) c = second;
        else if (p.style === 'police' && z > -7 && z < 10 && y > 1) c = second;
        if ((p.features.includes('stripe') || p.style === 'race') && (ax === 2 || ax === 3) && y >= top - 3 && c === main) c = second;
        if (front && !cabin) {
          if (ax >= 5 && y >= base - 5 && y < base - 2) c = TRANS.clear;
          else if (ax <= 4 && y >= low + 2 && y < base - 3) c = p.style === 'hyper' && ax <= 2 ? 71 : 0;
        }
        if (back) {
          if (y >= base - 5 && y < base - 2 && (ax >= 5 || p.style === 'super' || p.style === 'hyper')) c = TRANS.red;
          else if (y < low + 5 && ax < 8) c = 0;
        }
        v.set(x, y, z, c);
      }
    }
  if (p.style === 'pickup') clear(v, -7, 8, 8, 40, 6, 18);
  if (p.features.includes('spoiler') || p.style === 'race') {
    const z = S.z1 - 2,
      y = line(S.hood, z);
    for (const x of [-6, 6]) box(v, x, x + 1, y - 2, y + 6, z - 1, z + 1, 0, true);
    box(v, -9, 10, y + 6, y + 8, z - 1, z + 2, second === main ? 0 : second, true);
  }
  if (p.style === 'police' || p.features.includes('beacon')) {
    const z = Math.round((roof0 + S.roof1) / 2);
    box(v, -5, 6, roofTop, roofTop + 1, z, z + 2, 0);
    box(v, -5, -1, roofTop + 1, roofTop + 3, z, z + 2, TRANS.blue);
    box(v, 2, 6, roofTop + 1, roofTop + 3, z, z + 2, TRANS.red);
  }
  if (trail) {
    // flared arches over the wheels, which stand out beyond the body, and a step between them; each plate reaches into the wall
    const fixed: FixedItem[] = [];
    const trim = (z: number, y: number) => {
      for (const s of [-1, 1]) fixed.push(plank(s * 10 + (s > 0 ? -1 : -2), y, z, 72));
    };
    for (const z0 of [-13, 10])
      for (const [z, y] of [
        [-7, 4],
        [-5, 5],
        [-3, 6],
        [-1, 6],
        [1, 6],
        [3, 5],
        [5, 4],
      ])
        if (z0 + z > S.z0 && z0 + z + 1 < S.z1) for (const h of [0, 1]) trim(z0 + z, y + h);
    for (let z = -5; z < 2; z += 2) trim(z, S.low + 1);
    d.bodies.push({
      vol: v,
      fixed,
      off: [-10, deck, 0],
      group: 'Bodywork',
      on: 'Drive chassis',
      smooth: 'car',
      shell: { wall: 1, roof: 3, rib: 8 },
    });
    trailNotes(d, p);
    return d;
  }
  battery(d.kit, 'Drive chassis', 10, -16, 0);
  d.bodies.push({ vol: v, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'car', shell: { wall: 1, roof: 3, rib: 8 } });
  d.notes.push(
    'Rear wheels have one motor each, so they can turn at different speeds in corners without a differential.',
    'A servo steers the front wheels through a bevel gear and tie rod.',
  );
  return d;
}
/** space swept by the steering tie rod */
const TIE_ROD: KeepOut = { min: [-158, -72, -292], max: [158, -8, -212] };
/** rechargeable battery box standing on studs; y is the surface it stands on */
function battery(k: Kit, group: string, x: number, y: number, z: number, along: 'x' | 'z' = 'z') {
  k.group(group, () => {
    k.put('84599', 72, x, y - 96, z, along === 'z' ? turn(X, Z) : undefined);
  });
}
function truck(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const trail = p.features.includes('independent');
  let deck = -16;
  if (trail) deck = trailBase(d, p);
  else {
    const g = carChassis(d.kit, { frame: 0, rim: 71, spec: WHEELS.offroad, fast: false, speed: 0.6 });
    d.keepOut.push(...wheelRoom(g), ...g.gears, TIE_ROD);
  }
  const v = new Volume();
  const bus = p.style === 'bus',
    van = p.style === 'van';
  const H = bus ? 32 : van ? 30 : 27;
  // the solid axle sits further back
  const tail = p.features.includes('solid') ? 21 : 18;
  const cabEnd = bus || van ? tail : -7;
  box(v, -10, 11, -2, 8, -20, tail, (x, y) => (Math.abs(x) === 10 && y < 0 ? -1 : y < 1 ? 72 : main));
  box(v, -9, 10, 8, H, -20, cabEnd, (x, y, z) => {
    const ax = Math.abs(x);
    if (y >= H - 1 && (ax > 8 || z === -20)) return -1;
    const glassY = y >= 13 && y < H - 4;
    const side = ax === 9;
    if (glassY && z <= -19 && ax < 9) return TRANS.black;
    if (glassY && side && (bus ? (((z + 40) % 6) + 6) % 6 > 0 : z > -18 && z < -10)) return TRANS.black;
    return p.style === 'van' && y > 8 && y < 11 ? accent : main;
  });
  if (!bus && !van) {
    if (p.style === 'dump') {
      box(v, -10, 11, 8, 22, -5, tail, (x, y, z) => (Math.abs(x) < 9 && z > -4 && z < tail - 1 && y > 9 ? -1 : y >= 20 ? accent : second));
      box(v, -10, 11, 20, 22, -9, -5, accent);
    } else if (p.style === 'flatbed') box(v, -10, 11, 8, 11, -5, tail, (x, y) => (y === 10 ? 70 : second));
    else box(v, -10, 11, 8, 36, -5, tail, (x, y, z) => (y > 34 || y < 10 ? 71 : Math.abs(x) === 10 && y > 18 && y < 23 ? accent : second));
  }
  box(v, -9, 10, 1, 4, -21, -20, x => (Math.abs(x) > 5 ? TRANS.clear : 0));
  box(v, -9, 10, 1, 4, tail, tail + 1, x => (Math.abs(x) > 6 ? TRANS.red : 0));
  if (p.features.includes('beacon')) box(v, -4, 5, H, H + 2, -16, -14, TRANS.blue);
  const shell = { wall: 1, roof: 3, rib: 8 };
  if (trail) {
    d.bodies.push({ vol: v, off: [-10, deck, 0], group: 'Bodywork', on: 'Drive chassis', smooth: 'tile', shell });
    trailNotes(d, p);
    return d;
  }
  battery(d.kit, 'Drive chassis', 10, -16, -20);
  d.bodies.push({ vol: v, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'tile', shell });
  d.notes.push('Geared for pulling power: 24 to 24 teeth on the driven axle.');
  return d;
}

// ---- tracked machines ----------------------------------------------------------
function carrier(d: Design, p: BuildPlan, frame: number) {
  const g = skidChassis(d.kit, { heavy: true, frame, slow: true });
  d.keepOut.push(...wheelRoom(g));
  const s = slewPlatform(d.kit, g.deck, 0, frame);
  const v = new Volume(); // fenders and hull below the turning platform
  box(v, -10, 11, -3, 6, -12, 12, (x, y, z) =>
    y > 3 && (z < -10 || z > 9) ? -1 : Math.abs(x) >= 6 ? (y >= 4 ? p.colors.second : 72) : p.colors.main,
  );
  d.keepOut.push(...sweep(s.top));
  d.bodies.push({ vol: v, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'tile' });
  return { g, s };
}
function excavator(p: BuildPlan): Design {
  const d = design();
  const { main, second } = p.colors;
  const { s } = carrier(d, p, 0);
  const k = d.kit;
  const arm = p.kind === 'crane';
  let base = { yp: 0, zp: 0 };
  k.within(at(0, 0, s.z), () => {
    base = boomBase(k, s.top, -180, 0);
    k.within(at(0, base.yp, base.zp, axisAngle(X, arm ? -0.85 : -0.6)), () => {
      boom(k, { color: main, stick: !arm });
      if (arm) craneTip(k, main, 0.85);
      else k.within(at(0, 40, -280, axisAngle(X, 1.6)), () => stick(k, { color: main, bucket: 72 }));
    });
  });
  k.group('Slewing platform', () => {
    k.put('84599', 72, 10, s.top - 24 - 96, s.z + 160);
  });
  const v = new Volume();
  const cab = (x: number, y: number, z: number) => {
    const e = x === 4 || x === 8 || z === -9 || z === -2;
    if (y < 3) return second;
    if (y >= 21) return main;
    if (y > 7 && e) return (x === 4 || x === 8) && (z === -9 || z === -2) ? main : TRANS.black;
    return y > 7 ? -1 : main;
  };
  box(v, 4, 9, 0, 23, -9, -1, cab);
  box(v, -8, 9, 0, 2, -9, 12, second);
  box(v, -8, 9, 2, 18, 3, 12, (x, y, z) => (y > 15 && (Math.abs(x) > 7 || z > 10) ? -1 : y < 6 ? second : main));
  box(v, -8, -3, 2, 10, -7, 3, main);
  box(v, -7, 8, 2, 12, 12, 14, 72);
  d.keepOut.push(
    { min: [-68, s.top - 400, s.z - 420], max: [68, s.top - 26, s.z - 10] },
    { min: [-48, s.top - 130, s.z - 200], max: [48, s.top - 1, s.z + 62] },
  );
  d.bodies.push({ vol: v, off: [-10, s.top, s.z], group: 'Slewing platform', smooth: 'tile', shell: { wall: 1, roof: 3, rib: 6 } });
  d.notes.push(
    'The boom uses a 40:1 worm drive. It holds its position when the motor stops.',
    arm ? 'The hook hangs freely on its pin.' : 'Boom, stick, slewing and both sides of the drive have separate motors.',
  );
  return d;
}
/** second pair of beams and a hook hanging from a free axle */
function craneTip(k: Kit, color: number, tilt: number) {
  k.group('Boom', () => {
    for (const s of [-1, 1]) {
      k.beam(15, [s * 20, 0, -380], Z, X, color);
      for (const z of [-260, -280]) k.pin([s * 30, 0, z], X);
    }
    k.axle(5, [0, 0, -500], X);
    for (const s of [-1, 1]) k.bush([s * 40, 0, -500], X);
  });
  k.group('Hook', () =>
    k.within(at(0, 0, -500, axisAngle(X, tilt)), () => {
      k.beam(9, [0, 80, 0], Y, X, 0);
      k.put('11953', 4, 20, 160, 0);
      k.pin([10, 160, 0], X);
    }),
  );
}
function tank(p: BuildPlan): Design {
  const d = design();
  const { main, second } = p.colors;
  const g = skidChassis(d.kit, { heavy: true, frame: 0 });
  d.keepOut.push(...wheelRoom(g));
  const s = slewPlatform(d.kit, g.deck, 0, 0);
  const hull = new Volume();
  box(hull, -11, 12, -5, 10, -17, 16, (x, y, z) => {
    const ax = Math.abs(x);
    if (z < -12 && y > 9 + (z + 12) * 1.4) return -1;
    if (z > 13 && y > 9 - (z - 13) * 2) return -1;
    if (z < -13 && y < -4 - (z + 13) * 1.2) return -1;
    if (ax === 11 && y < 1) return -1;
    if (z < -15 && y > 2 && y < 5 && ax > 6 && ax < 10) return TRANS.clear;
    return ax >= 9 && y < 7 ? second : main;
  });
  d.keepOut.push(...sweep(s.top));
  d.bodies.push({ vol: hull, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'curve' });
  const v = new Volume();
  box(v, -8, 9, 0, 15, -9, 11, (x, y, z) => {
    const ax = Math.abs(x);
    const cut = Math.floor(Math.max(0, y - 3) / 3);
    if (ax > 8 - cut || z < -9 + Math.max(0, ax - 5) + cut || z > 10 - Math.floor(cut / 2)) return -1;
    return main;
  });
  box(v, 2, 7, 15, 17, 0, 5, second);
  box(v, -2, 4, 2, 11, -12, -7, second);
  // the barrel is two bricks high, so its joints overlap
  box(v, 0, 2, 3, 9, -30, -8, second, true);
  box(v, -1, 3, 3, 9, -32, -30, 0, true);
  const y0 = s.top;
  battery(d.kit, 'Slewing platform', 10, y0 - 24, s.z + 160, 'x');
  d.bodies.push({ vol: v, off: [-10, y0, s.z], group: 'Slewing platform', smooth: 'curve', shell: { wall: 1, roof: 3, rib: 6 } });
  d.notes.push(
    'Each side has its own motor. Opposite speeds turn the hull on the spot.',
    'The turret turns on a 60-tooth turntable driven by a 12-tooth pinion.',
  );
  return d;
}
function robot(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const mech = p.kind === 'mech';
  const g = skidChassis(d.kit, { heavy: true, frame: 0, slow: true });
  d.keepOut.push(...wheelRoom(g));
  const s = slewPlatform(d.kit, g.deck, 0, 0);
  const legs = new Volume();
  box(legs, -11, 12, -4, 11, -14, 13, (x, y, z) => {
    const ax = Math.abs(x);
    if (ax < 5 && (Math.abs(z) < 9 || y > 7 || y < 2)) return -1;
    if (y > 8 && (z < -11 || z > 10 || ax > 10)) return -1;
    if (z < -12 && y > 5) return -1;
    return y >= 7 ? second : y < -1 ? 72 : ax === 11 && y > 1 && y < 5 ? accent : main;
  });
  d.keepOut.push(...sweep(s.top));
  d.bodies.push({ vol: legs, off: [-10, -16, 0], group: 'Drive chassis', smooth: 'curve' });
  battery(d.kit, 'Slewing platform', 10, s.top - 24, s.z + 160, 'x');
  const v = new Volume();
  const W = mech ? 11 : 8;
  // hips, torso widening to the shoulders, head
  box(v, -6, 7, 0, 8, -8, 11, second);
  box(v, -W, W + 1, 8, mech ? 34 : 28, -8, 10, (x, y, z) => {
    const ax = Math.abs(x);
    const w = 5.5 + (y - 8) * 0.28;
    if (ax > Math.min(W, w)) return -1;
    if (z < -8 + Math.max(0, ax - 4) * 0.8) return -1;
    if (ax <= 1 && y > 18 && y < 24 && z < -6) return TRANS.lightBlue;
    if (z === -8 && ax < 5 && y > 11 && y < 16) return y % 2 ? 0 : 72;
    return y > (mech ? 28 : 23) ? second : main;
  });
  const T = mech ? 34 : 28;
  if (mech) {
    box(v, -4, 5, T, T + 11, -6, 4, (x, y, z) =>
      Math.abs(x) > 3 && y > T + 8 ? -1 : z < -3 && y > T + 2 && y < T + 9 ? TRANS.orange : main,
    );
  } else {
    box(v, -2, 3, T, T + 2, -3, 3, 72);
    box(v, -4, 5, T + 2, T + 14, -5, 5, (x, y, z) =>
      z === -5 && y > T + 6 && y < T + 10 && Math.abs(x) >= 2 && Math.abs(x) <= 3
        ? TRANS.lightBlue
        : z === -5 && y === T + 4 && Math.abs(x) < 3
          ? 0
          : main,
    );
    box(v, 0, 1, T + 14, T + 17, 0, 1, accent);
  }
  const sh = Math.min(W, 5.5 + (T - 12 - 8) * 0.28) | 0;
  for (const q of [-1, 1]) {
    const X0 = (i: number, n: number): [number, number] => (q > 0 ? [i, i + n] : [-i - n + 1, -i + 1]);
    const [a, b] = X0(sh, 6);
    box(v, a, b, T - 9, T + 1, -5, 6, (x, y, z) => ((y === T || y === T - 9) && (z === -5 || z === 5) ? -1 : second));
    const [c, e] = X0(sh + 2, 4);
    box(v, c, e, T - 22, T - 9, -3, 3, main);
    box(v, c, e, T - 24, T - 19, -11, 2, accent);
    box(v, c, e, T - 25, T - 18, -14, -11, 72);
  }
  d.bodies.push({ vol: v, off: [-10, s.top, s.z], group: 'Slewing platform', smooth: 'curve', shell: { wall: 1, roof: 3, rib: 6 } });
  d.notes.push('The upper body turns at the waist on a geared turntable.');
  return d;
}

// ---- buildings -----------------------------------------------------------------
/** ground plate; its studs carry the building. Returns half its size in studs */
function plot(d: Design, w: number, depth: number, color: number) {
  const nx = Math.ceil(w / 32),
    nz = Math.ceil(depth / 32);
  d.kit.group('Ground', () => {
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) d.kit.put('3811', color, (i - (nx - 1) / 2) * 640, 0, (j - (nz - 1) / 2) * 640);
  });
  return { hx: nx * 16, hz: nz * 16 };
}
const ground = (d: Design, vol: Volume, o: Partial<Body> = {}) =>
  d.bodies.push({ vol, off: [0, 0, 0], group: 'Ground', smooth: 'none', ...o });
function house(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const floors = p.floors ?? (p.style === 'garage' ? 1 : 2);
  const W = 2 * Math.round((p.length ?? 24 * p.size) / 2),
    D = 2 * Math.round(Math.min(W, 18 * p.size) / 2);
  const hx = W / 2,
    hz = D / 2;
  plot(d, W + 8, D + 8, 2);
  const v = new Volume();
  const fixed: FixedItem[] = [];
  const FH = 24;
  const modern = p.style === 'modern';
  box(v, -hx, hx, 0, 1, -hz, hz, 72);
  const base = 1;
  for (let f = 0; f < floors; f++) {
    const y0 = base + f * (FH + 2);
    const inset = modern && f % 2 ? 2 : 0;
    const x0 = -hx + (modern && f % 2 ? 4 : 0),
      x1 = hx,
      z0 = -hz + inset * 0,
      z1 = hz;
    box(v, x0, x1, y0, y0 + FH, z0, z1, (x, y, z) =>
      x === x0 || x === x1 - 1 || z === z0 || z === z1 - 1 ? (modern && f % 2 ? second : f === 0 && y - y0 < 3 ? 72 : main) : -1,
    );
    box(v, x0 - (modern ? 1 : 0), x1 + (modern ? 1 : 0), y0 + FH, y0 + FH + 2, z0 - (modern ? 1 : 0), z1, modern ? 15 : accent); // an inner wall carries the long floor span
    box(v, -1, 0, y0, y0 + FH, z0 + 1, z1 - 1, (x, y, z) => (z > 1 && z < 6 && y - y0 < 18 ? -1 : 15));
    if (D > 14) box(v, x0 + 1, x1 - 1, y0, y0 + FH, 0, 1, (x, y) => ((x + 40) % 9 < 4 && y - y0 < 18 ? -1 : 15));
    const door = f === 0 ? (p.style === 'garage' ? -99 : -2) : -99;
    if (f === 0 && p.style !== 'garage') {
      fixed.push(opening('door', -2 - 0 + (W > 14 ? 3 : 0), y0, z0, 'n', 15, second));
    }
    if (p.style === 'garage' && f === 0) box(v, -hx + 3, -hx + 13, y0, y0 + 15, z0, z0 + 1, (x, y) => (y % 3 === 0 ? 71 : 15));
    const wy = y0 + 6;
    const dx = W > 14 ? 3 : 0;
    void door;
    for (let x = x0 + 2; x + 4 <= x1 - 2; x += 6) {
      const clash = (f === 0 && p.style !== 'garage' && x < dx + 3 && x + 4 > dx - 3) || (p.style === 'garage' && f === 0 && x < -hx + 14);
      if (!clash) fixed.push(opening('window', x, wy, z0, 'n', 15, TRANS.lightBlue));
      if (!(x <= -1 && x + 4 > -1)) fixed.push(opening('window', x, wy, z1 - 1, 's', 15, TRANS.lightBlue));
    }
    for (let z = z0 + 2; z + 4 <= z1 - 2; z += 6) {
      if (z <= 0 && z + 4 > 0) continue;
      fixed.push(opening('window', x0, wy, z, 'w', 15, TRANS.lightBlue), opening('window', x1 - 1, wy, z, 'e', 15, TRANS.lightBlue));
    }
  }
  const top = base + floors * (FH + 2);
  if (modern) {
    box(v, -hx - 1, hx + 1, top, top + 3, -hz - 1, hz, (x, y, z) => (x === -hx - 1 || x === hx || z === -hz - 1 || z === hz - 1 ? 72 : -1));
  } else {
    const n = hz + 1;
    for (let i = 0; i < n; i++)
      for (const z of [-hz - 1 + i, hz - i]) {
        const y = top + i * 3;
        box(v, -hx - 1, hx + 1, y, y + 3, Math.min(z, z + (z < 0 ? 0 : -0)), z + 1, second);
        const z2 = z < 0 ? z + 1 : z - 1;
        if (Math.abs(z2) <= hz + 1) box(v, -hx - 1, hx + 1, y, y + 3, z2, z2 + 1, second);
      }
    for (const x of [-hx, hx - 1])
      box(v, x, x + 1, top, top + n * 3 - 3, -hz + 1, hz - 1, (_x, y, z) => {
        const i = Math.floor((y - top) / 3);
        return z > -hz + i && z < hz - 1 - i ? main : -1;
      });
    for (const x of [-hx + 7, 0, hx - 8])
      box(v, x, x + 1, top, top + n * 3 - 6, -hz, hz, (_x, y, z) => {
        const i = Math.floor((y - top) / 3);
        return z > -hz + i && z < hz - 1 - i ? 71 : -1;
      });
    if (p.features.includes('chimney') || floors > 1)
      box(v, hx - 7, hx - 4, top, top + n * 3 + 6, 2, 5, (x, y, z) => (y > top + n * 3 + 3 && x === hx - 6 && z === 3 ? -1 : 320));
  }
  if (p.features.includes('garden') || p.kind === 'house')
    for (const [x, z] of [
      [-hx - 3, -hz - 2],
      [hx + 1, -hz - 2],
    ]) {
      box(v, x, x + 2, 0, 9, z, z + 2, 70);
      box(v, x - 1, x + 3, 9, 15, z - 1, z + 3, 288);
      box(v, x, x + 2, 15, 18, z, z + 2, 288);
    }
  ground(d, v, { fixed, roof: !modern, smooth: modern ? 'tile' : 'none' });
  return d;
}
function castle(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const R = Math.round(16 * p.size),
    H = Math.round(30 * p.size);
  plot(d, 2 * R + 14, 2 * R + 14, 2);
  const v = new Volume();
  const wall = (x0: number, x1: number, z0: number, z1: number, h: number) =>
    box(v, x0, x1, 0, h, z0, z1, (x, y, z) =>
      y >= h - 3 && (x + z + 400) % 4 < 2 ? -1 : (x * 7 + y * 3 + z * 5) % 17 === 0 ? second : main,
    );
  wall(-R, R, -R, -R + 2, H);
  wall(-R, R, R - 2, R, H);
  wall(-R, -R + 2, -R, R, H);
  wall(R - 2, R, -R, R, H);
  clear(v, -3, 3, 0, 18, -R, -R + 2);
  const tower = (cx: number, cz: number, r: number, h: number, roof: boolean) => {
    for (let x = -r; x < r; x++)
      for (let z = -r; z < r; z++) {
        const q = Math.hypot(x + 0.5, z + 0.5);
        if (q > r + 0.1) continue;
        box(v, cx + x, cx + x + 1, 0, h, cz + z, cz + z + 1, (_a, y) =>
          q > r - 2.1 || y % 24 < 2 || y >= h - 5 ? (y > h - 6 && y < h - 3 ? second : main) : -1,
        );
        if (roof)
          for (let i = 0; i < r * 5; i++) {
            const rr = r + 0.6 - i / 5;
            if (q <= rr && q > rr - 2.6) v.set(cx + x, h + i, cz + z, accent);
          }
        else if (q > r - 1.2 && Math.round(Math.atan2(z + 0.5, x + 0.5) * 3) & 1)
          box(v, cx + x, cx + x + 1, h, h + 3, cz + z, cz + z + 1, main);
      }
  };
  for (const [x, z] of [
    [-R, -R],
    [R, -R],
    [-R, R],
    [R, R],
  ])
    tower(x, z, 4, H + 14, true);
  for (const x of [-6, 6]) tower(x, -R + 1, 3, H + 8, false);
  box(v, -7, 7, 0, H + 18, 2, R - 4, (x, y, z) => {
    const e = x === -7 || x === 6 || z === 2 || z === R - 5;
    const deck = y % 24 < 2;
    if (!e && !deck) return -1;
    if (y > H + 14 && (x + z + 400) % 4 < 2) return -1;
    if (z === 2 && Math.abs(x + 0.5) < 2 && y < 15) return -1;
    if (e && y % 24 > 9 && y % 24 < 18 && (Math.abs(x) === 3 || z === 6)) return 0;
    return main;
  });
  ground(d, v);
  return d;
}
function skyscraper(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const floors = p.floors ?? Math.round(16 * p.size);
  plot(d, 28, 28, 71);
  const v = new Volume();
  const total = floors * 9;
  box(v, -11, 11, 0, 3, -11, 11, accent);
  for (let f = 0; f < floors; f++) {
    const t = f / floors;
    const r = t < 0.45 ? 9 : t < 0.8 ? 7 : 5;
    const y = 3 + f * 9;
    box(v, -r, r, y, y + 9, -r, r, (x, yy, z) => {
      const e = x === -r || x === r - 1 || z === -r || z === r - 1;
      const h = yy - y;
      if (h >= 7) return main;
      if (!e) return Math.abs(x + 0.5) < 2 && Math.abs(z + 0.5) < 2 ? 71 : -1;
      const c = (x === -r || x === r - 1) && (z === -r || z === r - 1);
      const col = c || (x + z + 200) % 4 === 0;
      return col ? main : second === 1 ? TRANS.blue : second;
    });
  }
  const y = 3 + total;
  box(v, -3, 3, y, y + 6, -3, 3, main);
  box(v, -1, 1, y + 6, y + 21, -1, 1, 71);
  box(v, -1, 1, y + 21, y + 23, -1, 1, TRANS.red);
  ground(d, v);
  return d;
}
function bridge(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const L = Math.round((p.length ?? 64 * p.size) / 8) * 4;
  plot(d, 2 * L, 20, 1);
  const v = new Volume();
  const span = 16;
  const deck = 27;
  const R = span / 2 - 1.5;
  for (let x = -L; x < L; x++) {
    const c = Math.round((x + 0.5) / span) * span;
    const u = Math.abs(x + 0.5 - (Math.floor((x + 0.5) / span) * span + span / 2));
    void c;
    const arch = u < R ? Math.sqrt(R * R - u * u) * 2.5 + 5 : 0;
    box(v, x, x + 1, 0, deck, -5, 5, (_x, y, z) =>
      y < arch ? -1 : y > deck - 4 ? second : Math.abs(z + 0.5) > 4 || u > R - 1 || y > arch + 5 || y > deck - 7 ? main : main,
    );
  }
  box(v, -L, L, deck, deck + 2, -6, 6, (x, y, z) =>
    y === deck + 1 && Math.abs(z + 0.5) < 0.9 && (x + 400) % 6 < 3 ? 15 : Math.abs(z + 0.5) > 4 ? 71 : 72,
  );
  for (const z of [-6, 5]) box(v, -L, L, deck + 2, deck + 8, z, z + 1, (x, y) => (y >= deck + 6 || (x + 400) % 4 === 0 ? accent : -1));
  ground(d, v, { smooth: 'tile' });
  d.notes.push('Arches lead the load into the piers. Try the bridge load test in the laboratory.');
  return d;
}
function windmill(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  plot(d, 26, 26, 2);
  const v = new Volume();
  const H = 66;
  const k = d.kit;
  const yA = -(H + 9) * 8 + 10 - 24;
  k.group('Ground', () => {
    k.motor('M', [0, yA, -80], Z, 0, { name: 'Sails', mode: 'speed', speed: 0.12, pos: 'spin' });
  });
  // the head carries the motor on its underside sockets
  for (let y = 0; y < H; y++) {
    const r = 8.5 - y * 0.055;
    for (let x = -9; x < 9; x++)
      for (let z = -9; z < 9; z++) {
        const q = Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5), (Math.abs(x + 0.5) + Math.abs(z + 0.5)) * 0.76);
        if (q <= r && (q > r - 2.3 || y % 24 > 21 || y > H - 5)) v.set(x, y, z, y < 6 ? 72 : y > H - 4 ? second : main);
      }
  }
  clear(v, -2, 2, 3, 20, -9, -6);
  box(v, -5, 5, H, H + 21, -4, 6, (x, y, z) => {
    const ax = Math.abs(x + 0.5);
    if (y > H + 12 && ax > 5.2 - (y - H - 12) * 0.55) return -1;
    return y > H + 11 ? second : accent;
  });
  d.keepOut.push({ min: [-32, yA - 32, -200], max: [32, yA + 29, -81] });
  k.group('Sails', () => {
    k.axle(4, [0, yA, -96], Z, 0);
    k.put('32124', 0, 0, yA, -106, basis(X, [0, 0, 1], [0, -1, 0]));
    k.put('32124', 0, 0, yA, -114, basis(Y, [0, 0, 1], X));
    k.bush([0, yA, -128], Z);
    for (const s of [-1, 1]) {
      blade(k, [s * 90, yA, -110], s, 'x', 15);
      blade(k, [0, yA + s * 90, -118], s, 'y', 15);
    }
  });
  ground(d, v);
  k.group('Ground', () => k.put('84599', 72, 0, -96, 40));
  d.notes.push('The sails are turned by a motor. Set the wind to zero and they still turn, because the motor does the work.');
  return d;
}
/** one sail: a plate on the hub's studs with a wider board on its outer end */
function blade(k: Kit, p: V3, s: number, along: 'x' | 'y', c: number) {
  const r = along === 'x' ? basis(X, [0, 0, 1], [0, -1, 0]) : basis(Y, [0, 0, 1], X);
  k.put('3460', 70, p[0], p[1], p[2] - 4, r);
  const o = along === 'x' ? [s * 40, s * 10] : [-s * 10, s * 40];
  k.put('3034', c, p[0] + o[0], p[1] + o[1], p[2] - 12, r);
}

// ---- aircraft, ships, figures ----------------------------------------------------
function plane(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const v = new Volume();
  const L = Math.round(22 * p.size);
  const k = d.kit;
  const cy = 14;
  for (let z = -L; z < L; z++) {
    const t = (z + L) / (2 * L);
    const r = t < 0.12 ? 3.9 + t * 3 : t < 0.5 ? 4.2 : 4.2 - (t - 0.5) * 5.2;
    const lift = t > 0.5 ? (t - 0.5) * 9 : 0;
    for (let x = -5; x < 5; x++)
      for (let y = 0; y < 32; y++) {
        const yy = ((y + 0.5 - cy - lift) * 8) / 20;
        const e = Math.hypot(x + 0.5, yy);
        if (e < r) {
          const cock = t > 0.24 && t < 0.44 && yy > 1.6;
          v.set(x, y, z, cock ? TRANS.black : Math.abs(yy) < 0.5 ? second : main);
        }
      }
  }
  const S = Math.round(26 * p.size);
  box(v, -S, S, 9, 12, -9, 2, (x, y, z) => {
    const ax = Math.abs(x + 0.5);
    const u = ax / S;
    if (z < -9 + u * 4 || z > 1 - u * 1.5) return -1;
    return ax > S - 5 ? accent : ax > S - 8 ? second : main;
  });
  box(v, -11, 11, 19, 21, L - 7, L - 1, (x, _y, z) => (z < L - 7 + Math.abs(x + 0.5) * 0.3 ? -1 : main));
  box(v, -1, 1, 18, 38, L - 8, L, (x, y, z) => (z < L - 8 + (y - 18) * 0.25 ? -1 : y > 32 ? accent : second));
  for (const x of [-8, 6]) box(v, x, x + 2, -7, 9, -5, -3, 72);
  box(v, -9, -5, -9, -6, -7, -1, 0);
  box(v, 5, 9, -9, -6, -7, -1, 0);
  box(v, -1, 1, -9, 12, L - 8, L - 6, 72);
  box(v, -2, 2, -9, -7, L - 9, L - 5, 0);
  const y0 = -(cy * 8) - 0;
  k.group('Fuselage', () => {
    k.motor('M', [0, y0 - 6, -L * 20], Z, 0, { name: 'Propeller', mode: 'speed', speed: 1, pos: 'spin' });
    k.put('84599', 72, 0, -7 * 8 - 96, 20, turn(X, Z));
  });
  k.group('Propeller', () => {
    k.axle(3, [0, y0 - 6, -L * 20 - 10], Z);
    k.put('32124', 0, 0, y0 - 6, -L * 20 - 18, basis(X, [0, 0, 1], [0, -1, 0]));
    for (const s of [-1, 1]) k.put('3460', 0, s * 90, y0 - 6, -L * 20 - 26, basis(X, [0, 0, 1], [0, -1, 0]));
  });
  d.keepOut.push({ min: [-400, y0 - 220, -L * 20 - 90], max: [400, y0 + 220, -L * 20 - 2] });
  d.bodies.push({ vol: v, off: [0, 0, 0], group: 'Fuselage', smooth: 'curve', shell: { wall: 2, roof: 3, rib: 8 } });
  d.notes.push('The propeller spins on a real motor, but its thrust is far too small to lift the weight of the bricks.');
  return d;
}
function ship(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const v = new Volume();
  const L = Math.round((p.length ?? 52 * p.size) / 2),
    B = Math.round(8 * p.size),
    H = 15;
  const half = (z: number, y: number) => {
    const t = (z + L) / (2 * L);
    const f = t < 0.32 ? Math.sin(((t / 0.32) * Math.PI) / 2) ** 0.8 : t > 0.9 ? 1 - (t - 0.9) * 2.2 : 1;
    return B * f * (0.62 + 0.38 * Math.min(1, y / 8));
  };
  for (let z = -L; z < L; z++)
    for (let y = 0; y < H; y++) {
      const w = half(z + 0.5, y + 0.5);
      for (let x = -B; x < B; x++)
        if (Math.abs(x + 0.5) < w) {
          const deep =
            p.style !== 'sail' && Math.abs(x + 0.5) < w - 2.2 && y > 2 && y < H - 3 && z > -L + 6 && z < L - 3 && (z + 400) % 10 > 1;
          if (!deep)
            v.set(
              x,
              y,
              z,
              y < 5 ? 320 : y > 12 ? (p.style === 'sail' ? 19 : second) : p.style === 'war' ? 72 : p.style === 'sail' ? 70 : main,
            );
        }
    }
  for (let z = -L; z < L; z++) {
    const w = half(z + 0.5, H);
    for (let x = -B; x < B; x++) {
      const a = Math.abs(x + 0.5);
      if (a < w && a > w - 1.4) box(v, x, x + 1, H, H + 3, z, z + 1, second);
    }
  }
  if (p.style === 'sail') {
    for (const [z, h] of [
      [-L * 0.45, 58],
      [L * 0.1, 66],
      [L * 0.6, 50],
    ] as const) {
      const q = Math.round(z);
      for (const [at_, w] of [
        [0.2, B + 2],
        [0.58, B],
      ] as const) {
        const y = H + 3 * Math.round((h * at_) / 3);
        box(v, -w, w, y, y + 1, q - 1, q + 2, 70);
        box(v, -w, w, y + 1, y + 19, q - 1, q, (x, yy) => (Math.abs(x + 0.5) > w - (yy - y) * 0.1 ? -1 : 15));
        box(v, -w + 2, w - 2, y + 19, y + 20, q - 1, q + 2, 70);
      }
      box(v, -1, 1, H, H + h, q, q + 2, 70);
    }
    box(v, -B + 2, B - 2, H, H + 9, L - 9, L - 2, 70);
  } else {
    const z0 = p.style === 'war' ? -2 : L - 16;
    box(v, -B + 3, B - 3, H, H + 9, z0, z0 + 11, 15);
    box(v, -B + 3, B - 3, H + 9, H + 18, z0 + 1, z0 + 9, (x, y, z) =>
      y > H + 11 && y < H + 16 && (z === z0 + 1 || Math.abs(x + 0.5) > B - 4) ? TRANS.black : 15,
    );
    box(v, -2, 2, H + 18, H + 30, z0 + 4, z0 + 8, (_x, y) => (y > H + 24 && y < H + 28 ? 0 : accent));
    if (p.style === 'war')
      for (const z of [-L + 10, L - 12]) {
        box(v, -3, 3, H, H + 6, z, z + 6, 71);
        box(v, -1, 1, H + 3, H + 5, z < 0 ? z - 7 : z + 5, z < 0 ? z + 1 : z + 13, 72, true);
      }
    else {
      const R = rng(p.seed);
      for (let z = -L + 9; z + 6 <= z0 - 1; z += 6)
        for (const x of [-B + 2, 1])
          box(v, x, x + B - 3, H, H + 6 + 6 * Math.floor(R() * 2), z, z + 5, [4, 1, 14, 2, 25, 71][Math.floor(R() * 6)]);
    }
  }
  d.kit.group('Hull', () => {});
  d.bodies.push({ vol: v, off: [0, 0, 0], group: 'Hull', smooth: 'tile' });
  d.notes.push('The hull keeps its shape on dry land. In water the simulator works out buoyancy from the parts.');
  return d;
}
function armour(p: BuildPlan): Design {
  const d = design();
  const { main, second, accent } = p.colors;
  const v = new Volume();
  const s = p.size;
  const q = (n: number) => Math.round(n * s);
  const ell = (cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, c: Paint) =>
    box(v, q(cx - rx) - 1, q(cx + rx) + 1, q(cy - ry) - 1, q(cy + ry) + 1, q(cz - rz) - 1, q(cz + rz) + 1, (x, y, z) => {
      const a = (x + 0.5 - q(cx)) / (rx * s),
        b = (y + 0.5 - q(cy)) / (ry * s),
        e = (z + 0.5 - q(cz)) / (rz * s);
      return a * a + b * b + e * e < 1 ? (typeof c === 'number' ? c : c(x, y, z)) : -1;
    });
  plot(d, 28, 28, 0);
  box(v, -13, 13, 0, 3, -11, 11, 72);
  for (const m of [-1, 1]) {
    const at_ = m * 5;
    box(v, q(at_ - 3), q(at_ + 3), 3, 9, q(-6), q(4), main);
    ell(at_, 24, 0, 3.4, 20, 3.6, (x, y) => (y > q(36) || y < q(10) ? second : main));
    ell(at_, 54, 0, 4.2, 22, 4.4, (x, y) => (y < q(44) ? main : second));
    ell(at_, 40, -1.4, 3, 5, 3.4, second);
    ell(m * 13.4, 104, 0, 4.6, 11, 4.8, main);
    ell(m * 14.2, 86, 0, 3, 17, 3.2, second);
    ell(m * 14.8, 64, -1.4, 3.2, 17, 3.4, main);
    ell(m * 14.8, 49, -2, 2.6, 7, 3, second);
    box(v, q(m * 14.8 - 1), q(m * 14.8 + 1), q(44), q(47), q(-5.4), q(-4), accent);
  }
  ell(0, 68, 0, 8.4, 12, 5, main);
  ell(0, 80, 0, 7.4, 16, 5, (x, y, z) => (Math.abs(x + 0.5) < 3 * s && z < 0 ? second : main));
  ell(0, 98, 0, 11.6, 17, 6.6, (x, y, z) => {
    const r = Math.hypot(x + 0.5, (y + 0.5 - q(100)) * 0.4);
    return z < q(-3.5) && r < 2.2 * s ? accent : z < 0 && y > q(106) && Math.abs(x + 0.5) > 4 * s ? second : main;
  });
  box(v, q(-2.4), q(2.4), q(110), q(118), q(-2), q(2.4), 72);
  ell(0, 126, -0.4, 5, 13, 5.4, (x, y, z) => {
    const ax = Math.abs(x + 0.5);
    if (z < q(-2)) {
      if (y > q(124) && y < q(128) && ax > 1 * s && ax < 3.6 * s) return accent;
      if (y > q(116) && y < q(135)) return second;
    }
    return main;
  });
  ground(d, v, { smooth: 'curve', shell: { wall: 2, roof: 4, rib: 6 } });
  d.notes.push('This is a display figure. It has no motors, so it does not move by itself.');
  return d;
}
function sculpture(p: BuildPlan): Design {
  const d = design();
  const v = new Volume();
  const shapes =
    p.shapes ??
    (() => {
      const R = rng(p.seed * 77 + 5);
      const l: NonNullable<BuildPlan['shapes']> = [{ op: 'cylinder', at: [0, 0, 0], size: [18, 2, 18], color: 72 }];
      let y = 1,
        x = 0,
        z = 0;
      for (let i = 0; i < 7; i++) {
        const s = 12 - i * 1.2;
        l.push({
          op: i % 3 === 0 ? 'ellipsoid' : i % 3 === 1 ? 'box' : 'cylinder',
          at: [x, y, z],
          size: [s, s * 0.7, s],
          color: [p.colors.main, p.colors.second, p.colors.accent][i % 3],
        });
        y += s * 0.5;
        x += (R() - 0.5) * 4;
        z += (R() - 0.5) * 4;
      }
      return l;
    })();
  const PL = 2.5;
  let minY = Infinity;
  for (const s of shapes) {
    const [cx, by, cz] = s.at.map((q, i) => q * (i === 1 ? PL : 1) * p.size),
      [sx, sy, sz] = s.size.map((q, i) => q * (i === 1 ? PL : 1) * p.size);
    minY = Math.min(minY, s.cut ? Infinity : by);
    for (let x = Math.floor(cx - sx / 2); x <= cx + sx / 2; x++)
      for (let y = Math.floor(by); y <= by + sy; y++)
        for (let z = Math.floor(cz - sz / 2); z <= cz + sz / 2; z++) {
          const a = (x + 0.5 - cx) / (sx / 2),
            b = (y + 0.5 - by - sy / 2) / (sy / 2),
            c = (z + 0.5 - cz) / (sz / 2);
          if (Math.abs(a) > 1 || Math.abs(b) > 1 || Math.abs(c) > 1) continue;
          const r = s.axis === 'x' ? Math.hypot(b, c) : s.axis === 'z' ? Math.hypot(a, b) : Math.hypot(a, c),
            t = s.axis === 'x' ? a : s.axis === 'z' ? c : b;
          const ok =
            s.op === 'box'
              ? true
              : s.op === 'ellipsoid'
                ? a * a + b * b + c * c <= 1
                : s.op === 'cylinder'
                  ? r <= 1
                  : s.op === 'cone'
                    ? r <= (1 - t) / 2
                    : (b + 1) / 2 <= (c + 1) / 2;
          if (ok) {
            if (s.cut) v.del(x, y, z);
            else v.set(x, y, z, s.color);
          }
        }
  }
  d.kit.group('Sculpture', () => {});
  d.bodies.push({ vol: v, off: [0, 0, 0], group: 'Sculpture', smooth: 'curve', shell: { wall: 2, roof: 4, rib: 6 } });
  return d;
}

// ---- gearbox ---------------------------------------------------------------------
function gearbox(p: BuildPlan): Design {
  const d = design();
  const k = d.kit;
  const { main, second, accent } = p.colors;
  const y = -72 + 10;
  k.group('Frame', () => {
    k.put('3811', 71, 0, 0, 0);
    for (const z of [-50, 50])
      for (const i of [1, 2, 3, 4]) {
        if (i === 3) k.tbrick(16, [0, -24 * i, z], 'x', main);
        else k.put('2465', main, 0, -24 * i, z);
      }
    for (const x of [-140, 140]) k.plate(6, [x, -104, 0], 'z', second);
    k.motor('L', [-120, y, 60], Z, 0, { name: 'Input', mode: 'speed', speed: 1, pos: 'spin' });
    for (const x of [-140, -100]) k.pin([x, y, 60], Z);
    k.put('84599', 72, 100, -96, 160);
  });
  // three stages, each in its own plane so that only the intended pairs mesh
  k.axle(5, [-120, y, 20], Z);
  k.gear(8, [-120, y, 20], Z, second);
  k.axle(6, [-80, y, 0], Z);
  k.gear(24, [-80, y, 20], Z, accent);
  k.gear(8, [-80, y, 0], Z, second);
  k.axle(6, [-40, y, 0], Z);
  k.gear(24, [-40, y, 0], Z, accent);
  k.gear(8, [-40, y, -20], Z, second);
  k.axle(8, [20, y, -20], Z);
  k.gear(40, [20, y, -20], Z, accent);
  k.bush([20, y, -70], Z);
  k.gear(24, [20, y, -90], Z, 4);
  d.notes.push(
    'Ratio 45:1 in three stages: 8 to 24, 8 to 24 and 8 to 40 teeth. The output turns 45 times slower, with up to 45 times the torque before friction.',
  );
  return d;
}

export function generate(p: BuildPlan): Design {
  switch (p.kind) {
    case 'car':
      return car(p);
    case 'truck':
      return truck(p);
    case 'tank':
      return tank(p);
    case 'excavator':
    case 'crane':
      return excavator(p);
    case 'robot':
    case 'mech':
      return robot(p);
    case 'house':
      return house(p);
    case 'castle':
      return castle(p);
    case 'skyscraper':
      return skyscraper(p);
    case 'bridge':
      return bridge(p);
    case 'plane':
      return plane(p);
    case 'ship':
      return ship(p);
    case 'gearbox':
      return gearbox(p);
    case 'windmill':
      return windmill(p);
    case 'armour':
      return armour(p);
    default:
      return sculpture(p);
  }
}
