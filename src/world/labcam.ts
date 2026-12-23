/** The cameras of the laboratory. Each of them is a place and a point to look at, worked out from where the model is. */
import * as THREE from 'three';
import type { Arena } from './arena.ts';
import type { LabRun, TestId } from '../core/lab/lab.ts';

export type LabView = 'auto' | 'free' | 'follow' | 'side' | 'front' | 'top' | 'close';
export const VIEWS: [LabView, string][] = [
  ['auto', 'Film'],
  ['free', 'Free'],
  ['follow', 'Follow'],
  ['side', 'Side'],
  ['front', 'Front'],
  ['top', 'Top'],
  ['close', 'Close-up'],
];
const UP = new THREE.Vector3(0, 1, 0);

export interface Room {
  z0: number;
  z1: number;
  half: number;
  floor: number;
  /** null outdoors */ top: number | null;
}
export class LabCamera {
  view: LabView = 'auto';
  /** seconds of the test, set from outside so that a replay films the same way */ time = 0;
  room: Room = { z0: -700, z1: 700, half: 700, floor: 0, top: null };
  /** width of the panels that cover the picture, px */ panels = 0;
  private arena: Arena;
  private size: [number, number, number] = [10, 10, 10];
  private S = 20;
  private test: TestId = 'drop';
  private track: LabRun['track'] = null;
  private impact: number | null = null;
  private hit: THREE.Vector3 | null = null;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private at = new THREE.Vector3();
  private last = new THREE.Vector3();
  private shot = '';
  private turn = 0;
  constructor(arena: Arena) {
    this.arena = arena;
  }
  begin(run: LabRun) {
    this.size = run.size as [number, number, number];
    this.S = Math.max(12, Math.hypot(...run.size));
    this.test = run.test.id;
    this.track = run.track;
    this.impact = null;
    this.hit = run.track
      ? new THREE.Vector3(
          0,
          run.size[1] * 0.4,
          run.others.length || this.test === 'collision' ? (run.track.start + run.track.end) / 2 : run.track.end,
        )
      : null;
    this.shot = '';
    this.turn = 0;
    this.time = 0;
  }
  /** the moment and the place of the blow, once known */
  mark(t: number | null, p?: [number, number, number]) {
    this.impact = t;
    if (p && !this.track) this.hit = new THREE.Vector3(...p);
  }
  set(v: LabView) {
    this.view = v;
    this.shot = '';
    if (v === 'free') this.arena.setCamera('orbit', true);
    else this.arena.setCamera('rig');
  }
  /** a place in the room: not in a wall, not in the ceiling, not under the floor */
  keep(p: THREE.Vector3, gap = 12) {
    const r = this.room;
    if (r.top !== null) {
      p.x = Math.max(-r.half + gap, Math.min(r.half - gap, p.x));
      p.z = Math.max(r.z0 + gap, Math.min(r.z1 - gap, p.z));
      p.y = Math.min(r.floor + r.top - gap, p.y);
    }
    p.y = Math.max(r.floor + 2, p.y);
    return p;
  }
  /** seconds to the blow, as far as it can be told from the speed */
  private eta(z: number, v: number) {
    if (this.impact !== null) return this.impact - this.time;
    if (!this.track || !this.hit) return Infinity;
    const left = this.hit.z - this.size[2] / 2 - z;
    return v > 15 ? left / v : Infinity;
  }
  /** what the film shows now */
  private direct(v: number): string {
    const eta = this.eta(this.at.z, v);
    if (this.track) {
      if (eta < Math.min(0.6, (this.S * 1.3) / Math.max(60, v)) && eta > -2.2) return 'blow';
      if (eta <= -2.2) return 'round';
      const way = (this.at.z + this.size[2] / 2 - this.track.start) / Math.max(1, Math.abs(this.hit!.z - this.track.start));
      return way < 0.22 ? 'start' : way < 0.5 ? 'pass' : 'chase';
    }
    if (this.test === 'flood' || this.test === 'wave' || this.test === 'storm')
      return this.time < 4 ? 'hall' : this.time % 16 < 8 ? 'round' : 'low';
    if (this.test === 'jump' || this.test === 'rough') return this.time % 9 < 5 ? 'pass' : 'chase';
    if (this.test === 'drop') return 'low';
    return 'round';
  }
  update = (dt: number, first: boolean) => {
    const s = this.arena.state();
    if (!s) return;
    const a = this.at.set(...s.p);
    const S = this.S,
      [W, H, D] = this.size;
    const v = Math.hypot(s.v[0], s.v[2]);
    const name = this.view === 'auto' ? 'auto:' + this.direct(s.v[2]) : this.view;
    const cut = first || name !== this.shot;
    if (cut) this.turn = 0;
    this.shot = name;
    this.turn += dt;
    const p = new THREE.Vector3(),
      t = new THREE.Vector3();
    let lag = 7,
      /** moves along with the model */ ride = true;
    const blow = this.hit ?? a;
    switch (name.replace('auto:', '')) {
      case 'start':
        // beside the start line, looking down the whole track
        ride = false;
        p.set(-S * 0.95 - W, a.y + S * 0.62, (this.track?.start ?? 0) - D - S * 1.5);
        t.set(W * 0.4, a.y, a.z + S * 1.1);
        break;
      case 'pass':
      case 'side':
        p.set(a.x + S * 2.1 + W * 0.3, a.y + S * 0.42, a.z + S * 0.15);
        t.set(a.x, a.y, a.z + Math.min(S * 0.12, v * 0.03));
        break;
      case 'chase':
      case 'follow':
        p.set(a.x - S * 0.5, a.y + S * 0.72, a.z - S * 1.75);
        t.set(a.x, a.y + S * 0.05, a.z + S * 0.8);
        break;
      case 'front':
        if (this.track) {
          p.set(S * 1.05 + W * 0.4, H * 0.5 + S * 0.42, Math.min(blow.z - 4, a.z + S * 2.6));
          if (this.test === 'collision') p.z = a.z + S * 2.2;
        } else p.set(a.x + S * 0.35, a.y + S * 0.5, a.z + S * 2.2);
        t.copy(a);
        break;
      case 'top':
        p.set(a.x, a.y + S * 2.9, a.z - 0.5);
        t.set(a.x, a.y, a.z);
        break;
      case 'blow':
        ride = false;
        p.set(S * 1.75 + W * 0.35, H * 0.35 + S * 0.5, blow.z - (this.test === 'collision' ? 0 : D * 0.75 + S * 0.15));
        t.set(0, H * 0.3, blow.z - (this.test === 'collision' ? 0 : D * 0.68));
        lag = 3;
        break;
      case 'close': {
        ride = !this.track;
        const c = this.track
          ? new THREE.Vector3(0, H * 0.35, blow.z - D * 0.22)
          : (this.impact !== null && this.time >= this.impact && this.hit) || a;
        p.set(c.x + S * 0.85 + W * 0.3, c.y + S * 0.3, c.z - S * 0.5);
        t.copy(c);
        lag = 4;
        break;
      }
      case 'hall':
        p.set(S * 1.7, a.y + S * 0.9, a.z + S * 2.3);
        t.set(0, H * 0.3, a.z - S * 0.6);
        break;
      case 'low':
        p.set(a.x + S * 1.5, this.room.floor + Math.max(H * 0.55, S * 0.3) + (this.test === 'drop' ? 0 : S * 0.35), a.z + S * 1.7);
        t.copy(a);
        break;
      default: {
        const k = 0.7 + this.turn * 0.22;
        p.set(a.x + Math.cos(k) * S * 1.75, a.y + S * 0.75, a.z + Math.sin(k) * S * 1.75);
        t.copy(a);
      }
    }
    // the panels at the sides leave a narrower picture: step back
    const el = this.arena.engine.renderer.domElement;
    const free = Math.max(0.3, (el.clientWidth - this.panels) / Math.max(1, el.clientHeight));
    p.sub(t)
      .multiplyScalar(Math.min(1.9, Math.max(1, 1.35 / free)))
      .add(t);
    this.keep(p);
    if (ride && !cut) {
      const d = a.clone().sub(this.last);
      this.pos.add(d);
      this.look.add(d);
      this.keep(this.pos);
    }
    this.last.copy(a);
    const k = cut ? 1 : 1 - Math.exp(-dt * lag);
    if (cut) {
      this.pos.copy(p);
      this.look.copy(t);
    } else {
      this.pos.lerp(p, k);
      this.look.lerp(t, k);
    }
    const cam = this.arena.engine.camera;
    cam.position.copy(this.pos);
    cam.up.copy(UP);
    cam.lookAt(this.look);
    this.arena.engine.controls.target.copy(this.look);
  };
}
