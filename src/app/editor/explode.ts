/**
 * The model taken apart into its assemblies, in the building view. Works on a picture of its own: the document is never
 * touched, and closing the view puts everything back exactly where it was.
 */
import * as THREE from 'three';
import type { Editor } from './editor.ts';
import { BrickLayer, LDU } from '../../render/bricks.ts';
import { GHOST } from '../../render/colors.ts';
import { breakdown, offsets, type Assembly, type System } from '../../core/analysis/assemblies.ts';
import { removals, strip, type Removal } from '../../core/analysis/dismantle.ts';
import { findConnections, type Connection, type Placed } from '../../core/connect/connect.ts';
import { placed } from '../../core/model/model.ts';
import { aabb, sub, xf, type Mat, type V3 } from '../../core/math.ts';
import { Store } from '../store.ts';

export interface ExplodeState {
  open: boolean;
  list: Assembly[];
  /** 0 = together, 1 = fully apart */ t: number;
  /** it is moving to this */ goal: number;
  /** how far the parts inside the assemblies are pulled apart, 0…1 */ spread: number;
  /** stay in place */ fixed: ReadonlySet<string>;
  hidden: ReadonlySet<string>;
  /** the others are only shown faintly */ focus: ReadonlySet<string>;
  labels: boolean;
  /** taking apart one step at a time: the assemblies in the order in which they come off, and how many are off */
  steps: Removal[];
  step: number | null;
  /** one assembly on the bench: its parts in the order in which they come off, and how many lots are off */
  bench: { key: string; lots: number[][]; n: number } | null;
  /** goes on by itself: 1 takes apart, -1 puts together */ playing: -1 | 0 | 1;
}
const NONE: ReadonlySet<string> = new Set();
const CLOSED: ExplodeState = {
  open: false,
  list: [],
  t: 0,
  goal: 0,
  spread: 0,
  fixed: NONE,
  hidden: NONE,
  focus: NONE,
  labels: true,
  steps: [],
  step: null,
  bench: null,
  playing: 0,
};
/** seconds for the whole way */
const TIME = 2.6;
/** and for one assembly, or one lot of parts, that goes on its own */
const ONE = 0.7;
export const SYSTEMS: [string, System[]][] = [
  ['Drive', ['engine', 'pistons', 'gearbox', 'drive', 'differential', 'wheels']],
  ['Steering', ['steering', 'suspension', 'wheels']],
  ['Suspension', ['suspension', 'wheels']],
  ['Gearbox', ['gearbox', 'pistons']],
  ['Electrics', ['electrics', 'engine']],
  ['Frame', ['chassis']],
];

