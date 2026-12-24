/**
 * Proposals that make a model better, each with the numbers before and after. Every proposal is tried on a copy of the
 * model and checked in full: it is only offered when nothing overlaps, nothing comes loose and the promised number improves.
 */
import type { PartsLibrary } from '../parts/library.ts';
import { findConnections, type Connection, type Placed } from '../connect/connect.ts';
import { aabb, type Mat } from '../math.ts';
import { assemble } from '../sim/assemble.ts';
import { buildTrains } from '../sim/drivetrain.ts';
import { mechanics } from '../manager/mechanics.ts';
import { clashThreshold, overlapVolume } from './collide.ts';
import { duplicates } from './insight.ts';
import { analyse, type Report } from './report.ts';
import { selfWeight } from './structure.ts';

export interface Item {
  id: number;
  part: string;
  color: number;
  m: Mat;
  g?: number;
}
export interface Metrics {
  parts: number;
  /** g */ mass: number;
  /** share of its strength the most loaded joint uses at rest */ use: number | null;
  /** degrees */ tip: number | null;
  /** cm/s without load, N, degrees */ speed: number | null;
  pull: number | null;
  slope: number | null;
  /** share of the travel of the shock absorbers used at rest */ press: number | null;
}
export type Kind = 'double' | 'loose' | 'brace' | 'shocks' | 'faster' | 'stronger' | 'merge';
export interface Improvement {
  kind: Kind;
  title: string;
  text: string;
  remove: number[];
  add: Omit<Item, 'id'>[];
  /** parts of the original to point at */ ids: number[];
  before: Metrics;
  after: Metrics;
}
export interface Advice {
  title: string;
  text: string;
  ids?: number[];
}
export interface Improvements {
  list: Improvement[];
  advice: Advice[];
  now: Metrics;
}
/** measures how far the shock absorbers are pressed in while the model stands on the ground, 0…1 each */
export type Settle = (ps: Placed[], cs: Connection[]) => number[];

const pct = (v: number) => Math.round(v * 100) + '%';
const n = (k: number, one: string, many = one + 's') => `${k.toLocaleString('en')} ${k === 1 ? one : many}`;

