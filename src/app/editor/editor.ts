/** The manual building mode: selection, placement with connection snapping, transforms, painting, measuring. */
import * as THREE from 'three';
import type { Engine } from '../../render/engine.ts';
import { BrickLayer, LDU, Overlay, type Hit } from '../../render/bricks.ts';
import type { PartsLibrary } from '../../core/parts/library.ts';
import { modelBounds, placed, type Brick, type Group, type Change, type ControlBinding, type Model } from '../../core/model/model.ts';
import { SceneIndex, snap, type Held, type SnapResult } from '../../core/connect/snap.ts';
import type { Connection } from '../../core/connect/connect.ts';
import { placesFor, taken } from '../../core/connect/suggest.ts';
import { mirrorBrick } from '../../core/model/mirror.ts';
import { alignMoves, type Side } from '../../core/model/align.ts';
import { aabb, at, axisAngle, dot, IDENT, inv, mul, norm, rm, rotAbout, sub, type Mat, type V3 } from '../../core/math.ts';
import { Store } from '../store.ts';
import { Floor, gradient } from './floor.ts';
import { Landing } from './landing.ts';
import { Exploded } from './explode.ts';

export type Tool = 'select' | 'place' | 'paint' | 'erase' | 'pick' | 'measure';
export interface EditorState {
  tool: Tool;
  selection: Set<number>;
  hover: number | null;
  color: number;
  part: string | null;
  grid: number;
  rot: number;
  mirror: '' | 'x' | 'z';
  xray: boolean;
  count: number;
  version: number;
  hidden: number;
  canUndo: string;
  canRedo: string;
  held: { kind: SnapResult['kind']; connections: number; clash: boolean } | null;
  /** how many free points of the model the held parts could join; null while they are being counted */ places: number | null;
  measure: { a: V3; b: V3 | null } | null;
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  edges: boolean;
  missing: string[];
}
type Say = (text: string, kind?: 'info' | 'warn' | 'error') => void;
const ROT0 = IDENT.slice(3);
/** so many places are pointed out at most */
const SPOTS = 4000;

/** points are drawn as discs */
function round(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.arc(16, 16, 14, 0, 7);
  g.fill();
  return new THREE.CanvasTexture(c);
}

export class Editor {
  st = new Store<EditorState>({
    tool: 'select',
    selection: new Set(),
    hover: null,
    color: 4,
    part: null,
    grid: 20,
    rot: 90,
    mirror: '',
    xray: false,
    count: 0,
    version: 0,
    hidden: 0,
    canUndo: '',
    canRedo: '',
    held: null,
    places: null,
    measure: null,
    box: null,
    edges: true,
    missing: [],
  });
  layer = new BrickLayer();
  index = new SceneIndex();
  floor = new Floor();
  active = false;
  say: Say = () => {};
  model: Model;
  engine: Engine;
  lib: PartsLibrary;
  onChange?: () => void;
  private group = new THREE.Group();
  private ghost = new BrickLayer();
  private draft = new BrickLayer();
  fx!: Landing;
  /** the model taken apart into assemblies */ exploded!: Exploded;
  private oSel = new Overlay('#ffc83d', 0.2);
  private oHover = new Overlay('#ffffff', 0.08, false);
  private oErr = new Overlay('#ff4d4f', 0.35);
  private oHeld = new Overlay('#46d38a', 0.18, false);
  private line: THREE.Line;
  private dots: THREE.Points;
  private spots: THREE.Points;
  private open: V3[] = [];
  private search: Iterator<void> | null = null;
  private held: Held[] = [];
  private heldBricks: Omit<Brick, 'id'>[] = [];
  private heldControls: (Omit<ControlBinding, 'brick'> & { index: number })[] = [];
  private heldGroups: Group[] = [];
  private R = ROT0;
  private focus = 0;
  private moving: number[] | null = null;
  private result: SnapResult | null = null;
  private ptr = {
    x: 0,
    y: 0,
    down: null as null | { x: number; y: number; hit: Hit | null; button: number; add: boolean; copy: boolean },
    dirty: false,
    inside: false,
  };
  private off?: () => void;
  private groundY = 0;
  private bgDark: THREE.Texture | null = null;
  private bgLight: THREE.Texture | null = null;
  private selDirty = true;
  private lodAt = 0;
  private marquee = false;

