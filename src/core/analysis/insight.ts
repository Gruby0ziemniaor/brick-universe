/**
 * What else can be told about a model besides its faults: how the weight is shared between the wheels, how far moving arms
 * can go, whether both sides are alike, which parts lie on top of each other twice, what is missing, how hard it is to build.
 */
import type { Connection, Placed } from '../connect/connect.ts';
import { pairKey } from './collide.ts';
import { aabb, xf, type Mat, type V3 } from '../math.ts';
import { assemble, shockParts, type Mechanism } from '../sim/assemble.ts';
import { buildTrains, evenRates } from '../sim/drivetrain.ts';
import { Stops } from '../sim/stops.ts';
import { breakdown, type System } from './assemblies.ts';
import type { Finding } from './findings.ts';
import { stability } from './report.ts';

export interface Reach {
  /** the assembly it belongs to */ name: string;
  /** hinge that moves */ parts: number[];
  motor: number;
  /** degrees to each side, null when nothing is in the way */ back: number | null;
  forth: number | null;
  /** what stops it */ touch: number[];
}
export interface Insight {
  /** different parts, and different part and colour pairs */ kinds: number;
  lots: number;
  /** a rough guess, see BUILD_RATE */ build: { minutes: number; level: 'easy' | 'medium' | 'hard'; technic: number };
  /** share of the weight on the front and on the left wheels */ balance: { front: number; left: number } | null;
  symmetry: { share: number; odd: number[] } | null;
  duplicates: number[];
  missing: { what: 'tyre' | 'rim' | 'shock' | 'servo'; ids: number[] }[];
  reach: Reach[];
  systems: { key: string; system: System; name: string; parts: number; mass: number }[];
}
export type Corner = { front: boolean; side: 'left' | 'right' | 'middle' };
/** which corner of the machine a point of the model belongs to, seen from the driver's seat */
export function cornerOf(at: V3, bounds: number[], front: 1 | -1): Corner {
  const x = at[0] - (bounds[0] + bounds[3]) / 2,
    z = at[2] - (bounds[2] + bounds[5]) / 2;
  // with the front at -z and up at -y, the left hand points to +x
  return { front: z * front > 0, side: Math.abs(x) < 10 ? 'middle' : x * front < 0 ? 'left' : 'right' };
}

/**
 * Parts put together in an hour. Not a LEGO figure: a round number for unhurried building with instructions, with Technic
 * parts counted at half the pace because they have to be lined up.
 */
export const BUILD_RATE = 300;

/** wheels on the ground, as pairs of tyre and its place */
const tyresOf = (ps: Placed[]) => ps.filter(p => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete');

export function balance(ps: Placed[], front: 1 | -1): Insight['balance'] {
  const st = stability(ps);
  const l = tyresOf(ps).map(p => {
    const b = aabb(p.m, p.def.bd);
    return { x: (b[0] + b[3]) / 2, y: b[4], z: (b[2] + b[5]) / 2 };
  });
  if (!st || l.length < 3) return null;
  const floor = Math.max(...l.map(w => w.y));
  const on = l.filter(w => floor - w.y < 12);
  const zs = on.map(w => w.z),
    xs = on.map(w => w.x);
  const z0 = Math.min(...zs),
    z1 = Math.max(...zs),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  if (z1 - z0 < 60 || x1 - x0 < 40) return null;
  const near = Math.max(0, Math.min(1, (z1 - st.com[2]) / (z1 - z0))); // share on the axle at the smallest z
  const far = Math.max(0, Math.min(1, (st.com[0] - x0) / (x1 - x0))); // share on the wheels at the largest x, the left ones when the front is at -z
  return { front: front < 0 ? near : 1 - near, left: front < 0 ? far : 1 - far };
}

/** parts of the same kind, colour and place: only one of them can be built */
export function duplicates(ps: Placed[], color: (id: number) => number): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  for (const p of ps) {
    const k = p.def.id + '|' + color(p.id) + '|' + p.m.map(v => Math.round(v * 20)).join(',');
    if (seen.has(k)) out.push(p.id);
    else seen.add(k);
  }
  return out;
}