// ---- bricks that can be one ---------------------------------------------------------------------
const PLAIN = /^(Brick|Plate|Tile)\s+(\d+) x\s+(\d+)( with Groove)?$/;
const NOT = new Set(['2653', '4216', '4217', '30072', '733', '728', '4201', '4204', '48288', '78329']);
/** plain parts by kind and size, and a size to choose from */
function plainParts(lib: PartsLibrary) {
  const size = new Map<string, { kind: string; w: number; l: number }>();
  const id = new Map<string, string>();
  for (const r of lib.rows) {
    const m = PLAIN.exec(r.name);
    if (!m || NOT.has(r.id)) continue;
    size.set(r.id, { kind: m[1], w: +m[2], l: +m[3] });
    id.set(`${m[1]} ${m[2]} ${m[3]}`, r.id);
  }
  return { size, id: (kind: string, a: number, b: number) => id.get(`${kind} ${Math.min(a, b)} ${Math.max(a, b)}`) };
}
interface Rect {
  x: number;
  z: number;
  dx: number;
  dz: number;
  y: number;
  ids: number[];
}
/** Joins plain bricks, plates and tiles that lie side by side in one colour into longer ones. */
export function merge(lib: PartsLibrary, items: Item[], ps: Placed[], cs: Connection[]) {
  const plain = plainParts(lib);
  const m = assemble(ps, cs);
  const rows = new Map<string, Rect[]>();
  const by = new Map(items.map(b => [b.id, b]));
  for (const p of ps) {
    const s = plain.size.get(p.def.id);
    const b = by.get(p.id)!;
    // upright, and turned by a multiple of 90 degrees
    if (!s || Math.abs(p.m[7] - 1) > 1e-4 || Math.min(Math.abs(p.m[3]), Math.abs(p.m[5])) > 1e-4) continue;
    const flip = Math.abs(p.m[3]) < 0.5;
    const dx = flip ? s.w : s.l,
      dz = flip ? s.l : s.w;
    const k = [s.kind, b.color, b.g ?? '', m.islandOf.get(p.id), Math.round(p.m[1] * 10)].join('|');
    (rows.get(k) ?? rows.set(k, []).get(k)!).push({ x: p.m[0] - dx * 10, z: p.m[2] - dz * 10, dx, dz, y: p.m[1], ids: [p.id] });
  }
  const near = (a: number, b: number) => Math.abs(a - b) < 0.1;
  const out: { part: string; color: number; m: Mat; g?: number; ids: number[] }[] = [];
  for (const [k, l] of rows) {
    const kind = k.slice(0, k.indexOf('|'));
    const cell = (x: number, z: number) => Math.round(x * 5) + ',' + Math.round(z * 5);
    const at = new Map(l.map(r => [cell(r.x, r.z), r]));
    for (let again = true; again;) {
      again = false;
      for (const a of [...at.values()].sort((p, q) => p.dx * p.dz - q.dx * q.dz)) {
        if (at.get(cell(a.x, a.z)) !== a) continue;
        const e = at.get(cell(a.x + a.dx * 20, a.z)),
          s = at.get(cell(a.x, a.z + a.dz * 20));
        const pick = [
          e && e.dz === a.dz && near(e.z, a.z) && plain.id(kind, a.dx + e.dx, a.dz) ? { b: e, dx: a.dx + e.dx, dz: a.dz } : null,
          s && s.dx === a.dx && near(s.x, a.x) && plain.id(kind, a.dx, a.dz + s.dz) ? { b: s, dx: a.dx, dz: a.dz + s.dz } : null,
        ].filter(v => v !== null);
        if (!pick.length) continue;
        const best = pick.reduce((p, q) => (q.dx * q.dz > p.dx * p.dz ? q : p));
        at.delete(cell(best.b.x, best.b.z));
        at.set(cell(a.x, a.z), { ...a, dx: best.dx, dz: best.dz, ids: [...a.ids, ...best.b.ids] });
        again = true;
      }
    }
    for (const r of at.values()) {
      if (r.ids.length < 2) continue;
      const b = by.get(r.ids[0])!;
      const rot = r.dx >= r.dz ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : [0, 0, 1, 0, 1, 0, -1, 0, 0];
      out.push({
        part: plain.id(kind, r.dx, r.dz)!,
        color: b.color,
        m: [r.x + r.dx * 10, r.y, r.z + r.dz * 10, ...rot],
        ...(b.g === undefined ? {} : { g: b.g }),
        ids: r.ids,
      });
    }
  }
  return out;
}