  constructor(engine: Engine, lib: PartsLibrary, model: Model) {
    this.engine = engine;
    this.lib = lib;
    this.model = model;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.line = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: '#4cc3ff', depthTest: false, transparent: true, toneMapped: false }),
    );
    this.line.frustumCulled = false;
    this.line.renderOrder = 9;
    this.line.visible = false;
    const d = new THREE.BufferGeometry();
    d.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 400), 3));
    this.dots = new THREE.Points(
      d,
      new THREE.PointsMaterial({
        size: 9,
        sizeAttenuation: false,
        color: '#b9ffd9',
        map: round(),
        depthTest: false,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      }),
    );
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    this.dots.renderOrder = 8;
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * SPOTS), 3));
    this.spots = new THREE.Points(
      q,
      new THREE.PointsMaterial({
        size: 6,
        sizeAttenuation: false,
        color: '#46d38a',
        map: round(),
        alphaTest: 0.4,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
      }),
    );
    this.spots.frustumCulled = false;
    this.spots.visible = false;
    this.spots.renderOrder = 7;
    this.draft.root.visible = false;
    this.fx = new Landing(this.layer, lib);
    this.exploded = new Exploded(this);
    this.group.add(
      this.fx.root,
      this.floor.root,
      this.layer.root,
      this.draft.root,
      this.exploded.layer.root,
      this.ghost.root,
      this.oSel.root,
      this.oHover.root,
      this.oErr.root,
      this.oHeld.root,
      this.line,
      this.dots,
      this.spots,
    );
    this.ghost.edges = true;
    this.ghost.shadows = false;
    this.bind();
    this.setModel(model);
  }
  // ---- document -------------------------------------------------------------
  setModel(m: Model) {
    this.exploded.stop(true);
    this.cancel();
    this.fx.finish();
    this.off?.();
    this.model = m;
    this.layer.clear();
    this.index.clear();
    const missing = new Set<string>();
    for (const b of m.bricks.values()) if (!this.put(b) && !this.lib.has(b.part)) missing.add(b.part);
    this.off = m.on((c, dir) => this.changed(c, dir));
    this.st.set({ selection: new Set(), hover: null, measure: null, missing: [...missing] });
    this.line.visible = false;
    this.sync();
    this.refreshGround();
  }
  private put(b: Brick): boolean {
    this.fx.forget(b.id);
    const def = this.lib.get(b.part);
    if (!def) {
      this.fetchLater(b.part);
      return false;
    }
    if (b.hide) {
      this.layer.remove(b.id);
      this.index.remove(b.id);
      return true;
    }
    this.layer.set(b.id, def, b.color, b.m);
    this.index.add({ id: b.id, def, m: b.m });
    return true;
  }
  private wanted = new Set<string>();
  /** parts that exist but are not in memory yet (rare ones) are loaded and then shown */
  private fetchLater(part: string) {
    if (!this.lib.has(part) || this.wanted.has(part)) return;
    this.wanted.add(part);
    if (this.wanted.size === 1)
      queueMicrotask(() => {
        const l = [...this.wanted];
        void this.lib
          .ensure(l)
          .catch(e => this.say((e as Error).message, 'error'))
          .then(() => {
            this.wanted.clear();
            const got = new Set(l.filter(i => this.lib.get(i)));
            for (const b of this.model.bricks.values()) if (got.has(b.part)) this.put(b);
            this.refreshGround();
            this.sync();
          });
      });
  }
  private drop(id: number) {
    this.fx.forget(id);
    this.layer.remove(id);
    this.index.remove(id);
  }
  private changed(c: Change, dir: 1 | -1) {
    this.exploded.stop(true);
    for (const b of (dir > 0 ? c.removed : c.added) ?? []) this.drop(b.id);
    for (const b of (dir > 0 ? c.added : c.removed) ?? []) this.put(b);
    for (const x of c.changed ?? []) this.put(dir > 0 ? x.after : x.before);
    const sel = new Set([...this.st.state.selection].filter(i => this.model.bricks.has(i)));
    this.st.set({ selection: sel });
    this.oErr.clear();
    this.refreshGround();
    this.sync();
    this.onChange?.();
  }
  private sync() {
    const m = this.model;
    let hidden = 0;
    for (const b of m.bricks.values()) if (b.hide) hidden++;
    this.st.set({
      count: m.bricks.size,
      version: m.version,
      hidden,
      canUndo: m.undoStack.at(-1)?.label ?? '',
      canRedo: m.redoStack.at(-1)?.label ?? '',
    });
    this.selDirty = true;
    this.engine.invalidate();
  }
  private refreshGround() {
    let y = -Infinity,
      x0 = Infinity,
      x1 = -Infinity,
      z0 = Infinity,
      z1 = -Infinity,
      y0 = Infinity;
    for (const [, b] of this.index.boxes) {
      y = Math.max(y, b[4]);
      y0 = Math.min(y0, b[1]);
      x0 = Math.min(x0, b[0]);
      x1 = Math.max(x1, b[3]);
      z0 = Math.min(z0, b[2]);
      z1 = Math.max(z1, b[5]);
    }
    this.groundY = Number.isFinite(y) ? y : 0;
    this.floor.y = -this.groundY * LDU;
    const c = Number.isFinite(x0)
      ? new THREE.Vector3(((x0 + x1) / 2) * LDU, (-(y + y0) / 2) * LDU, (-(z0 + z1) / 2) * LDU)
      : new THREE.Vector3();
    this.floor.center(c.x, c.z);
    const r = Number.isFinite(x0) ? (Math.hypot(x1 - x0, y - y0, z1 - z0) / 2) * LDU : 10;
    this.engine.fitSun(c, Math.max(10, r));
  }
  activate(dark: boolean) {
    this.active = true;
    this.engine.scene.add(this.group);
    this.engine.continuous = false;
    this.engine.controls.enabled = true;
    this.engine.scene.fog = null;
    this.engine.scene.environmentIntensity = 0.62;
    this.engine.hemi.intensity = 0.55;
    this.engine.sun.intensity = 2.5;
    this.engine.camera.near = 0.1;
    this.engine.camera.updateProjectionMatrix();
    this.theme(dark);
    this.refreshGround();
  }
  deactivate() {
    this.exploded.stop(true);
    this.cancel();
    this.fx.finish();
    this.active = false;
    this.group.removeFromParent();
  }
  theme(dark: boolean) {
    this.bgDark ??= gradient('#2b333d', '#12161b');
    this.bgLight ??= gradient('#f4f7fa', '#cfd8e1');
    if (this.active) this.engine.scene.background = dark ? this.bgDark : this.bgLight;
    this.floor.theme(dark);
    this.engine.invalidate();
  }
  dispose() {
    this.off?.();
    this.deactivate();
    this.unbind();
    this.layer.dispose();
    this.ghost.dispose();
    this.draft.dispose();
    this.exploded.dispose();
    this.fx.dispose();
  }

  /** shows an unfinished AI model in place of the real one; null brings the model back. `changed` are the parts of it to point out; the camera then stays where it is. */
  preview(items: { part: string; color: number; m: Mat }[] | null, changed?: { part: string; m: Mat }[]) {
    if (!items) {
      this.draft.clear();
      this.draft.root.visible = false;
      this.layer.root.visible = true;
      this.oSel.clear();
      this.selDirty = true;
      this.floor.y = -this.groundY * LDU;
      this.engine.invalidate();
      return;
    }
    this.exploded.stop(true);
    this.cancel();
    this.layer.root.visible = false;
    this.oSel.clear();
    this.draft.root.visible = true;
    let y = -Infinity;
    items.forEach((b, i) => {
      const def = this.lib.get(b.part);
      if (def) {
        this.draft.set(i, def, b.color, b.m);
        y = Math.max(y, aabb(b.m, def.bd)[4]);
      }
    });
    for (const id of [...this.draft.entries.keys()]) if (id >= items.length) this.draft.remove(id);
    if (Number.isFinite(y)) this.floor.y = -y * LDU;
    if (changed) {
      this.oErr.clear();
      this.oSel.show(
        changed.flatMap((b, id) => {
          const def = this.lib.get(b.part);
          return def ? [{ id, def, m: b.m }] : [];
        }),
      );
      this.engine.invalidate();
      return;
    }
    const box = new THREE.Box3();
    for (const e of this.draft.entries.values()) {
      box.expandByPoint(new THREE.Vector3(e.bb[0], -e.bb[1], -e.bb[2]).multiplyScalar(LDU));
      box.expandByPoint(new THREE.Vector3(e.bb[3], -e.bb[4], -e.bb[5]).multiplyScalar(LDU));
    }
    const s = box.getBoundingSphere(new THREE.Sphere());
    this.engine.fitSun(s.center, Math.max(10, s.radius));
    this.engine.frame(box);
    this.engine.invalidate();
  }
  /** height of the floor under the model, LDU, down is positive */
  get ground() {
    return this.groundY;
  }
  /** for a view that shows a picture of its own in place of the model */
  hideModel(v: boolean) {
    if (v) {
      this.cancel();
      this.fx.finish();
      this.setTool('select');
      this.select([]);
      this.oSel.clear();
      this.oHover.clear();
      this.oErr.clear();
      this.line.visible = false;
      this.st.set({ hover: null, measure: null });
    }
    this.layer.root.visible = !v;
    if (!v) this.refreshGround();
    this.selDirty = true;
    this.engine.invalidate();
  }
  get previewing() {
    return this.draft.root.visible && this.draft.entries.size > 0;
  }

  /** screen position of a model point, relative to the view */
  project(p: V3): { x: number; y: number; front: boolean } {
    const v = new THREE.Vector3(p[0] * LDU, -p[1] * LDU, -p[2] * LDU).project(this.engine.camera);
    return { x: ((v.x + 1) / 2) * this.engine.width, y: ((1 - v.y) / 2) * this.engine.height, front: v.z < 1 };
  }

  // ---- queries --------------------------------------------------------------
  selected() {
    return [...this.st.state.selection].map(i => this.model.bricks.get(i)!).filter(Boolean);
  }
  bounds(ids?: Iterable<number>): number[] {
    return modelBounds(placed(ids ? [...ids].map(i => this.model.bricks.get(i)!).filter(Boolean) : this.model.bricks.values(), this.lib));
  }
  worldBox(ids?: Iterable<number>): THREE.Box3 {
    const b = this.bounds(ids);
    const x = new THREE.Box3();
    if (b[0] === b[3] && b[1] === b[4]) return x;
    x.expandByPoint(new THREE.Vector3(b[0], -b[1], -b[2]).multiplyScalar(LDU));
    x.expandByPoint(new THREE.Vector3(b[3], -b[4], -b[5]).multiplyScalar(LDU));
    return x;
  }
  frame(sel = true) {
    if (this.exploded.open) return this.exploded.frame();
    const s = this.st.state.selection;
    this.engine.frame(this.worldBox(sel && s.size ? s : undefined));
  }
  view(v: 'front' | 'back' | 'left' | 'right' | 'top' | 'iso') {
    const d = {
      front: [0, 0.12, 1],
      back: [0, 0.12, -1],
      left: [1, 0.12, 0],
      right: [-1, 0.12, 0],
      top: [0.001, 1, 0.02],
      iso: [0.75, 0.6, 1],
    }[v];
    if (this.exploded.open) return this.exploded.frame(undefined, new THREE.Vector3(...(d as V3)));
    this.engine.frame(this.worldBox(this.st.state.selection.size ? this.st.state.selection : undefined), new THREE.Vector3(...(d as V3)));
  }
  private expand(id: number, single: boolean): number[] {
    const g = this.model.bricks.get(id)?.g;
    if (single || g === undefined || !this.model.groups.some(x => x.id === g)) return [id];
    return [...this.model.bricks.values()].filter(b => b.g === g && !b.hide).map(b => b.id);
  }
  /** hinge between the selection and the rest of the model, when all links lie on one axis */
  hinge(): { p: V3; axis: V3; kind: string } | null {
    const s = this.st.state.selection;
    if (!s.size || s.size === this.model.bricks.size || s.size > 1500) return null;
    let h: Connection | null = null;
    for (const id of s) {
      const p = this.index.parts.get(id);
      if (!p) continue;
      for (const c of this.index.connections(p)) {
        if (s.has(c.a) && s.has(c.b)) continue;
        if (c.dof === 'fixed') return null;
        if (!h) h = c;
        else {
          const w = sub(c.p, h.p);
          if (Math.abs(dot(h.axis, c.axis)) < 0.999 || norm(sub(w, h.axis.map(v => v * dot(w, h!.axis)) as V3)) > 1) return null;
        }
      }
    }
    return h ? { p: h.p, axis: h.axis, kind: h.kind } : null;
  }
  turnHinge(deg: number) {
    const h = this.hinge();
    if (!h) return;
    this.transform(m => rotAbout(m, h.p, h.axis, (deg * Math.PI) / 180), 'Turn joint');
  }

  // ---- actions --------------------------------------------------------------
  select(ids: Iterable<number>, mode: 'set' | 'add' | 'toggle' = 'set') {
    const s = mode === 'set' ? new Set<number>() : new Set(this.st.state.selection);
    for (const i of ids)
      if (mode === 'toggle' && s.has(i)) s.delete(i);
      else s.add(i);
    this.st.set({ selection: s });
    this.selDirty = true;
    this.engine.invalidate();
  }
  selectAll() {
    this.select([...this.model.bricks.values()].filter(b => !b.hide && !b.lock).map(b => b.id));
  }
  selectConnected() {
    const s = new Set(this.st.state.selection),
      q = [...s];
    while (q.length) {
      const p = this.index.parts.get(q.pop()!);
      if (p)
        for (const c of this.index.connections(p))
          for (const i of [c.a, c.b])
            if (!s.has(i)) {
              s.add(i);
              q.push(i);
            }
    }
    this.select(s);
  }
  selectSame(what: 'part' | 'color') {
    const k = new Set(this.selected().map(b => b[what]));
    this.select([...this.model.bricks.values()].filter(b => k.has(b[what]) && !b.hide).map(b => b.id));
  }
  undo() {
    this.cancel();
    const l = this.model.undo();
    if (l) this.say('Undid: ' + l);
  }
  redo() {
    this.cancel();
    const l = this.model.redo();
    if (l) this.say('Redid: ' + l);
  }
  remove() {
    const ids = [...this.st.state.selection].filter(i => !this.model.bricks.get(i)?.lock);
    if (ids.length) this.removeIds(ids);
  }
  private removeIds(ids: number[]) {
    const l = ids
      .map(i => this.model.bricks.get(i)!)
      .flatMap(b => {
        const def = b && !b.hide ? this.lib.get(b.part) : undefined;
        return def ? [{ def, color: b.color, m: b.m }] : [];
      });
    this.model.remove(ids);
    this.fx.leave(l);
    this.engine.invalidate();
  }
  private land(ids: number[], h?: number) {
    this.fx.land(
      ids.flatMap(i => {
        const e = this.layer.entries.get(i);
        return e ? [{ id: i, m: e.m, def: e.def }] : [];
      }),
      h,
    );
    this.engine.invalidate();
  }
  /** the finished model builds itself, brick by brick */
  assemble(done?: () => void) {
    this.exploded.stop(true);
    this.frame(false);
    this.fx.assemble(
      [...this.layer.entries].map(([id, e]) => ({ id, m: e.m, def: e.def, bottom: e.bb[4] })),
      done,
    );
    this.engine.invalidate();
  }
  /** apply a transform to the selection as one undo step */
  transform(f: (m: Mat) => Mat, label: string) {
    const l = this.selected().filter(b => !b.lock);
    if (l.length) this.model.update(new Map(l.map(b => [b.id, { m: f(b.m) }])), label);
  }
  nudge(d: V3) {
    this.transform(m => [m[0] + d[0], m[1] + d[1], m[2] + d[2], ...m.slice(3)], 'Move');
  }
  /** the selected parts share an edge or a middle; groups move as a whole */
  align(axis: 0 | 1 | 2, side: Side) {
    const l = this.selected().filter(b => !b.lock && this.lib.get(b.part));
    const moves = alignMoves(
      l.map(b => ({ id: b.id, def: this.lib.must(b.part), m: b.m, g: b.g })),
      axis,
      side,
    );
    if (!moves.size) return false;
    const at = (id: number, d: V3) => {
      const m = this.model.bricks.get(id)!.m;
      return [m[0] + d[0], m[1] + d[1], m[2] + d[2], ...m.slice(3)];
    };
    this.model.update(new Map([...moves].map(([id, d]) => [id, { m: at(id, d) }])), 'Align');
    return true;
  }
  rotate(axis: 0 | 1 | 2, deg = this.st.state.rot) {
    const a: V3 = [0, 0, 0];
    a[axis] = 1;
    const r = axisAngle(a, (deg * Math.PI) / 180).map(v => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) + 0 : v));
    if (this.held.length) {
      this.R = rm(r, this.R);
      this.ptr.dirty = true;
      this.engine.invalidate();
      return;
    }
    const l = this.selected();
    if (!l.length) return;
    const h = this.hinge();
    const b = this.bounds(l.map(x => x.id));
    let o: V3 = l.length === 1 ? [l[0].m[0], l[0].m[1], l[0].m[2]] : [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    if (h && Math.abs(h.axis[axis]) > 0.99) o = h.p;
    else if (l.length > 1) o = o.map(v => Math.round(v / 10) * 10) as V3;
    this.transform(m => rotAbout(m, o, a, (deg * Math.PI) / 180), 'Rotate');
  }
  paint(color: number) {
    this.st.set({ color });
    if (this.held.length && !this.moving) {
      this.heldBricks = this.heldBricks.map(b => ({ ...b, color }));
      this.showHeld();
    }
    const l = this.selected().filter(b => b.color !== color);
    if (l.length && this.st.state.tool === 'select' && !this.held.length)
      this.model.update(new Map(l.map(b => [b.id, { color }])), 'Paint');
  }
  group_() {
    const s = [...this.st.state.selection];
    if (s.length > 1) {
      this.model.group(s, 'Group ' + (this.model.groups.length + 1));
      this.say(`Grouped ${s.length} bricks`);
    }
  }
  ungroup() {
    const s = [...this.st.state.selection];
    if (s.some(i => this.model.bricks.get(i)?.g !== undefined)) this.model.ungroup(s);
  }
  hide() {
    const l = [...this.st.state.selection];
    if (l.length) {
      this.model.update(new Map(l.map(i => [i, { hide: true }])), 'Hide');
      this.select([]);
    }
  }
  isolate() {
    const s = this.st.state.selection;
    if (s.size)
      this.model.update(
        new Map([...this.model.bricks.values()].filter(b => !s.has(b.id) && !b.hide).map(b => [b.id, { hide: true }])),
        'Isolate',
      );
  }
  unhide() {
    const l = [...this.model.bricks.values()].filter(b => b.hide);
    if (l.length) this.model.update(new Map(l.map(b => [b.id, { hide: undefined }])), 'Show all');
  }
  lock(v: boolean) {
    this.model.update(new Map([...this.st.state.selection].map(i => [i, { lock: v || undefined }])), v ? 'Lock' : 'Unlock');
  }
  clip(): { bricks: Omit<Brick, 'id'>[]; controls: (Omit<ControlBinding, 'brick'> & { index: number })[] } {
    const l = this.selected();
    const at_ = new Map(l.map((b, i) => [b.id, i]));
    return {
      bricks: l.map(({ id: _, g: _g, hide: _h, lock: _l, ...b }) => b),
      controls: this.model.controls.filter(c => at_.has(c.brick)).map(({ brick, ...c }) => ({ ...c, index: at_.get(brick)! })),
    };
  }
  /** the selected parts, or the whole model, with their groups and controls */
  take(all = false): { bricks: Omit<Brick, 'id'>[]; groups: Group[]; controls: (Omit<ControlBinding, 'brick'> & { index: number })[] } {
    const l = all ? [...this.model.bricks.values()] : this.selected();
    const at_ = new Map(l.map((b, i) => [b.id, i])),
      used = new Set(l.map(b => b.g));
    return {
      bricks: l.map(({ id: _, hide: _h, lock: _l, ...b }) => ({ ...b, m: b.m.slice() })),
      groups: this.model.groups.filter(g => used.has(g.id)).map(g => ({ ...g })),
      controls: this.model.controls.filter(c => at_.has(c.brick)).map(({ brick, ...c }) => ({ ...c, index: at_.get(brick)! })),
    };
  }
  copy() {
    const c = this.clip();
    if (!c.bricks.length) return;
    clipboard = c;
    void navigator.clipboard?.writeText(JSON.stringify({ brickUniverse: 1, ...c })).catch(() => {});
    this.say(`Copied ${c.bricks.length} brick${c.bricks.length > 1 ? 's' : ''}`);
  }
  async paste() {
    let c = clipboard;
    try {
      const j = JSON.parse(await navigator.clipboard.readText());
      if (j.brickUniverse && Array.isArray(j.bricks)) c = j;
    } catch {
      /* use the internal clipboard */
    }
    if (c) {
      await this.lib.ensure(c.bricks.map(b => b.part));
      this.holdBricks(c.bricks, c.controls);
    }
  }
  duplicate() {
    const c = this.clip();
    if (c.bricks.length) this.holdBricks(c.bricks, c.controls);
  }
  mirrorSelection(axis: 'x' | 'z') {
    const l = this.selected();
    if (!l.length) return;
    const a = axis === 'x' ? 0 : 2;
    const b = this.bounds(l.map(x => x.id));
    const all = this.bounds();
    const side = Math.abs(b[a] - all[a]) < Math.abs(b[a + 3] - all[a + 3]) ? (all[a] + all[a + 3]) / 2 : (all[a] + all[a + 3]) / 2;
    const plane = l.length === this.model.bricks.size ? b[a + 3] + 20 : side;
    const out: Omit<Brick, 'id'>[] = [];
    let bad = 0;
    for (const { id: _, g: _g, ...x } of l) {
      const m = mirrorBrick(this.lib, x, a, plane);
      if (m) out.push(m);
      else bad++;
    }
    if (out.length) this.select(this.model.add(out, 'Mirror'));
    if (bad) this.say(`${bad} part${bad > 1 ? 's have' : ' has'} no mirrored version and ${bad > 1 ? 'were' : 'was'} left out`, 'warn');
  }
  showErrors(ids: Iterable<number>) {
    this.oErr.show(placed([...ids].map(i => this.model.bricks.get(i)!).filter(Boolean), this.lib));
    this.engine.invalidate();
  }
  clearErrors() {
    this.oErr.clear();
    this.engine.invalidate();
  }

  // ---- holding and placing --------------------------------------------------
  setTool(tool: Tool) {
    if (tool !== 'place') this.cancel();
    this.st.set({ tool, hover: null });
    if (tool === 'measure') this.st.set({ measure: null });
    this.line.visible = false;
    this.selDirty = true;
    this.engine.invalidate();
  }
  async hold(part: string) {
    const miss = await this.lib.ensure([part]);
    if (miss.length) {
      this.say(`Part ${part} is not in the verified database`, 'error');
      return;
    }
    this.holdBricks([{ part, color: this.st.state.color, m: IDENT.slice() }], [], true);
    this.st.set({ part });
  }
  holdBricks(
    bricks: Omit<Brick, 'id'>[],
    controls: (Omit<ControlBinding, 'brick'> & { index: number })[] = [],
    keepR = false,
    groups: Group[] = [],
  ) {
    this.exploded.stop(true);
    this.cancel();
    const b = modelBounds(
      bricks.flatMap((x, i) => {
        const def = this.lib.get(x.part);
        return def ? [{ id: i, def, m: x.m }] : [];
      }),
    );
    const o: Mat =
      bricks.length === 1 ? at(bricks[0].m[0], bricks[0].m[1], bricks[0].m[2]) : at((b[0] + b[3]) / 2, b[4], (b[2] + b[5]) / 2);
    const io = inv(o);
    this.heldBricks = bricks.map(x => ({ ...x, m: mul(io, x.m) }));
    this.heldControls = controls;
    this.heldGroups = groups;
    if (!keepR) this.R = ROT0;
    this.focus = bricks.length === 1 ? 0 : -1;
    this.held = this.heldBricks.map(x => ({ def: this.lib.must(x.part), m: x.m }));
    this.moving = null;
    this.st.set({ tool: 'place', hover: null });
    this.findPlaces();
    this.selDirty = true;
    this.ptr.dirty = true;
    this.engine.invalidate();
  }
  private startMove(hit: Hit) {
    const ids = [...this.st.state.selection].filter(i => !this.model.bricks.get(i)!.lock);
    if (!ids.length) return;
    const f = this.model.bricks.get(hit.id)!;
    const io = inv(at(f.m[0], f.m[1], f.m[2]));
    const l = ids.map(i => this.model.bricks.get(i)!);
    this.moving = ids;
    this.R = ROT0;
    this.heldBricks = l.map(({ id: _, ...x }) => ({ ...x, m: mul(io, x.m) }));
    this.held = this.heldBricks.map(x => ({ def: this.lib.must(x.part), m: x.m }));
    this.focus = Math.max(0, ids.indexOf(hit.id));
    for (const i of ids) this.drop(i);
    this.findPlaces();
    this.selDirty = true;
    this.ptr.dirty = true;
  }
  /** Looks for all free points the held parts could join. A little in every picture, so that the pointer never waits. */
  private findPlaces() {
    this.open = [];
    this.spots.visible = false;
    this.st.set({ places: null });
    this.search = this.held.length && this.held.length <= 60 ? this.places() : null;
  }
  private *places(): Generator<void> {
    const pos = this.spots.geometry.getAttribute('position') as THREE.BufferAttribute;
    const show = () => {
      this.spots.geometry.setDrawRange(0, this.open.length);
      pos.needsUpdate = true;
      this.spots.visible = this.open.length > 0;
      this.ptr.dirty = true;
      this.engine.invalidate();
    };
    let since = performance.now();
    for (const p of [...this.index.parts.values()]) {
      for (const q of placesFor(this.held, [p], taken(this.index.connections(p)))) {
        if (this.open.length >= SPOTS) break;
        pos.setXYZ(this.open.length, q[0] * LDU, -q[1] * LDU, -q[2] * LDU);
        this.open.push(q);
      }
      if (performance.now() - since > 6) {
        show();
        yield;
        since = performance.now();
      }
    }
    show();
    this.st.set({ places: this.open.length });
  }
  /** shows a part where it would go, without adding it; null takes it away */
  private aside = -1;
  tryOut(f: { part: string; color: number; m: Mat; instead?: number } | null) {
    if (this.held.length) return;
    // the part it would stand for steps aside meanwhile
    const away = this.model.bricks.get(this.aside);
    if (away) this.put(away);
    this.aside = f?.instead ?? -1;
    if (this.aside >= 0) this.layer.remove(this.aside);
    this.ghost.clear();
    this.oHeld.clear();
    const def = f && this.lib.get(f.part);
    if (f && def) {
      this.ghost.set(0, def, f.color, f.m);
      this.oHeld.color('#46d38a');
      this.oHeld.show([{ def, m: f.m }]);
    }
    this.engine.invalidate();
  }
  cancel() {
    if (!this.fx) return;
    if (this.moving)
      for (const i of this.moving) {
        const b = this.model.bricks.get(i);
        if (b) this.put(b);
      }
    this.moving = null;
    this.held = [];
    this.heldBricks = [];
    this.heldControls = [];
    this.heldGroups = [];
    this.result = null;
    this.ghost.clear();
    this.oHeld.clear();
    this.dots.visible = this.spots.visible = false;
    this.search = null;
    this.selDirty = true;
    if (this.st.state.tool === 'place') this.st.set({ tool: 'select' });
    this.st.set({ held: null });
    this.engine.invalidate();
  }
  private showHeld() {
    const r = this.result;
    if (!r) return;
    this.heldBricks.forEach((b, i) => this.ghost.set(i, this.held[i].def, b.color, mul(r.m, b.m)));
    this.oHeld.color(r.clash ? '#ff4d4f' : r.kind === 'connector' ? '#46d38a' : '#ffc83d');
    if (this.held.length <= 400) this.oHeld.show(this.held.map(h => ({ def: h.def, m: mul(r.m, h.m) })));
    this.st.set({ held: { kind: r.kind, connections: r.connections, clash: r.clash } });
  }
  private rayLdu() {
    const r = this.engine.ray(this.ptr.x, this.ptr.y);
    const o: V3 = [r.origin.x / LDU, -r.origin.y / LDU, -r.origin.z / LDU],
      d: V3 = [r.direction.x, -r.direction.y, -r.direction.z];
    return { o, d };
  }
  private aim(): { hit: Hit | null; p: V3; n: V3; ground: boolean } | null {
    const { o, d } = this.rayLdu();
    const hit = this.layer.pick(o, d);
    if (hit) return { hit, p: hit.p, n: hit.n, ground: false };
    if (Math.abs(d[1]) < 1e-5) return null;
    const t = (this.groundY - o[1]) / d[1];
    if (t <= 0 || t > 60000) return null;
    return { hit: null, p: [o[0] + d[0] * t, this.groundY, o[2] + d[2] * t], n: [0, d[1] > 0 ? -1 : 1, 0], ground: true };
  }
  private updateHeld() {
    const a = this.aim();
    if (!a) return;
    this.result = snap(this.index, this.held, this.R, a, { focus: this.focus, grid: this.st.state.grid, ground: this.groundY });
    if (this.result.rotated) {
      /* keep the suggested turn only while it fits */
    }
    this.showHeld();
    this.showDots(a.p);
  }
  /** the places close to the pointer show through the model */
  private showDots(p: V3) {
    const l = this.open.filter(q => norm(sub(q, p)) < 46).slice(0, 400);
    const pos = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute;
    l.forEach((q, i) => pos.setXYZ(i, q[0] * LDU, -q[1] * LDU, -q[2] * LDU));
    this.dots.geometry.setDrawRange(0, l.length);
    pos.needsUpdate = true;
    this.dots.visible = l.length > 0;
  }
  private commitHeld(force: boolean) {
    this.updateHeld();
    const r = this.result;
    if (!r) return false;
    if (r.clash && !force) {
      this.say('That would overlap another part. Hold Alt to place it anyway.', 'warn');
      return false;
    }
    const ms = this.heldBricks.map(b => mul(r.m, b.m));
    if (this.moving) {
      const ids = this.moving;
      this.moving = null;
      this.held = [];
      this.ghost.clear();
      this.oHeld.clear();
      this.dots.visible = this.spots.visible = false;
      this.search = null;
      this.st.set({ held: null });
      for (const i of ids) this.put(this.model.bricks.get(i)!);
      const same = ids.every((id, i) => this.model.bricks.get(id)!.m.every((v, k) => Math.abs(v - ms[i][k]) < 1e-3));
      if (!same) this.model.update(new Map(ids.map((id, i) => [id, { m: ms[i] }])), 'Move');
      this.land(ids, 9);
      this.selDirty = true;
      return true;
    }
    const items = this.heldBricks.map((b, i) => ({ ...b, m: ms[i] }));
    if (this.st.state.mirror && this.model.bricks.size) {
      const a = this.st.state.mirror === 'x' ? 0 : 2;
      for (const b of [...items]) {
        const m = mirrorBrick(this.lib, b, a, 0);
        if (!m) {
          this.say('This part has no mirrored version', 'warn');
          continue;
        }
        if (Math.abs(m.m[0] - b.m[0]) + Math.abs(m.m[2] - b.m[2]) > 1) items.push(m);
      }
    }
    const ids = this.model.add(items, items.length > 1 ? `Add ${items.length} bricks` : 'Add brick', {
      controls: this.heldControls,
      ...(this.heldGroups.length ? { groups: this.heldGroups } : {}),
    });
    this.land(ids);
    if (this.heldBricks.length > 1) {
      this.cancel();
      this.select(ids);
    } else {
      this.R = r.m.slice(3);
      this.findPlaces();
      this.ptr.dirty = true;
    }
    return true;
  }

  // ---- input ----------------------------------------------------------------
  private el() {
    return this.engine.renderer.domElement;
  }
  private bind() {
    const e = this.el();
    const h = e.parentElement!;
    h.addEventListener('pointerdown', this.down, true);
    window.addEventListener('pointermove', this.move);
    window.addEventListener('pointerup', this.up);
    e.addEventListener('pointerleave', this.leave);
    e.addEventListener('contextmenu', this.menu);
    e.addEventListener('dblclick', this.dbl);
    this.engine.onFrame.add(this.tick);
  }
  private unbind() {
    const e = this.el();
    e.parentElement?.removeEventListener('pointerdown', this.down, true);
    window.removeEventListener('pointermove', this.move);
    window.removeEventListener('pointerup', this.up);
    e.removeEventListener('pointerleave', this.leave);
    e.removeEventListener('contextmenu', this.menu);
    e.removeEventListener('dblclick', this.dbl);
    this.engine.onFrame.delete(this.tick);
  }
  private menu = (e: Event) => e.preventDefault();
  private leave = () => {
    this.ptr.inside = false;
    this.st.set({ hover: null });
    this.selDirty = true;
  };
  private down = (e: PointerEvent) => {
    if (!this.active || (this.previewing && e.button === 0) || e.target !== this.el()) return;
    this.el().focus();
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    const s = this.st.state;
    const c = this.engine.controls;
    if (this.exploded.open) {
      c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      this.ptr.down = { x: e.clientX, y: e.clientY, hit: null, button: e.button, add: false, copy: false };
      return;
    }
    c.mouseButtons.LEFT = null as any;
    if (e.button !== 0) {
      this.ptr.down = { x: e.clientX, y: e.clientY, hit: null, button: e.button, add: false, copy: false };
      return;
    }
    const hit = this.held.length ? null : (this.aim()?.hit ?? null);
    this.ptr.down = { x: e.clientX, y: e.clientY, hit, button: 0, add: e.shiftKey, copy: e.ctrlKey || e.metaKey };
    if (s.tool === 'select' && !hit && !e.shiftKey) c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    this.marquee = s.tool === 'select' && !hit && e.shiftKey;
  };
  private move = (e: PointerEvent) => {
    if (!this.active) return;
    this.ptr.x = e.clientX;
    this.ptr.y = e.clientY;
    this.ptr.inside = e.target === this.el();
    this.ptr.dirty = true;
    const d = this.ptr.down;
    if (this.exploded.open) return;
    if (this.held.length || this.ptr.inside) this.engine.invalidate(1);
    if (!d || d.button !== 0) return;
    if (this.marquee) {
      this.st.set({ box: { x0: d.x, y0: d.y, x1: e.clientX, y1: e.clientY } });
      return;
    }
    if (this.st.state.tool === 'select' && d.hit && !this.held.length && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) {
      const ids = this.expand(d.hit.id, e.altKey);
      if (!this.st.state.selection.has(d.hit.id)) this.select(ids, d.add ? 'add' : 'set');
      if (d.copy) {
        this.duplicate();
        this.ptr.down = null;
      } else this.startMove(d.hit);
    }
  };
  private up = (e: PointerEvent) => {
    if (!this.active) return;
    const d = this.ptr.down;
    this.ptr.down = null;
    if (!d) return;
    const still = Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5;
    const s = this.st.state;
    if (this.exploded.open) {
      if (still && d.button === 0) {
        const { o, d: dir } = this.rayLdu();
        const k = this.exploded.pick(o, dir);
        this.exploded.focus(k ? [k] : []);
      }
      return;
    }
    if (d.button === 2) {
      if (still && (this.held.length || s.tool !== 'select')) {
        this.cancel();
        this.setTool('select');
      }
      return;
    }
    if (d.button !== 0) return;
    if (this.marquee) {
      this.marquee = false;
      const b = s.box;
      this.st.set({ box: null });
      if (b) this.boxSelect(b, d.add);
      return;
    }
    if (this.moving) {
      if (!this.commitHeld(e.altKey)) this.cancel();
      return;
    }
    if (this.held.length) {
      if (still) this.commitHeld(e.altKey);
      return;
    }
    if (!still && s.tool !== 'erase' && s.tool !== 'paint') return;
    const hit = d.hit;
    if (s.tool === 'select') {
      if (hit) this.select(this.expand(hit.id, e.altKey), d.add || d.copy ? 'toggle' : 'set');
      else if (!d.add) this.select([]);
    } else if (s.tool === 'paint' && hit) {
      const ids = this.expand(hit.id, !e.shiftKey).filter(i => this.model.bricks.get(i)!.color !== s.color);
      if (ids.length) this.model.update(new Map(ids.map(i => [i, { color: s.color }])), 'Paint');
    } else if (s.tool === 'erase' && hit) {
      if (this.model.bricks.get(hit.id)?.lock) this.say('That brick is locked', 'warn');
      else this.removeIds([hit.id]);
    } else if (s.tool === 'pick' && hit) {
      const b = this.model.bricks.get(hit.id)!;
      this.st.set({ color: b.color, part: b.part });
      this.R = b.m.slice(3);
      const R = this.R;
      void this.hold(b.part).then(() => {
        this.R = R;
      });
    } else if (s.tool === 'measure') {
      const p = this.measurePoint();
      if (p) {
        const m = s.measure;
        this.st.set({ measure: !m || m.b ? { a: p, b: null } : { a: m.a, b: p } });
        this.drawMeasure(p);
      }
    }
  };
  private dbl = () => {
    if (!this.active || this.held.length || this.exploded.open) return;
    const h = this.aim()?.hit;
    if (h && this.st.state.tool === 'select') this.select([h.id]);
  };
  /** nearest connection point within reach of the pointer, else the surface point itself */
  private measurePoint(): V3 | null {
    const a = this.aim();
    if (!a) return null;
    let best: V3 | null = null,
      bd = 9;
    for (const g of ['M', 'F'] as const)
      for (const w of this.index.con.near(a.p, 9, g)) {
        const d = norm(sub(w.p, a.p));
        if (d < bd) {
          bd = d;
          best = w.p;
        }
      }
    if (best) return best;
    if (a.hit) {
      const b = this.index.boxes.get(a.hit.id)!;
      return a.p.map((v, i) => (Math.abs(v - b[i]) < 5 ? b[i] : Math.abs(v - b[i + 3]) < 5 ? b[i + 3] : v)) as V3;
    }
    return a.p.map((v, i) => (i === 1 ? v : Math.round(v / 10) * 10)) as V3;
  }
  private drawMeasure(to: V3) {
    const m = this.st.state.measure;
    if (!m) {
      this.line.visible = false;
      return;
    }
    const p = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const b = m.b ?? to;
    p.setXYZ(0, m.a[0] * LDU, -m.a[1] * LDU, -m.a[2] * LDU);
    p.setXYZ(1, b[0] * LDU, -b[1] * LDU, -b[2] * LDU);
    p.needsUpdate = true;
    this.line.visible = true;
    this.engine.invalidate();
  }
  private boxSelect(b: { x0: number; y0: number; x1: number; y1: number }, add_: boolean) {
    const r = this.el().getBoundingClientRect();
    const lo = [Math.min(b.x0, b.x1) - r.left, Math.min(b.y0, b.y1) - r.top],
      hi = [Math.max(b.x0, b.x1) - r.left, Math.max(b.y0, b.y1) - r.top];
    const v = new THREE.Vector3();
    const ids: number[] = [];
    for (const [id, x] of this.index.boxes) {
      v.set(((x[0] + x[3]) / 2) * LDU, (-(x[1] + x[4]) / 2) * LDU, (-(x[2] + x[5]) / 2) * LDU).project(this.engine.camera);
      const sx = ((v.x + 1) / 2) * r.width,
        sy = ((1 - v.y) / 2) * r.height;
      if (v.z < 1 && sx >= lo[0] && sx <= hi[0] && sy >= lo[1] && sy <= hi[1]) ids.push(id);
    }
    this.select(ids, add_ ? 'add' : 'set');
  }
  /** Returns true when the key was used. */
  key(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    const c = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase(),
      g = this.st.state.grid;
    if (this.exploded.open) {
      const v = { '1': 'front', '2': 'left', '3': 'top', '4': 'iso', '5': 'back', '6': 'right' } as const;
      if (c || !(k === 'escape' || k === 'f' || k in v)) return false;
      if (k === 'escape') this.exploded.stop();
      else if (k === 'f') this.frame();
      else this.view(v[k as keyof typeof v]);
      return true;
    }
    const has = this.st.state.selection.size > 0 || this.held.length > 0;
    if (c) {
      const m: Record<string, () => void> = {
        z: () => (e.shiftKey ? this.redo() : this.undo()),
        y: () => this.redo(),
        a: () => this.selectAll(),
        c: () => this.copy(),
        v: () => void this.paste(),
        d: () => this.duplicate(),
        g: () => (e.shiftKey ? this.ungroup() : this.group_()),
        x: () => {
          this.copy();
          this.remove();
        },
      };
      if (m[k]) {
        m[k]();
        return true;
      }
      return false;
    }
    if (k === 'escape') {
      if (this.held.length) this.cancel();
      else if (this.st.state.tool !== 'select') this.setTool('select');
      else this.select([]);
      return true;
    }
    if ((k === 'r' || k === 't' || k === 'y') && has) {
      this.rotate(k === 'r' ? 1 : k === 't' ? 0 : 2, (e.shiftKey ? -1 : 1) * this.st.state.rot);
      return true;
    }
    const tools: Record<string, Tool> = { v: 'select', p: 'paint', e: 'erase', i: 'pick', m: 'measure' };
    if (tools[k] && !e.altKey) {
      this.setTool(tools[k]);
      return true;
    }
    if (k === 'delete' || k === 'backspace') {
      this.remove();
      return true;
    }
    if (k === 'f') {
      this.frame();
      return true;
    }
    if (k === 'l') {
      this.selectConnected();
      return true;
    }
    if (k === 'h') {
      if (e.altKey) this.unhide();
      else this.hide();
      return true;
    }
    const views: Record<string, any> = { '1': 'front', '2': 'left', '3': 'top', '4': 'iso', '5': 'back', '6': 'right' };
    if (views[k]) {
      this.view(views[k]);
      return true;
    }
    if (this.held.length === 0 && this.st.state.selection.size) {
      const f = this.screenAxes();
      const m: Record<string, V3> = {
        arrowleft: f.right.map(v => -v * g) as V3,
        arrowright: f.right.map(v => v * g) as V3,
        arrowup: f.fwd.map(v => v * g) as V3,
        arrowdown: f.fwd.map(v => -v * g) as V3,
        pageup: [0, -(e.shiftKey ? 24 : 8), 0],
        pagedown: [0, e.shiftKey ? 24 : 8, 0],
      };
      if (m[k]) {
        this.nudge(m[k]);
        return true;
      }
    }
    return false;
  }
  /** model axes that best match right and away on screen */
  private screenAxes(): { right: V3; fwd: V3 } {
    const f = new THREE.Vector3();
    this.engine.camera.getWorldDirection(f);
    const x = f.x,
      z = -f.z;
    const fwd: V3 = Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0, 0] : [0, 0, Math.sign(z) || 1];
    return { fwd, right: [-(-fwd[2]) * 1 + 0, 0, -fwd[0] + 0] as V3 };
  }
  private tick = (dt: number, now: number) => {
    if (!this.active) return;
    if (this.exploded.open) {
      this.exploded.tick(dt, now);
      return;
    }
    if (this.fx.update(now)) this.engine.invalidate();
    if (this.search?.next().done) this.search = null;
    const s = this.st.state;
    if (this.ptr.dirty) {
      this.ptr.dirty = false;
      if (this.held.length && (this.ptr.inside || this.moving || !this.result)) this.updateHeld();
      else if (!this.held.length && this.ptr.inside && !this.ptr.down) {
        const { o, d } = this.rayLdu();
        const h = this.layer.pick(o, d)?.id ?? null;
        if (h !== s.hover) {
          this.st.set({ hover: h });
          this.selDirty = true;
        }
        if (s.tool === 'measure' && s.measure && !s.measure.b) {
          const p = this.measurePoint();
          if (p) this.drawMeasure(p);
        }
      }
    }
    if (this.selDirty) {
      this.selDirty = false;
      const sel = [...s.selection].filter(i => !this.moving?.includes(i));
      this.oSel.show(
        placed(
          sel
            .slice(0, 6000)
            .map(i => this.model.bricks.get(i)!)
            .filter(b => b && !b.hide),
          this.lib,
        ),
      );
      const h = this.st.state.hover;
      const col = s.tool === 'erase' ? '#ff4d4f' : s.tool === 'paint' ? '#46d38a' : '#ffffff';
      this.oHover.color(col);
      this.oHover.show(
        h !== null && this.model.bricks.has(h) && !this.held.length
          ? placed(
              this.expand(h, s.tool !== 'select')
                .slice(0, 800)
                .map(i => this.model.bricks.get(i)!),
              this.lib,
            )
          : [],
      );
      this.engine.invalidate();
    }
    if (now - this.lodAt > 250) {
      this.lodAt = now;
      (this.previewing ? this.draft : this.layer).updateLod(this.engine.camera, this.engine.height, this.engine.budget);
    }
  };
  setEdges(v: boolean) {
    this.layer.setEdges(v);
    this.exploded.layer.setEdges(v);
    this.st.set({ edges: v });
    this.engine.invalidate();
  }
}
let clipboard: ReturnType<Editor['clip']> | null = null;
