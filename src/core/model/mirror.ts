/** Mirroring real parts: a symmetric part is turned, an asymmetric one is swapped for its verified opposite-hand version. */
import type { PartDef, PartsLibrary } from '../parts/library.ts';
import type { Brick } from './model.ts';
import type { V3 } from '../math.ts';
const cache = new WeakMap<PartDef, (number | null)[]>();
const keyset = (d: PartDef, f: V3, o: V3 = [0, 0, 0]) => {
  const s = new Set<string>();
  const p = d.mesh.pos,
    k = d.mesh.scale;
  for (let i = 0; i < p.length; i += 3) s.add([0, 1, 2].map(a => Math.round((p[i + a] * k * f[a] + o[a]) / 1.5)).join());
  return s;
};
const alike = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  const near = (k: string) => {
    if (b.has(k)) return true;
    const [x, y, z] = k.split(',').map(Number);
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) if (b.has([x + i, y + j, z + l].join())) return true;
    return false;
  };
  for (const k of a) if (near(k)) n++;
  return n / Math.max(1, a.size);
};
/** offset of the mirror plane along each local axis, or null where the part is not symmetric */
export function symmetry(d: PartDef): (number | null)[] {
  let r = cache.get(d);
  if (r) return r;
  const base = keyset(d, [1, 1, 1]);
  r = [0, 1, 2].map(a => {
    const c = d.bb[a] + d.bb[a + 3];
    const f: V3 = [1, 1, 1];
    f[a] = -1;
    const o: V3 = [0, 0, 0];
    o[a] = c;
    return alike(keyset(d, f, o), base) > 0.97 ? c / 2 : null;
  });
  cache.set(d, r);
  return r;
}
export const opposite = (name: string) =>
  /\bLeft\b/.test(name) ? name.replace(/\bLeft\b/, 'Right') : /\bRight\b/.test(name) ? name.replace(/\bRight\b/, 'Left') : null;
/** mirror a brick in the plane `axis = at`; null when no real part has the mirrored shape */
export function mirrorBrick(lib: PartsLibrary, b: Omit<Brick, 'id'>, axis: 0 | 2, at: number): Omit<Brick, 'id'> | null {
  let d = lib.get(b.part);
  if (!d) return null;
  const S = [1, 1, 1];
  S[axis] = -1;
  const R = b.m.slice(3).map((v, i) => v * S[(i / 3) | 0]);
  const t = [b.m[0], b.m[1], b.m[2]];
  t[axis] = 2 * at - t[axis];
  let part = b.part;
  let sym = symmetry(d);
  let la = [0, 2, 1].find(a => sym[a] !== null);
  if (la === undefined) {
    const o = opposite(d.name);
    const row = o ? lib.rows.find(r => r.name === o) : undefined;
    const e = row && lib.get(row.id);
    if (!e) return null;
    for (const a of [0, 2, 1]) {
      const f: V3 = [1, 1, 1];
      f[a] = -1;
      if (alike(keyset(d, f), keyset(e, [1, 1, 1])) > 0.95) {
        part = e.id;
        la = a;
        sym = [0, 0, 0];
        d = e;
        break;
      }
    }
    if (la === undefined) return null;
  }
  // R is a reflection; reflecting once more in the part's own plane makes it a proper rotation
  const c = 2 * sym[la]!;
  for (let i = 0; i < 3; i++) {
    t[i] += R[i * 3 + la] * c;
    R[i * 3 + la] *= -1;
  }
  return { ...b, part, m: [...t, ...R.map(v => v + 0)] };
}
