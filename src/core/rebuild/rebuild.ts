/**
 * Changes a finished model, whoever built it: another wheelbase, other wheels, springs, motors or gears, a stronger frame. Every
 * change is made on a copy out of parts that exist, and stays only when all joints still hold, nothing overlaps and the
 * engineering report finds no new fault. The original is never touched.
 */
import { brace, gearSwaps, measure, SHOCK, type Item, type Metrics, type State } from '../analysis/improve.ts';
import { engineer, type Check, type Physics } from '../analysis/engineer.ts';
import { WHEELS, type WheelSpec } from '../ai/kit.ts';
import { ROAD, ROCK } from '../ai/technic.ts';
import type { Connection, Placed } from '../connect/connect.ts';
import { SceneIndex } from '../connect/snap.ts';
import { family, swaps } from '../connect/swap.ts';
import { aabb, dot, mul, unit, xd, type Mat, type V3 } from '../math.ts';
import type { PartsLibrary } from '../parts/library.ts';
import { isTechnic } from '../parts/technic.ts';
import { MOTORS } from '../parts/roles.ts';
import { assemble } from '../sim/assemble.ts';
import { count } from '../text.ts';
import type { Change } from './changes.ts';
import { stretch } from './stretch.ts';

export interface Step {
  title: string;
  done: boolean;
  text: string;
}
export interface Lot {
  part: string;
  color: number;
  qty: number;
}
/** two versions of a model side by side */
export interface Contrast {
  before: Metrics;
  after: Metrics;
  /** checks of the engineering report that read differently now */ checks: {
    title: string;
    from: Check['level'] | null;
    to: Check['level'] | null;
  }[];
  added: Lot[];
  removed: Lot[];
  /** parts of the new model that are new, exchanged or in another place */ changed: number[];
  /** distance between the first and the last axle, cm */ wheelbase: [number | null, number | null];
  /** free height under the frame, cm */ clearance: [number | null, number | null];
}
export interface Options {
  technic?: boolean;
  servos?: Map<number, number>;
  /** taken from a file: loose pieces ride along */ file?: boolean;
  physics?: Physics;
  progress?: (f: number, note: string) => void;
}
const M = 20;
const cm = (ldu: number) => (ldu * 0.04).toLocaleString('en', { maximumFractionDigits: 1 }) + ' cm';
const names = (l: string[], lib: PartsLibrary) =>
  [...new Set(l)]
    .slice(0, 3)
    .map(p => (lib.byId.get(p)?.name ?? p).replace(/\s+/g, ' '))
    .join(', ');

