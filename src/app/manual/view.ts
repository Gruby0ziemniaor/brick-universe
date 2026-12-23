/** Shows one building step in the 3D view; new parts drop into place. */
import * as THREE from 'three';
import type { Engine } from '../../render/engine.ts';
import { BrickLayer, LDU, Overlay } from '../../render/bricks.ts';
import { Floor, gradient } from '../editor/floor.ts';
import { curve } from '../editor/landing.ts';
import { aabb } from '../../core/math.ts';
import { side, type Item } from './side.ts';
export class StepView {
  private e: Engine;
  private root = new THREE.Group();
  private layer = new BrickLayer();
  private hot = new Overlay('#ff8a00', 0.1, true);
  private floor = new Floor();
  private shown = new Set<number>();
  private fall: { items: Item[]; t: number } | null = null;
  private framed = '';
  private keep: { p: THREE.Vector3; t: THREE.Vector3; left: any; bg: any };
  motion = true;
  onLand?: () => void;
  private dirTurned = false;
  low = 0;
  constructor(e: Engine) {
    this.e = e;
    const c = e.controls;
    this.keep = { p: e.camera.position.clone(), t: c.target.clone(), left: c.mouseButtons.LEFT, bg: null };
    this.root.add(this.layer.root, this.hot.root, this.floor.root);
    e.scene.add(this.root);
    c.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    c.touches.ONE = THREE.TOUCH.ROTATE;
    c.enabled = true;
    e.scene.fog = null;
    e.scene.environmentIntensity = 0.62;
    e.hemi.intensity = 0.6;
    e.sun.intensity = 2.4;
    e.onFrame.add(this.frame);
    e.offset(185, 24);
  }
  private wall: THREE.Texture | null = null;
  theme(dark: boolean) {
    this.wall?.dispose();
    this.e.scene.background = this.wall = dark ? gradient('#2c3540', '#161b21') : gradient('#f6f8fa', '#cfd8e0');
    this.floor.theme(dark);
    this.e.invalidate();
  }
  /** `scope` frames the camera: the same scope keeps the view the person has chosen */
  show(items: Item[], fresh: Set<number>, scope: string, drop: boolean) {
    this.land();
    const want = new Set(items.map(i => i.id));
    for (const id of this.shown) if (!want.has(id)) this.layer.remove(id);
    for (const i of items) if (!this.shown.has(i.id)) this.layer.set(i.id, i.def, i.color, i.m);
    this.shown = want;
    const on = items.filter(i => fresh.has(i.id));
    this.hot.show(on);
    this.hot.strength(1);
    const b = new THREE.Box3();
    let floor = -Infinity;
    for (const i of items) {
      const q = aabb(i.m, i.def.bb);
      floor = Math.max(floor, q[4]);
      b.expandByPoint(new THREE.Vector3(q[0] * LDU, -q[4] * LDU, -q[5] * LDU));
      b.expandByPoint(new THREE.Vector3(q[3] * LDU, -q[1] * LDU, -q[2] * LDU));
    }
    this.floor.y = Number.isFinite(floor) ? -floor * LDU : 0;
    const c = b.getCenter(new THREE.Vector3()),
      s = b.getSize(new THREE.Vector3());
    this.floor.center(c.x, c.z);
    this.e.fitSun(c, Math.max(4, s.length() * 0.6));
    const d = side(items, fresh);
    const turned = d[0] < 0;
    if (scope !== this.framed || turned !== this.dirTurned || !this.inView(b)) {
      this.e.frame(b, scope !== this.framed || turned !== this.dirTurned ? new THREE.Vector3(...d) : undefined, this.framed !== '');
      this.framed = scope;
      this.dirTurned = turned;
    }
    if (drop && this.motion && on.length) {
      this.fall = { items: on, t: 0 };
      this.frame(0);
    }
    this.e.invalidate();
  }
  private inView(b: THREE.Box3) {
    const s = b.getBoundingSphere(new THREE.Sphere());
    const c = this.e.camera;
    const d = c.position.distanceTo(s.center);
    const r = s.radius / d;
    const f = Math.sin((c.fov * Math.PI) / 360) * Math.min(1, c.aspect);
    return s.center.clone().project(c).length() < 1.3 && r < f * 1.05 && r > f * 0.35;
  }
  private frame = (dt: number) => {
    const f = this.fall;
    if (!f) return;
    f.t += Math.min(dt, 0.05);
    const n = f.items.length,
      gap = Math.min(0.06, 0.45 / n);
    let busy = false;
    f.items.forEach((i, k) => {
      const u = (f.t - k * gap) / 0.38;
      if (u < 1) busy = true;
      const { up } = curve(Math.max(0, u));
      this.layer.set(i.id, i.def, i.color, [i.m[0], i.m[1] - up * 70, i.m[2], ...i.m.slice(3)]);
    });
    this.e.invalidate();
    if (!busy) {
      this.land();
      this.onLand?.();
    }
  };
  private land() {
    const f = this.fall;
    this.fall = null;
    if (f) for (const i of f.items) if (this.shown.has(i.id)) this.layer.set(i.id, i.def, i.color, i.m);
    this.e.invalidate();
  }
  get moving() {
    return !!this.fall;
  }
  dispose() {
    if (this.e.scene.background === this.wall) this.e.scene.background = null;
    this.wall?.dispose();
    this.wall = null;
    this.e.offset(0, 0);
    const c = this.e.controls;
    this.fall = null;
    this.e.onFrame.delete(this.frame);
    this.layer.dispose();
    this.hot.clear();
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.parent === this.floor.root) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.root.removeFromParent();
    c.mouseButtons.LEFT = this.keep.left;
    c.touches.ONE = null as any;
    this.e.camera.position.copy(this.keep.p);
    c.target.copy(this.keep.t);
  }
}
