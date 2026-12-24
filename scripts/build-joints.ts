/**
 * Joints that the parts database did not hold: balls and ball sockets of steering and suspension parts, and the pieces of parts
 * that bend or slide (universal joints, shock absorbers, linear actuators, pneumatic cylinders).
 *   node scripts/build-joints.ts <ldraw dir> <shadow dir> [out file] [earlier joints.json, whose entries stay as they are]
 * Balls and sockets come from the LDCad shadow library. The end sockets of steering links have no entry there; they are read
 * from the geometry of the LDraw file (see LINKS), and so is one pin that is described at one end only (see FIXED).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { LDrawFlattener, type Connector } from '../src/core/parts/ldraw-geometry.ts';

const [ldraw, shadow, out = 'public/parts/joints.json', earlier] = process.argv.slice(2);
const reader = (dirs: string[]) => {
  const memo = new Map<string, string | undefined>();
  return (n: string) => {
    if (!memo.has(n)) {
      const f = dirs.map(d => `${d}/${n}`).find(existsSync);
      memo.set(n, f && readFileSync(f, 'latin1').replace(/\r/g, ''));
    }
    return memo.get(n);
  };
};
const src = reader([`${ldraw}/parts`, `${ldraw}/p`]),
  sh = reader([`${shadow}/parts`, `${shadow}/p`]);
const F = new LDrawFlattener(src, sh);

/** does this file, or a file it is made of, declare a ball or a ball socket? */
const memo = new Map<string, boolean>();
const hasBall = (name: string, depth = 0): boolean => {
  const hit = memo.get(name);
  if (hit !== undefined) return hit;
  memo.set(name, false);
  const own = sh(name) ?? '';
  let r = /SNAP_(SPH|GEN[^\n]*bounding=sph)/.test(own);
  // an entry may only name the file that holds the joints
  if (!r && depth < 8) for (const m of own.matchAll(/SNAP_INCL[^\n]*\[ref=([^\]]+)\]/g)) r ||= hasBall(LDrawFlattener.norm(m[1]), depth + 1);
  if (!r && depth < 8)
    for (const m of (src(name) ?? '').matchAll(/^\s*1\s+(?:\S+\s+){13}(.+)$/gm))
      if (hasBall(LDrawFlattener.norm(m[1]), depth + 1)) {
        r = true;
        break;
      }
  memo.set(name, r);
  return r;
};
/** steering links: the ring at each end takes a ball of radius 8; positions are the centres of the rings in the LDraw files */
const LINKS: Record<string, [number, number, number][]> = {
  '2739a': [
    [0, 0, 0],
    [0, 0, 100],
  ],
  '32005': [
    [0, 0, 0],
    [0, 0, 100],
  ],
  '32293': [
    [0, 0, 0],
    [0, 0, 160],
  ],
};
/** constant velocity joints: a ball with cross pins inside a slotted cup; both centres are the origin of the LDraw file */
const CV: Record<string, 'M' | 'F'> = { '52730': 'F', '52731': 'M', '32494': 'M', '32496': 'F', '77590': 'M', '4192': 'F', '92906': 'F', '2907': 'M' };

/** hubs that hold the ball of such a joint in their middle: how far from the origin, measured in models of official sets */
const CV_HUB: Record<string, [number, number, number]> = { '92909': [0, 0, 30], '35189': [0, 0, 30], '2999': [0, -14, 0] };