interface Wheel {
  tyre: Placed;
  rim?: Placed;
  c: V3;
  /** along the axle, away from the middle of the model */ out: V3;
  r: number;
}
const centre = (p: Placed): V3 => {
  const b = aabb(p.m, p.def.bd);
  return [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
};
/** the axis a wheel turns on, in the frame of the part: the side its box is alone in */
function wheelAxis(p: Placed): V3 {
  const s = [0, 1, 2].map(i => p.def.bd[i + 3] - p.def.bd[i]);
  const k = [0, 1, 2].reduce((b, i) => (Math.abs(s[(i + 1) % 3] - s[(i + 2) % 3]) < Math.abs(s[(b + 1) % 3] - s[(b + 2) % 3]) ? i : b), 0);
  return unit(xd(p.m, [+(k === 0), +(k === 1), +(k === 2)] as V3));
}
export function wheelsOf(ps: Placed[], cs: Connection[]): Wheel[] {
  const by = new Map(ps.map(p => [p.id, p]));
  const tyres = ps.filter(p => p.def.role.wheel === 'tyre' || p.def.role.wheel === 'complete');
  if (!tyres.length) return [];
  const mid = tyres.map(centre).reduce((s, c) => [s[0] + c[0] / tyres.length, 0, s[2] + c[2] / tyres.length] as V3, [0, 0, 0]);
  return tyres.flatMap(tyre => {
    const a = wheelAxis(tyre),
      c = centre(tyre);
    if (Math.abs(a[1]) > 0.1) return [];
    const rim = cs
      .flatMap(k => (k.a === tyre.id ? [by.get(k.b)!] : k.b === tyre.id ? [by.get(k.a)!] : []))
      .find(p => p.def.role.wheel === 'rim');
    const side = (c[0] - mid[0]) * a[0] + (c[2] - mid[2]) * a[2];
    const b = aabb(tyre.m, tyre.def.bd);
    return [{ tyre, rim, c, out: (side < 0 ? [-a[0], 0, -a[2]] : [a[0], 0, a[2]]) as V3, r: (b[4] - b[1]) / 2 }];
  });
}
/** 0 or 2: the world axis from the front to the rear, told by the wheels, else by the longest side */
function lengthAxis(ps: Placed[], w: Wheel[]): 0 | 2 {
  if (w.length) return Math.abs(w[0].out[0]) > 0.7 ? 2 : 0;
  const b = boxOf(ps);
  return b[3] - b[0] > b[5] - b[2] ? 0 : 2;
}
const boxOf = (ps: Placed[]) => {
  const o = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of ps) {
    const b = aabb(p.m, p.def.bd);
    for (let i = 0; i < 3; i++) {
      o[i] = Math.min(o[i], b[i]);
      o[i + 3] = Math.max(o[i + 3], b[i + 3]);
    }
  }
  return o;
};
/** distance between the outermost axles, and the free height under everything that is not a wheel or a track, LDU */
function dimensions(s: State): [number | null, number | null] {
  const w = wheelsOf(s.ps, s.cs);
  if (!w.length) return [null, null];
  const k = lengthAxis(s.ps, w);
  const at = w.map(x => x.c[k]);
  const base = Math.max(...at) - Math.min(...at);
  const ground = Math.max(...w.map(x => x.c[1] + x.r));
  const turning = new Set(w.flatMap(x => [x.tyre.id, x.rim?.id ?? -1]));
  let low = -1e9;
  for (const p of s.ps) {
    if (turning.has(p.id) || p.def.role.tread) continue;
    const b = aabb(p.m, p.def.bd);
    // what sits inside a wheel, such as the end of its shaft or its hub, does not touch the ground first
    if (w.some(x => b[k] > x.c[k] - x.r && b[k + 3] < x.c[k] + x.r && Math.abs((b[2 - k] + b[5 - k]) / 2 - x.c[2 - k]) < 45)) continue;
    low = Math.max(low, b[4]);
  }
  return [base > 20 ? base : null, low > -1e9 ? Math.max(0, ground - low) : null];
}

/** wheels that a motor turns */
const driven = (s: State) => {
  const by = new Map(s.ps.map(p => [p.id, p]));
  return new Set(s.r.motors.flatMap(m => m.outputs.flatMap(o => o.parts.filter(i => by.get(i)?.def.role.wheel === 'tyre')))).size;
};
const mates = (cs: Connection[]) => {
  const m = new Map<number, Set<number>>();
  const put = (a: number, b: number) => void (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b);
  for (const c of cs) {
    put(c.a, c.b);
    put(c.b, c.a);
  }
  return m;
};

/** wheels this program has mounted and tested, rim and tyre */
const SETS: (WheelSpec & { ground: 'road' | 'offroad' })[] = [
  { ...WHEELS.small, ground: 'road' },
  { ...WHEELS.street, ground: 'road' },
  { ...WHEELS.offroad, ground: 'offroad' },
  { ...ROAD, ground: 'road' },
  { ...ROCK, ground: 'offroad' },
];