/** Compares the space the model fills with its mirror image across the middle; how the bricks are laid does not matter. */
export function symmetry(ps: Placed[]): Insight['symmetry'] {
  if (ps.length < 8) return null;
  const S = 10,
    H = 8;
  const box = ps.map(p => aabb(p.m, p.def.bd));
  const x0 = Math.min(...box.map(b => b[0])),
    x1 = Math.max(...box.map(b => b[3]));
  // cells whose middle lies inside the outline of a part
  const range = (a: number, b: number, s: number) => [Math.ceil(a / s - 0.5 + 0.05), Math.floor(b / s - 0.5 - 0.05)];
  const cells = box.map(b => {
    const out: [number, number, number][] = [];
    const [ax, bx] = range(b[0], b[3], S),
      [ay, by] = range(b[1], b[4], H),
      [az, bz] = range(b[2], b[5], S);
    for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) out.push([x, y, z]);
    return out;
  });
  const key = (x: number, y: number, z: number) => (x + 4096) * 67108864 + (y + 4096) * 8192 + (z + 4096);
  const full = new Set(cells.flat().map(c => key(...c)));
  if (!full.size) return null;
  let best: Insight['symmetry'] = null;
  // the middle may lie beside the middle of the outline, when a mirror or a pipe sticks out on one side
  const mid = Math.round((x0 + x1) / S);
  for (const d of [0, 1, -1, 2, -2]) {
    const has = (c: [number, number, number]) => full.has(key(mid + d - 1 - c[0], c[1], c[2]));
    const odd: number[] = [];
    let hit = 0,
      all = 0;
    cells.forEach((l, i) => {
      const n = l.reduce((k, c) => k + (has(c) ? 1 : 0), 0);
      hit += n;
      all += l.length;
      if (l.length && n < l.length / 2) odd.push(ps[i].id);
    });
    const share = hit / all;
    if (!best || share > best.share + 1e-9) best = { share, odd };
  }
  return best;
}

function missing(ps: Placed[], m: Mechanism, steers: boolean): Insight['missing'] {
  const out: Insight['missing'] = [];
  const at = (p: Placed) => xf(p.m, p.def.com);
  const near = (a: Placed, l: Placed[], d: number) => l.some(b => Math.hypot(...at(a).map((v, i) => v - at(b)[i])) < d);
  const wide = (p: Placed) => Math.max(p.def.bb[3] - p.def.bb[0], p.def.bb[4] - p.def.bb[1], p.def.bb[5] - p.def.bb[2]);
  const tyres = ps.filter(p => p.def.role.wheel === 'tyre'),
    rims = ps.filter(p => p.def.role.wheel === 'rim' && wide(p) >= 40);
  const bare = rims.filter(r => !near(r, tyres, 30));
  if (bare.length && tyres.length) out.push({ what: 'tyre', ids: bare.map(p => p.id) });
  const empty = tyres.filter(t => !near(t, [...rims, ...ps.filter(p => p.def.role.wheel === 'rim' && wide(p) < 40)], 30));
  if (empty.length) out.push({ what: 'rim', ids: empty.map(p => p.id) });
  const held = new Set(m.springs.flatMap(shockParts));
  const loose = ps.filter(p => p.def.role.spring && !held.has(p.id));
  if (loose.length) out.push({ what: 'shock', ids: loose.map(p => p.id) });
  const driven = ps.some(p => p.def.role.motor && !p.def.role.motor.servo);
  if (steers && driven && !ps.some(p => p.def.role.motor)) out.push({ what: 'servo', ids: [] });
  return out;
}

/** How far the arms, booms and platforms that a motor moves can turn from where they are now. */
export function reaches(m: Mechanism, conns: Connection[], nameOf: (parts: number[]) => string, limit = 6): Reach[] {
  const trains = buildTrains(m).filter(t => t.motors.length && !t.locked);
  if (!trains.length) return [];
  const stops = new Stops(
    m.islands.map(i => ({ parts: i.parts })),
    [
      ...m.hinges.map(h => ({ a: h.a, b: h.b, p: h.p, axis: h.axis })),
      ...m.balls.map(b => ({ a: b.a, b: b.b })),
      ...m.springs.map(s => ({ a: s.a, b: s.b })),
    ],
    new Set(conns.map(c => pairKey(c.a, c.b))),
  );
  const out: Reach[] = [];
  for (const t of trains)
    for (const mh of t.motors)
      for (const [h, r] of evenRates(t, mh)) {
        const side = stops.side[h];
        if (!side || Math.abs(r) < 1e-6 || out.length >= limit || h === mh) continue;
        const parts = [...side].flatMap(i => m.islands[i].parts.map(p => p.id)).filter(i => i >= 0);
        if (parts.length < 4) continue;
        const go = (dir: 1 | -1) => {
          const step = Math.max(0.03, Math.min(0.2, 14 / Math.max(1, stops.reach[h])));
          let free = 0;
          for (let a = step; a <= Math.PI + 1e-6; a += step) {
            const hit = stops.hits(h, dir * a, pose);
            if (hit) return { deg: (free * 180) / Math.PI, touch: hit.map(p => p.id) };
            free = a;
          }
          return { deg: null, touch: [] };
        };
        const b = go(-1),
          f = go(1);
        // a small shaft that turns freely says nothing about the machine
        if (b.deg === null && f.deg === null && parts.length < 20) continue;
        out.push({
          name: nameOf(parts),
          parts,
          motor: m.hinges[mh].motor!.brick,
          back: b.deg,
          forth: f.deg,
          touch: [...new Set([...b.touch, ...f.touch])],
        });
      }
  return out;
}
const pose = (): Mat => [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];

