/** Motion of bricks as they are placed, removed, or assembled one after another. Only pictures move; the model is already final. */
import * as THREE from 'three';
import { BrickLayer, mat4, Overlay } from '../../render/bricks.ts';
import type { PartDef, PartsLibrary } from '../../core/parts/library.ts';
import type { Mat } from '../../core/math.ts';
import { click } from './sound.ts';

interface Drop {
  id: number;
  m: Mat;
  t0: number;
  dur: number;
  h: number;
  hit: boolean;
  shown: boolean;
}
interface Gone {
  key: number;
  m: Mat;
  t0: number;
}
const M = new THREE.Matrix4(),
  S = new THREE.Matrix4();
const DUR = 190,
  LEAVE = 170;
/** height above the resting place and vertical squash at time k (0…1): fall, press in, settle */
export function curve(k: number): { up: number; squash: number } {
  if (k <= 0) return { up: 1, squash: 1 };
  if (k >= 1) return { up: 0, squash: 1 };
  if (k < 0.55) {
    const u = k / 0.55;
    return { up: 1 - u * u, squash: 1 };
  }
  const u = (k - 0.55) / 0.45;
  return { up: 0, squash: 1 - 0.085 * Math.sin(u * Math.PI) * (1 - u * 0.5) };
}
export class Landing {
  on = true;
  sound = true;
  private drops = new Map<number, Drop>();
  private gone: Gone[] = [];
  private leaving = new BrickLayer();
  private flash = new Overlay('#ffffff', 0.34, false);
  private flashAt = 0;
  private flashOn = false;
  private layer: BrickLayer;
  private n = 0;
  private lastClick = 0;
  private done: (() => void) | null = null;
  private total = 0;
  private hits = 0;
  root = new THREE.Group();
  constructor(layer: BrickLayer, lib: PartsLibrary) {
    this.layer = layer;
    this.leaving.shadows = false;
    this.root.add(this.leaving.root, this.flash.root);
  }
  get busy() {
    return this.drops.size > 0 || this.gone.length > 0 || this.flashOn;
  }
  /** how much of a running assembly is in place */
  get assembled() {
    return this.total ? this.hits / this.total : 1;
  }
  /** one or a few bricks pressed into place */
  land(l: { id: number; m: Mat; def: PartDef }[], h = 26) {
    if (this.sound && l.length) click(0.9 + Math.random() * 0.2, this.on ? DUR * 0.55 : 0, Math.min(1, 0.55 + l[0].def.mass / 12));
    if (!this.on || l.length > 400) return;
    const t = performance.now();
    for (const b of l) {
      this.drops.set(b.id, { id: b.id, m: b.m, t0: t, dur: DUR, h, hit: false, shown: true });
      this.pose(b.id, b.m, h, 1);
    }
    this.flash.show(l);
    this.flash.strength(0);
    this.flashAt = t + DUR * 0.55;
    this.flashOn = true;
  }
  /** a whole model builds itself from the ground up */
  assemble(l: { id: number; m: Mat; def: PartDef; bottom: number }[], done?: () => void) {
    this.finish();
    if (!this.on || !l.length) {
      done?.();
      return;
    }
    const s = [...l].sort((a, b) => b.bottom - a.bottom || a.m[2] - b.m[2] || a.m[0] - b.m[0]);
    const span = Math.min(6500, 900 + s.length * 3.2);
    const t = performance.now() + 60;
    this.total = s.length;
    this.hits = 0;
    this.done = done ?? null;
    s.forEach((b, i) => {
      this.drops.set(b.id, { id: b.id, m: b.m, t0: t + (span * i) / s.length, dur: 260, h: 90, hit: false, shown: false });
      this.layer.setWorld(b.id, M.makeScale(0, 0, 0));
    });
  }
  leave(l: { def: PartDef; color: number; m: Mat }[]) {
    if (this.sound && l.length) click(0.62, 0, 0.5);
    if (!this.on || l.length > 200) return;
    const t = performance.now();
    for (const b of l) {
      const key = ++this.n;
      this.leaving.set(key, b.def, b.color, b.m);
      this.gone.push({ key, m: b.m, t0: t });
    }
  }
  /** the brick was changed by something else, so its picture is already right */
  forget(id: number) {
    this.drops.delete(id);
  }
  /** jump to the end */
  finish() {
    for (const d of this.drops.values()) this.pose(d.id, d.m, 0, 1);
    this.drops.clear();
    for (const g of this.gone) this.leaving.remove(g.key);
    this.gone = [];
    this.flash.clear();
    this.flashOn = false;
    const f = this.done;
    this.done = null;
    this.total = 0;
    f?.();
  }
  private pose(id: number, m: Mat, up: number, squash: number) {
    mat4(m, M);
    if (squash !== 1) {
      const e = this.layer.entries.get(id);
      const base = e ? e.bb[4] : m[1];
      S.makeTranslation(0, base, 0).multiply(new THREE.Matrix4().makeScale(1 + (1 - squash) * 0.35, squash, 1 + (1 - squash) * 0.35));
      S.multiply(new THREE.Matrix4().makeTranslation(0, -base, 0));
      /* wider only about its own middle */ const cx = e ? (e.bb[0] + e.bb[3]) / 2 : m[0],
        cz = e ? (e.bb[2] + e.bb[5]) / 2 : m[2];
      M.premultiply(new THREE.Matrix4().makeTranslation(-cx, 0, -cz))
        .premultiply(S)
        .premultiply(new THREE.Matrix4().makeTranslation(cx, 0, cz));
    }
    M.elements[13] -= up;
    this.layer.setWorld(id, M);
  }
  /** returns true while something still moves */
  update(now: number): boolean {
    if (!this.busy) return false;
    for (const d of this.drops.values()) {
      const k = (now - d.t0) / d.dur;
      if (k <= 0) continue;
      const c = curve(k);
      this.pose(d.id, d.m, c.up * d.h, c.squash);
      d.shown = true;
      if (k > 0.55 && !d.hit) {
        d.hit = true;
        this.hits++;
        if (this.total && this.sound && now - this.lastClick > 42) {
          this.lastClick = now;
          click(0.85 + Math.random() * 0.4, 0, 0.3);
        }
      }
      if (k >= 1) this.drops.delete(d.id);
    }
    if (this.gone.length) {
      const live: Gone[] = [];
      for (const g of this.gone) {
        const k = (now - g.t0) / LEAVE;
        if (k >= 1) {
          this.leaving.remove(g.key);
          continue;
        }
        mat4(g.m, M);
        const s = 1 - k * k;
        M.scale(new THREE.Vector3(s, s, s));
        M.elements[13] -= k * 42;
        this.leaving.setWorld(g.key, M);
        live.push(g);
      }
      this.gone = live;
    }
    if (this.flashOn && now > this.flashAt) {
      const k = (now - this.flashAt) / 320;
      if (k >= 1) {
        this.flash.clear();
        this.flashOn = false;
      } else this.flash.strength((1 - k) ** 2);
    }
    if (!this.drops.size && this.total) {
      this.total = 0;
      const f = this.done;
      this.done = null;
      f?.();
    }
    return this.busy;
  }
  dispose() {
    this.drops.clear();
    this.leaving.dispose();
    this.flash.clear();
    this.done = null;
  }
}
