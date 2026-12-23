/**
 * The model taken apart into its assemblies, in the building view. Works on a picture of its own: the document is never
 * touched, and closing the view puts everything back exactly where it was.
 */
import * as THREE from 'three';
import type { Editor } from './editor.ts';
import { BrickLayer, LDU } from '../../render/bricks.ts';
import { GHOST } from '../../render/colors.ts';
import { breakdown, offsets, type Assembly, type System } from '../../core/analysis/assemblies.ts';
import { findConnections, type Placed } from '../../core/connect/connect.ts';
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
};
/** seconds for the whole way */
const TIME = 2.6;
export const SYSTEMS: [string, System[]][] = [
  ['Drive', ['engine', 'drive', 'differential', 'wheels']],
  ['Steering', ['steering', 'suspension', 'wheels']],
  ['Suspension', ['suspension', 'wheels']],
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
    const b = breakdown(ps, findConnections(ps), groups);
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
    this.st.set({ ...CLOSED, open: true, list: b.assemblies, labels: this.st.state.labels });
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
    this.st.set({ hidden: NONE, focus: NONE, spread: 0 });
    this.dirty = true;
    this.go(0);
    if (this.st.state.t === 0) this.end();
  }
  private end() {
    this.closing = false;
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
    const h = this.layer.pick(o, d, i => s.focus.size > 0 && !s.focus.has(this.of.get(i)!.key));
    return h ? this.of.get(h.id)!.key : null;
  }
  private place(t: number) {
    const s = this.st.state;
    return offsets(s.list, t, s.fixed, 1 + s.spread * 0.8);
  }
  private move(x: Exploded['parts'][0], o: V3, spread: number): Mat {
    const m = x.p.m.slice() as Mat;
    for (let i = 0; i < 3; i++) m[i] += o[i] + x.r[i] * spread * 0.8;
    return m;
  }
  private draw() {
    const s = this.st.state;
    this.at = this.place(s.t);
    const k = s.spread * Math.min(1, s.t * 1.5);
    this.boxes.clear();
    let low = -Infinity;
    for (const x of this.parts) {
      const key = x.a.key;
      if (s.hidden.has(key)) {
        this.layer.remove(x.id);
        continue;
      }
      const m = this.move(x, this.at.get(key)!, k);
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
    const s = this.st.state,
      at = this.place(t),
      k = s.spread * Math.min(1, t * 1.5);
    const boxes = new Map<string, THREE.Box3>();
    for (const x of this.parts) {
      const key = x.a.key;
      if (s.hidden.has(key)) continue;
      const b = aabb(this.move(x, at.get(key)!, k), x.p.def.bb);
      const box = boxes.get(key) ?? boxes.set(key, new THREE.Box3()).get(key)!;
      box.expandByPoint(v3.set(b[0], -b[1], -b[2]).multiplyScalar(LDU));
      box.expandByPoint(v3.set(b[3], -b[4], -b[5]).multiplyScalar(LDU));
    }
    return [...boxes.values()].flatMap(b =>
      [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)),
    );
  }
  frame(t = this.st.state.goal, dir?: THREE.Vector3) {
    const e = this.ed.engine,
      l = this.corners(t);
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
