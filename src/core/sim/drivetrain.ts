/**
 * Gear trains as linear constraints on hinge rates. The null space of the mesh constraints gives the
 * independent motions of each train: one for an ordinary gearbox, two for an open differential,
 * none when the gears lock each other.
 */
import type { Mechanism } from './assemble.ts';

export interface Train {
  hinges: number[];
  motors: number[];
  meshes: number[];
  /** rows: hinges, columns: independent motions */
  N: number[][];
  dof: number;
  locked: boolean;
  worm: boolean;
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
  for (const terms of [...m.meshes.map(g => g.terms), ...m.couplings, ...m.loops]) for (const [h] of terms) p[find(h)] = find(terms[0][0]);
  const sets = new Map<number, number[]>();
  m.hinges.forEach((_, i) => {
    const r = find(i);
    (sets.get(r) ?? sets.set(r, []).get(r)!).push(i);
  });
  const out: Train[] = [];
  for (const hs of sets.values()) {
    const motors = hs.filter(h => m.hinges[h].motor);
    const meshes = m.meshes.map((_, i) => i).filter(i => hs.includes(m.meshes[i].terms[0][0]));
    const shafts = m.couplings.filter(t => hs.includes(t[0][0]));
    if (!motors.length && !meshes.length && !shafts.length) continue;
    const loops = m.loops.filter(t => hs.includes(t[0][0]));
    const C = [...meshes.map(i => m.meshes[i].terms), ...shafts, ...loops].map(t => {
      const r = new Array(hs.length).fill(0);
      for (const [h, c] of t) r[hs.indexOf(h)] += c;
      return r;
    });
    const N = nullspace(C, hs.length);
    const dof = N[0]?.length ?? 0;
    out.push({
      hinges: hs,
      motors,
      meshes,
      N,
      dof,
      locked: dof === 0 || (motors.length > 0 && motors.every(h => N[hs.indexOf(h)].every(v => Math.abs(v) < 1e-9))),
      worm: meshes.some(i => m.meshes[i].worm),
    });
  }
  return out;
}
/** speed of each hinge per unit speed of a motor hinge when nothing else constrains the train */
export function ratioFrom(t: Train, motorHinge: number): Map<number, number> {
  const row = t.N[t.hinges.indexOf(motorHinge)];
  const s = row.reduce((q, v) => q + v * v, 0);
  const out = new Map<number, number>();
  if (s < 1e-12) return out;
  t.hinges.forEach((h, i) => out.set(h, t.N[i].reduce((q, v, k) => q + v * row[k], 0) / s));
  return out;
}
/**
 * Speed of each hinge per unit speed of a motor hinge while the machine runs straight ahead: a differential leaves open how the
 * wheels share the rotation, and on a level road they turn alike. That is the motion with the smallest sum of squared speeds.
 */
export function evenRates(t: Train, motorHinge: number): Map<number, number> {
  if (t.dof < 2) return ratioFrom(t, motorHinge);
  const row = t.N[t.hinges.indexOf(motorHinge)];
  const G = row.map((_, a) => row.map((_, b) => t.N.reduce((s, r) => s + r[a] * r[b], 0)));
  const x = solveSmall(G, row);
  const s = row.reduce((q, v, k) => q + v * x[k], 0);
  const out = new Map<number, number>();
  if (Math.abs(s) < 1e-12) return out;
  t.hinges.forEach((h, i) => out.set(h, t.N[i].reduce((q, v, k) => q + v * x[k], 0) / s));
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
