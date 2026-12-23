/** Brick placement: LDraw order [x y z  a b c  d e f  g h i], row-major rotation. */
export type Mat = number[];
export type V3 = [number, number, number];
export const IDENT: Mat = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
export const at = (x: number, y: number, z: number, r: number[] = IDENT.slice(3)): Mat => [x, y, z, ...r];
export const xf = (m: Mat, p: ArrayLike<number>): V3 => [
  m[3] * p[0] + m[4] * p[1] + m[5] * p[2] + m[0],
  m[6] * p[0] + m[7] * p[1] + m[8] * p[2] + m[1],
  m[9] * p[0] + m[10] * p[1] + m[11] * p[2] + m[2],
];
export const xd = (m: Mat, v: ArrayLike<number>): V3 => [
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  m[9] * v[0] + m[10] * v[1] + m[11] * v[2],
];
/** direction by the transpose (inverse rotation) */
export const xdi = (m: Mat, v: ArrayLike<number>): V3 => [
  m[3] * v[0] + m[6] * v[1] + m[9] * v[2],
  m[4] * v[0] + m[7] * v[1] + m[10] * v[2],
  m[5] * v[0] + m[8] * v[1] + m[11] * v[2],
];
export const xfi = (m: Mat, p: ArrayLike<number>): V3 => xdi(m, [p[0] - m[0], p[1] - m[1], p[2] - m[2]]);
export function mul(a: Mat, b: Mat): Mat {
  const o = xf(a, b);
  const r: number[] = [];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) r.push(a[3 + i * 3] * b[3 + j] + a[4 + i * 3] * b[6 + j] + a[5 + i * 3] * b[9 + j]);
  return [...o, ...r];
}
export const inv = (m: Mat): Mat => {
  const o = xdi(m, [-m[0], -m[1], -m[2]]);
  return [...o, m[3], m[6], m[9], m[4], m[7], m[10], m[5], m[8], m[11]];
};
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mulS = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: ArrayLike<number>) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => {
  const l = norm(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export function axisAngle(axis: V3, ang: number): number[] {
  const [x, y, z] = unit(axis);
  const c = Math.cos(ang),
    s = Math.sin(ang),
    t = 1 - c;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}
/** rotate placement m about a world axis through point o */
export function rotAbout(m: Mat, o: V3, axis: V3, ang: number): Mat {
  const R: Mat = [0, 0, 0, ...axisAngle(axis, ang)];
  const q = mul(R, [m[0] - o[0], m[1] - o[1], m[2] - o[2], ...m.slice(3)]);
  return [q[0] + o[0], q[1] + o[1], q[2] + o[2], ...q.slice(3)];
}
/** remove floating point drift: snap near-integers and near-orthonormal entries */
export const clean = (m: Mat): Mat =>
  m.map((v, i) => {
    const q = i < 3 ? 1000 : 1e6;
    const r = Math.round(v * q) / q;
    return (Math.abs(r - Math.round(r)) < (i < 3 ? 0.002 : 1e-5) ? Math.round(r) : r) + 0;
  });
/** world AABB of a local box [min, max] */
export function aabb(m: Mat, bb: number[]): number[] {
  const c = xf(m, [(bb[0] + bb[3]) / 2, (bb[1] + bb[4]) / 2, (bb[2] + bb[5]) / 2]);
  const h = [(bb[3] - bb[0]) / 2, (bb[4] - bb[1]) / 2, (bb[5] - bb[2]) / 2];
  const e = [0, 1, 2].map(i => Math.abs(m[3 + i * 3]) * h[0] + Math.abs(m[4 + i * 3]) * h[1] + Math.abs(m[5 + i * 3]) * h[2]);
  return [c[0] - e[0], c[1] - e[1], c[2] - e[2], c[0] + e[0], c[1] + e[1], c[2] + e[2]];
}
export const RY = (q: number) => axisAngle([0, 1, 0], (q * Math.PI) / 2).map(v => Math.round(v) + 0);
export const RX = (q: number) => axisAngle([1, 0, 0], (q * Math.PI) / 2).map(v => Math.round(v) + 0);
export const RZ = (q: number) => axisAngle([0, 0, 1], (q * Math.PI) / 2).map(v => Math.round(v) + 0);
export function rm(a: number[], b: number[]): number[] {
  return mul([0, 0, 0, ...a], [0, 0, 0, ...b]).slice(3);
}
/** quaternion x y z w from the rotation part */
export function quat(m: Mat): [number, number, number, number] {
  const [, , , a, b, c, d, e, f, g, h, i] = m;
  const t = a + e + i;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    return [(h - f) / s, (c - g) / s, (d - b) / s, s / 4];
  }
  if (a > e && a > i) {
    const s = Math.sqrt(1 + a - e - i) * 2;
    return [s / 4, (b + d) / s, (c + g) / s, (h - f) / s];
  }
  if (e > i) {
    const s = Math.sqrt(1 + e - a - i) * 2;
    return [(b + d) / s, s / 4, (f + h) / s, (c - g) / s];
  }
  const s = Math.sqrt(1 + i - a - e) * 2;
  return [(c + g) / s, (f + h) / s, s / 4, (d - b) / s];
}
/** rotation as X, Y, Z angles in degrees, for display */
export function euler(m: Mat): V3 {
  const d = 180 / Math.PI;
  const s = Math.max(-1, Math.min(1, m[5]));
  const y = Math.asin(s);
  if (Math.abs(s) > 0.99999) return [Math.atan2(m[10], m[7]) * d + 0, y * d, 0];
  return [Math.atan2(-m[8], m[11]) * d + 0, y * d + 0, Math.atan2(-m[4], m[3]) * d + 0];
}
