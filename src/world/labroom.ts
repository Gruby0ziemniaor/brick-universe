/** Draws a running laboratory test: the room, the rig, the water, wind, dust and splinters. */
import * as THREE from 'three';
import type { Arena } from './arena.ts';
import type { LabRun, Prop, PropMat } from '../core/lab/lab.ts';
import { material, solidGeometry } from './materials.ts';
import type { Mat } from '../core/world/layout.ts';
import { Hall } from './hall.ts';
import type { Frame } from './tape.ts';
const MAT: Record<PropMat, Mat> = {
  steel: 'metal',
  concrete: 'concrete',
  wood: 'wood',
  table: 'concrete',
  red: 'red',
  rubber: 'dark',
  ice: 'glass',
};
/** water that lets the floor shine through where it is shallow, with ripples and with foam at its edge */
function waterMaterial() {
  const m = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    transparent: true,
    roughness: 0.07,
    metalness: 0.02,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.5,
  });
  const u = { time: { value: 0 }, flow: { value: new THREE.Vector2(0, 1) } };
  m.onBeforeCompile = s => {
    s.uniforms.wt = u.time;
    s.uniforms.wf = u.flow;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float dep; varying float vDep; varying vec2 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDep = dep; vAt = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vDep; varying vec2 vAt; uniform float wt; uniform vec2 wf;
        float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
        float wr(vec2 p){ vec2 d = wf * wt; return wn((p - d) * 0.11) + 0.5 * wn((p - d * 1.3) * 0.27 + 5.0) + 0.25 * wn((p - d * 0.8) * 0.62 + 9.0 + wt); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vDep < 0.06) discard;
        float deep = 1.0 - exp(-vDep * 0.045);
        vec3 body = mix(vec3(0.16, 0.33, 0.35), vec3(0.008, 0.07, 0.12), deep);
        float edge = 1.0 - smoothstep(0.25, 2.2, vDep);
        float fo = edge * smoothstep(0.55, 1.05, wr(vAt * 1.9)) ;
        diffuseColor.rgb = mix(body, vec3(0.93, 0.97, 1.0), clamp(fo, 0.0, 0.85));
        float graze = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.0);
        diffuseColor.a = clamp(mix(0.28, 0.9, 1.0 - exp(-vDep * 0.075)) + fo * 0.5 + graze * 0.35, 0.0, 0.97);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { float e = 0.9; float far = 1.0 / (1.0 + length(vViewPosition) * 0.0012); float a = wr(vAt), b = wr(vAt + vec2(e, 0.0)), c = wr(vAt + vec2(0.0, e));
          vec3 g = vec3((a - b), 0.0, (a - c)) * 0.34 * far * min(1.0, vDep * 0.5); normal = normalize(normal + (viewMatrix * vec4(g, 0.0)).xyz); }`,
      );
  };
  return { m, u };
}
/** grid lines: fine around the model, wider and wider to the edge */
function lines(a: number, b: number, fine: number, inner: number, outer: number): number[] {
  const l: number[] = [];
  const lo = Math.max(a, -fine),
    hi = Math.min(b, fine);
  if (a < lo) for (let i = 0; i < outer; i++) l.push(lo + (a - lo) * (1 - i / outer) ** 2.2);
  for (let i = 0; i <= inner; i++) l.push(lo + ((hi - lo) * i) / inner);
  if (b > hi) for (let i = 1; i <= outer; i++) l.push(hi + (b - hi) * (i / outer) ** 2.2);
  return l;
}
interface Bit {
  p: THREE.Vector3;
  v: THREE.Vector3;
  w: THREE.Vector3;
  q: THREE.Quaternion;
  age: number;
  life: number;
  s: number;
}
export class LabRoom {
  private arena: Arena;
  private items: { p: Prop; m: THREE.Object3D | null }[] = [];
  private root = new THREE.Group();
  hall: Hall | null = null;
  private sheet: { mesh: THREE.Mesh; at: Float32Array; u: ReturnType<typeof waterMaterial>['u'] } | null = null;
  private streaks: THREE.InstancedMesh | null = null;
  private pos: THREE.Vector3[] = [];
  private size = 40;
  private bits: { mesh: THREE.InstancedMesh; l: Bit[]; n: number } | null = null;
  private dust: { mesh: THREE.InstancedMesh; l: Bit[]; n: number } | null = null;
  private clock = 0;
  private sunk = false;
  run: LabRun | null = null;
  constructor(arena: Arena) {
    this.arena = arena;
    arena.root.add(this.root);
  }
  add = (p: Prop) => {
    if (p.base) {
      this.items.push({ p, m: null });
      return;
    }
    const mt = material(MAT[p.mat]);
    let g: THREE.BufferGeometry;
    const [w, h, d] = p.s;
    if (p.shape === 'ball') g = new THREE.SphereGeometry(w / 2, 32, 22);
    else if (p.shape === 'cyl') g = new THREE.CylinderGeometry(h / 2, h / 2, w, 28).rotateZ(Math.PI / 2);
    else if (p.shape === 'post') g = new THREE.CylinderGeometry(w / 2, w / 2, h, 36);
    else if (p.shape === 'wedge')
      g = solidGeometry({ shape: 'wedge', p: [0, 0, 0], s: [w, h, d], mat: 'wood' }, mt.u, mt.v)
        .rotateY(Math.PI)
        .translate(0, -h / 2, 0);
    else g = solidGeometry({ shape: 'box', p: [0, 0, 0], s: [w, h, d], mat: 'wood' }, mt.u, mt.v).translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, mt.m);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.own = true;
    this.dress(p, m);
    this.root.add(m);
    this.items.push({ p, m });
    this.place(p, m);
  };
  /** what holds the rig: supports, stripes, wheels. They are only drawn; nothing that the model can touch is added. */
  private dress(p: Prop, m: THREE.Object3D) {
    const [w, h, d] = p.s;
    const part = (mat: Mat, s: [number, number, number], at: [number, number, number]) => {
      const q = material(mat);
      const x = new THREE.Mesh(solidGeometry({ shape: 'box', p: [0, 0, 0], s, mat }, q.u, q.v).translate(0, -s[1] / 2, 0), q.m);
      x.position.set(...at);
      x.castShadow = x.receiveShadow = true;
      m.add(x);
      return x;
    };
    if (p.kind === 'wall' && p.shape === 'box') {
      const b = Math.max(6, h * 0.12);
      part('stripe', [w + 0.3, b, d + 0.3], [0, h / 2 - b / 2 + 0.1, 0]);
      for (const x of [-w * 0.36, 0, w * 0.36]) {
        part('metal', [6, h * 0.82, 10], [x, -h * 0.09, d / 2 + 5]);
        part('metal', [6, 6, 44], [x, -h / 2 + 3, d / 2 + 22]);
        const s = part('metal', [4, Math.hypot(h * 0.6, 34), 4], [x, -h * 0.17, d / 2 + 24]);
        s.rotation.x = -Math.atan2(34, h * 0.6);
      }
      part('metal', [w + 10, 1.2, d + 60], [0, -h / 2 + 0.6, 25]);
    } else if (p.kind === 'wall') part('metal', [w * 4, 1.4, w * 4], [0, -h / 2 + 0.7, w * 1.6]);
    else if (p.kind === 'platform') {
      part('stripe', [w + 0.2, 1, d + 0.2], [0, h / 2 - 0.45, 0]);
      const drop = Math.max(4, this.floorGap(p) - h / 2);
      for (const x of [-0.4, 0.4])
        for (const z of [-0.4, 0.4]) part('metal', [Math.min(8, w * 0.1), drop, Math.min(8, w * 0.1)], [x * w, -h / 2 - drop / 2, z * d]);
    } else if (p.kind === 'press') {
      part('stripe', [w + 0.2, 1, d + 0.2], [0, h / 2 - 0.4, 0]);
      part('metal', [3, 60, 3], [0, h / 2 + 30, 0]);
      for (let i = 0; i < 3; i++) part('dark', [Math.min(16, w * 0.7), 3, Math.min(16, w * 0.7)], [0, h / 2 + 2 + i * 3.4, 0]);
    } else if (p.kind === 'trolley') {
      part('stripe', [w + 0.2, 4, d + 0.2], [0, -h * 0.2, 0]);
      const q = material('dark');
      for (const x of [-1, 1])
        for (const z of [-0.33, 0.33]) {
          const c = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 20).rotateZ(Math.PI / 2), q.m);
          c.position.set(x * (w / 2 + 0.4), -h / 2 + 4, z * d);
          c.castShadow = true;
          m.add(c);
        }
    }
  }
  private floorGap(p: Prop) {
    const base = this.items.find(i => i.p.base);
    return base ? p.p[1] - base.p.p[1] : 10;
  }
  private place(p: Prop, m: THREE.Object3D) {
    const t = p.rb.translation(),
      q = p.rb.rotation();
    m.position.set(t.x, t.y, t.z);
    m.quaternion.set(q.x, q.y, q.z, q.w);
  }
  /** build the surroundings of the test */
  start(run: LabRun, simple: boolean) {
    this.run = run;
    this.size = Math.max(...run.size, 12);
    this.hall = new Hall(run, simple);
    this.arena.root.add(this.hall.root);
    if (['durability', 'load', 'bridge'].includes(run.test.id)) this.frameOf(run);
    if (['flood', 'wave', 'storm'].includes(run.test.id)) this.gauge(run);
  }
  /** the gantry that carries the press */
  private frameOf(run: LabRun) {
    const [w, h, d] = run.size;
    const q = material('metal');
    const x = w * 0.5 + 14,
      top = h + 58;
    for (const [s, at] of [
      [
        [5, top, 8],
        [-x, top / 2, 0],
      ],
      [
        [5, top, 8],
        [x, top / 2, 0],
      ],
      [
        [x * 2 + 5, 8, 10],
        [0, top, 0],
      ],
      [
        [12, 2, Math.max(40, Math.min(70, d))],
        [-x, 1, 0],
      ],
      [
        [12, 2, Math.max(40, Math.min(70, d))],
        [x, 1, 0],
      ],
    ] as [[number, number, number], [number, number, number]][]) {
      const m = new THREE.Mesh(solidGeometry({ shape: 'box', p: [0, 0, 0], s, mat: 'metal' }, q.u, q.v).translate(0, -s[1] / 2, 0), q.m);
      m.position.set(...at);
      m.castShadow = m.receiveShadow = true;
      this.root.add(m);
    }
  }
  /** a post with a centimetre scale beside the model */
  private gauge(run: LabRun) {
    const h = Math.max(40, Math.min(190, (run.params.depth ?? run.params.height ?? 30) * 1.5));
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 1024;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f5f6f4';
    g.fillRect(0, 0, 64, 1024);
    const step = h > 90 ? 20 : 10;
    for (let y = 0; y <= h; y += h > 90 ? 5 : 2) {
      const big = y % step === 0;
      g.fillStyle = big ? '#c4281b' : '#20262b';
      g.fillRect(0, 1024 - (y / h) * 1024 - (big ? 3 : 1), big ? 40 : 18, big ? 6 : 3);
      if (big && y) {
        g.fillStyle = '#20262b';
        g.font = '700 26px system-ui, sans-serif';
        g.fillText(String(y), 14, 1024 - (y / h) * 1024 + 30);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.BoxGeometry(h * 0.075, h, 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
    m.position.set(-run.size[0] / 2 - this.size * 0.55, h / 2, -run.size[2] * 0.2);
    m.rotation.y = 0.35;
    m.castShadow = true;
    this.root.add(m);
  }
  /** dust and splinters where joints open */
  hit(p: [number, number, number], peak: number) {
    const k = Math.min(1, 0.25 + peak / 600);
    if (!this.bits) {
      const n = 220;
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 0.6, 0.8),
        new THREE.MeshStandardMaterial({ color: '#e9ecee', roughness: 0.5 }),
        n,
      );
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
      this.bits = { mesh, l: [], n };
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d')!;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,.5)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      const d = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: new THREE.CanvasTexture(c),
          color: '#c9c6bf',
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
        70,
      );
      d.frustumCulled = false;
      d.count = 0;
      d.renderOrder = 4;
      this.root.add(d);
      this.dust = { mesh: d, l: [], n: 70 };
    }
    const S = this.size;
    const wet = (this.run?.water?.(p[0], p[2]) ?? 0) > 1;
    const spawn = (o: { l: Bit[]; n: number }, n: number, f: () => Bit) => {
      for (let i = 0; i < n; i++) {
        if (o.l.length >= o.n) o.l.shift();
        o.l.push(f());
      }
    };
    const R = () => Math.random() - 0.5;
    spawn(this.bits, Math.round(26 * k), () => ({
      p: new THREE.Vector3(p[0] + R() * S * 0.2, p[1] + R() * S * 0.1, p[2] + R() * S * 0.1),
      v: new THREE.Vector3(R() * 260 * k, 60 + Math.random() * 190 * k, R() * 260 * k),
      w: new THREE.Vector3(R() * 30, R() * 30, R() * 30),
      q: new THREE.Quaternion().random(),
      age: 0,
      life: 0.7 + Math.random() * 0.8,
      s: 0.12 + Math.random() * 0.22,
    }));
    if (!wet)
      spawn(this.dust!, Math.round(8 * k), () => ({
        p: new THREE.Vector3(p[0] + R() * S * 0.4, p[1] + R() * S * 0.15, p[2] + R() * S * 0.2),
        v: new THREE.Vector3(R() * 40, 8 + Math.random() * 14, R() * 40),
        w: new THREE.Vector3(),
        q: new THREE.Quaternion(),
        age: 0,
        life: 0.9 + Math.random() * 0.9,
        s: S * (0.16 + Math.random() * 0.2),
      }));
  }
  private fly(dt: number) {
    const M = new THREE.Matrix4(),
      V = new THREE.Vector3(),
      q = new THREE.Quaternion();
    const floor = this.hall?.room.floor ?? 0;
    const cam = this.arena.engine.camera;
    for (const [o, soft] of [
      [this.bits, false],
      [this.dust, true],
    ] as const) {
      if (!o) continue;
      o.l = o.l.filter(b => (b.age += dt) < b.life);
      o.l.forEach((b, i) => {
        if (soft) b.v.multiplyScalar(Math.exp(-dt * 2.4));
        else {
          b.v.y -= 981 * dt;
          if (b.p.y < floor + 0.1 && b.v.y < 0) {
            b.p.y = floor + 0.1;
            b.v.set(b.v.x * 0.5, -b.v.y * 0.3, b.v.z * 0.5);
          }
          b.q.multiply(q.setFromEuler(new THREE.Euler(b.w.x * dt, b.w.y * dt, b.w.z * dt)));
        }
        b.p.addScaledVector(b.v, dt);
        const k = b.age / b.life;
        const s = soft ? b.s * (0.6 + k * 1.5) * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.1)) : b.s * (k > 0.8 ? (1 - k) * 5 : 1);
        o.mesh.setMatrixAt(i, M.compose(b.p, soft ? cam.quaternion : b.q, V.setScalar(Math.max(0.001, s))));
      });
      o.mesh.count = o.l.length;
      o.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private flood(dt: number) {
    const r = this.run!;
    if (!r.water || !this.hall) return;
    if (!this.sheet) {
      const { z0, z1, half, top } = this.hall.room;
      const out = top === null;
      const fine = Math.max(110, this.size * 2.6);
      const N = this.arena.engine.quality === 'low' ? 64 : 104;
      const xs = lines(out ? -40000 : -half, out ? 40000 : half, fine, N, out ? 26 : 14),
        zs = lines(out ? -40000 : z0, out ? 40000 : z1, fine, N, out ? 40 : 60);
      const g = new THREE.BufferGeometry();
      const at = new Float32Array(xs.length * zs.length * 3);
      let o = 0;
      for (const x of xs)
        for (const z of zs) {
          at[o] = x;
          at[o + 2] = z;
          o += 3;
        }
      const ix: number[] = [];
      for (let i = 0; i < xs.length - 1; i++)
        for (let j = 0; j < zs.length - 1; j++) {
          const a = i * zs.length + j,
            b = a + zs.length;
          ix.push(a, a + 1, b, a + 1, b + 1, b);
        }
      g.setAttribute('position', new THREE.BufferAttribute(at, 3));
      g.setAttribute('dep', new THREE.BufferAttribute(new Float32Array(at.length / 3), 1));
      g.setIndex(ix);
      const { m, u } = waterMaterial();
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      this.root.add(mesh);
      this.sheet = { mesh, at, u };
    }
    const { mesh, at, u } = this.sheet;
    this.clock += dt;
    u.time.value = this.clock;
    const speed = r.params.current ?? 60;
    u.flow.value.set(0, 14 + speed * 0.7);
    const dep = mesh.geometry.getAttribute('dep') as THREE.BufferAttribute;
    const f = this.hall.room.floor;
    for (let i = 0, k = 0; i < at.length; i += 3, k++) {
      const h = r.water(at[i], at[i + 2]);
      at[i + 1] = f + Math.max(0, h) + 0.04;
      dep.array[k] = Math.max(0, h);
    }
    mesh.geometry.getAttribute('position').needsUpdate = true;
    dep.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    // a camera under the surface sees through water
    const c = this.arena.engine.camera.position;
    const under = c.y < f + r.water(c.x, c.z);
    if (under !== this.sunk) {
      this.sunk = under;
      const sc = this.arena.engine.scene;
      sc.fog = under ? new THREE.Fog('#1c566f', 4, Math.max(200, this.size * 6)) : this.hall.fog;
      sc.background = under ? new THREE.Color('#1c566f') : this.hall.background;
    }
  }
  /** the recorded place of a movable thing */
  put = (n: number, p: THREE.Vector3, q: THREE.Quaternion) => {
    const l = (this.movable ??= this.items.filter(i => i.p.mass || i.p.moving));
    const m = l[n]?.m;
    if (!m) return;
    m.position.copy(p);
    m.quaternion.copy(q);
  };
  private movable: { p: Prop; m: THREE.Object3D | null }[] | null = null;
  /** the recorded water */
  recall(f: Frame, next: Frame, k: number) {
    const r = this.run!;
    r.time = f.t + (next.t - f.t) * k;
    if (r.flood && f.water) {
      r.flood.restore(f.water);
      r.flood.t = r.time;
    }
  }
  /** dt: simulated seconds since the last picture */
  update(dt: number, live: boolean) {
    const r = this.run;
    if (!r) return;
    if (live) for (const i of this.items) if (i.m && (i.p.mass || i.p.moving)) this.place(i.p, i.m);
    this.flood(dt);
    this.fly(dt);
    const w = this.arena.sim.wind?.([0, 10, 0], 0);
    const v = w ? Math.hypot(...w) : 0;
    if (v > 30) {
      const N = 90,
        S = this.size * 2.2;
      if (!this.streaks) {
        this.streaks = new THREE.InstancedMesh(
          new THREE.BoxGeometry(0.07, 0.07, 1),
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42 }),
          N,
        );
        this.streaks.frustumCulled = false;
        this.root.add(this.streaks);
        for (let i = 0; i < N; i++)
          this.pos.push(
            new THREE.Vector3((Math.random() - 0.5) * 2 * S, 0.5 + Math.random() * this.size * 1.3, (Math.random() - 0.5) * 2 * S),
          );
      }
      const d = new THREE.Vector3(...w!).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
      const M = new THREE.Matrix4(),
        sc = new THREE.Vector3(1, 1, Math.min(26, 2 + v * 0.012));
      this.streaks.visible = true;
      this.pos.forEach((p, i) => {
        p.addScaledVector(d, Math.min(v, 2600) * dt * 0.35);
        for (const k of ['x', 'z'] as const) if (Math.abs(p[k]) > S) p[k] -= Math.sign(p[k]) * 2 * S;
        this.streaks!.setMatrixAt(i, M.compose(p, q, sc));
      });
      this.streaks.instanceMatrix.needsUpdate = true;
    } else if (this.streaks) this.streaks.visible = false;
  }
  /** what happens in a room with a wind is only known while it blows */
  clear() {
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    });
    this.root.clear();
    this.hall?.dispose();
    this.hall = null;
    this.items = [];
    this.movable = null;
    this.sheet = null;
    this.streaks = null;
    this.bits = this.dust = null;
    this.pos = [];
    this.run = null;
  }
}