// ---- a plate across a weak joint ------------------------------------------------------------------
const BRACE: [string, number, number][] = [
  ['3710', 4, 1],
  ['3666', 6, 1],
  ['3460', 8, 1],
  ['3020', 4, 2],
  ['3795', 6, 2],
  ['3034', 8, 2],
];
/** Looks for the plate that takes the most load off the weakest stud joint. */
export function brace(lib: PartsLibrary, items: Item[], ps: Placed[], cs: Connection[], tries = 10) {
  const w = selfWeight(ps, cs);
  const weak = w.interfaces.find(i => i.use > 0.25 && i.joints.every(j => j.conn.kind === 'stud'));
  if (!weak) return null;
  const by = new Map(ps.map(p => [p.id, p]));
  const A = by.get(weak.a)!,
    B = by.get(weak.b)!;
  const upright = (p: Placed) => Math.abs(p.m[7] - 1) < 1e-4 && Math.min(Math.abs(p.m[3]), Math.abs(p.m[5])) < 1e-4;
  if (!upright(A) || !upright(B)) return null;
  const a = aabb(A.m, A.def.bd),
    b = aabb(B.m, B.def.bd);
  const reg = [Math.min(a[0], b[0]) - 60, Math.min(a[1], b[1]) - 9, Math.min(a[2], b[2]) - 60].concat([
    Math.max(a[3], b[3]) + 60,
    Math.max(a[4], b[4]) + 9,
    Math.max(a[5], b[5]) + 60,
  ]);
  const near = ps.filter(p => {
    const q = aabb(p.m, p.def.bb);
    return (
      q[0] < reg[3] + 170 && q[3] > reg[0] - 170 && q[1] < reg[4] + 30 && q[4] > reg[1] - 30 && q[2] < reg[5] + 170 && q[5] > reg[2] - 170
    );
  });
  const boxes = near.map(p => aabb(p.m, p.def.bd));
  const gx = ((weak.joints[0].conn.p[0] % 20) + 20) % 20,
    gz = ((weak.joints[0].conn.p[2] % 20) + 20) % 20; // studs sit at these places
  const tops = [...new Set([a[1] - 8, b[1] - 8, a[4], b[4]].map(v => Math.round(v * 10) / 10))];
  const color = items.find(i => i.id === weak.a)!;
  const found: { item: Omit<Item, 'id'>; links: number }[] = [];
  const next = Math.max(...ps.map(p => p.id)) + 1;
  for (const [part, l, wd] of BRACE) {
    const def = lib.get(part);
    if (!def) continue;
    for (const turn of [false, true]) {
      const dx = turn ? wd : l,
        dz = turn ? l : wd;
      for (const y of tops)
        for (let x = Math.floor(reg[0] / 20) * 20 + gx - 10; x + dx * 20 <= reg[3] + 20; x += 20)
          for (let z = Math.floor(reg[2] / 20) * 20 + gz - 10; z + dz * 20 <= reg[5] + 20; z += 20) {
            const c = [x, y, z, x + dx * 20, y + 8, z + dz * 20];
            // it has to lie over or under the joint, in free space
            if (c[0] > Math.max(a[3], b[3]) || c[3] < Math.min(a[0], b[0]) || c[2] > Math.max(a[5], b[5]) || c[5] < Math.min(a[2], b[2]))
              continue;
            if (
              boxes.some(
                q => q[0] < c[3] - 1 && q[3] > c[0] + 1 && q[1] < c[4] - 1 && q[4] > c[1] + 1 && q[2] < c[5] - 1 && q[5] > c[2] + 1,
              )
            )
              continue;
            const m: Mat = [x + dx * 10, y, z + dz * 10, ...(turn ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1])];
            const P: Placed = { id: next, def, m };
            const link = new Map<number, number>();
            for (const k of findConnections([...near, P]))
              if (k.a === next || k.b === next) link.set(k.a === next ? k.b : k.a, (link.get(k.a === next ? k.b : k.a) ?? 0) + 1);
            if (link.size < 2 || !(link.has(weak.a) || link.has(weak.b))) continue;
            if (near.some(q => overlapVolume(P, q, 6000) > clashThreshold(def, q.def, link.get(q.id) ?? 0))) continue;
            found.push({ item: { part, color: color.color, m, ...(color.g === undefined ? {} : { g: color.g }) }, links: link.size });
          }
    }
  }
  found.sort((p, q) => q.links - p.links);
  let best: { item: Omit<Item, 'id'>; use: number } | null = null;
  for (const f of found.slice(0, tries)) {
    const P: Placed = { id: next, def: lib.must(f.item.part), m: f.item.m };
    const all = [...ps, P];
    const use = selfWeight(all, findConnections(all)).interfaces.find(i => i.joints.every(j => j.conn.kind === 'stud'))?.use ?? 0;
    if (!best || use < best.use - 0.005) best = { item: f.item, use };
  }
  if (!best || best.use > weak.use * 0.85) return null;
  return { add: best.item, ids: [weak.a, weak.b], from: weak.use, to: best.use };
}