export async function rebuild(
  lib: PartsLibrary,
  items: Item[],
  changes: Change[],
  o: Options = {},
): Promise<{ items: Item[]; steps: Step[] }> {
  const say = (f: number, note: string) => o.progress?.(f, note);
  await lib.ensure([...items.map(b => b.part), ...SETS.flatMap(s => [s.rim, s.tyre]), ...Object.values(SHOCK).map(s => s.other), '2780']);
  const place = (l: Item[]): Placed[] =>
    l.flatMap(b => {
      const def = lib.get(b.part);
      return def ? [{ id: b.id, def, m: b.m }] : [];
    });
  let next = Math.max(0, ...items.map(b => b.id)) + 1;
  const allowed = (part: string) => !o.technic || isTechnic(lib.byId.get(part));
  const report = (s: State) =>
    new Map(
      engineer(
        s.ps.map(p => ({ id: p.id, part: p.def.id, m: p.m })),
        lib,
        { technic: o.technic, servos: o.servos, file: o.file, physics: o.physics },
      ).checks.map(c => [c.id, c]),
    );
  say(0.05, 'Measuring the model as it is');
  let l = items.map(b => ({ ...b }));
  let now = measure(place(l));
  let was = report(now);
  const steps: Step[] = [];
  const RANK = { ok: 0, info: 0, warn: 1, bad: 2 };

  /** the reason a changed copy cannot be used, or the copy with its report */
  const judge = (n: Item[], keep?: Set<number>): { s: State; r: Map<string, Check> } | string => {
    const s = measure(place(n));
    if (s.r.clashes.length > now.r.clashes.length) {
      const old = new Set(now.r.clashes.map(c => c.a + ':' + c.b));
      const c = s.r.clashes.find(c => !old.has(c.a + ':' + c.b)) ?? s.r.clashes[0];
      const by = new Map(s.ps.map(p => [p.id, p.def.id]));
      return `parts would run into each other (${names([by.get(c.a)!, by.get(c.b)!], lib)})`;
    }
    if (s.r.pieces.length > now.r.pieces.length) return 'parts would come loose';
    if (keep) {
      const a = mates(now.cs),
        b = mates(s.cs);
      for (const id of keep) for (const q of a.get(id) ?? []) if (!b.get(id)?.has(q) && b.has(q)) return 'a joint would no longer hold';
    }
    if (s.r.motors.filter(m => m.locked).length > now.r.motors.filter(m => m.locked).length) return 'the drive would lock';
    if (driven(s) < driven(now)) return 'a wheel would lose its drive';
    const r = report(s);
    for (const [id, c] of r)
      if (RANK[c.level] > RANK[was.get(id)?.level ?? 'ok'])
        if (c.level === 'bad' || id === 'room') return `${c.title.toLowerCase()}. ${c.text}`;
    return { s, r };
  };
  const take = (n: Item[], v: { s: State; r: Map<string, Check> }) => {
    l = n;
    now = v.s;
    was = v.r;
  };
  const no = (title: string, text: string) => void steps.push({ title, done: false, text });
  const yes = (title: string, text: string) => void steps.push({ title, done: true, text });

  // ---- wheelbase ----
  /** the same part, longer or shorter along one world axis, with its front end where it was */
  const other = new Map<string, string | null>();
  const stretched = async (b: Item, k: 0 | 2, by: number): Promise<Item | null> => {
    const def = lib.get(b.part)!;
    const local = [0, 1, 2].findIndex(i => Math.abs(b.m[3 + k * 3 + i]) > 0.999);
    if (local < 0) return null;
    const key = `${b.part}|${local}|${by}`;
    if (!other.has(key)) {
      const size = (d: { bd: number[] }) => [0, 1, 2].map(i => d.bd[i + 3] - d.bd[i]);
      const S = size(def);
      const near = family(lib, b.part, 60).filter(r => allowed(r.id));
      await lib.ensure(near.map(r => r.id));
      const fit = near.filter(r => {
        const d = lib.get(r.id);
        if (!d) return false;
        const s = size(d);
        return [0, 1, 2].every(i => Math.abs(s[i] - S[i] - (i === local ? by : 0)) < 0.6);
      });
      // among moulds of one length the one found in most sets
      fit.sort((x, y) => (y.uses?.sets ?? 0) - (x.uses?.sets ?? 0));
      other.set(key, fit[0]?.id ?? null);
    }
    const part = other.get(key);
    if (!part) return null;
    const n: Item = { ...b, part, m: [...b.m] as Mat };
    const a0 = aabb(b.m, def.bd),
      a1 = aabb(n.m, lib.must(part).bd);
    for (const i of [0, 1, 2]) n.m[i] += a0[i] - a1[i];
    return n;
  };
  const wheelbase = async (by: number) => {
    const title = by > 0 ? 'Longer wheelbase' : 'Shorter wheelbase';
    if (dimensions(now)[0] === null)
      return no(title, 'The program found no front and rear axle with wheels, so there is no wheelbase to change.');
    const w = wheelsOf(now.ps, now.cs);
    const k = lengthAxis(now.ps, w);
    const at = w.map(x => x.c[k]);
    const box = boxOf(now.ps);
    const [from, to] = w.length && Math.max(...at) - Math.min(...at) > 40 ? [Math.min(...at), Math.max(...at)] : [box[k], box[k + 3]];
    const r = w.length ? Math.max(...w.map(x => x.r)) : (to - from) / 4;
    let why = '';
    // beams come in odd lengths, so a step of one module often has no parts and the next one has
    for (const n of [...new Set([by, by + Math.sign(by), by - Math.sign(by), by + 2 * Math.sign(by)])].filter(n => n * by > 0)) {
      const c = await stretch(lib, l, now, k, n * M, from + r, to - r, stretched);
      if (!c) {
        why ||= 'every way to cut the frame leads through a part that comes in one length only';
        continue;
      }
      let copy = c.items;
      next = Math.max(next, ...copy.map(b => b.id + 1));
      const pins = fillPins(measure(place(copy)), { part: '2780', color: 0 }, lib).slice(0, c.lost);
      const full = [...copy, ...pins.map(p => ({ ...p, id: next++ }))];
      let v = judge(full);
      if (typeof v === 'string') v = judge(copy);
      else copy = full;
      if (typeof v === 'string') {
        why = v;
        continue;
      }
      const a = dimensions(now)[0],
        z = dimensions(v.s)[0];
      take(copy, v);
      yes(
        title,
        `${a && z ? `From ${cm(a)} to ${cm(z)}.` : `By ${cm(Math.abs(n * M))}.`} ${count(c.moved, 'part')} moved.${c.exchanged ? ` ${count(c.exchanged, 'part')} exchanged for ${n > 0 ? 'longer' : 'shorter'} ones.` : ''}${c.lost > pins.length ? ` ${count(c.lost - pins.length, 'joint')} between the halves had to be given up, so look for gaps in the bodywork.` : ''}${n === by ? '' : ` ${count(Math.abs(by), 'module')} did not work, so it became ${Math.abs(n)}.`}`,
      );
      return;
    }
    no(title, `It did not work: ${why}.`);
  };

  // ---- wheels ----
  const wheels = async (to: 'bigger' | 'smaller' | 'offroad' | 'road', title: string) => {
    const w = wheelsOf(now.ps, now.cs).filter(x => x.rim);
    if (!w.length) return no(title, 'No wheels with separate tyres were found.');
    const r = w.reduce((s, x) => s + x.r, 0) / w.length;
    const same = (s: WheelSpec) => w.every(x => x.tyre.def.id === s.tyre);
    const list = SETS.filter(s => allowed(s.rim) && allowed(s.tyre) && !same(s)).filter(s =>
      to === 'bigger' ? s.r > r * 1.04 : to === 'smaller' ? s.r < r * 0.96 : s.ground === to && (to === 'road' || s.r > r * 0.9),
    );
    // for rough ground the largest that fits, otherwise the closest in size
    list.sort((a, b) => (to === 'offroad' ? b.r - a.r : Math.abs(a.r - r) - Math.abs(b.r - r)));
    if (!list.length) return no(title, 'None of the wheels this program has tested is a better match than the ones on the model.');
    let why = '';
    for (const s of list) {
      const copy = new Map(l.map(b => [b.id, b]));
      const ix = new SceneIndex();
      for (const p of now.ps) if (!w.some(x => x.tyre.id === p.id || x.rim!.id === p.id)) ix.add(p);
      let fits = true;
      for (const x of w) {
        const need = new Set(
          now.cs.flatMap(c => (c.a === x.rim!.id ? [c.b] : c.b === x.rim!.id ? [c.a] : [])).filter(i => i !== x.tyre.id && ix.parts.has(i)),
        );
        const R = x.rim!.m;
        // the rims on the list have their axle along z with the outside towards +z; the turn about it is kept
        const flip = dot(unit(xd(R, [0, 0, 1])), x.out);
        if (Math.abs(flip) < 0.99) {
          fits = false;
          why = 'the wheels on the model are mounted in a way this program cannot copy';
          break;
        }
        const T: number[] = flip > 0 ? R.slice(3) : [-R[3], R[4], -R[5], -R[6], R[7], -R[8], -R[9], R[10], -R[11]];
        let best: { m: Mat; off: number } | null = null;
        for (let k = -40; k <= 40; k += 2) {
          const m = [x.c[0] + x.out[0] * k, x.c[1], x.c[2] + x.out[2] * k, ...T] as Mat;
          if (best && Math.abs(k) >= Math.abs(best.off)) continue;
          const rim: Placed = { id: x.rim!.id, def: lib.must(s.rim), m };
          const cs = ix.connections(rim);
          const has = new Set(cs.map(c => (c.a === rim.id ? c.b : c.a)));
          if ([...need].some(i => !has.has(i)) || ix.clashes(rim, cs).length) continue;
          const tyre: Placed = { id: x.tyre.id, def: lib.must(s.tyre), m };
          if (ix.clashes(tyre, []).length) continue;
          best = { m, off: k };
        }
        if (!best) {
          fits = false;
          why = 'they would touch the frame or not sit on their shafts';
          break;
        }
        copy.set(x.rim!.id, { ...copy.get(x.rim!.id)!, part: s.rim, m: best.m });
        copy.set(x.tyre.id, { ...copy.get(x.tyre.id)!, part: s.tyre, m: best.m });
      }
      if (!fits) continue;
      const n = [...copy.values()];
      const v = judge(n);
      if (typeof v === 'string') {
        why = v;
        continue;
      }
      const a = dimensions(now)[1],
        b = dimensions(v.s)[1];
      take(n, v);
      return yes(
        title,
        `${count(w.length, 'wheel')} of ${cm(s.r * 2)} instead of ${cm(r * 2)}.${a !== null && b !== null && Math.abs(a - b) > 1 ? ` The free height under the frame goes from ${cm(a)} to ${cm(b)}.` : ''}`,
      );
    }
    no(title, `The wheels that would suit do not fit: ${why}.`);
  };

  // ---- springs ----
  const springs = (to: 'harder' | 'softer', title: string) => {
    const s = l.filter(b => SHOCK[b.part]);
    if (!s.length) {
      const any = now.ps.some(p => p.def.role.spring);
      return no(
        title,
        any
          ? 'For the shock absorbers of this model there is no version with another spring in the list.'
          : now.ps.some(p => p.def.inner?.spring)
            ? 'This model has its shock absorbers in single pieces, and the program cannot exchange those.'
            : 'The model has no shock absorbers.',
      );
    }
    const change = s.filter(b => SHOCK[b.part].hard !== (to === 'harder'));
    if (!change.length) return no(title, `The shock absorbers are already the ${to === 'harder' ? 'hard' : 'soft'} ones.`);
    const ids = new Set(change.map(b => b.id));
    const n = l.map(b => (ids.has(b.id) ? { ...b, part: SHOCK[b.part].other, color: SHOCK[b.part].color } : b));
    const v = judge(n);
    if (typeof v === 'string') return no(title, `It did not work: ${v}.`);
    const press = (r: Map<string, Check>) => r.get('travel')?.text;
    const a = press(was),
      z = press(v.r);
    take(n, v);
    yes(title, `${count(change.length, 'shock absorber')} exchanged. ${z && z !== a ? z : ''}`.trim());
  };

  // ---- motors ----
  const motors = async (to: 'stronger' | 'M' | 'L' | 'XL') => {
    const title = to === 'stronger' ? 'A stronger motor' : `${to} motor`;
    const old = now.ps.filter(p => p.def.role.motor && !p.def.role.motor.servo);
    if (!old.length) return no(title, 'The model has no motor.');
    // motors of one system only: another plug would need another battery box
    const PF: Record<string, string> = { M: '58120', L: '99499', XL: '58121' };
    let done = 0,
      why = '';
    const text: string[] = [];
    for (const p of old) {
      const spec = p.def.role.motor!;
      const base = p.def.id.replace(/c01$/, '');
      if (!Object.values(PF).includes(base)) {
        why = 'this motor belongs to another system, and mixing plugs would need another battery box';
        continue;
      }
      const from = to === 'stronger' ? Object.values(PF).filter(i => MOTORS[i].stall > spec.stall) : [PF[to]].filter(i => i !== base);
      if (!from.length) {
        why = to === 'stronger' ? 'it already has the strongest motor of its system' : 'it already has this motor';
        continue;
      }
      await lib.ensure(from);
      const ix = new SceneIndex();
      for (const q of now.ps) ix.add(q);
      let ok = false;
      for (const x of await swaps(ix, lib, p.id, from)) {
        const n = l.map(b => (b.id === p.id ? { ...b, part: x.part, m: x.m } : b));
        const v = judge(n);
        if (typeof v === 'string') {
          why = v;
          continue;
        }
        const m = MOTORS[x.part];
        text.push(`${m.stall} N·cm and ${m.rpm} rpm instead of ${spec.stall} N·cm and ${spec.rpm} rpm (bench figures of builders).`);
        take(n, v);
        ok = true;
        break;
      }
      if (ok) done++;
      else why ||= 'the housing has another shape, so it does not reach the shaft and the mounts of the old one';
    }
    if (done) yes(title, `${count(done, 'motor')} exchanged. ${[...new Set(text)].join(' ')}`);
    else no(title, `It was not exchanged: ${why}.`);
  };

  // ---- gears ----
  const gears = async (to: 'faster' | 'stronger') => {
    const title = to === 'faster' ? 'Geared up for speed' : 'Geared down for pulling power';
    if (!now.x.speed || !now.x.pull) return no(title, 'No motor drives the wheels, so there is nothing to gear.');
    let best: { n: Item[]; v: Exclude<ReturnType<typeof judge>, string>; word: string } | null = null;
    for (const g of gearSwaps(now.ps, now.cs)) {
      if (!g.to.every(allowed)) continue;
      await lib.ensure(g.to);
      const part = new Map(g.pairs.flatMap(([a, b]) => [[a, g.to[0]] as const, [b, g.to[1]] as const]));
      const n = l.map(b => (part.has(b.id) ? { ...b, part: part.get(b.id)! } : b));
      const v = judge(n);
      if (typeof v === 'string' || !v.s.x.speed) continue;
      const k = v.s.x.speed / now.x.speed;
      if (to === 'faster' ? k < 1.1 || (v.s.x.slope ?? 0) < 8 : k > 0.9 || v.s.x.speed < 8) continue;
      // the smallest step in that direction
      if (!best || Math.abs(Math.log(k)) < Math.abs(Math.log(best.v.s.x.speed! / now.x.speed)))
        best = { n, v, word: `${g.teeth[0]} and ${g.teeth[1]} teeth instead of ${g.now[0]} and ${g.now[1]}` };
    }
    if (!best) return no(title, 'No other pair of gears fits at the same distance and leaves the drive working.');
    const a = now.x,
      b = best.v.s.x;
    take(best.n, best.v);
    yes(
      title,
      `Gears with ${best.word}: ${((a.speed ?? 0) / 100).toFixed(2)} → ${((b.speed ?? 0) / 100).toFixed(2)} m/s, ${(a.pull ?? 0).toFixed(1)} → ${(b.pull ?? 0).toFixed(1)} N.`,
    );
  };

  // ---- a stronger frame ----
  const reinforce = async () => {
    const title = 'Stronger frame';
    const text: string[] = [];
    const pins = fillPins(now, lib.must('2780').con.length ? { part: '2780', color: 0 } : null, lib);
    // several rounds, because one pin can take the place that another wanted
    if (pins.length) {
      let n = [...l, ...pins.map(p => ({ ...p, id: next++ }))];
      let v = judge(n);
      if (typeof v === 'string') {
        // one by one, leaving out those that do harm
        const good: Item[] = [];
        for (const p of n.slice(l.length, l.length + 40)) {
          const s = measure(place([...l, ...good, p]));
          if (
            s.r.clashes.length <= now.r.clashes.length &&
            s.r.motors.filter(m => m.locked).length <= now.r.motors.filter(m => m.locked).length
          )
            good.push(p);
        }
        n = [...l, ...good];
        v = good.length ? judge(n) : 'no pin fits';
      }
      if (typeof v !== 'string') {
        const a = now.x.use,
          b = v.s.x.use;
        const added = n.length - l.length;
        take(n, v);
        text.push(
          `${count(added, 'pin')} put into holes that already lay one on the other.${a !== null && b !== null && b < a - 0.005 ? ` The load on the weakest joint falls from ${Math.round(a * 100)}% to ${Math.round(b * 100)}%.` : ''}`,
        );
      }
    }
    if (!o.technic) {
      const b = brace(lib, l, now.ps, now.cs);
      if (b) {
        const n = [...l, { ...b.add, id: next++ }];
        const v = judge(n);
        if (typeof v !== 'string') {
          take(n, v);
          text.push(
            `One more plate across the weakest stud joint: ${Math.round(b.from * 100)}% → ${Math.round(b.to * 100)}% of what it holds.`,
          );
        }
      }
    }
    if (text.length) yes(title, text.join(' '));
    else
      no(title, 'No free holes lie one on the other, and no plate fits across the weakest joint. A cross beam has to be planned by hand.');
  };

  for (const [i, c] of changes.entries()) {
    const f = 0.1 + (0.8 * i) / changes.length;
    if (c.kind === 'wheelbase') {
      say(f, 'Changing the wheelbase');
      await wheelbase(c.by);
    } else if (c.kind === 'wheels') {
      say(f, 'Trying other wheels');
      await wheels(
        c.to,
        { bigger: 'Bigger wheels', smaller: 'Smaller wheels', offroad: 'Wheels for rough ground', road: 'Road wheels' }[c.to],
      );
    } else if (c.kind === 'clearance') {
      say(f, 'Trying other wheels');
      await wheels('bigger', 'More ground clearance');
    } else if (c.kind === 'springs') {
      say(f, 'Trying other shock absorbers');
      springs(c.to, c.to === 'harder' ? 'Harder springs' : 'Softer springs');
    } else if (c.kind === 'motor') {
      say(f, 'Trying other motors');
      await motors(c.to);
    } else if (c.kind === 'gears') {
      say(f, 'Trying other gears');
      await gears(c.to);
    } else if (c.kind === 'reinforce') {
      say(f, 'Looking for the weakest joint');
      await reinforce();
    } else no(DESIGN[c.what][0], DESIGN[c.what][1]);
  }
  return { items: l, steps };
}

