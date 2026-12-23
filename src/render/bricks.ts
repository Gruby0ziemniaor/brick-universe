/**
 * Draws bricks as GPU instances: one batch per part and colour, so models with thousands of elements
 * need only a few hundred draw calls. Small or distant batches switch to simplified meshes.
 */
import * as THREE from 'three';
import type { PartDef } from '../core/parts/library.ts';
import { aabb, xdi, xfi, unit, xd, xf, type Mat, type V3 } from '../core/math.ts';
import { brickMaterial, edgeMaterial, GHOST } from './colors.ts';
import { partBVH, partGeometry } from './partmesh.ts';

/** LDraw units (Y down) to world centimetres (Y up) */
export const LDU = 0.04;
export const TO_WORLD = new THREE.Matrix4().makeScale(LDU, -LDU, -LDU);
export function mat4(m: Mat, out = new THREE.Matrix4()) {
  return out.set(m[3], m[4], m[5], m[0], m[6], m[7], m[8], m[1], m[9], m[10], m[11], m[2], 0, 0, 0, 1);
}

interface Batch {
  key: string;
  def: PartDef;
  color: number;
  mesh: THREE.InstancedMesh;
  lines: THREE.LineSegments;
  ids: number[];
  cap: number;
  lod: boolean;
  box: THREE.Box3 | null;
}
interface Entry {
  b: Batch;
  i: number;
  def: PartDef;
  color: number;
  m: Mat;
  bb: number[];
}
export interface Hit {
  id: number;
  p: V3;
  n: V3;
  t: number;
}

function materials(def: PartDef, color: number, colours: number[]) {
  const l = colours.map(c => brickMaterial(c === 16 || c === 24 || color === GHOST ? color : c, !def.certified));
  return l.length === 1 ? l[0] : l;
}
/** three only instances meshes; a line set takes part once it carries the same instance fields */
function instancedLines(geo: THREE.BufferGeometry, mat: THREE.Material, matrix: THREE.InstancedBufferAttribute): THREE.LineSegments {
  const l = new THREE.LineSegments(geo, mat) as any;
  l.isInstancedMesh = true;
  l.instanceMatrix = matrix;
  l.instanceColor = null;
  l.morphTexture = null;
  l.count = 0;
  l.frustumCulled = false;
  l.raycast = () => {};
  return l;
}

export class BrickLayer {
  root = new THREE.Group();
  entries = new Map<number, Entry>();
  private batches = new Map<string, Batch>();
  edges = true;
  shadows = true;
  triangles = 0;
  drawn = 0;
  private dirtyBatches = new Set<Batch>();
  private world: boolean;
  /** world = true: instance matrices are given directly in world space (simulation) */
  constructor(world = false) {
    this.world = world;
    if (!world) {
      this.root.matrixAutoUpdate = false;
      this.root.matrix.copy(TO_WORLD);
      this.root.matrixWorldNeedsUpdate = true;
    }
  }

  set(id: number, def: PartDef, color: number, m: Mat) {
    let e = this.entries.get(id);
    if (e && (e.def !== def || e.color !== color)) {
      this.remove(id);
      e = undefined;
    }
    if (!e) {
      const b = this.batch(def, color);
      if (b.ids.length === b.cap) this.grow(b);
      e = { b, i: b.ids.length, def, color, m, bb: aabb(m, def.bb) };
      b.ids.push(id);
      this.entries.set(id, e);
      b.mesh.count = b.ids.length;
      (b.lines as any).count = b.ids.length;
    } else {
      e.m = m;
      e.bb = aabb(m, def.bb);
    }
    e.b.mesh.setMatrixAt(e.i, mat4(m, tmp));
    this.touch(e.b);
  }
  remove(id: number) {
    const e = this.entries.get(id);
    if (!e) return;
    const b = e.b;
    const last = b.ids.length - 1;
    if (e.i !== last) {
      const q = b.ids[last];
      b.mesh.getMatrixAt(last, tmp);
      b.mesh.setMatrixAt(e.i, tmp);
      b.ids[e.i] = q;
      this.entries.get(q)!.i = e.i;
    }
    b.ids.pop();
    b.mesh.count = b.ids.length;
    (b.lines as any).count = b.ids.length;
    this.entries.delete(id);
    this.touch(b);
    if (!b.ids.length) this.dropBatch(b);
  }
  /** direct world matrix, used every frame by the simulation view */
  setWorld(id: number, M: THREE.Matrix4) {
    const e = this.entries.get(id);
    if (e) {
      e.b.mesh.setMatrixAt(e.i, M);
      e.b.mesh.instanceMatrix.needsUpdate = true;
      e.b.box = null;
    }
  }
  clear() {
    for (const b of [...this.batches.values()]) this.dropBatch(b);
    this.entries.clear();
  }
  dispose() {
    this.clear();
    this.root.removeFromParent();
  }

