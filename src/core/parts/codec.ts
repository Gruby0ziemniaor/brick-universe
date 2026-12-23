/**
 * Delta + byte-plane coding for mesh arrays. Each value is stored as the zig-zag difference from
 * the value `stride` places earlier, split into low/high byte planes, which gzip compresses well.
 */
export function packDelta(v: ArrayLike<number>, stride: number): Uint8Array {
  const n = v.length;
  const out = new Uint8Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = v[i] - (i >= stride ? v[i - stride] : 0);
    const z = d < 0 ? -d * 2 - 1 : d * 2;
    out[i] = z & 255;
    out[n + i] = (z >> 8) & 255;
    out[2 * n + i] = (z >> 16) & 255;
  }
  return out;
}
export function unpackDelta<T extends Int16Array | Uint16Array | Uint32Array>(b: Uint8Array, off: number, out: T, stride: number): T {
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const z = b[off + i] | (b[off + n + i] << 8) | (b[off + 2 * n + i] << 16);
    out[i] = (i >= stride ? out[i - stride] : 0) + (z & 1 ? -((z + 1) >> 1) : z >> 1);
  }
  return out;
}