/** Statements about the model for the check panel and the manager, in the same form as the faults. */
export function remarks(x: Insight): Finding[] {
  const f: Finding[] = [];
  if (x.duplicates.length)
    f.push({
      level: 'bad',
      title: `${count(x.duplicates.length, 'part')} placed twice`,
      text: 'The same part lies in the same place more than once.',
      ids: x.duplicates,
    });
  for (const m of x.missing)
    f.push(
      m.what === 'tyre'
        ? {
            level: 'warn',
            title: 'Wheels without tyres',
            text: 'Other wheels of this model have them. A bare rim hardly grips.',
            ids: m.ids,
          }
        : m.what === 'rim'
          ? { level: 'warn', title: 'Tyres without rims', text: 'Nothing holds them in the middle.', ids: m.ids }
          : m.what === 'shock'
            ? {
                level: 'warn',
                title: 'Shock absorbers with a loose end',
                text: 'A shock absorber works only when both ends are joined to parts that move against each other.',
                ids: m.ids,
              }
            : {
                level: 'info',
                title: 'Steering without a motor',
                text: 'The wheels can be turned, but only by hand. A servo motor would do it.',
              },
    );
  if (x.balance) {
    const { front, left } = x.balance;
    const even = Math.abs(front - 0.5) < 0.15 && Math.abs(left - 0.5) < 0.07;
    f.push({
      level: front < 0.2 || front > 0.8 || Math.abs(left - 0.5) > 0.15 ? 'warn' : 'info',
      title: even ? 'The weight is well shared' : 'The weight is not shared evenly',
      text: `Front wheels ${pct(front)}, rear wheels ${pct(1 - front)}. Left side ${pct(left)}, right side ${pct(1 - left)}.`,
    });
  }
  for (const r of x.reach)
    f.push({
      level: 'info',
      title: `Reach: ${r.name}`,
      text:
        r.back === null && r.forth === null
          ? 'It can turn all the way round.'
          : `It can turn ${r.back === null ? 180 : Math.round(r.back)}° one way and ${r.forth === null ? 180 : Math.round(r.forth)}° the other before it touches the model.`,
      ids: r.parts,
    });
  if (x.symmetry && x.symmetry.share > 0.7)
    f.push({
      level: 'info',
      title: x.symmetry.share > 0.995 ? 'Both sides are alike' : `Both sides are ${pct(x.symmetry.share)} alike`,
      text: x.symmetry.odd.length
        ? `${count(x.symmetry.odd.length, 'part')} without a counterpart on the other side.`
        : 'Every part has a counterpart.',
      ids: x.symmetry.odd,
    });
  return f;
}
const pct = (v: number) => Math.round(v * 100) + '%';
const count = (k: number, w: string) => `${k.toLocaleString('en')} ${k === 1 ? w : w + 's'}`;

export function insight(
  ps: Placed[],
  conns: Connection[],
  color: (id: number) => number,
  groups: Map<number, string> = new Map(),
): Insight {
  const m = assemble(ps, conns);
  const bd = breakdown(ps, conns, groups, m);
  const technic = ps.filter(p => /^[~=_|]*(Technic|Electric)/.test(p.def.name)).length;
  const minutes = ((ps.length + technic) / BUILD_RATE) * 60;
  const share = ps.length ? technic / ps.length : 0;
  const hard = ps.length / 1500 + m.meshes.length / 12 + (m.hinges.length + m.balls.length) / 40 + share;
  return {
    kinds: new Set(ps.map(p => p.def.id)).size,
    lots: new Set(ps.map(p => p.def.id + '|' + color(p.id))).size,
    build: { minutes, technic, level: hard < 0.45 ? 'easy' : hard < 1.4 ? 'medium' : 'hard' },
    balance: balance(ps, bd.front),
    symmetry: symmetry(ps),
    duplicates: duplicates(ps, color),
    missing: missing(
      ps,
      m,
      bd.assemblies.some(a => a.system === 'steering'),
    ),
    reach: reaches(m, conns, l => {
      const has = new Set(l);
      const hit = (a: { parts: number[] }) => a.parts.reduce((k, i) => k + (has.has(i) ? 1 : 0), 0);
      const best = bd.assemblies.reduce((p, a) => (hit(a) > hit(p) ? a : p), bd.assemblies[0]);
      return best?.name ?? '';
    }),
    systems: bd.assemblies
      .filter(a => a.system !== 'level')
      .map(({ key, system, name, parts, mass }) => ({ key, system, name, parts: parts.length, mass })),
  };
}
