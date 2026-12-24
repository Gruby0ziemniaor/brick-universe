/** Joins a physics simulation to its picture: moving bricks, loose objects, chase camera, control input. */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Engine } from '../render/engine.ts';
import { BrickLayer, mat4, TO_WORLD } from '../render/bricks.ts';
import { initPhysics, LDU, Simulation, qrot, type Body, type Construct, type Link, type Quat } from '../core/sim/simulation.ts';
import { partOf } from '../core/sim/assemble.ts';
import { apart, piecesOf, tieShape } from '../core/sim/ties.ts';
import { findConnections, type Connection, type Placed } from '../core/connect/connect.ts';
import type { Brick, ControlBinding } from '../core/model/model.ts';
import type { PartDef, PartsLibrary } from '../core/parts/library.ts';
import { Automatic, motorFor } from '../core/control/automatic.ts';
import { motorValue } from '../core/control/control.ts';
import { modelBounds } from '../core/model/model.ts';
import type { Mat, V3 } from '../core/math.ts';

export interface LooseBody {
  rb: RAPIER.RigidBody;
  mesh: THREE.Object3D;
  eye: V3 | null;
  home: { p: V3; q: Quat };
  mass: number;
  def?: PartDef;
}
export type CameraMode = 'chase' | 'orbit' | 'cab' | 'rig';
/** where the model's main body is and how it moves */
export interface Whereabouts {
  p: V3;
  yaw: number;
  speed: number;
  up: number;
  v: V3;
}
interface Local {
  id: number;
  m: THREE.Matrix4;
}
const B = new THREE.Matrix4(),
  S = new THREE.Matrix4(),
  T1 = new THREE.Matrix4(),
  T2 = new THREE.Matrix4(),
  ONE = new THREE.Vector3(1, 1, 1),
  Q = new THREE.Quaternion(),
  P = new THREE.Vector3(),
  A = new THREE.Vector3();
export const vec = (v: V3) => new THREE.Vector3(v[0], v[1], v[2]);

