/** The open world: terrain, scenery, loose objects and what can be done with them. */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Arena, type LooseBody } from './arena.ts';
import { Ground } from './ground.ts';
import { material, mergeSolids, solidGeometry } from './materials.ts';
import { layout, startAt, type Layout, type Loose } from '../core/world/layout.ts';
import { addGround, addSolids, grain, rockPoint } from '../core/world/physics.ts';
import { PLACES, sampleGrid, START, TRACK, waterAt, type Place, type TerrainData } from '../core/world/terrain.ts';
import { noise } from '../core/world/terrain.ts';
import type { Engine } from '../render/engine.ts';
import type { PartsLibrary } from '../core/parts/library.ts';
import type { V3 } from '../core/math.ts';
import { partGeometry } from '../render/partmesh.ts';
import { brickMaterial } from '../render/colors.ts';
import { LDU } from '../render/bricks.ts';

export interface Lap {
  time: number;
  last: number;
  best: number;
  on: boolean;
}
export class World {
  arena: Arena;
  ground: Ground;
  data: TerrainData;
  plan: Layout;
  lap: Lap = { time: 0, last: 0, best: 0, on: false };
  private half = false;
  private side = 0;
  private grains: { mesh: THREE.InstancedMesh; bodies: RAPIER.RigidBody[] }[] = [];
  private hooked: { j: RAPIER.ImpulseJoint; l: LooseBody } | null = null;
  private hookParts: { id: number; at: V3 }[] = [];
  private simple: boolean;
  private M = new THREE.Matrix4();
  constructor(engine: Engine, lib: PartsLibrary, data: TerrainData) {
    this.data = data;
    this.simple = engine.quality === 'low';
    const a = (this.arena = new Arena(engine, lib));
    const sim = a.sim;
    this.ground = new Ground(data, this.simple);
    a.root.add(this.ground.root);
    this.plan = layout();
    addGround(sim, data);
    addSolids(sim, this.plan, this.heightAt);
    a.minCamera = (x, z) => this.heightAt(x, z);
    for (const m of mergeSolids(this.plan.solids)) a.root.add(m);
    this.nature();
    for (const l of this.plan.loose) if (l.kind !== 'grain') this.loose(l);
    this.heap(lib);
    this.seesaw();
    a.onStep = dt => this.step(dt);
    a.onUpdate = () => {
      this.ground.update(engine.camera, sim.time, this.simple);
      this.moveGrains();
    };
  }
  heightAt = (x: number, z: number) => sampleGrid(this.data.heights, this.data.n, x, z);
  private nature() {
    const root = this.arena.root;
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      UP = new THREE.Vector3(0, 1, 0);
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, l: THREE.Matrix4[], col?: THREE.Color[]) => {
      const x = new THREE.InstancedMesh(g, m, l.length);
      l.forEach((k, i) => {
        x.setMatrixAt(i, k);
        if (col) x.setColorAt(i, col[i]);
      });
      x.castShadow = x.receiveShadow = true;
      x.userData.own = true;
      root.add(x);
    };
    const trunk = new THREE.CylinderGeometry(1.1, 1.5, 9, 9).translate(0, 4.5, 0);
    const bark = new THREE.MeshStandardMaterial({ color: '#7a4f2a', roughness: 0.85 }),
      leaf = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, flatShading: true });
    const all: THREE.Matrix4[] = [],
      pine: THREE.Matrix4[] = [],
      round: THREE.Matrix4[] = [],
      pc: THREE.Color[] = [],
      rc: THREE.Color[] = [];
    for (const t of this.plan.trees) {
      const y = t.p[1] || this.heightAt(t.p[0], t.p[2]);
      const turn = t.p[0] * 7.3;
      M.compose(new THREE.Vector3(t.p[0], y - 0.6, t.p[2]), q.setFromAxisAngle(UP, turn), new THREE.Vector3(t.s, t.s, t.s));
      all.push(M.clone());
      const v = noise(t.p[0], t.p[2]) * 0.05;
      (t.kind ? pine : round).push(M.clone());
      (t.kind ? pc : rc).push(new THREE.Color().setHSL((t.kind ? 0.37 : 0.29) + v * 0.6, 0.52, (t.kind ? 0.2 : 0.27) + v));
    }
    const cone = merge(
      [
        [8.5, 11, 9],
        [6.8, 10, 15.5],
        [4.8, 9, 21.5],
      ].map(([r, h, y]) => new THREE.ConeGeometry(r, h, 9).translate(0, y + h / 2 - 1.5, 0)),
    );
    const crown = merge(
      [
        [0, 16, 0, 8],
        [4.6, 12.6, 2, 5.6],
        [-4.2, 13.4, -2.6, 5.8],
        [0.6, 12.4, -5, 5],
      ].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)),
    );
    inst(trunk, bark, all);
    if (pine.length) inst(cone, leaf, pine, pc);
    if (round.length) inst(crown, leaf, round, rc);
    const stone = new THREE.IcosahedronGeometry(1, 1);
    const sp = stone.getAttribute('position');
    for (let i = 0; i < sp.count; i++) sp.setXYZ(i, ...rockPoint(sp.getX(i), sp.getY(i), sp.getZ(i)));
    stone.computeVertexNormals();
    const rm = new THREE.MeshStandardMaterial({ color: '#8d8a83', roughness: 0.9, flatShading: true });
    const rl: THREE.Matrix4[] = [];
    for (const r of this.plan.rocks) {
      q.setFromAxisAngle(UP, r.seed);
      const y = r.p[1] + r.r * 0.12;
      rl.push(new THREE.Matrix4().compose(new THREE.Vector3(r.p[0], y, r.p[2]), q, new THREE.Vector3(r.r, r.r, r.r)));
    }
    if (rl.length) inst(stone, rm, rl);
  }
  private loose(l: Loose) {
    const [w, h, d] = l.s;
    const y = l.p[1] || this.heightAt(l.p[0], l.p[2]);
    const p: V3 = [l.p[0], y + h / 2 + 0.02, l.p[2]];
    const mt = material(l.mat);
    let g: THREE.BufferGeometry,
      desc: RAPIER.ColliderDesc,
      vol = w * h * d;
    const own = (x: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(x, mt.m);
      m.castShadow = m.receiveShadow = true;
      m.userData.own = true;
      return m;
    };
    if (l.kind === 'ball') {
      g = new THREE.SphereGeometry(w / 2, 24, 16);
      desc = RAPIER.ColliderDesc.ball(w / 2);
      vol = (Math.PI / 6) * w ** 3;
    } else if (l.kind === 'cone') {
      g = merge([new THREE.ConeGeometry(w * 0.34, h, 14), new THREE.BoxGeometry(w, h * 0.1, d).translate(0, -h * 0.45, 0)]);
      desc = RAPIER.ColliderDesc.cone(h / 2, w / 2);
      vol = (Math.PI / 12) * w * w * h;
    } else if (l.kind === 'pin') {
      g = new THREE.LatheGeometry(
        [
          [0, -0.5],
          [0.33, -0.5],
          [0.5, -0.22],
          [0.34, 0.12],
          [0.2, 0.27],
          [0.27, 0.4],
          [0.16, 0.5],
          [0, 0.5],
        ].map(([r, q]) => new THREE.Vector2(r * w, q * h)),
        16,
      );
      desc = RAPIER.ColliderDesc.cylinder(h / 2, w * 0.4);
      vol = Math.PI * (w * 0.4) ** 2 * h;
    } else {
      g = solidGeometry({ shape: 'box', p: [0, 0, 0], s: l.s, mat: l.mat }, mt.u, mt.v).translate(0, -h / 2, 0);
      desc = RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2);
    }
    const mesh = own(g);
    if (l.eye) {
      const e = own(new THREE.TorusGeometry(1.3, 0.28, 8, 20));
      (e as THREE.Mesh).material = material('metal').m;
      e.position.y = h / 2 + 1.1;
      mesh.add(e);
    }
    this.arena.addLoose(desc, p, l.mass, vol, mesh, { eye: l.eye ? [0, h / 2 + 1.9, 0] : null, friction: l.kind === 'ball' ? 0.5 : 0.6 });
  }
  /** the quarry heap is made of 2×2 round bricks (verified part 3941) */
  private heap(lib: PartsLibrary) {
    const def = lib.get('3941');
    if (!def) return;
    const g = partGeometry(def, !!def.lod);
    const by = new Map<number, Loose[]>();
    const code: Record<string, number> = { grey: 71, dark: 72, tan: 19 };
    for (const l of this.plan.loose)
      if (l.kind === 'grain') {
        const c = code[l.mat] ?? 71;
        (by.get(c) ?? by.set(c, []).get(c)!).push(l);
      }
    for (const [c, l] of by) {
      const mesh = new THREE.InstancedMesh(g.geo, brickMaterial(c), l.length);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const bodies = l.map(k => grain(this.arena.sim, k, def.mass));
      this.arena.root.add(mesh);
      this.grains.push({ mesh, bodies });
    }
    this.moveGrains(true);
  }
  private off = new THREE.Matrix4().makeTranslation(0, 0.48, 0).multiply(new THREE.Matrix4().makeScale(LDU, -LDU, -LDU));
  private moveGrains(all = false) {
    for (const g of this.grains) {
      let ch = false;
      g.bodies.forEach((b, i) => {
        if (b.isSleeping() && !all) return;
        const t = b.translation(),
          q = b.rotation();
        this.M.compose(new THREE.Vector3(t.x, t.y, t.z), new THREE.Quaternion(q.x, q.y, q.z, q.w), ONE).multiply(this.off);
        g.mesh.setMatrixAt(i, this.M);
        ch = true;
      });
      if (ch) g.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private seesaw() {
    const s = this.plan.seesaw;
    const [w, h, d] = s.s;
    const sim = this.arena.sim;
    const base = sim.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(s.p[0], 4, s.p[2]));
    const mt = material('orange');
    const mesh = new THREE.Mesh(
      solidGeometry({ shape: 'box', p: [0, 0, 0], s: s.s, mat: 'orange' }, mt.u, mt.v).translate(0, -h / 2, 0),
      mt.m,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.own = true;
    const l = this.arena.addLoose(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), [s.p[0], 4, s.p[2]], 260, w * h * d, mesh, {
      friction: 0.8,
    });
    sim.world.createImpulseJoint(
      RAPIER.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }),
      base,
      l.rb,
      true,
    );
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, d + 6, 14).rotateX(Math.PI / 2), material('dark').m);
    foot.position.set(s.p[0], 4, s.p[2]);
    foot.userData.own = true;
    const legs = [-1, 1].map(q => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 2), material('dark').m);
      m.position.set(s.p[0], 2.2, s.p[2] + (q * (d + 4)) / 2);
      m.userData.own = true;
      m.castShadow = true;
      return m;
    });
    this.arena.root.add(foot, ...legs);
  }

  place(p: Place): { p: V3; yaw: number } {
    return { p: [p.x, this.heightAt(p.x, p.z), p.z], yaw: p.yaw };
  }
  /** a spot under the whole model that is as high as its highest point of ground */
  spawnAt(id: string, size = 30, span = size * 1.2): { p: V3; yaw: number } {
    const q = PLACES.find(p => p.id === id) ?? PLACES[0];
    const s = startAt(this.plan, q, size, span);
    return { p: this.rest(s.x, s.z, size, q.water), yaw: q.yaw };
  }
  rest(x: number, z: number, size = 30, water = false): V3 {
    let h = water ? (waterAt(x, z) ?? -1e3) : this.heightAt(x, z);
    if (!water)
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) h = Math.max(h, this.heightAt(x + (i * size) / 7, z + (j * size) / 7));
    return [x, h, z];
  }

  // ---- lap timer ----------------------------------------------------------------
  private step(dt: number) {
    this.arena.sim.spare();
    const s = this.arena.state();
    if (!s) return;
    const [x, , z] = s.p;
    const L = this.lap;
    if (L.on) L.time += dt;
    const d = z - START.z;
    const near = Math.abs(x - START.x) < 40 && Math.abs(d) < 30;
    if (near && this.side && Math.sign(d) !== this.side) {
      if (d < 0) {
        if (L.on && this.half) {
          L.last = L.time;
          L.best = L.best ? Math.min(L.best, L.time) : L.time;
        }
        L.time = 0;
        L.on = true;
        this.half = false;
      }
    }
    this.side = near ? Math.sign(d) || this.side : 0;
    const m = TRACK[Math.floor(TRACK.length * 0.55)];
    if (L.on && Math.hypot(x - m[0], z - m[1]) < 90) this.half = true;
  }
  resetLap() {
    this.lap = { time: 0, last: 0, best: this.lap.best, on: false };
    this.half = false;
  }

  // ---- crane hook ----------------------------------------------------------------
  /** parts a load can hang from: hooks, or anything the user marks by building one */
  findHooks() {
    const c = this.arena.construct;
    this.hookParts = [];
    if (!c) return;
    for (const p of c.parts)
      if (/\bHook\b|Claw|Grab/i.test(p.def.name)) {
        const b = p.def.bb;
        this.hookParts.push({ id: p.id, at: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2] });
      }
  }
  get hasHook() {
    return this.hookParts.length > 0;
  }
  get carrying() {
    return this.hooked?.l.mass ?? 0;
  }
  private nearest(): { l: LooseBody; part: number; at: V3; d: number } | null {
    const c = this.arena.construct;
    if (!c) return null;
    let best: { l: LooseBody; part: number; at: V3; d: number } | null = null;
    for (const h of this.hookParts) {
      const p = c.parts.find(q => q.id === h.id)!;
      const w = this.arena.sim.pose(c, p);
      if (!w) continue;
      const v = new THREE.Vector3(h.at[0] * LDU, -h.at[1] * LDU, -h.at[2] * LDU)
        .applyQuaternion(new THREE.Quaternion(w.q.x, w.q.y, w.q.z, w.q.w))
        .add(new THREE.Vector3(...w.p));
      for (const l of this.arena.loose)
        if (l.eye) {
          const t = l.rb.translation(),
            r = l.rb.rotation();
          const e = new THREE.Vector3(...l.eye)
            .applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
            .add(new THREE.Vector3(t.x, t.y, t.z));
          const d = e.distanceTo(v);
          if (!best || d < best.d) best = { l, part: h.id, at: h.at, d };
        }
    }
    return best;
  }
  hookDistance(): number {
    return this.hooked ? 0 : (this.nearest()?.d ?? Infinity);
  }
  hook(): boolean {
    if (this.hooked) return false;
    const n = this.nearest();
    if (!n || n.d > 5) return false;
    this.hooked = { j: this.arena.sim.attach(this.arena.construct!, n.part, n.at, n.l.rb, n.l.eye!), l: n.l };
    return true;
  }
  unhook() {
    if (!this.hooked) return;
    try {
      this.arena.sim.detach(this.hooked.j);
    } catch {
      /* the hook broke off together with its joint */
    }
    this.hooked = null;
  }
  dispose() {
    this.ground.dispose();
    for (const g of this.grains) g.mesh.dispose();
    this.arena.dispose();
  }
}
const ONE = new THREE.Vector3(1, 1, 1);
function merge(l: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = l.map(x => (x.index ? x.toNonIndexed() : x));
  const n = g.reduce((s, x) => s + x.getAttribute('position').count, 0);
  const o = new THREE.BufferGeometry();
  for (const [k, c] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ] as const) {
    const a = new Float32Array(n * c);
    let i = 0;
    for (const x of g) {
      a.set(x.getAttribute(k).array as Float32Array, i);
      i += x.getAttribute(k).array.length;
    }
    o.setAttribute(k, new THREE.BufferAttribute(a, c));
  }
  return o;
}