/** a model as the engineering report and the scales see it */
function weighed(lib: PartsLibrary, l: Item[], o: Options) {
  const s = measure(
    l.flatMap(b => {
      const def = lib.get(b.part);
      return def ? [{ id: b.id, def, m: b.m }] : [];
    }),
  );
  const r = engineer(
    s.ps.map(p => ({ id: p.id, part: p.def.id, m: p.m })),
    lib,
    { technic: o.technic, servos: o.servos, file: o.file, physics: o.physics },
  );
  return { s, checks: new Map(r.checks.map(c => [c.id, c])), size: dimensions(s) };
}
/** what differs between a model and its changed version */
export async function contrast(lib: PartsLibrary, a: Item[], b: Item[], oa: Options = {}, ob: Options = oa): Promise<Contrast> {
  await lib.ensure([...a, ...b].map(x => x.part));
  const p = weighed(lib, a, oa),
    q = weighed(lib, b, ob);
  const old = new Map(a.map(x => [x.id, x]));
  const cms = (i: 0 | 1) => [p, q].map(x => (x.size[i] === null ? null : x.size[i]! * 0.04)) as [number | null, number | null];
  return {
    before: p.s.x,
    after: q.s.x,
    checks: [...new Set([...p.checks.keys(), ...q.checks.keys()])].flatMap(id => {
      const x = p.checks.get(id),
        y = q.checks.get(id);
      return x?.level === y?.level ? [] : [{ title: (y ?? x)!.title, from: x?.level ?? null, to: y?.level ?? null }];
    }),
    ...difference(a, b),
    changed: b.filter(x => old.get(x.id)?.part !== x.part || old.get(x.id)?.color !== x.color).map(x => x.id),
    wheelbase: cms(0),
    clearance: cms(1),
  };
}
/** what a change by exchanging parts cannot do, and the honest way to it */
const DESIGN: Record<Extract<Change, { kind: 'design' }>['what'], [string, string]> = {
  drive: [
    'Another drive',
    'Driving another axle needs new shafts, gears and joints through the frame. The program does that for models it designed itself. In other models put in a driven axle from the constructions and join the shafts by hand.',
  ],
  suspension: [
    'Another suspension',
    'Another kind of suspension is a new axle, not an exchange of parts. The program does that for models it designed itself. In other models put in an axle from the constructions.',
  ],
  gearbox: [
    'Another gearbox',
    'A gearbox needs room and its own bearings. In models the program did not design itself, put one in from the constructions and check that the shafts meet.',
  ],
  pistons: [
    'Engine with pistons',
    'A piston engine needs room and its own shaft. In models the program did not design itself, put one in from the constructions and check that the shafts meet.',
  ],
  body: [
    'Another body',
    'The program designs new bodies only for models it designed itself. In other models it cannot tell what the body should look like.',
  ],
};
export function difference(a: Pick<Item, 'part' | 'color'>[], b: Pick<Item, 'part' | 'color'>[]): { added: Lot[]; removed: Lot[] } {
  const n = new Map<string, number>();
  for (const x of b) n.set(`${x.part}|${x.color}`, (n.get(`${x.part}|${x.color}`) ?? 0) + 1);
  for (const x of a) n.set(`${x.part}|${x.color}`, (n.get(`${x.part}|${x.color}`) ?? 0) - 1);
  const l = [...n].filter(x => x[1]).map(([k, q]) => ({ part: k.split('|')[0], color: +k.split('|')[1], qty: q }));
  l.sort((x, y) => Math.abs(y.qty) - Math.abs(x.qty));
  return { added: l.filter(x => x.qty > 0), removed: l.filter(x => x.qty < 0).map(x => ({ ...x, qty: -x.qty })) };
}