  private touch(b: Batch) {
    b.mesh.instanceMatrix.needsUpdate = true;
    b.mesh.boundingSphere = null;
    b.box = null;
    this.dirtyBatches.add(b);
  }
  private batch(def: PartDef, color: number): Batch {
    const key = def.id + '|' + color;
    let b = this.batches.get(key);
    if (b) return b;
    const g = partGeometry(def);
    const cap = 4;
    const mesh = new THREE.InstancedMesh(g.geo, materials(def, color, g.colours) as THREE.Material, cap);
    mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = this.shadows && color !== GHOST;
    mesh.frustumCulled = false;
    if ((Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).transparent) mesh.renderOrder = 2;
    const lines = instancedLines(g.edges, edgeMaterial(color), mesh.instanceMatrix);
    lines.visible = this.edges;
    lines.renderOrder = 1;
    b = { key, def, color, mesh, lines, ids: [], cap, lod: false, box: null };
    this.batches.set(key, b);
    this.root.add(mesh, lines);
    return b;
  }
  private grow(b: Batch) {
    const cap = b.cap * 2;
    const n = new THREE.InstancedMesh(b.mesh.geometry, b.mesh.material, cap);
    n.instanceMatrix.array.set(b.mesh.instanceMatrix.array);
    n.count = b.ids.length;
    n.castShadow = b.mesh.castShadow;
    n.receiveShadow = b.mesh.receiveShadow;
    n.frustumCulled = b.mesh.frustumCulled;
    n.renderOrder = b.mesh.renderOrder;
    this.root.remove(b.mesh, b.lines);
    b.mesh.dispose();
    const l = instancedLines(b.lines.geometry, b.lines.material as THREE.Material, n.instanceMatrix);
    l.visible = b.lines.visible;
    l.renderOrder = 1;
    (l as any).count = b.ids.length;
    b.mesh = n;
    b.lines = l;
    b.cap = cap;
    this.root.add(n, l);
  }
  private dropBatch(b: Batch) {
    this.root.remove(b.mesh, b.lines);
    b.mesh.dispose();
    this.batches.delete(b.key);
    this.dirtyBatches.delete(b);
  }
  setEdges(v: boolean) {
    this.edges = v;
    for (const b of this.batches.values()) b.lines.visible = v;
  }
  setShadows(v: boolean) {
    this.shadows = v;
    for (const b of this.batches.values()) b.mesh.castShadow = b.mesh.receiveShadow = v && b.color !== GHOST;
  }

