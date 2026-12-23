/** Draws a running lab test: rig, water, wind. */
import * as THREE from 'three';
import type { Arena } from './arena.ts';
import type { LabRun, Prop, PropMat } from '../core/lab/lab.ts';
import { material, solidGeometry } from './materials.ts';
import type { Mat } from '../core/world/layout.ts';
const MAT: Record<PropMat, Mat> = {
  steel: 'metal',
  concrete: 'concrete',
  wood: 'wood',
  table: 'concrete',
  red: 'red',
  rubber: 'dark',
  ice: 'glass',
};
let table: THREE.MeshStandardMaterial | null = null;
/** tabletop with a centimetre grid, heavier every 10 cm */
function tableMaterial() {
  if (table) return table;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c9ced2';
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(30,45,60,.13)';
  for (let i = 0; i < 10; i++) {
    g.fillRect(i * 51.2, 0, 1, 512);
    g.fillRect(0, i * 51.2, 512, 1);
  }
  g.fillStyle = 'rgba(30,45,60,.42)';
  g.fillRect(0, 0, 3, 512);
  g.fillRect(0, 0, 512, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return (table = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }));
}
export class LabRoom {
  private arena: Arena;
  private items: { p: Prop; m: THREE.Mesh }[] = [];
  private root = new THREE.Group();
  private water: THREE.Mesh | null = null;
  private streaks: THREE.InstancedMesh | null = null;
  private pos: THREE.Vector3[] = [];
  private size = 40;
  run: LabRun | null = null;
  constructor(arena: Arena) {
    this.arena = arena;
    arena.root.add(this.root);
  }
  add = (p: Prop) => {
    const mt = p.mat === 'table' ? { m: tableMaterial(), u: 10, v: 10 } : material(MAT[p.mat]);
    let g: THREE.BufferGeometry;
    const [w, h, d] = p.s;
    if (p.shape === 'ball') g = new THREE.SphereGeometry(w / 2, 28, 18);
    else if (p.shape === 'cyl') g = new THREE.CylinderGeometry(h / 2, h / 2, w, 20).rotateZ(Math.PI / 2);
    else if (p.shape === 'wedge')
      g = solidGeometry({ shape: 'wedge', p: [0, 0, 0], s: [w, h, d], mat: 'wood' }, mt.u, mt.v)
        .rotateY(Math.PI)
        .translate(0, -h / 2, 0);
    else g = solidGeometry({ shape: 'box', p: [0, 0, 0], s: [w, h, d], mat: 'wood' }, mt.u, mt.v).translate(0, -h / 2, 0);
    const m = new THREE.Mesh(g, mt.m);
    m.castShadow = p.mat !== 'table';
    m.receiveShadow = true;
    m.userData.own = true;
    this.root.add(m);
    this.items.push({ p, m });
    this.place(p, m);
  };
  private place(p: Prop, m: THREE.Mesh) {
    const t = p.rb.translation(),
      q = p.rb.rotation();
    m.position.set(t.x, t.y, t.z);
    m.quaternion.set(q.x, q.y, q.z, q.w);
  }
  start(run: LabRun) {
    this.run = run;
    this.size = Math.max(...run.size, 12);
  }
  update(dt: number) {
    const r = this.run;
    if (!r) return;
    for (const i of this.items) if (i.p.mass || i.p.moving) this.place(i.p, i.m);
    if (r.water) {
      if (!this.water) {
        const S = Math.max(220, this.size * 7);
        this.water = new THREE.Mesh(
          new THREE.PlaneGeometry(S, S, 90, 90).rotateX(-Math.PI / 2),
          new THREE.MeshPhysicalMaterial({
            color: '#2d86b5',
            transparent: true,
            opacity: 0.72,
            roughness: 0.08,
            metalness: 0,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        this.water.renderOrder = 3;
        this.water.userData.own = true;
        this.root.add(this.water);
      }
      const a = this.water.geometry.getAttribute('position') as THREE.BufferAttribute;
      const at = this.arena.sim.main(r.c).rb.translation();
      /* the sheet follows the model in whole grid steps */ const g = Math.max(220, this.size * 7) / 90;
      const cx = Math.round(at.x / g) * g,
        cz = Math.round(at.z / g) * g;
      this.water.position.set(cx, 0, cz);
      for (let i = 0; i < a.count; i++) a.setY(i, Math.max(-0.6, r.water(a.getX(i) + cx, a.getZ(i) + cz)));
      a.needsUpdate = true;
      this.water.geometry.computeVertexNormals();
    }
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
        this.streaks.userData.own = true;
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
  clear() {
    this.root.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    this.root.clear();
    this.items = [];
    this.water = null;
    this.streaks = null;
    this.pos = [];
    this.run = null;
  }
}