const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Arena {
  sim: Simulation;
  engine: Engine;
  lib: PartsLibrary;
  root = new THREE.Group();
  layer = new BrickLayer(true);
  construct: Construct | null = null;
  /** further constructions that are drawn */ more: Construct[] = [];
  /** a recording is shown instead of the simulation */ shown: Whereabouts | null = null;
  /** places the camera when its mode is 'rig' */ rig: ((dt: number, first: boolean) => void) | null = null;
  loose: LooseBody[] = [];
  private veiled: Set<number> = new Set();
  controls: ControlBinding[] = [];
  input: Record<string, number> = {};
  camera: CameraMode = 'chase';
  /** the free camera moves along with the model */ followModel = true;
  zoom = 1;
  look = { yaw: 0, pitch: 0, held: false };
  paused = false;
  /** freeze while something is worked out */ hold: (() => boolean) | null = null;
  speed = 1;
  /** share of real time the simulation keeps up with */ pace = 1;
  onStep?: (dt: number) => void;
  onUpdate?: (dt: number) => void;
  shadowRadius = 150;
  sunDir = new THREE.Vector3(0.45, 0.85, 0.55);
  minCamera: ((x: number, z: number) => number) | null = null;
  private locals = new WeakMap<Body, Local[]>();
  private at = new THREE.Vector3();
  private yaw = 0;
  private size = 20;
  private sunAt = new THREE.Vector3(1e9, 0, 0);
  private asleep = new WeakSet<Body>();
  private spring = new THREE.Vector3();
  private first = true;
  constructor(engine: Engine, lib: PartsLibrary) {
    this.engine = engine;
    this.lib = lib;
    this.sim = new Simulation();
    if (engine.software) this.layer.setEdges(false);
    this.root.add(this.layer.root);
  }
  static async ready() {
    await initPhysics();
  }

  /** put a model into the world, resting on the ground at p and facing yaw */
  spawn(
    bricks: Brick[],
    controls: ControlBinding[],
    p: V3,
    yaw: number,
    o: { breakable?: boolean; assumePower?: boolean; conns?: Connection[]; strength?: number } = {},
  ): Construct {
    this.unload();
    const ps: Placed[] = bricks.flatMap(b => {
      const def = this.lib.get(b.part);
      return def ? [{ id: b.id, def, m: b.m }] : [];
    });
    const bb = modelBounds(ps);
    const cx = ((bb[0] + bb[3]) / 2) * 0.04,
      cz = -((bb[2] + bb[5]) / 2) * 0.04;
    const lift =
      Math.max(
        ...ps.map(q => {
          const b = modelBounds([{ ...q, def: { ...q.def, bb: q.def.bd } as PartDef }]);
          return b[4];
        }),
      ) * 0.04;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const origin: V3 = [p[0] - (cx * c + cz * s), p[1] + lift + 0.15, p[2] - (-cx * s + cz * c)];
    const k = this.sim.addConstruct(ps, o.conns ?? findConnections(ps), origin, {
      yaw,
      breakable: o.breakable ?? true,
      assumePower: o.assumePower,
      strength: o.strength,
    });
    k.safeUntil = this.sim.time + 1.2;
    this.adopt(k, bricks, controls);
    return k;
  }
  /** show a construction that is already part of the simulation */
  adopt(k: Construct, bricks: Pick<Brick, 'id' | 'color'>[], controls: ControlBinding[]) {
    const ps = k.parts,
      bb = modelBounds(ps);
    this.construct = k;
    this.controls = controls;
    const col = new Map(bricks.map(b => [b.id, b.color]));
    this.stock(k, col);
    this.size = Math.hypot(bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]) * 0.04;
    this.asleep = new WeakSet();
    this.sync(true);
    this.snapCamera();
  }
  /** gives every part that is drawn, and every moving piece of one, its place in the picture */
  private stock(k: Construct, col: Map<number, number>) {
    const real = new Map(k.parts.map(p => [p.id, p]));
    const loose = apart(k.mech); // shock absorbers, actuators, tracks and pistons: in no island, or only a stand-in is
    const all = [...k.mech.islands.flatMap(i => i.parts).filter(p => !loose.has(partOf(p.id))), ...[...loose].map(i => real.get(i)!)];
    for (const p of all)
      for (const q of piecesOf(p))
        this.layer.set(q.id, q.def, q.color === 16 ? col.get(partOf(p.id))! : q.color, [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }
  /** draw a further construction */
  join(k: Construct, bricks: Pick<Brick, 'id' | 'color'>[], offset: number) {
    const col = new Map(bricks.map(b => [b.id + offset, b.color]));
    this.stock(k, col);
    this.more.push(k);
    this.sync(true);
  }
  unload() {
    this.veiled = new Set();
    for (const c of [this.construct, ...this.more]) if (c) this.sim.removeConstruct(c);
    this.construct = null;
    this.more = [];
    this.layer.clear();
  }
  addLoose(
    desc: RAPIER.ColliderDesc,
    p: V3,
    mass: number,
    volume: number,
    mesh: THREE.Object3D,
    o: { friction?: number; q?: Quat; eye?: V3 | null } = {},
  ): LooseBody {
    const rb = this.sim.addDynamic(desc, p, mass / volume, o.friction ?? 0.6, o.q);
    const l: LooseBody = { rb, mesh, eye: o.eye ?? null, home: { p, q: o.q ?? { x: 0, y: 0, z: 0, w: 1 } }, mass };
    mesh.position.set(...p);
    if (o.q) mesh.quaternion.set(o.q.x, o.q.y, o.q.z, o.q.w);
    this.root.add(mesh);
    this.loose.push(l);
    return l;
  }
  resetLoose() {
    for (const l of this.loose) {
      l.rb.setTranslation({ x: l.home.p[0], y: l.home.p[1], z: l.home.p[2] }, true);
      l.rb.setRotation(l.home.q, true);
      l.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      l.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.moveLoose(true);
  }

  // ---- pictures ---------------------------------------------------------------
  private localOf(b: Body): Local[] {
    let l = this.locals.get(b);
    if (!l) {
      T1.makeTranslation(-b.com[0], -b.com[1], -b.com[2]).multiply(TO_WORLD);
      l = b.parts.flatMap(piecesOf).map(p => ({ id: p.id, m: new THREE.Matrix4().multiplyMatrices(T1, mat4(p.m, T2)) }));
      this.locals.set(b, l);
    }
    return l;
  }
  /** leaves these parts out of the picture; they are still there for the physics */
  veil(parts: Iterable<number>) {
    this.veiled = new Set(parts);
    this.sync(true);
  }
  private setPart(id: number, M: THREE.Matrix4) {
    this.layer.setWorld(id, this.veiled.size && this.veiled.has(partOf(id)) ? GONE : M);
  }
  sync(all = false) {
    if (!this.construct) return;
    for (const c of [this.construct, ...this.more]) {
      const moved = new Set<Body>();
      for (const b of c.bodies) {
        const zz = b.rb.isSleeping();
        if (zz && this.asleep.has(b) && !all) continue;
        if (zz) this.asleep.add(b);
        else this.asleep.delete(b);
        const t = b.rb.translation(),
          q = b.rb.rotation();
        this.draw(b, P.set(t.x, t.y, t.z), Q.set(q.x, q.y, q.z, q.w), i => b.shafts[i].angle);
        moved.add(b);
      }
      for (const l of c.links)
        if (moved.has(l.a) || moved.has(l.b)) {
          const t = l.a.rb.translation(),
            q = l.a.rb.rotation();
          this.place(l.a, P.set(t.x, t.y, t.z), Q.set(q.x, q.y, q.z, q.w), this.sim.linkShape(l));
        }
    }
  }
  /** put pieces, given in the frame the model was built in, where this body has taken them */
  private place(b: Body, t: THREE.Vector3, q: THREE.Quaternion, l: { id: number; m: Mat }[]) {
    T1.makeTranslation(-b.com[0], -b.com[1], -b.com[2]).multiply(TO_WORLD);
    B.compose(t, q, ONE).multiply(T1);
    for (const p of l) this.setPart(p.id, S.multiplyMatrices(B, mat4(p.m, T2)));
  }
  /** a link in a recording: both of its bodies are given */
  drawLink(l: Link, a: { p: THREE.Vector3; q: THREE.Quaternion }, b: { p: THREE.Vector3; q: THREE.Quaternion }, angle: number) {
    // the second end as the first body sees it, back in the frame of the model
    const far = new THREE.Vector3(l.t.pb[0] * LDU - l.b.com[0], -l.t.pb[1] * LDU - l.b.com[1], -l.t.pb[2] * LDU - l.b.com[2])
      .applyQuaternion(b.q)
      .add(b.p)
      .sub(a.p)
      .applyQuaternion(a.q.clone().invert());
    const at: V3 = [(far.x + l.a.com[0]) / LDU, -(far.y + l.a.com[1]) / LDU, -(far.z + l.a.com[2]) / LDU];
    this.place(l.a, a.p, a.q, tieShape(l.t, at, angle));
  }
  /** put the parts of one body where the body is */
  draw(b: Body, t: THREE.Vector3, q: THREE.Quaternion, angle: (shaft: number) => number) {
    B.compose(t, q, ONE);
    for (const l of this.localOf(b)) this.setPart(l.id, S.multiplyMatrices(B, l.m));
    const turned: THREE.Matrix4[] = [];
    b.shafts.forEach((s, i) => {
      // rotation about its own line in the frame of the body, then whatever the shaft it sits on does
      const R = new THREE.Matrix4()
        .makeTranslation(s.p[0], s.p[1], s.p[2])
        .multiply(T2.makeRotationAxis(A.set(s.axis[0], s.axis[1], s.axis[2]), angle(i)))
        .multiply(T2.makeTranslation(-s.p[0], -s.p[1], -s.p[2]));
      if (s.on >= 0) R.premultiply(turned[s.on]);
      turned.push(R);
      T1.copy(R)
        .multiply(T2.makeTranslation(-b.com[0], -b.com[1], -b.com[2]))
        .premultiply(B)
        .multiply(TO_WORLD);
      for (const p of s.parts) this.setPart(p.id, S.multiplyMatrices(T1, mat4(p.m, T2)));
    });
  }
  private moveLoose(all = false) {
    for (const l of this.loose)
      if (all || !l.rb.isSleeping()) {
        const t = l.rb.translation(),
          q = l.rb.rotation();
        l.mesh.position.set(t.x, t.y, t.z);
        l.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }
  }

  // ---- pulling things with the mouse ------------------------------------------
  private hand: { rb: RAPIER.RigidBody; local: THREE.Vector3; dist: number; target: THREE.Vector3; mass: number } | null = null;
  private rope: THREE.Line | null = null;
  /** take hold of whatever loose thing or model part is under the cursor */
  grab(x: number, y: number): boolean {
    const r = this.engine.ray(x, y);
    const hit = this.sim.world.castRay(new RAPIER.Ray(r.origin, r.direction), 3000, true, RAPIER.QueryFilterFlags.EXCLUDE_FIXED);
    const rb = hit?.collider.parent();
    if (!hit || !rb || !rb.isDynamic()) return false;
    const at = r.at(hit.timeOfImpact, new THREE.Vector3());
    const t = rb.translation(),
      q = rb.rotation();
    const own = this.construct?.bodies.some(b => b.rb.handle === rb.handle);
    this.hand = {
      rb,
      local: at
        .clone()
        .sub(P.set(t.x, t.y, t.z))
        .applyQuaternion(Q.set(q.x, q.y, q.z, q.w).invert()),
      dist: hit.timeOfImpact,
      target: at.clone(),
      mass: own ? this.construct!.bodies.reduce((s, b) => s + b.mass, 0) : rb.mass(),
    };
    if (!this.rope) {
      this.rope = new THREE.Line(
        new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
        new THREE.LineBasicMaterial({ color: '#ffc83d', depthTest: false, transparent: true }),
      );
      this.rope.frustumCulled = false;
      this.rope.renderOrder = 20;
      this.root.add(this.rope);
    }
    this.rope.visible = true;
    return true;
  }
  drag(x: number, y: number, push = 0) {
    const h = this.hand;
    if (!h) return;
    h.dist = Math.max(4, h.dist * (1 + push));
    this.engine.ray(x, y).at(h.dist, h.target);
  }
  release() {
    this.hand = null;
    if (this.rope) this.rope.visible = false;
  }
  get holding() {
    return !!this.hand;
  }
  private pull(dt: number) {
    const h = this.hand;
    if (!h) return;
    if (!h.rb.isValid()) {
      this.release();
      return;
    }
    const t = h.rb.translation(),
      q = h.rb.rotation();
    const at = h.local
      .clone()
      .applyQuaternion(Q.set(q.x, q.y, q.z, q.w))
      .add(P.set(t.x, t.y, t.z));
    const v = h.rb.velocityAtPoint(at);
    const d = h.target.clone().sub(at);
    const want = d.clone().multiplyScalar(7).clampLength(0, 260);
    const J = want.sub(new THREE.Vector3(v.x, v.y, v.z)).multiplyScalar(h.mass * Math.min(0.5, dt * 14));
    J.y += h.mass * 981 * dt * 0.9 * Math.min(1, Math.max(0, d.y) / 1.5);
    J.clampLength(0, h.mass * 981 * dt * 4);
    h.rb.applyImpulseAtPoint(J, at, true);
    h.rb.setAngvel((w => ({ x: w.x * 0.96, y: w.y * 0.96, z: w.z * 0.96 }))(h.rb.angvel()), true);
    const a = this.rope!.geometry.getAttribute('position') as THREE.BufferAttribute;
    a.setXYZ(0, at.x, at.y, at.z);
    a.setXYZ(1, h.target.x, h.target.y, h.target.z);
    a.needsUpdate = true;
  }

  // ---- running ----------------------------------------------------------------
  start() {
    this.engine.scene.add(this.root);
    this.engine.onFrame.add(this.frame);
    this.engine.continuous = true;
    this.first = true;
  }
  stop() {
    this.engine.onFrame.delete(this.frame);
    this.engine.continuous = false;
    this.root.removeFromParent();
  }
  dispose() {
    this.release();
    this.stop();
    this.engine.camera.fov = 38;
    this.engine.controls.enabled = true;
    this.unload();
    this.layer.dispose();
    this.sim.free();
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.own) {
        m.geometry.dispose();
      }
    });
  }
  private automatic = new Automatic();
  /** which speed of the gearbox is engaged, from 1, or 0 when the model has no such lever */
  gear(): number {
    const g = this.controls.find(k => k.gears)?.gears;
    return g && this.construct ? this.sim.speedOf(this.construct, g) + 1 : 0;
  }
  private frame = (dt: number) => {
    const c = this.construct;
    if (c)
      for (const k of this.controls)
        if (k.gears && k.auto) this.automatic.step(this.sim, c, k.gears, motorFor(this.controls) ?? 0, this.paused ? 0 : dt * this.speed);
        else if (c.partBody.has(k.brick)) this.sim.setInput(c, k.brick, motorValue(k, this.input), k.mode, k.speed, k.gears);
    if (!this.paused && dt > 0) {
      const want = dt * this.speed;
      this.pull(want);
      const n = this.hold?.() ? 0 : this.sim.advance(want, 26, Math.max(26, dt * 450));
      this.pace +=
        ((n * this.sim.dt) / (Math.max(dt, Math.min(2, this.engine.realDt)) * this.speed) - this.pace) *
        Math.max(0.06, Math.min(0.5, this.engine.realDt));
      this.onStep?.(n * this.sim.dt);
      this.sync();
      this.moveLoose();
    }
    this.onUpdate?.(dt);
    this.follow(dt);
    if (this.engine.frames % 15 === 0) this.layer.updateLod(this.engine.camera, this.engine.height, this.engine.budget);
  };
  /** position, heading and speed of the model's main body */
  state(): Whereabouts | null {
    if (this.shown) return this.shown;
    const c = this.construct;
    if (!c) return null;
    const b = this.sim.main(c);
    const t = b.rb.worldCom(),
      q = b.rb.rotation(),
      v = b.rb.linvel();
    const f = qrot(q, [0, 0, 1]),
      u = qrot(q, [0, 1, 0]);
    return { p: [t.x, t.y, t.z], yaw: Math.atan2(f[0], f[2]), speed: v.x * f[0] + v.y * f[1] + v.z * f[2], up: u[1], v: [v.x, v.y, v.z] };
  }

  // ---- camera -----------------------------------------------------------------
  snapCamera() {
    const s = this.state();
    if (!s) return;
    this.at.set(...s.p);
    this.yaw = s.yaw;
    this.first = true;
    this.follow(0);
  }
  /** with keep, the view set up by the caller stays as it is */
  setCamera(m: CameraMode, keep = false) {
    this.camera = m;
    this.engine.camera.fov = m === 'cab' ? 62 : 38;
    this.engine.camera.updateProjectionMatrix();
    if (m === 'orbit' && !keep) this.engine.controls.target.copy(this.at);
    this.first = !(keep && m === 'orbit');
    if (m === 'rig') this.engine.controls.enabled = false;
  }
  private follow(dt: number) {
    const s = this.state();
    if (!s) return;
    const e = this.engine,
      cam = e.camera,
      ctl = e.controls;
    const k = this.first ? 1 : 1 - Math.exp(-dt * 9);
    const old = this.at.clone();
    this.at.lerp(P.set(...s.p), k);
    const moved = this.at.clone().sub(old);
    if (this.camera === 'rig') {
      ctl.enabled = false;
      this.rig?.(dt, this.first);
    } else if (this.camera === 'orbit') {
      ctl.enabled = true;
      if (this.first) {
        ctl.target.copy(this.at);
        if (cam.position.distanceTo(this.at) > this.size * 8 || cam.position.distanceTo(this.at) < 3)
          cam.position.copy(this.at).add(new THREE.Vector3(this.size * 1.4, this.size, this.size * 1.6));
      } else if (this.followModel) {
        ctl.target.add(moved);
        cam.position.add(moved);
      }
    } else {
      ctl.enabled = false;
      let d = s.yaw - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (this.first ? 1 : 1 - Math.exp(-dt * 3.2));
      const lk = this.look;
      if (!lk.held && Math.abs(s.speed) > 6) {
        const z = Math.exp(-dt * 1.6);
        lk.yaw *= z;
        lk.pitch *= z;
      }
      const ay = this.yaw + (this.camera === 'chase' ? lk.yaw : 0);
      const f = new THREE.Vector3(Math.sin(ay), 0, Math.cos(ay));
      const L = Math.max(16, this.size) * (this.camera === 'chase' ? this.zoom : 1);
      if (this.camera === 'cab') {
        const b = this.sim.main(this.construct!);
        const q = b.rb.rotation();
        const up = qrot(q, [0, 1, 0]),
          fw = qrot(q, [0, 0, 1]);
        cam.position
          .copy(this.at)
          .addScaledVector(vec(up), L * 0.3)
          .addScaledVector(vec(fw), L * 0.1);
        cam.up.set(0, 1, 0);
        cam.lookAt(cam.position.clone().addScaledVector(vec(fw), 50).addScaledVector(vec(up), -7));
      } else {
        const el = Math.max(0.02, Math.min(1.45, 0.31 + lk.pitch));
        this.spring.copy(this.at).addScaledVector(f, -L * 1.93 * Math.cos(el));
        this.spring.y += L * 1.93 * Math.sin(el);
        cam.position.lerp(this.spring, this.first ? 1 : 1 - Math.exp(-dt * (lk.held ? 18 : 6)));
        if (this.first) cam.position.copy(this.spring);
        ctl.target.copy(this.at).addScaledVector(f, L * 0.55 * Math.cos(el));
        cam.lookAt(ctl.target);
      }
    }
    const lo = this.minCamera?.(cam.position.x, cam.position.z);
    if (lo !== undefined && cam.position.y < lo + 2.5) cam.position.y = lo + 2.5;
    this.first = false;
    if (this.at.distanceTo(this.sunAt) > this.shadowRadius * 0.14) {
      this.sunAt.copy(this.at);
      e.fitSun(
        this.at
          .clone()
          .addScaledVector(
            new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)),
            this.camera === 'orbit' || this.camera === 'rig' ? 0 : this.shadowRadius * 0.4,
          ),
        this.shadowRadius,
        this.sunDir,
      );
    }
  }
}