/** parts whose record misses a connector: here the end that the LDraw file draws with a pin the shadow library does not describe */
const FIXED: Record<string, Connector[]> = {
  // the reinforced chain link has the size and the hooks of the older one (3711), of which the shadow library knows all connectors
  '14696': new LDrawFlattener(src, sh).part('3711.dat').con.filter((c: Connector) => c.k !== 's') as Connector[],
  // the end web of a crankshaft: the hole for its axle, and the stub that carries the connecting rod (read from the LDraw file)
  '2853': [
    { k: 'c', g: 'F', p: [0, 0, -10], a: [0, 0, -1], x: [1, 0, 0], len: 10, s: [['A', 6, 10]], caps: 'one' },
    { k: 'c', g: 'M', p: [-10, 0, 20], a: [0, 0, -1], x: [1, 0, 0], len: 30, s: [['A', 6, 30]], caps: 'one' },
  ],
  // the joiner on which the newer driving ring slides: smooth, but with the same four ribs as 18948
  '26287': [
    { k: 'c', g: 'F', p: [0, 0, -10], a: [0, 0, -1], x: [0, 1, 0], len: 20, slide: 1, s: [['A', 6, 20]], caps: 'none' },
    { k: 'c', g: 'F', p: [0, 0, 10], a: [0, 0, 1], x: [1, 0, 0], len: 20, slide: 1, s: [['A', 6, 20]], caps: 'none' },
    { k: 'c', g: 'M', p: [0, 0, 30], a: [0, 0, -1], x: [0.7071, -0.7071, 0], len: 60, grp: 'drivingRing2', slide: 1, s: [['A', 10, 60]], caps: 'none' },
  ],
  // wheel hub with a brake disc: it turns in the same bearings as the older one (92909), so its stub has the same steps
  '35189': [
    ...[
      [0, -20],
      [17.32, 10],
      [-17.32, 10],
    ].map(([x, y]): Connector => ({
      k: 'c',
      g: 'F',
      p: [x, y, -2],
      a: [0, 0, -1],
      x: [-x / 20, -y / 20, 0],
      len: 18,
      id: 'connhol3',
      slide: 1,
      s: [
        ['R', 6, 16],
        ['R', 8, 2],
      ],
      caps: 'none',
    })),
    {
      k: 'c',
      g: 'M',
      p: [0, 0, 0],
      a: [0, 0, 1],
      x: [1, 0, 0],
      len: 36,
      s: [
        ['R', 13.25, 8],
        ['R', 10, 18],
        ['R', 9, 6],
        ['L', 10, 4],
      ],
      caps: 'one',
    },
  ],
  // the axle at the back of a steering joint
  '4192': [{ k: 'c', g: 'M', p: [0, 0, -9], a: [0, 0, -1], x: [1, 0, 0], len: 40, s: [['A', 6, 40]], caps: 'one' }],
  '32556': [
    {
      k: 'c',
      g: 'M',
      p: [-30, 0, 0],
      a: [1, 0, 0],
      x: [0, 1, 0],
      len: 60,
      s: [
        ['L', 6.25, 2],
        ['R', 6, 16],
        ['R', 8, 2],
        ['R', 6, 38],
        ['L', 6.25, 2],
      ],
      caps: 'none',
    },
  ],
};

const cat = JSON.parse(gunzipSync(readFileSync('public/parts/catalog.bin')).toString());
const names = new Map<string, string>(cat.rows.map((r: [string, string]) => [r[0], r[1]]));
const con: Record<string, unknown[]> = {};
const split: Record<string, [string, number, number[]][]> = {};
const r2 = (v: number) => Math.round(v * 100) / 100 + 0;
for (const [id, name] of names) {
  const l: unknown[] = [];
  if (hasBall(id + '.dat'))
    for (const c of F.part(id + '.dat').con as Connector[])
      if (c.k === 's' && !c.grp?.startsWith('nudge')) l.push([c.g, ...c.p.map(r2), r2(c.r!), ...(c.grp ? [c.grp] : [])]);
  for (const p of LINKS[id] ?? []) l.push(['F', ...p, 8]);
  if (CV[id]) l.push([CV[id], 0, 0, 0, 9, 'cv']);
  if (CV_HUB[id]) l.push(['F', ...CV_HUB[id], 9, 'cv']);
  // some links are described twice, once by themselves and once by a part they are made of
  const seen = new Set<string>();
  const own = l.filter(c => !seen.has(JSON.stringify(c)) && seen.add(JSON.stringify(c)));
  if (own.length) con[id] = own;
  if (/Shock Absorber .*(Complete|Extended|Extended Position, not)|Universal Joint .*\(Complete\)|(Linear Actuator|Pneumatic Cylinder) .*\((Contracted|Retracted|Extended)\)/.test(name)) {
    const t = [...(src(id + '.dat') ?? '').matchAll(/^\s*1\s+(\S+)\s+((?:\S+\s+){12})(.+)$/gm)].map(
      m =>
        [
          m[3]
            .trim()
            .toLowerCase()
            .replace(/\.dat$/, ''),
          Number(m[1]),
          m[2].trim().split(/\s+/).map(Number),
        ] as [string, number, number[]],
    );
    const real = t.map(([p, c, m]) => [names.has(p) ? p : (cat.alias[p] ?? p), c, m] as [string, number, number[]]);
    if (real.length > 1 && real.every(p => names.has(p[0]))) split[id] = real;
    else console.log('not made of parts:', id, name, t.map(p => p[0]).join(' '));
  }
}
if (earlier) {
  const e = JSON.parse(readFileSync(earlier, 'utf8'));
  for (const [id, l] of Object.entries(e.con as Record<string, unknown[]>)) {
    // the cups and balls of drive shafts are measured here, so they are added to an earlier entry
    const more = (con[id] ?? []).filter(c => (c as unknown[])[5] === 'cv' && !l.some(x => (x as unknown[])[5] === 'cv'));
    con[id] = [...l, ...more];
  }
  Object.assign(split, e.split);
}
writeFileSync(
  out,
  JSON.stringify({ source: 'LDCad shadow library (CC BY-SA 4.0) and LDraw parts library (CC BY 4.0)', con, split, fixed: FIXED }),
);
console.log(Object.keys(con).length, 'parts with balls or sockets;', Object.keys(split).length, 'parts made of moving pieces');