/** Friction pins for pairs of empty pin holes that lie one on the other in two parts of the same rigid piece. */
function fillPins(s: State, pin: { part: string; color: number } | null, lib: PartsLibrary): Omit<Item, 'id'>[] {
  if (!pin) return [];
  const m = assemble(s.ps, s.cs);
  const used = new Set(s.cs.flatMap(c => [`${c.a}:${c.ca}`, `${c.b}:${c.cb}`]));
  // how many pins already hold two parts together
  const joined = new Map<string, number>();
  const holds = new Map<number, Set<number>>();
  for (const c of s.cs) if (c.kind === 'pin') (holds.get(c.a) ?? holds.set(c.a, new Set()).get(c.a)!).add(c.b);
  for (const l of holds.values())
    for (const a of l) for (const b of l) if (a < b) joined.set(`${a}:${b}`, (joined.get(`${a}:${b}`) ?? 0) + 1);
  interface Hole {
    id: number;
    a: V3;
    p: V3;
    q: V3;
  }
  const ends = new Map<string, Hole[]>();
  const key = (p: V3) => p.map(v => Math.round(v)).join();
  const holes: Hole[] = [];
  for (const p of s.ps) {
    p.def.con.forEach((c, ci) => {
      if (
        c.g !== 'F' ||
        c.k !== 'c' ||
        used.has(`${p.id}:${ci}`) ||
        Math.abs(c.len - 20) > 0.6 ||
        !c.s?.some(x => x[0] === 'R' && Math.abs(x[1] - 6) < 0.4)
      )
        return;
      const a = unit(xd(p.m, c.a));
      const at = mul(p.m, [...c.p, 1, 0, 0, 0, 1, 0, 0, 0, 1] as Mat);
      const h: Hole = { id: p.id, a, p: [at[0], at[1], at[2]], q: [at[0] + a[0] * c.len, at[1] + a[1] * c.len, at[2] + a[2] * c.len] };
      holes.push(h);
      for (const e of [h.p, h.q]) (ends.get(key(e)) ?? ends.set(key(e), []).get(key(e))!).push(h);
    });
  }
  const taken = new Set<Hole>();
  const def = lib.must(pin.part);
  const ix = new SceneIndex();
  for (const p of s.ps) ix.add(p);
  const out: Omit<Item, 'id'>[] = [];
  let n = -1;
  for (const [, l] of ends)
    for (const h of l)
      for (const g of l) {
        if (h.id >= g.id || taken.has(h) || taken.has(g) || Math.abs(dot(h.a, g.a)) < 0.999) continue;
        const e = [h.p, h.q].find(x => [g.p, g.q].some(y => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 0.6));
        if (!e || m.islandOf.get(h.id) !== m.islandOf.get(g.id)) continue;
        const pair = `${h.id}:${g.id}`;
        if ((joined.get(pair) ?? 0) >= 2) continue;
        // the pin lies along the holes; its own long axis is x
        const L = [0, 1, 2].reduce((k, i) => (def.bd[i + 3] - def.bd[i] > def.bd[k + 3] - def.bd[k] ? i : k), 0);
        const u = h.a,
          v: V3 = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const vv = unit([v[0] - u[0] * dot(u, v), v[1] - u[1] * dot(u, v), v[2] - u[2] * dot(u, v)]);
        const ww: V3 = [u[1] * vv[2] - u[2] * vv[1], u[2] * vv[0] - u[0] * vv[2], u[0] * vv[1] - u[1] * vv[0]];
        const cols: V3[] = [];
        cols[L] = u;
        cols[(L + 1) % 3] = vv;
        cols[(L + 2) % 3] = ww;
        const c = [0, 1, 2].map(i => (def.bd[i] + def.bd[i + 3]) / 2);
        const R = [0, 1, 2].flatMap(r => [cols[0][r], cols[1][r], cols[2][r]]);
        const mt = [0, 1, 2].map(r => e[r] - (R[r * 3] * c[0] + R[r * 3 + 1] * c[1] + R[r * 3 + 2] * c[2]));
        const P: Placed = { id: n--, def, m: [...mt, ...R] as Mat };
        const cs = ix.connections(P);
        const hit = new Set(cs.map(k => (k.a === P.id ? k.b : k.a)));
        if (!hit.has(h.id) || !hit.has(g.id) || ix.clashes(P, cs).length) continue;
        ix.add(P);
        taken.add(h);
        taken.add(g);
        joined.set(pair, (joined.get(pair) ?? 0) + 1);
        out.push({ part: pin.part, color: pin.color, m: P.m });
      }
  return out;
}
