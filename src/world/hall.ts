/** Where the laboratory stands: a test hall with floor, walls and ceiling, or a proving ground with grass, hills and sky. */
import * as THREE from 'three';
import type { Room } from './labcam.ts';
import type { LabRun } from '../core/lab/lab.ts';

type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => void;
const made: { dispose(): void }[] = [];
const keep = <T extends { dispose(): void }>(x: T): T => (made.push(x), x);
function paint(w: number, h: number, f: Draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!, w, h);
  const t = keep(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
/** repeatable noise, so that the hall looks the same every time */
const dice = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const speckle = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, seed = 7) => {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`;
    const s = 1 + r() * 2.4;
    c.fillRect(r() * w, r() * h, s, s);
  }
};
const blotch = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, seed = 11) => {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * w,
      y = r() * h,
      R = 30 + r() * 90;
    for (const [dx, dy] of [
      [0, 0],
      [w, 0],
      [-w, 0],
      [0, h],
      [0, -h],
    ]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R);
      const v = r() > 0.5 ? 255 : 0;
      g.addColorStop(0, `rgba(${v},${v},${v},${a})`);
      g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
  }
};
const std = (o: THREE.MeshStandardMaterialParameters) => keep(new THREE.MeshStandardMaterial(o));

/** collects boxes of one material into one mesh */
class Boxes {
  private p: number[] = [];
  private n: number[] = [];
  private u: number[] = [];
  /** size in cm of one repeat of the texture */ private tile: number;
  constructor(tile = 100) {
    this.tile = tile;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      const a = Math.abs(n.getX(i)),
        b = Math.abs(n.getY(i));
      const [s, t] = b > 0.5 ? [p.getX(i), p.getZ(i)] : a > 0.5 ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
      this.u.push(s / this.tile, t / this.tile);
    }
    g.applyMatrix4(M);
    this.p.push(...(g.getAttribute('position').array as Float32Array));
    this.n.push(...(g.getAttribute('normal').array as Float32Array));
    g.dispose();
    return this;
  }
  mesh(m: THREE.Material, shadow = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    const x = new THREE.Mesh(g, m);
    x.castShadow = shadow;
    x.receiveShadow = true;
    return x;
  }
}
/** a flat picture on the floor (or, turned, on a wall) */
function decal(w: number, d: number, m: THREE.Material, x: number, y: number, z: number, turn = 0) {
  const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(turn);
  const k = new THREE.Mesh(g, m);
  k.position.set(x, y, z);
  k.receiveShadow = true;
  return k;
}
const flat = (t: THREE.Texture, o: THREE.MeshStandardMaterialParameters = {}) =>
  std({
    map: t,
    transparent: true,
    roughness: 0.7,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -30,
    ...o,
  });

const paintOn = (color: string) => std({ color, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 });
const SKY = '#a9c6dd';
export class Hall {
  root = new THREE.Group();
  room: Room;
  background: THREE.Color;
  fog: THREE.Fog | null;
  private owned: { dispose(): void }[] = [];
  constructor(run: LabRun, plain = false) {
    made.length = 0;
    const { z0, z1, half, floor } = run.room;
    const inside = !run.params.env;
    this.room = { z0, z1, half, floor, top: inside ? 460 : null };
    this.background = new THREE.Color(inside ? '#22282e' : SKY);
    this.fog = inside ? null : new THREE.Fog(SKY, 2500, 30000);
    this.root.position.y = floor;
    if (inside) this.hall(plain);
    else this.ground(plain);
    const w = run.size[0];
    if (run.track) this.lane(run.track, Math.max(34, w * 1.9), run.test.id === 'collision');
    else this.spot(Math.max(...run.size) * 1.5, run.room.floor < 0 ? 0 : 1);
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.owned.push(m.geometry);
    });
    this.owned.push(...made);
    made.length = 0;
  }
  dispose() {
    for (const o of this.owned) o.dispose();
    this.owned = [];
    this.root.removeFromParent();
    this.root.clear();
  }

  private hall(plain: boolean) {
    const { z0, z1, half } = this.room,
      H = this.room.top!,
      L = z1 - z0,
      mid = (z0 + z1) / 2;
    const R = this.root;
    const slab = paint(1024, 1024, (c, w, h) => {
      c.fillStyle = '#6d7478';
      c.fillRect(0, 0, w, h);
      blotch(c, w, h, plain ? 12 : 34, 0.05);
      speckle(c, w, h, 9000, 0.09);
      c.fillStyle = 'rgba(30,34,38,.55)';
      c.fillRect(0, 0, w, 3);
      c.fillRect(0, 0, 3, h);
      c.fillStyle = 'rgba(255,255,255,.18)';
      c.fillRect(0, 3, w, 2);
      c.fillRect(3, 0, 2, h);
    });
    slab.repeat.set((half * 2) / 200, L / 200);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2, L).rotateX(-Math.PI / 2),
      std({ map: slab, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 20 }),
    );
    floor.position.set(0, 0, mid);
    floor.receiveShadow = true;
    R.add(floor);

    // walls: a dark skirting, panels with joints, a coloured band
    const panel = paint(512, 1024, (c, w, h) => {
      c.fillStyle = '#d9dee2';
      c.fillRect(0, 0, w, h);
      speckle(c, w, h, 3000, 0.035);
      const y = (cm: number) => h - (cm / H) * h;
      c.fillStyle = '#4a555f';
      c.fillRect(0, y(100), w, h);
      c.fillStyle = '#d43a2c';
      c.fillRect(0, y(112), w, y(100) - y(112));
      c.fillStyle = 'rgba(0,0,0,.22)';
      for (const k of [190, 280, 370]) c.fillRect(0, y(k), w, 2);
      c.fillRect(0, 0, 3, h);
      c.fillRect(w / 2, 0, 2, h);
      c.fillStyle = 'rgba(255,255,255,.35)';
      for (const k of [190, 280, 370]) c.fillRect(0, y(k) + 2, w, 1);
      c.fillStyle = 'rgba(0,0,0,.35)';
      c.fillRect(0, y(8), w, h);
    });
    const side = (len: number, x: number, z: number, turn: number) => {
      const t = keep(panel.clone());
      t.needsUpdate = true;
      t.repeat.set(len / 240, 1);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), std({ map: t, roughness: 0.75 }));
      m.position.set(x, H / 2, z);
      m.rotation.y = turn;
      m.receiveShadow = true;
      R.add(m);
    };
    side(L, -half, mid, Math.PI / 2);
    side(L, half, mid, -Math.PI / 2);
    side(half * 2, 0, z0, 0);
    side(half * 2, 0, z1, Math.PI);

    // ceiling with beams and lamps
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, L).rotateX(Math.PI / 2), std({ color: '#59636c', roughness: 0.9 }));
    roof.position.set(0, H, mid);
    R.add(roof);
    const steel = new Boxes(),
      lamp = new Boxes(),
      post = new Boxes(),
      duct = new Boxes();
    for (let z = z0 + 120; z < z1 - 40; z += 240) {
      steel
        .box(0, H - 14, z, half * 2, 5, 16)
        .box(0, H - 24, z, half * 2, 18, 3)
        .box(0, H - 35, z, half * 2, 5, 16);
      for (const x of [-half + 9, half - 9]) post.box(x, H / 2, z, 18, H, 22);
      if (z + 120 < z1) for (const x of [-half * 0.55, 0, half * 0.55]) lamp.box(x, H - 40, z + 120, 34, 3, 150);
    }
    duct.box(-half * 0.8, H - 60, mid, 44, 34, L - 30).box(half * 0.86, H - 52, mid, 20, 8, L - 30);
    R.add(steel.mesh(std({ color: '#7d8993', roughness: 0.5, metalness: 0.45 }), false));
    R.add(post.mesh(std({ color: '#56626d', roughness: 0.55, metalness: 0.35 }), false));
    R.add(duct.mesh(std({ color: '#aeb7be', roughness: 0.35, metalness: 0.6 }), false));
    R.add(lamp.mesh(std({ color: '#ffffff', emissive: '#fff6e6', emissiveIntensity: 1.5 }), false));

    // a gate in the back wall (where the water comes in), a control room behind glass, signs
    const gate = paint(256, 256, (c, w, h) => {
      c.fillStyle = '#8d979f';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        c.fillStyle = 'rgba(0,0,0,.28)';
        c.fillRect(0, y, w, 2);
        c.fillStyle = 'rgba(255,255,255,.2)';
        c.fillRect(0, y + 2, w, 3);
      }
    });
    R.add(new Boxes(120).box(0, 135, z0 + 3, 460, 270, 6).mesh(std({ map: gate, roughness: 0.5, metalness: 0.4 }), false));
    R.add(
      new Boxes()
        .box(-238, 140, z0 + 6, 16, 280, 12)
        .box(238, 140, z0 + 6, 16, 280, 12)
        .box(0, 280, z0 + 6, 492, 20, 12)
        .mesh(std({ color: '#e8b92c', roughness: 0.5 }), false),
    );
    const cz = Math.max(z0 + 330, Math.min(z1 - 330, this.room.z0 + 760));
    R.add(new Boxes().box(half - 4, 235, cz, 8, 150, 420).mesh(std({ color: '#2c353d', roughness: 0.6 }), false));
    const pane = new Boxes();
    for (let i = 0; i < 4; i++) pane.box(half - 9, 238, cz - 150 + i * 100, 2, 116, 92);
    R.add(pane.mesh(std({ color: '#86b9d6', roughness: 0.08, metalness: 0.2, emissive: '#3f6f8c', emissiveIntensity: 0.5 }), false));
    const board = (text: string, sub: string) =>
      paint(
        1024,
        256,
        (c, w, h) => {
          c.fillStyle = '#d43a2c';
          c.fillRect(0, 0, w, h);
          c.fillStyle = '#fff';
          c.fillRect(0, h - 74, w, 74);
          c.textAlign = 'center';
          c.font = '900 132px system-ui, sans-serif';
          c.fillText(text, w / 2, 146);
          c.fillStyle = '#20262b';
          c.font = '600 46px system-ui, sans-serif';
          c.fillText(sub, w / 2, h - 22);
        },
        false,
      );
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(300, 75), std({ map: board('TEST LAB', 'BRICK UNIVERSE'), roughness: 0.6 }));
    sign.position.set(0, 345, z0 + 2);
    R.add(sign);
    const sign2 = sign.clone();
    sign2.position.set(0, 330, z1 - 2);
    sign2.rotation.y = Math.PI;
    R.add(sign2);

    // things that stand along the walls
    const crate = new Boxes(60),
      rack = new Boxes(),
      dark = new Boxes(),
      screen = new Boxes();
    const r = dice(41);
    for (let z = z0 + 90; z < z1 - 90; z += 150 + r() * 190) {
      const k = r();
      if (k < 0.45) {
        const s = 46 + r() * 26;
        crate.box(-half + 60, s / 2, z, s, s, s, r() * 0.3);
        if (r() > 0.4) crate.box(-half + 58, s + s * 0.35, z + 4, s * 0.7, s * 0.7, s * 0.7, r());
      } else if (k < 0.75) {
        rack.box(-half + 48, 95, z, 50, 190, 80);
        for (let i = 0; i < 5; i++) dark.box(-half + 74, 30 + i * 34, z, 2, 24, 70);
      } else {
        rack
          .box(-half + 60, 76, z, 60, 4, 140)
          .box(-half + 60, 37, z - 62, 50, 74, 4)
          .box(-half + 60, 37, z + 62, 50, 74, 4);
        dark.box(-half + 52, 104, z - 30, 4, 36, 56).box(-half + 52, 104, z + 32, 4, 36, 56);
        screen.box(-half + 54.5, 104, z - 30, 1, 31, 51).box(-half + 54.5, 104, z + 32, 1, 31, 51);
      }
    }
    const wood = paint(256, 256, (c, w, h) => {
      c.fillStyle = '#b68a55';
      c.fillRect(0, 0, w, h);
      speckle(c, w, h, 1500, 0.08);
      c.fillStyle = 'rgba(50,28,8,.5)';
      for (let i = 0; i <= 4; i++) c.fillRect(0, i * 64 - 2, w, 4);
      c.fillRect(0, 0, 10, h);
      c.fillRect(w - 10, 0, 10, h);
    });
    R.add(crate.mesh(std({ map: wood, roughness: 0.8 })));
    R.add(rack.mesh(std({ color: '#3d6f94', roughness: 0.5, metalness: 0.2 })));
    R.add(dark.mesh(std({ color: '#1c2227', roughness: 0.4 })));
    R.add(screen.mesh(std({ color: '#0c1a22', emissive: '#2c9bd0', emissiveIntensity: 0.9 }), false));
    // a handrail before the control room side
    const rail = new Boxes();
    for (let z = z0 + 40; z < z1 - 40; z += 100) rail.box(half - 130, 50, z, 5, 100, 5);
    for (const y of [54, 98]) rail.box(half - 130, y, mid, 4, 4, L - 80);
    R.add(rail.mesh(std({ color: '#e8b92c', roughness: 0.45 })));
  }

  private ground(plain: boolean) {
    const R = this.root;
    const grass = paint(1024, 1024, (c, w, h) => {
      c.fillStyle = '#6f9350';
      c.fillRect(0, 0, w, h);
      blotch(c, w, h, plain ? 14 : 40, 0.07, 5);
      const r = dice(3);
      for (let i = 0; i < 26000; i++) {
        c.fillStyle = `hsla(${78 + r() * 34},${28 + r() * 30}%,${24 + r() * 30}%,.55)`;
        c.fillRect(r() * w, r() * h, 1 + r(), 2 + r() * 5);
      }
    });
    grass.repeat.set(400, 400);
    const land = new THREE.Mesh(
      new THREE.PlaneGeometry(120000, 120000).rotateX(-Math.PI / 2),
      std({ map: grass, roughness: 1, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 400 }),
    );
    land.receiveShadow = true;
    land.position.y = -0.4;
    R.add(land);
    // a wide concrete apron with joints, longer than any track
    const { z0, z1 } = this.room;
    const L = z1 - z0 + 1600,
      mid = (z0 + z1) / 2,
      W = 1500;
    const slab = paint(1024, 1024, (c, w, h) => {
      c.fillStyle = '#74797b';
      c.fillRect(0, 0, w, h);
      blotch(c, w, h, 30, 0.06, 9);
      speckle(c, w, h, 16000, 0.12);
      c.fillStyle = 'rgba(25,28,30,.6)';
      c.fillRect(0, 0, w, 4);
      c.fillRect(0, 0, 4, h);
    });
    slab.repeat.set(W / 300, L / 300);
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(W, L).rotateX(-Math.PI / 2),
      std({ map: slab, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 20 }),
    );
    apron.position.set(0, 0, mid);
    apron.receiveShadow = true;
    R.add(apron);
    const line = std({ color: '#f2f3f1', roughness: 0.7 });
    R.add(
      new Boxes()
        .box(-W / 2 + 20, 0.02, mid, 10, 0.06, L)
        .box(W / 2 - 20, 0.02, mid, 10, 0.06, L)
        .mesh(line, false),
    );
    // hills all round, two rows, so that the horizon is never a bare edge
    const ridge = (rad: number, high: number, col: string, seed: number) => {
      const n = 180;
      const p: number[] = [],
        ix: number[] = [];
      const r = dice(seed);
      const f = [2, 5, 11, 23].map(k => [k, r() * 6.28, r() * 0.6 + 0.4]);
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const h = f.reduce((q, [k, o, g], j) => q + (Math.sin(a * k + o) * g) / (j + 1), 0) * 0.3 + 0.75;
        for (const [q, y] of [
          [0.82, -400],
          [0.94, high * h * 0.45],
          [1, high * h],
        ])
          p.push(Math.cos(a) * rad * q, y, Math.sin(a) * rad * q);
      }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 2; j++) {
          const a = i * 3 + j;
          ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, std({ color: col, roughness: 1, side: THREE.DoubleSide }));
      R.add(m);
    };
    ridge(26000, 1900, '#5d7f56', 5);
    ridge(42000, 5200, '#6d8a86', 17);
    // trees and lamp posts give the eye a scale
    const r = dice(77);
    const trunk = new THREE.CylinderGeometry(9, 14, 160, 7).translate(0, 80, 0),
      crown = new THREE.IcosahedronGeometry(110, 1).translate(0, 230, 0);
    const N = plain ? 90 : 260;
    const T = new THREE.InstancedMesh(trunk, std({ color: '#6b4a2c', roughness: 0.95 }), N),
      C = new THREE.InstancedMesh(crown, std({ color: '#ffffff', roughness: 0.9, flatShading: true }), N);
    const M = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    for (let i = 0; i < N; i++) {
      const s = 0.8 + r() * 1.3;
      let x = 0,
        z = 0;
      do {
        const a = r() * 6.283,
          d = 1700 + r() ** 1.6 * 15000;
        x = Math.cos(a) * d;
        z = mid + Math.sin(a) * d;
      } while (Math.abs(x) < W / 2 + 350 && z > mid - L / 2 - 300 && z < mid + L / 2 + 300);
      M.compose(
        new THREE.Vector3(x, -2, z),
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6),
        new THREE.Vector3(s, s * (0.9 + r() * 0.4), s),
      );
      T.setMatrixAt(i, M);
      C.setMatrixAt(i, M);
      C.setColorAt(i, new THREE.Color().setHSL(0.25 + r() * 0.08, 0.35 + r() * 0.15, 0.2 + r() * 0.12));
    }
    T.frustumCulled = C.frustumCulled = false;
    R.add(T, C);
    const mast = new Boxes(),
      head = new Boxes(),
      wallB = new Boxes(200),
      roofB = new Boxes();
    for (let z = z0 - 200; z < z1 + 400; z += 700)
      for (const x of [-W / 2 - 60, W / 2 + 60]) (mast.box(x, 260, z, 10, 520, 10), head.box(x - Math.sign(x) * 40, 520, z, 90, 8, 26));
    wallB.box(-W / 2 - 700, 170, mid - 300, 520, 340, 1300).box(W / 2 + 800, 120, mid + 500, 600, 240, 700);
    roofB.box(-W / 2 - 700, 350, mid - 300, 560, 20, 1340).box(W / 2 + 800, 250, mid + 500, 640, 20, 740);
    const clad = paint(256, 256, (c, w, h) => {
      c.fillStyle = '#cfd6da';
      c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(0,0,0,.1)';
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 3, h);
      c.fillStyle = '#56707f';
      c.fillRect(20, 90, 90, 70);
      c.fillRect(146, 90, 90, 70);
    });
    R.add(mast.mesh(std({ color: '#79848c', metalness: 0.5, roughness: 0.5 })), head.mesh(std({ color: '#dfe5e8' })));
    R.add(wallB.mesh(std({ map: clad, roughness: 0.8 })), roofB.mesh(std({ color: '#7a3a30', roughness: 0.8 })));
    // sky
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(52000, 32, 20),
      keep(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          uniforms: { low: { value: new THREE.Color(SKY) }, high: { value: new THREE.Color('#3f7fc0') } },
          vertexShader:
            'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec3 d; uniform vec3 low, high;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main(){ vec3 v = normalize(d); float y = max(v.y, 0.0); vec3 c = mix(low, high, pow(y, 0.55));
            vec2 p = v.xz / (y + 0.12) * 1.6; float k = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { k += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; }
            float cloud = smoothstep(0.5, 0.78, k) * smoothstep(0.02, 0.22, y); c = mix(c, vec3(0.97, 0.98, 1.0), cloud * 0.85);
            float s = max(dot(v, normalize(vec3(0.45, 0.85, 0.55))), 0.0); c += vec3(1.0, 0.9, 0.7) * (pow(s, 900.0) * 3.0 + pow(s, 24.0) * 0.12);
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
        }),
      ),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    R.add(dome);
  }

  /** the marked track: start line, a tick every 10 cm, a number every metre (or every five), the zone of the impact */
  private lane(k: { start: number; end: number }, w: number, both: boolean) {
    const R = this.root,
      { start, end } = k,
      len = end - start;
    const lines = new Boxes();
    const y = 0.03;
    const from = start - Math.max(60, w * 1.2),
      to = end;
    for (const x of [-w / 2, w / 2]) lines.box(x, y, (from + to) / 2, 1.2, 0.05, to - from);
    for (let d = 0; d <= len + 0.01; d += 10) {
      const big = d % 100 === 0,
        five = d % 50 === 0;
      const l = big ? 9 : five ? 6 : 3;
      for (const s of [-1, 1]) lines.box(s * (w / 2 - l / 2), y, end - d, l, 0.05, big ? 0.9 : 0.5);
    }
    R.add(lines.mesh(paintOn('#e9ebe8'), false));
    // two dark tracks of tyres and a rail between them
    const rail = new Boxes();
    rail.box(0, 0.02, (from + end - 12) / 2, 1.6, 0.05, end - 12 - from);
    R.add(rail.mesh(paintOn('#2d3338'), false));
    const step = len > 1200 ? 5 : 1;
    const label = (text: string, colour = '#f6f7f5', size = 128) =>
      paint(
        size * 2,
        size,
        (c, cw, ch) => {
          c.fillStyle = colour;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = `800 ${size * 0.72}px system-ui, sans-serif`;
          c.fillText(text, cw / 2, ch / 2);
        },
        false,
      );
    for (let m = step; m * 100 <= len + 0.01; m += step) {
      const t = flat(label(`${m} m`));
      R.add(decal(24, 12, t, w / 2 + 15, y, end - m * 100, Math.PI));
      R.add(decal(24, 12, t, -w / 2 - 15, y, end - m * 100, Math.PI));
    }
    const check = paint(256, 64, (c, cw, ch) => {
      c.fillStyle = '#f7f7f5';
      c.fillRect(0, 0, cw, ch);
      c.fillStyle = '#15191d';
      for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) c.fillRect(i * 32, j * 32, 32, 32);
    });
    check.repeat.set(Math.max(1, Math.round(w / 24)), 1);
    R.add(decal(w, 6, flat(check, { transparent: false }), 0, y, start + 3));
    R.add(decal(46, 23, flat(label('START', '#ffd23a')), 0, y, start - w * 0.5 - 40, Math.PI));
    const hatch = paint(128, 128, (c, cw, ch) => {
      c.fillStyle = '#efc02c';
      c.fillRect(0, 0, cw, ch);
      c.strokeStyle = '#1b1f23';
      c.lineWidth = 26;
      for (const x of [-128, -64, 0, 64, 128]) {
        c.beginPath();
        c.moveTo(x - 20, 148);
        c.lineTo(x + 148, -20);
        c.stroke();
      }
    });
    hatch.repeat.set(Math.round((w + 30) / 12), 1);
    const at = both ? (start + end) / 2 : end;
    const zone = Math.min(len * 0.2, Math.max(50, w));
    const hm = flat(hatch, { transparent: false });
    for (const z of both ? [at - zone, at + zone] : [at - zone]) R.add(decal(w + 30, 10, hm, 0, y, z));
    const wash = std({
      color: '#e0432f',
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    R.add(decal(w, both ? zone * 2 : zone, wash, 0, 0.015, both ? at : at - zone / 2));
    // two cameras on stands watch the zone
    const leg = new Boxes(),
      box = new Boxes();
    for (const s of [-1, 1]) {
      const x = s * (w / 2 + 150),
        z = at - zone * 0.7;
      leg.box(x, 60, z, 3, 120, 3);
      for (const a of [0, 2.1, 4.2]) leg.box(x + Math.cos(a) * 16, 3, z + Math.sin(a) * 16, 34, 3, 3, -a);
      box.box(x, 128, z, 22, 14, 12).box(x - s * 14, 128, z, 8, 9, 9);
    }
    R.add(leg.mesh(std({ color: '#2b3238', roughness: 0.4, metalness: 0.5 })), box.mesh(std({ color: '#1a1f24', roughness: 0.5 })));
  }
  /** the marked place for tests on the spot: a square with a centimetre scale */
  private spot(size: number, on: number) {
    if (!on) return;
    const s = Math.ceil(Math.max(30, size) / 10) * 10;
    const t = paint(
      1024,
      1024,
      (c, w, h) => {
        const k = w / (s * 2 + 10);
        c.translate(w / 2, h / 2);
        c.fillStyle = 'rgba(246,247,245,.5)';
        for (let d = -s; d <= s; d += 10) {
          const b = d % 50 === 0 ? 0.7 : 0.25;
          c.fillRect(d * k - (b * k) / 2, -s * k, b * k, 2 * s * k);
          c.fillRect(-s * k, d * k - (b * k) / 2, 2 * s * k, b * k);
        }
        c.strokeStyle = '#efc02c';
        c.lineWidth = 2.2 * k;
        c.strokeRect(-s * k, -s * k, 2 * s * k, 2 * s * k);
        c.fillStyle = '#f6f7f5';
        c.font = `700 ${Math.max(14, 4.2 * k)}px system-ui, sans-serif`;
        c.textAlign = 'left';
        for (let d = -s + 50 - (s % 50 ? s % 50 : 0) * 0; d < s; d += 50) if (d) c.fillText(`${Math.abs(d)} cm`, d * k + 4, s * k - 8);
      },
      false,
    );
    this.root.add(decal(s * 2 + 10, s * 2 + 10, flat(t), 0, 0.02, 0));
  }
}
