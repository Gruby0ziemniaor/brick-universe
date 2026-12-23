/** A second, small renderer for part thumbnails, project previews and manual pages. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BrickLayer, LDU, Overlay } from './bricks.ts';
import type { PartDef, PartsLibrary } from '../core/parts/library.ts';
import type { Mat } from '../core/math.ts';
export interface Shot {
  def: PartDef;
  color: number;
  m: Mat;
  hot?: boolean;
}
export class Offscreen {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera();
  private layer = new BrickLayer();
  private hot = new Overlay('#ff8a00', 0.12, true);
  private sun = new THREE.DirectionalLight('#fff', 2.3);
  constructor() {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.setPixelRatio(1);
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    pm.dispose();
    this.scene.environmentIntensity = 0.75;
    this.layer.shadows = false;
    this.scene.add(this.layer.root, this.hot.root, this.sun, new THREE.HemisphereLight('#fff', '#aaa', 0.5));
  }
  /** draw bricks from a direction, fitted to the image; `fit` keeps the framing of a larger set */
  draw(
    items: Shot[],
    w: number,
    h: number,
    o: { dir?: [number, number, number]; fit?: Shot[]; bg?: string; pad?: number } = {},
  ): HTMLCanvasElement {
    const keep = new Set<number>();
    items.forEach((s, i) => {
      this.layer.set(i, s.def, s.color, s.m);
      keep.add(i);
    });
    for (const id of [...this.layer.entries.keys()]) if (!keep.has(id)) this.layer.remove(id);
    this.hot.show(items.filter(s => s.hot));
    const dir = new THREE.Vector3(...(o.dir ?? [0.75, 0.62, 1])).normalize();
    const c = this.cam;
    c.up.set(0, 1, 0);
    c.position.copy(dir).multiplyScalar(100);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    const v = new THREE.Vector3();
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const s of o.fit ?? items)
      for (let k = 0; k < 8; k++) {
        const p = [s.def.bb[k & 1 ? 3 : 0], s.def.bb[k & 2 ? 4 : 1], s.def.bb[k & 4 ? 5 : 2]];
        const m = s.m;
        v.set(
          (m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[0]) * LDU,
          -(m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[1]) * LDU,
          -(m[9] * p[0] + m[10] * p[1] + m[11] * p[2] + m[2]) * LDU,
        ).applyMatrix4(c.matrixWorldInverse);
        b[0] = Math.min(b[0], v.x);
        b[1] = Math.min(b[1], v.y);
        b[2] = Math.min(b[2], v.z);
        b[3] = Math.max(b[3], v.x);
        b[4] = Math.max(b[4], v.y);
        b[5] = Math.max(b[5], v.z);
      }
    if (!Number.isFinite(b[0])) b.splice(0, 6, -1, -1, -101, 1, 1, -99);
    const pad = 1 + (o.pad ?? 0.06) * 2;
    const cx = (b[0] + b[3]) / 2,
      cy = (b[1] + b[4]) / 2;
    const H = Math.max((b[4] - b[1]) * pad, ((b[3] - b[0]) * pad * h) / w, 0.2);
    const W = (H * w) / h;
    c.left = cx - W / 2;
    c.right = cx + W / 2;
    c.top = cy + H / 2;
    c.bottom = cy - H / 2;
    c.near = -b[5] - 5;
    c.far = -b[2] + 5;
    c.updateProjectionMatrix();
    {
      /* from the side of the viewer, so flat faces do not mirror the light */ const right = new THREE.Vector3(0, 1, 0).cross(dir);
      if (right.lengthSq() < 0.01) right.set(1, 0, 0);
      right.normalize();
      const up = dir.clone().cross(right).normalize();
      this.sun.position.copy(dir).addScaledVector(right, -0.55).addScaledVector(up, 1.25);
    }
    this.scene.background = o.bg ? new THREE.Color(o.bg) : null;
    this.r.setSize(w, h, false);
    this.r.setClearColor(0, 0);
    this.r.render(this.scene, c);
    return this.r.domElement;
  }
  url(items: Shot[], w: number, h: number, o: Parameters<Offscreen['draw']>[3] & { type?: string; q?: number } = {}) {
    return this.draw(items, w, h, o).toDataURL(o.type ?? 'image/png', o.q);
  }
}
let one: Offscreen | null = null,
  refused: Error | null = null;
/** the shared picture maker; a computer that cannot do it is asked only once */
export const offscreen = () => {
  if (refused) throw refused;
  try {
    return (one ??= new Offscreen());
  } catch (e) {
    refused = e as Error;
    throw e;
  }
};

/** Queue of part thumbnails, rendered a few per frame and kept as images. */
export class Thumbs {
  private done = new Map<string, string>();
  private wait = new Map<string, Set<() => void>>();
  private lib: PartsLibrary;
  private busy = false;
  constructor(lib: PartsLibrary) {
    this.lib = lib;
  }
  get(id: string, color: number): string | undefined {
    return this.done.get(id + '|' + color);
  }
  request(id: string, color: number, cb: () => void): () => void {
    const k = id + '|' + color;
    if (this.done.has(k)) {
      cb();
      return () => {};
    }
    const s = this.wait.get(k) ?? this.wait.set(k, new Set()).get(k)!;
    s.add(cb);
    if (!this.busy) {
      this.busy = true;
      requestAnimationFrame(this.pump);
    }
    return () => {
      s.delete(cb);
      if (!s.size) this.wait.delete(k);
    };
  }
  private pump = async () => {
    const t = performance.now();
    const next = [...this.wait.keys()].slice(0, 24);
    if (!next.length) {
      this.busy = false;
      return;
    }
    try {
      await this.lib.ensure(next.map(k => k.split('|')[0]));
    } catch {
      /* shown as unavailable */
    }
    for (const k of next) {
      const cbs = this.wait.get(k);
      if (!cbs) continue;
      const [id, c] = k.split('|');
      const def = this.lib.get(id);
      let url = '';
      if (def)
        try {
          const flat = def.bb[4] - def.bb[1] < 0.4 * Math.max(def.bb[3] - def.bb[0], def.bb[5] - def.bb[2]);
          url = offscreen().url([{ def, color: +c, m: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }], 144, 144, {
            dir: flat ? [0.6, 0.95, 1] : [0.75, 0.62, 1],
          });
        } catch {
          url = '';
        }
      this.done.set(k, url);
      this.wait.delete(k);
      if (this.done.size > 2500) this.done.delete(this.done.keys().next().value!);
      for (const f of cbs) f();
      if (performance.now() - t > 24) break;
    }
    setTimeout(() => requestAnimationFrame(this.pump), 0);
  };
}