// ---- gears that fit at the same distance ------------------------------------------------------------
/** gears of one family mesh at a distance of 1.25 LDU per tooth, so a pair can be swapped for one with the same sum of teeth */
const FAMILY: Record<number, string>[] = [
  { 12: '32270', 20: '32269', 36: '32498' },
  { 8: '10928', 16: '94925', 24: '3648b', 40: '3649' },
];
const SAME: Record<string, string> = { '3647': '10928', '4019': '94925' };
export interface Swap {
  /** every pair of this kind, so that both sides of a machine stay alike */ pairs: [number, number][];
  to: [string, string];
  teeth: [number, number];
  now: [number, number];
}
export function gearSwaps(ps: Placed[], cs: Connection[]): Swap[] {
  const m = assemble(ps, cs);
  const by = new Map(ps.map(p => [p.id, p]));
  // steering is left alone
  const servo = new Set(
    buildTrains(m)
      .filter(t => t.motors.some(h => by.get(m.hinges[h].motor!.brick)?.def.role.motor?.servo))
      .flatMap(t => t.hinges),
  );
  const kinds = new Map<string, { pairs: [number, number][]; fam: Record<number, string>; now: [number, number] }>();
  for (const g of m.meshes) {
    if (g.worm || g.terms.some(([h]) => servo.has(h))) continue;
    let A = by.get(g.a),
      B = by.get(g.b);
    if (!A?.def.role.gear || !B?.def.role.gear) continue;
    if (A.def.role.gear.teeth > B.def.role.gear.teeth) [A, B] = [B, A];
    const fam = FAMILY.find(f => {
      const has = (p: Placed) => Object.values(f).includes(SAME[p.def.id] ?? p.def.id);
      return has(A) && has(B);
    });
    // only plain pairs: a gear that meshes with a third one would leave it
    if (!fam || m.meshes.some(o => o !== g && [o.a, o.b].some(i => i === g.a || i === g.b))) continue;
    const now: [number, number] = [A.def.role.gear!.teeth, B.def.role.gear!.teeth];
    const k = now.join() + Object.values(fam)[0];
    (kinds.get(k) ?? kinds.set(k, { pairs: [], fam, now }).get(k)!).pairs.push([A.id, B.id]);
  }
  return [...kinds.values()].flatMap(({ pairs, fam, now }) =>
    Object.keys(fam)
      .map(Number)
      .filter(t => t !== now[0] && fam[now[0] + now[1] - t])
      .map(t => ({
        pairs,
        to: [fam[t], fam[now[0] + now[1] - t]] as [string, string],
        teeth: [t, now[0] + now[1] - t] as [number, number],
        now,
      })),
  );
}

/** the shock absorbers of one size with the other spring, and the colour that one is made in */
export const SHOCK: Record<string, { other: string; color: number; hard: boolean }> = {
  '41838': { other: '76537', color: 14, hard: false },
  '73129': { other: '76537', color: 14, hard: false },
  '76138': { other: '76537', color: 14, hard: false },
  '76537': { other: '76138', color: 71, hard: true },
};