  /** choose the level of detail per batch from its size on screen, tighter when the scene is heavy */
  updateLod(camera: THREE.PerspectiveCamera, height: number, budget = 2.5e6) {
    let full = 0;
    for (const b of this.batches.values()) full += partGeometry(b.def).tris * b.ids.length;
    const heavy = Math.max(1, full / budget);
    const f = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.triangles = 0;
    this.drawn = 0;
    for (const b of this.batches.values()) {
      if (!b.box) {
        b.box = new THREE.Box3();
        const a = b.mesh.instanceMatrix.array;
        for (let i = 0; i < b.ids.length; i++) b.box.expandByPoint(v3.set(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]));
        if (!this.world) b.box.applyMatrix4(TO_WORLD);
      }
      const r = partGeometry(b.def).radius * LDU;
      const d = Math.max(0.5, b.box.distanceToPoint(camera.position) - r);
      const px = (2 * r * f) / d;
      const lod = !!b.def.lod && px < 26 * Math.min(8, heavy);
      if (lod !== b.lod) {
        b.lod = lod;
        const g = partGeometry(b.def, lod);
        b.mesh.geometry = g.geo;
        b.lines.geometry = g.edges;
        b.mesh.material = materials(b.def, b.color, g.colours) as THREE.Material;
      }
      b.lines.visible = this.edges && px > 15 * Math.min(6, Math.sqrt(heavy));
      this.triangles += partGeometry(b.def, b.lod).tris * b.ids.length;
      this.drawn += b.lines.visible ? 2 : 1;
    }
  }
  /** exact pick in LDraw coordinates; ray direction need not be normalised */
  pick(o: V3, d: V3, skip?: (id: number) => boolean): Hit | null {
    const c: [number, number][] = [];
    for (const [id, e] of this.entries) {
      const b = e.bb;
      let t0 = 0,
        t1 = Infinity;
      for (let a = 0; a < 3 && t0 <= t1; a++) {
        if (Math.abs(d[a]) < 1e-12) {
          if (o[a] < b[a] || o[a] > b[a + 3]) t1 = -1;
          continue;
        }
        let u = (b[a] - o[a]) / d[a],
          v = (b[a + 3] - o[a]) / d[a];
        if (u > v) {
          const w = u;
          u = v;
          v = w;
        }
        if (u > t0) t0 = u;
        if (v < t1) t1 = v;
      }
      if (t0 <= t1 && !(skip && skip(id))) c.push([t0, id]);
    }
    c.sort((x, y) => x[0] - y[0]);
    let best: Hit | null = null;
    for (const [t, id] of c) {
      if (best && t > best.t) break;
      const e = this.entries.get(id)!;
      ray.origin.set(...xfi(e.m, o));
      const ld = xdi(e.m, d);
      const L = Math.hypot(...ld);
      ray.direction.set(ld[0] / L, ld[1] / L, ld[2] / L);
      const h = partBVH(e.def).raycastFirst(ray, THREE.DoubleSide);
      if (!h) continue;
      const T = h.distance / L;
      if (best && T >= best.t) continue;
      let n = xd(e.m, [h.face!.normal.x, h.face!.normal.y, h.face!.normal.z]);
      if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0) n = [-n[0], -n[1], -n[2]];
      best = { id, t: T, p: xf(e.m, [h.point.x, h.point.y, h.point.z]), n: unit(n) };
    }
    return best;
  }
  stats() {
    return { bricks: this.entries.size, batches: this.batches.size, triangles: this.triangles, drawCalls: this.drawn };
  }
}
const tmp = new THREE.Matrix4(),
  v3 = new THREE.Vector3(),
  ray = new THREE.Ray();

/** Tinted copies of some bricks, for selection, hover, warnings and placement feedback. */
export class Overlay {
  root = new THREE.Group();
  private fill: THREE.MeshBasicMaterial;
  private line: THREE.LineBasicMaterial;
  private meshes: THREE.InstancedMesh[] = [];
  constructor(color: string, opacity = 0.25, through = true) {
    this.root.matrixAutoUpdate = false;
    this.root.matrix.copy(TO_WORLD);
    this.root.matrixWorldNeedsUpdate = true;
    this.fill = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      toneMapped: false,
    });
    this.line = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: through ? 0.6 : 0.95,
      depthTest: !through,
      depthWrite: false,
      toneMapped: false,
    });
  }
  color(c: string) {
    this.fill.color.set(c);
    this.line.color.set(c);
  }
  private base: [number, number] | null = null;
  /** fade the whole overlay, 0…1 */
  strength(k: number) {
    this.base ??= [this.fill.opacity, this.line.opacity];
    this.fill.opacity = this.base[0] * k;
    this.line.opacity = this.base[1] * k;
  }
  show(items: Iterable<{ def: PartDef; m: Mat }>) {
    this.clear();
    const by = new Map<PartDef, Mat[]>();
    for (const i of items) (by.get(i.def) ?? by.set(i.def, []).get(i.def)!).push(i.m);
    for (const [def, l] of by) {
      const g = partGeometry(def);
      const m = new THREE.InstancedMesh(g.geo, this.fill, l.length);
      l.forEach((x, i) => m.setMatrixAt(i, mat4(x, tmp)));
      m.frustumCulled = false;
      m.renderOrder = 5;
      const e = instancedLines(g.edges, this.line, m.instanceMatrix);
      (e as any).count = l.length;
      e.renderOrder = 6;
      this.root.add(m, e);
      this.meshes.push(m);
    }
  }
  clear() {
    this.root.clear();
    for (const m of this.meshes) m.dispose();
    this.meshes = [];
  }
}
