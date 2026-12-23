/** Records a laboratory test while it is computed and shows it again at any speed. The pictures are the computed positions. */
import * as THREE from 'three';
import type { Arena, Whereabouts } from './arena.ts';
import type { Body, Link } from '../core/sim/simulation.ts';
import type { Surface } from '../core/lab/water.ts';
import type { LabRun } from '../core/lab/lab.ts';

export interface Frame {
  t: number;
  /** the bodies as they were put together at that moment, one list per construction */ sets: Body[][];
  /** shock absorbers and drive shafts between them */ links: Link[][];
  /** place and rotation of every body, then the angles of its shafts; the angles of the links come last */ data: Float32Array;
  /** place and rotation of everything in the rig that can move */ props: Float32Array;
  water: Surface | null;
  at: Whereabouts;
  broken: number;
  live: [string, string][];
  /** connections that opened since the frame before: place and force */ hits: { p: [number, number, number]; peak: number }[];
}
const LIMIT = 160e6;
const P = new THREE.Vector3(),
  P2 = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion();

export class Tape {
  frames: Frame[] = [];
  /** simulated time of the hardest moment */ moment: number | null = null;
  private next = 0;
  private bytes = 0;
  private thin = 1;
  private hits: Frame['hits'] = [];
  private wet = 0;
  knock(p: [number, number, number], peak: number) {
    this.hits.push({ p, peak });
  }
  /** to be called after every simulation step */
  take(run: LabRun, arena: Arena) {
    const t = run.time;
    if (t < this.next || !arena.construct) return;
    this.next = t + (run.action ? 1 / 120 : 1 / 50) * this.thin;
    const sets = [run.c, ...run.others].map(c => c.bodies);
    const links = [run.c, ...run.others].map(c => c.links);
    let n = links.reduce((s, l) => s + l.length, 0);
    for (const s of sets) for (const b of s) n += 7 + b.shafts.length;
    const data = new Float32Array(n);
    let o = 0;
    for (const s of sets)
      for (const b of s) {
        const p = b.rb.translation(),
          q = b.rb.rotation();
        data.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], o);
        o += 7;
        for (const k of b.shafts) data[o++] = k.angle;
      }
    for (const l of links) for (const k of l) data[o++] = k.angle;
    const free = run.props.filter(p => p.mass || p.moving);
    const props = new Float32Array(free.length * 7);
    free.forEach((f, i) => {
      const p = f.rb.translation(),
        q = f.rb.rotation();
      props.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w], i * 7);
    });
    let water: Frame['water'] = null;
    if (run.flood && t >= this.wet) {
      water = run.flood.snapshot();
      this.wet = t + 1 / 15;
    }
    this.frames.push({
      t,
      sets,
      links,
      data,
      props,
      water: water ?? this.frames.at(-1)?.water ?? null,
      at: arena.state()!,
      broken: run.c.broken.length,
      live: run.live,
      hits: this.hits,
    });
    this.hits = [];
    this.bytes += (n + props.length) * 4 + (water ? water.h.byteLength + water.far.byteLength : 0) + 300;
    if (this.bytes > LIMIT) {
      // a very long or very broken test: keep every second picture
      this.frames = this.frames.filter((f, i) => i % 2 === 0 || f.hits.length);
      this.bytes /= 2;
      this.thin *= 2;
    }
  }
  get length() {
    return this.frames.at(-1)?.t ?? 0;
  }
  /** index of the last frame at or before t */
  index(t: number) {
    let a = 0,
      b = this.frames.length - 1;
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (this.frames[m].t <= t) a = m;
      else b = m - 1;
    }
    return a;
  }
  /** draw the moment t, in between two recorded frames if need be */
  show(
    t: number,
    arena: Arena,
    put: (prop: number, p: THREE.Vector3, q: THREE.Quaternion) => void,
  ): { f: Frame; next: Frame; k: number } | null {
    const i = this.index(t);
    const f = this.frames[i];
    if (!f) return null;
    const g = this.frames[i + 1] ?? f;
    const same = g !== f && g.sets.every((s, k) => s === f.sets[k]);
    const k = g === f ? 0 : Math.max(0, Math.min(1, (t - f.t) / (g.t - f.t)));
    const mix = (A: Float32Array, B: Float32Array, o: number, j: number) => {
      P.fromArray(A, o);
      Q.fromArray(A, o + 3);
      if (j) {
        P.lerp(P2.fromArray(B, o), j);
        Q.slerp(Q2.fromArray(B, o + 3), j);
      }
    };
    let o = 0;
    const where = new Map<Body, { p: THREE.Vector3; q: THREE.Quaternion }>();
    for (const s of f.sets)
      for (const b of s) {
        mix(f.data, g.data, o, same ? k : 0);
        where.set(b, { p: P.clone(), q: Q.clone() });
        const a = o + 7;
        arena.draw(b, P, Q, n => {
          const x = f.data[a + n];
          return same ? x + (g.data[a + n] - x) * k : x;
        });
        o += 7 + b.shafts.length;
      }
    for (const s of f.links)
      for (const l of s) {
        const x = f.data[o];
        arena.drawLink(l, where.get(l.a)!, where.get(l.b)!, same ? x + (g.data[o] - x) * k : x);
        o++;
      }
    for (let n = 0; n * 7 < f.props.length; n++) {
      mix(f.props, g.props, n * 7, g.props.length === f.props.length ? k : 0);
      put(n, P, Q);
    }
    const L = (a: number, b: number) => a + (b - a) * k;
    arena.shown = {
      p: [L(f.at.p[0], g.at.p[0]), L(f.at.p[1], g.at.p[1]), L(f.at.p[2], g.at.p[2])],
      yaw: f.at.yaw,
      speed: L(f.at.speed, g.at.speed),
      up: L(f.at.up, g.at.up),
      v: [L(f.at.v[0], g.at.v[0]), L(f.at.v[1], g.at.v[1]), L(f.at.v[2], g.at.v[2])],
    };
    return { f, next: g, k };
  }
}