/** short mark that changes when parts are added, taken away, moved or recoloured */
export function fingerprint(l: { part: string; color: number; m: Mat }[]) {
  let h = 0;
  for (const b of l) {
    let k = 2166136261;
    for (const c of `${b.part}|${b.color}|${b.m.slice(0, 3).map(v => Math.round(v))}`) k = Math.imul(k ^ c.charCodeAt(0), 16777619);
    h = (h + (k >>> 0)) % 4294967296;
  }
  return `${l.length}-${h.toString(36)}`;
}
export interface State {
  ps: Placed[];
  cs: Connection[];
  r: Report;
  x: Metrics;
}
/** a model with its report and the numbers that proposals are judged by */
export function measure(ps: Placed[], press?: number[] | null, cs = findConnections(ps)): State {
  const r = analyse(ps, { conns: cs });
  const d = mechanics(ps, r);
  return {
    ps,
    cs,
    r,
    x: {
      parts: ps.length,
      mass: r.mass,
      use: r.strength?.worst ?? null,
      tip: r.stability?.stable ? r.stability.tip : r.stability ? 0 : null,
      speed: d.drive?.speed ?? null,
      pull: d.drive?.pull ?? null,
      slope: d.slope?.deg ?? null,
      press: press?.length ? Math.max(...press) : null,
    },
  };
}
export async function improve(
  lib: PartsLibrary,
  items: Item[],
  o: { settle?: Settle; progress?: (f: number, note: string) => void } = {},
): Promise<Improvements> {
  const list: Improvement[] = [],
    advice: Advice[] = [];
  const place = (l: Item[]): Placed[] =>
    l.flatMap(b => {
      const def = lib.get(b.part);
      return def ? [{ id: b.id, def, m: b.m }] : [];
    });
  const state = (l: Item[], press?: number[] | null) => measure(place(l), press);
  o.progress?.(0.02, 'Measuring the model as it is');
  await lib.ensure([...BRACE.map(b => b[0]), ...Object.values(SHOCK).map(v => v.other)]);
  const base = state(items);
  const springs = base.ps.some(p => p.def.role.spring);
  const press = springs && o.settle ? o.settle(base.ps, base.cs) : null;
  base.x.press = press?.length ? Math.max(...press) : null;
  let next = Math.max(0, ...items.map(b => b.id)) + 1;
  /** tries a change on a copy; null when it would break something */
  const attempt = (remove: number[], add: Omit<Item, 'id'>[], settle = false): State | null => {
    const gone = new Set(remove);
    const s = state([...items.filter(b => !gone.has(b.id)), ...add.map(b => ({ ...b, id: next++ }))]);
    if (s.r.clashes.length > base.r.clashes.length || s.r.pieces.length > base.r.pieces.length) return null;
    if (s.r.motors.filter(m => m.locked).length > base.r.motors.filter(m => m.locked).length) return null;
    if (settle && o.settle) {
      const p = o.settle(s.ps, s.cs);
      s.x.press = p.length ? Math.max(...p) : null;
    } else s.x.press = base.x.press;
    return s;
  };
  const offer = (kind: Kind, title: string, text: string, remove: number[], add: Omit<Item, 'id'>[], s: State, ids = remove) =>
    void list.push({ kind, title, text, remove, add, ids, before: base.x, after: s.x });
  const by = new Map(items.map(b => [b.id, b]));

  o.progress?.(0.15, 'Looking for parts that are there twice or loose');
  const twice = duplicates(base.ps, i => by.get(i)!.color);
  if (twice.length) {
    const s = attempt(twice, []);
    if (s)
      offer(
        'double',
        `Remove ${n(twice.length, 'part')} placed twice`,
        'The same part lies in the same place more than once.',
        twice,
        [],
        s,
      );
  }
  const loose = base.r.pieces.slice(1).filter(p => p.parts <= Math.max(3, base.r.parts * 0.05));
  const lost = loose.flatMap(p => p.ids).filter(i => !twice.includes(i));
  if (lost.length) {
    const s = attempt(lost, []);
    if (s)
      offer(
        'loose',
        `Remove ${n(lost.length, 'loose part')}`,
        'They are not connected to anything and would fall off at once.',
        lost,
        [],
        s,
      );
  }

  o.progress?.(0.25, 'Looking for the weakest joint');
  const br = base.ps.length <= 4000 ? brace(lib, items, base.ps, base.cs) : null;
  if (br) {
    const s = attempt([], [br.add]);
    if (s)
      offer(
        'brace',
        'Reinforce the weakest stud joint',
        `One more plate across it takes the load from ${pct(br.from)} to ${pct(br.to)} of what the joint holds.`,
        [],
        [br.add],
        s,
        br.ids,
      );
  } else if (base.x.use !== null && base.x.use > 0.6)
    advice.push({
      title: 'The most loaded joint cannot be reinforced with a plate',
      text: `It uses ${pct(base.x.use)} of its strength at rest. Less weight above it helps, or a second support beside it.`,
      ids: base.r.strength?.weak.slice(0, 1).flatMap(w => [w.a, w.b]),
    });

  o.progress?.(0.45, 'Trying other shock absorbers');
  const shocks = items.filter(b => SHOCK[b.part]);
  if (shocks.length && base.x.press !== null) {
    const hard = shocks.every(b => SHOCK[b.part].hard),
      soft = shocks.every(b => !SHOCK[b.part].hard);
    const p = base.x.press;
    if ((hard && p < 0.2) || (soft && p > 0.55)) {
      const add = shocks.map(({ id: _, ...b }) => ({ ...b, part: SHOCK[b.part].other, color: SHOCK[b.part].color }));
      const s = attempt(
        shocks.map(b => b.id),
        add,
        true,
      );
      if (s && s.x.press !== null && (hard ? s.x.press > p && s.x.press < 0.6 : s.x.press < p))
        offer(
          'shocks',
          hard ? 'Fit softer shock absorbers' : 'Fit harder shock absorbers',
          hard
            ? `At rest they are pressed in by only ${pct(p)}. Softer ones let the wheels follow the ground, and the body stays calmer.`
            : `At rest they are already pressed in by ${pct(p)}, so little is left for bumps. Harder ones carry the weight better.`,
          shocks.map(b => b.id),
          add,
          s,
        );
    }
  }

  o.progress?.(0.6, 'Trying other gears');
  if (base.x.speed && base.x.pull) {
    type Try = [State, number[], Omit<Item, 'id'>[], string];
    let fast = null as Try | null,
      strong = null as Try | null;
    for (const w of gearSwaps(base.ps, base.cs)) {
      const ids = w.pairs.flat();
      const add = ids.map((id, i) => {
        const { id: _, ...b } = by.get(id)!;
        return { ...b, part: w.to[i % 2] };
      });
      await lib.ensure(w.to);
      const s = attempt(ids, add);
      if (!s?.x.speed || !s.x.pull) continue;
      const k = s.x.speed / base.x.speed;
      const word = `${w.teeth[0]} and ${w.teeth[1]} teeth instead of ${w.now[0]} and ${w.now[1]}`;
      if (k > 1.2 && (s.x.slope ?? 0) > 12 && (!fast || s.x.speed < fast[0].x.speed!)) fast = [s, ids, add, word];
      if (k < 0.84 && s.x.speed > 12 && (!strong || s.x.speed > strong[0].x.speed!)) strong = [s, ids, add, word];
    }
    if (fast) offer('faster', 'Gear it up for speed', `Gears with ${fast[3]}. It gets faster and pulls less.`, fast[1], fast[2], fast[0]);
    if (strong)
      offer(
        'stronger',
        'Gear it down for pulling power',
        `Gears with ${strong[3]}. It pulls harder and gets slower.`,
        strong[1],
        strong[2],
        strong[0],
      );
  }

  o.progress?.(0.8, 'Looking for bricks that can be one');
  const mg = merge(lib, items, base.ps, base.cs);
  if (mg.length) {
    await lib.ensure(mg.map(x => x.part));
    const remove = mg.flatMap(x => x.ids),
      add = mg.map(({ ids: _, ...b }) => b);
    const s = attempt(remove, add);
    if (s && s.x.parts < base.x.parts && (s.x.use ?? 0) <= (base.x.use ?? 0) + 0.03)
      offer(
        'merge',
        `Use ${n(add.length, 'longer part')} instead of ${remove.length.toLocaleString('en')} short ones`,
        'Fewer parts and fewer joints make the model stiffer and quicker to build. The shape and the colours stay the same.',
        remove,
        add,
        s,
      );
  }

  const st = base.r.stability;
  if (st && (!st.stable || st.tip < 15))
    advice.push({
      title: st.stable ? 'It tips over easily' : 'It cannot stand',
      text: `Its centre of mass is ${st.height.toFixed(1)} cm above the ground. A wider base helps most. Next best is to move the battery and the motors down.`,
    });
  if (base.x.slope !== null && base.x.slope < 10)
    advice.push({
      title: 'The motors are weak for this weight',
      text: `It climbs only ${base.x.slope.toFixed(0)}°. A second motor, a lower gear or less weight would help.`,
    });
  o.progress?.(1, 'Done');
  return { list, advice, now: base.x };
}
