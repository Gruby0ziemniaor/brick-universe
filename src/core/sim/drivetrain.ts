/**
 * Gear trains as linear constraints on hinge rates. The null space of the mesh constraints gives the
 * independent motions of each train: one for an ordinary gearbox, two for an open differential,
 * none when the gears lock each other.
 */
import type { Mechanism } from './assemble.ts';
import { shiftRow } from './drives.ts';

export interface Train {
  hinges: number[];
  motors: number[];
  meshes: number[];
  /** rows: hinges, columns: independent motions */
  N: number[][];
  dof: number;
  locked: boolean;
  worm: boolean;
  /**
   * the same rows while everything that only carries the shafts keeps still. An axle that swings around its own drive shaft can
   * move in the train as well, but it is the ground that moves it, not the motor.
   */
  M: number[][];
}

export function nullspace(C: number[][], n: number): number[][] {
  const A = C.map(r => [...r]);
  const piv: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < A.length; c++) {
    let b = r;
    for (let i = r + 1; i < A.length; i++) if (Math.abs(A[i][c]) > Math.abs(A[b][c])) b = i;
    if (Math.abs(A[b][c]) < 1e-6) continue;
    [A[r], A[b]] = [A[b], A[r]];
    const p = A[r][c];
    for (let j = c; j < n; j++) A[r][j] /= p;
    for (let i = 0; i < A.length; i++)
      if (i !== r && Math.abs(A[i][c]) > 1e-12) {
        const f = A[i][c];
        for (let j = c; j < n; j++) A[i][j] -= f * A[r][j];
      }
    piv.push(c);
    r++;
  }
  const free = [...Array(n).keys()].filter(c => !piv.includes(c));
  return [...Array(n).keys()].map(i =>
    free.map(f => {
      if (i === f) return 1;
      const k = piv.indexOf(i);
      return k < 0 ? 0 : -A[k][f] + 0;
    }),
  );
}

export function buildTrains(m: Mechanism): Train[] {
  const p = m.hinges.map((_, i) => i);
  const find = (i: number): number => (p[i] === i ? i : (p[i] = find(p[i])));
  const joints = [...m.couplings, ...m.shifts.map(shiftRow).filter(r => r !== null)];
  for (const terms of [...m.meshes.map(g => g.terms), ...joints, ...m.loops]) for (const [h] of terms) p[find(h)] = find(terms[0][0]);
  const sets = new Map<number, number[]>();
  m.hinges.forEach((_, i) => {
    const r = find(i);
    (sets.get(r) ?? sets.set(r, []).get(r)!).push(i);
  });
  const out: Train[] = [];
  for (const hs of sets.values()) {
    const motors = hs.filter(h => m.hinges[h].motor);
    const meshes = m.meshes.map((_, i) => i).filter(i => hs.includes(m.meshes[i].terms[0][0]));
    const shafts = joints.filter(t => hs.includes(t[0][0]));
    if (!motors.length && !meshes.length && !shafts.length) continue;
    const loops = m.loops.filter(t => hs.includes(t[0][0]));
    const C = [...meshes.map(i => m.meshes[i].terms), ...shafts, ...loops].map(t => {
      const r = new Array(hs.length).fill(0);
      for (const [h, c] of t) r[hs.indexOf(h)] += c;
      return r;
    });
    const N = nullspace(C, hs.length);
    const dof = N[0]?.length ?? 0;
    // hinges between two bodies that have no gear of the train on them
    const geared = new Set(meshes.flatMap(i => [m.meshes[i].a, m.meshes[i].b].map(p => m.islandOf.get(p))));
    const turned = new Set([...motors, ...[...meshes.map(i => m.meshes[i].terms), ...shafts].flatMap(t => t.map(([h]) => h))]);
    const borne = hs.filter(h => !turned.has(h) && !geared.has(m.hinges[h].a) && !geared.has(m.hinges[h].b));
    let M = N;
    if (borne.length && dof > 1) {
      const K = nullspace(
        borne.map(h => N[hs.indexOf(h)]),
        dof,
      );
      const held = N.map(r => (K[0] ?? []).map((_, k) => r.reduce((q, v, j) => q + v * K[j][k], 0)));
      if (motors.every(h => held[hs.indexOf(h)].some(v => Math.abs(v) > 1e-9))) M = held;
    }
    out.push({
      hinges: hs,
      motors,
      meshes,
      N,
      M,
      dof,
      locked: dof === 0 || (motors.length > 0 && motors.every(h => N[hs.indexOf(h)].every(v => Math.abs(v) < 1e-9))),
      // the screw of an actuator holds what it carries, just as a worm gear does
      worm: meshes.some(i => m.meshes[i].worm) || m.rams.some(r => hs.includes(r.turn)),
    });
  }
  return out;
}
/** speed of each hinge per unit speed of a motor hinge when nothing else constrains the train */
export function ratioFrom(t: Train, motorHinge: number): Map<number, number> {
  const row = t.M[t.hinges.indexOf(motorHinge)];
  const s = row.reduce((q, v) => q + v * v, 0);
  const out = new Map<number, number>();
  if (s < 1e-12) return out;
  t.hinges.forEach((h, i) => out.set(h, t.M[i].reduce((q, v, k) => q + v * row[k], 0) / s));
  return out;
}
/**
 * Speed of each hinge per unit speed of a motor hinge while the machine runs straight ahead: a differential leaves open how the
 * wheels share the rotation, and on a level road they turn alike. That is the motion with the smallest sum of squared speeds.
 */
export function evenRates(t: Train, motorHinge: number): Map<number, number> {
  if ((t.M[0]?.length ?? 0) < 2) return ratioFrom(t, motorHinge);
  const row = t.M[t.hinges.indexOf(motorHinge)];
  const G = row.map((_, a) => row.map((_, b) => t.M.reduce((s, r) => s + r[a] * r[b], 0)));
  const x = solveSmall(G, row);
  const s = row.reduce((q, v, k) => q + v * x[k], 0);
  const out = new Map<number, number>();
  if (Math.abs(s) < 1e-12) return out;
  t.hinges.forEach((h, i) => out.set(h, t.M[i].reduce((q, v, k) => q + v * x[k], 0) / s));
  return out;
}
export function solveSmall(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-14) {
      M[c][c] = 1;
      M[c][n] = 0;
      continue;
    }
    for (let i = c + 1; i < n; i++) {
      const f = M[i][c] / d;
      if (f) for (let j = c; j <= n; j++) M[i][j] -= f * M[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}