export class Exploded {
  st = new Store<ExplodeState>(CLOSED);
  layer = new BrickLayer();
  private ed: Editor;
  private of = new Map<number, Assembly>();
  private parts: { id: number; p: Placed; color: number; a: Assembly; r: V3 }[] = [];
  private at = new Map<string, V3>();
  private dirty = true;
  private closing = false;
  private lodAt = 0;
  private ground = 0;
  private boxes = new Map<string, number[]>();
  private cs: Connection[] = [];
  /** how firmly an assembly is in its place now, 0…1; it glides there */ private held = new Map<string, number>();
  /** how far a part on the bench has gone, 0…1 */ private off = new Map<number, number>();
  constructor(ed: Editor) {
    this.ed = ed;
    this.layer.root.visible = false;
  }
  get open() {
    return this.st.state.open;
  }
  /** builds the picture and starts to take the model apart; false when there is nothing to take apart */
  start(): boolean {
    if (this.open) {
      this.closing = false;
      this.go(1);
      return true;
    }
    const m = this.ed.model;
    const bricks = [...m.bricks.values()].filter(b => !b.hide);
    const ps = placed(bricks, this.ed.lib);
    if (ps.length < 2) return false;
    const names = new Map(m.groups.map(g => [g.id, g.name]));
    const groups = new Map<number, string>();
    for (const b of bricks) if (b.g !== undefined && names.has(b.g)) groups.set(b.id, names.get(b.g)!);
    this.cs = findConnections(ps);
    const b = breakdown(ps, this.cs, groups);
    if (b.assemblies.length < 2) return false;
    this.of.clear();
    for (const a of b.assemblies) for (const i of a.parts) this.of.set(i, a);
    this.parts = ps.flatMap(p => {
      const a = this.of.get(p.id);
      return a ? [{ id: p.id, p, color: m.bricks.get(p.id)!.color, a, r: sub(xf(p.m, p.def.com), a.centre) }] : [];
    });
    this.closing = false;
    this.ground = this.ed.ground;
    this.layer.setEdges(this.ed.st.state.edges);
    this.held.clear();
    this.off.clear();
    this.st.set({ ...CLOSED, open: true, list: b.assemblies, labels: this.st.state.labels, steps: removals(b.assemblies, ps, this.cs) });
    this.layer.root.visible = true;
    this.ed.hideModel(true);
    this.draw();
    this.go(1);
    return true;
  }
  /** back together, then the building view returns */
  stop(now = false) {
    if (!this.open) return;
    if (now || !this.ed.fx.on) {
      this.end();
      return;
    }
    this.closing = true;
    this.off.clear();
    this.st.set({ hidden: NONE, focus: NONE, spread: 0, bench: null, step: null, playing: 0 });
    this.dirty = true;
    this.go(0);
    if (this.st.state.t === 0) this.end();
  }
  private end() {
    this.closing = false;
    this.cs = [];
    this.held.clear();
    this.off.clear();
    this.st.set({ ...CLOSED, labels: this.st.state.labels });
    this.layer.clear();
    this.layer.root.visible = false;
    this.of.clear();
    this.parts = [];
    this.at.clear();
    this.boxes.clear();
    this.ed.hideModel(false);
    this.ed.engine.invalidate();
  }
  /** animate to this state */
  go(goal: number) {
    this.st.set({ goal });
    if (!this.ed.fx.on) this.set(goal);
    this.frame(goal);
    this.ed.engine.invalidate();
  }
  /** put it there at once, for the slider */
  set(t: number) {
    this.st.set({ t, goal: t });
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  spread(v: number) {
    this.st.set({ spread: v });
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  private flip(k: 'fixed' | 'hidden' | 'focus', keys: string[], on?: boolean) {
    const s = new Set(this.st.state[k]);
    const v = on ?? !keys.every(i => s.has(i));
    for (const i of keys)
      if (v) s.add(i);
      else s.delete(i);
    this.st.set({ [k]: s } as Partial<ExplodeState>);
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  hide = (key: string) => this.flip('hidden', [key]);
  /** take off or put back one assembly */
  toggle(key: string) {
    this.flip('fixed', [key]);
    if (this.st.state.t === 0) this.go(1);
  }
  /** all at once, or one assembly at a time */
  stepwise(on: boolean) {
    if (!on) {
      this.st.set({ step: null, focus: NONE, playing: 0 });
      this.all();
      return;
    }
    this.st.set({ hidden: NONE, focus: NONE, spread: 0, bench: null, playing: 0 });
    this.off.clear();
    this.st.set({ t: 1, goal: 1 });
    this.toStep(0);
  }
  /** so many assemblies are off; the one that moved last is the one to look at */
  toStep(n: number) {
    const s = this.st.state;
    const step = Math.max(0, Math.min(s.steps.length, n));
    const gone = new Set(s.steps.slice(0, step).flatMap(x => [x.key, ...x.with]));
    this.st.set({ step, fixed: new Set(s.list.map(a => a.key).filter(k => !gone.has(k))) });
    this.dirty = true;
    if (!this.ed.fx.on) this.settle();
    this.frame(1);
    this.ed.engine.invalidate();
  }
  /** goes on by itself, to the end or back to the whole model */
  play(way: -1 | 0 | 1) {
    this.st.set({ playing: way });
    this.ed.engine.invalidate();
  }
  /** puts one assembly on the bench, to be taken apart part by part; null puts it back into the model */
  bench(key: string | null) {
    this.off.clear();
    const a = key && this.st.state.list.find(x => x.key === key);
    this.st.set({
      bench: a
        ? {
            key: a.key,
            lots: strip(
              a.parts,
              this.parts.map(x => x.p),
              this.cs,
            ),
            n: 0,
          }
        : null,
      focus: NONE,
      hidden: NONE,
      spread: 0,
      playing: 0,
    });
    this.dirty = true;
    this.frame(1);
    this.ed.engine.invalidate();
  }
  toLot(n: number) {
    const b = this.st.state.bench;
    if (!b) return;
    this.st.set({ bench: { ...b, n: Math.max(0, Math.min(b.lots.length, n)) } });
    if (!this.ed.fx.on) this.settle();
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  /** colours and numbers of these parts, the same ones together */
  lot(ids: number[]) {
    const mine = new Set(ids),
      out = new Map<string, { part: string; name: string; color: number; n: number }>();
    for (const x of this.parts)
      if (mine.has(x.id)) {
        const k = x.p.def.id + '/' + x.color;
        const e = out.get(k);
        if (e) e.n++;
        else out.set(k, { part: x.p.def.id, name: x.p.def.name, color: x.color, n: 1 });
      }
    return [...out.values()].sort((a, b) => b.n - a.n);
  }
  /** where everything is meant to be, at once */
  private settle() {
    const s = this.st.state;
    for (const a of s.list) this.held.set(a.key, s.fixed.has(a.key) ? 1 : 0);
    this.off.clear();
    if (s.bench) for (const i of s.bench.lots.slice(0, s.bench.n).flat()) this.off.set(i, 1);
  }
  /** glides towards it; true while something still moves */
  private glide(dt: number): boolean {
    const s = this.st.state,
      d = dt / ONE;
    let busy = false;
    const to = (v: number, goal: number) => (v < goal ? Math.min(goal, v + d) : Math.max(goal, v - d));
    for (const a of s.list) {
      const goal = s.fixed.has(a.key) ? 1 : 0,
        v = this.held.get(a.key) ?? 0;
      if (v === goal) continue;
      this.held.set(a.key, to(v, goal));
      busy = true;
    }
    if (s.bench)
      s.bench.lots.forEach((l, i) => {
        const goal = i < s.bench!.n ? 1 : 0;
        for (const id of l) {
          const v = this.off.get(id) ?? 0;
          if (v === goal) continue;
          this.off.set(id, to(v, goal));
          busy = true;
        }
      });
    return busy;
  }
  /** only these leave their place; the rest stays together */
  only(keys: string[]) {
    this.st.set(s => ({ fixed: new Set(s.list.map(a => a.key).filter(k => !keys.includes(k))) }));
    this.dirty = true;
    this.go(1);
  }
  all() {
    this.st.set({ fixed: NONE, hidden: NONE });
    this.dirty = true;
    this.go(1);
  }
  focus(keys: string[]) {
    const was = this.st.state.focus;
    const same = was.size === keys.length && keys.every(k => was.has(k));
    this.st.set({ focus: same ? NONE : new Set(keys) });
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  showAll() {
    this.st.set({ hidden: NONE, focus: NONE });
    this.dirty = true;
    this.ed.engine.invalidate();
  }
  system(l: System[]) {
    return this.st.state.list.filter(a => l.includes(a.system)).map(a => a.key);
  }
  /** what is under the pointer */
  pick(o: V3, d: V3): string | null {
    const s = this.st.state;
    if (s.bench) return null;
    const h = this.layer.pick(o, d, i => s.focus.size > 0 && !s.focus.has(this.of.get(i)!.key));
    return h ? this.of.get(h.id)!.key : null;
  }
  private place(t: number) {
    const s = this.st.state;
    const soft = new Map([...this.held].map(([k, v]) => [k, v * v * (3 - 2 * v)]));
    return offsets(s.list, t, soft, 1 + s.spread * 0.8);
  }
  /** a part that is off the assembly on the bench lies around it, on the side it was on */
  private aside(x: Exploded['parts'][0], v: number): V3 {
    const e = v * v * (3 - 2 * v),
      n = Math.hypot(x.r[0], x.r[2]) || 1;
    const far = this.reach + 60;
    return [((x.r[0] / n) * far - x.r[0] * 0.3) * e, x.r[1] * 0.4 * e, ((x.r[2] / n) * far - x.r[2] * 0.3) * e];
  }
  private move(x: Exploded['parts'][0], o: V3, spread: number): Mat {
    const m = x.p.m.slice() as Mat;
    for (let i = 0; i < 3; i++) m[i] += o[i] + x.r[i] * spread * 0.8;
    return m;
  }
  private reach = 0;
  private measureBench() {
    const k = this.st.state.bench?.key;
    this.reach = 0;
    if (k) for (const x of this.parts) if (x.a.key === k) this.reach = Math.max(this.reach, Math.hypot(x.r[0], x.r[2]));
  }
  private draw() {
    const s = this.st.state;
    const bench = s.bench?.key;
    this.measureBench();
    this.at = this.place(s.t);
    const k = s.spread * Math.min(1, s.t * 1.5);
    this.boxes.clear();
    let low = -Infinity;
    for (const x of this.parts) {
      const key = x.a.key;
      if (s.hidden.has(key) || (bench && key !== bench)) {
        this.layer.remove(x.id);
        continue;
      }
      const m = this.move(x, this.at.get(key)!, k);
      const gone = bench ? (this.off.get(x.id) ?? 0) : 0;
      if (gone) {
        const o = this.aside(x, gone);
        for (let i = 0; i < 3; i++) m[i] += o[i];
      }
      this.layer.set(x.id, x.p.def, s.focus.size && !s.focus.has(key) ? GHOST : x.color, m);
      const b = this.layer.entries.get(x.id)!.bb;
      low = Math.max(low, b[4]);
      const q = this.boxes.get(key);
      if (!q) this.boxes.set(key, [...b]);
      else
        for (let i = 0; i < 3; i++) {
          q[i] = Math.min(q[i], b[i]);
          q[i + 3] = Math.max(q[i + 3], b[i + 3]);
        }
    }
    // what drops out below needs room above the floor
    this.ed.floor.y = -Math.max(this.ground, Number.isFinite(low) ? low : this.ground) * LDU;
  }
  /** middle of an assembly as it is drawn now */
  centre(key: string): V3 | null {
    const b = this.boxes.get(key);
    return b ? [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2] : null;
  }
  /** corners of the boxes of the assemblies once they have arrived at `t` */
  private corners(t: number) {
    this.measureBench();
    const s = this.st.state,
      at = this.place(t),
      k = s.spread * Math.min(1, t * 1.5);
    const boxes = new Map<string, THREE.Box3>();
    for (const x of this.parts) {
      const key = x.a.key;
      if (s.hidden.has(key) || (s.bench && s.bench.key !== key)) continue;
      const m = this.move(x, at.get(key)!, k);
      // on the bench there has to be room for the parts around it
      if (s.bench) {
        const o = this.aside(x, 1);
        for (let i = 0; i < 3; i++) m[i] += o[i];
      }
      const b = aabb(m, x.p.def.bb);
      const box = boxes.get(key) ?? boxes.set(key, new THREE.Box3()).get(key)!;
      box.expandByPoint(v3.set(b[0], -b[1], -b[2]).multiplyScalar(LDU));
      box.expandByPoint(v3.set(b[3], -b[4], -b[5]).multiplyScalar(LDU));
    }
    return [...boxes.values()].flatMap(b =>
      [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)),
    );
  }
  frame(t = this.st.state.goal, dir?: THREE.Vector3) {
    const now = this.held;
    // as it will be when everything has arrived
    this.held = new Map(this.st.state.list.map(a => [a.key, this.st.state.fixed.has(a.key) ? 1 : 0]));
    const e = this.ed.engine,
      l = this.corners(t);
    this.held = now;
    if (!l.length) return;
    const s = new THREE.Box3().setFromPoints(l).getBoundingSphere(new THREE.Sphere());
    e.fitSun(s.center, Math.max(10, s.radius));
    e.fit(l, dir, 1.25);
  }
  /** once per frame while the view is open */
  tick(dt: number, now: number) {
    const s = this.st.state;
    if (!s.open) return;
    if (s.t !== s.goal) {
      const d = dt / TIME;
      const t = s.t < s.goal ? Math.min(s.goal, s.t + d) : Math.max(s.goal, s.t - d * 1.25);
      this.st.set({ t });
      this.dirty = true;
      this.ed.engine.invalidate();
      if (t === 0 && this.closing) {
        this.end();
        return;
      }
    }
    const moving = this.glide(dt);
    if (moving) {
      this.dirty = true;
      this.ed.engine.invalidate();
    } else if (s.playing) {
      const [n, all] = s.bench ? [s.bench.n, s.bench.lots.length] : [s.step ?? 0, s.step === null ? 0 : s.steps.length];
      const next = n + s.playing;
      if (next < 0 || next > all) this.st.set({ playing: 0 });
      else if (s.bench) this.toLot(next);
      else this.toStep(next);
    }
    if (this.dirty) {
      this.dirty = false;
      this.draw();
      this.ed.engine.invalidate();
    }
    if (now - this.lodAt > 250) {
      this.lodAt = now;
      this.layer.updateLod(this.ed.engine.camera, this.ed.engine.height, this.ed.engine.budget);
    }
  }
  dispose() {
    this.layer.dispose();
  }
}
const v3 = new THREE.Vector3();
