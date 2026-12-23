/** Converts database meshes to render geometry: smooth shading across curves, hard edges across creases. */
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { MeshData, PartDef } from '../core/parts/library.ts';

export interface PartGeometry {
  geo: THREE.BufferGeometry;
  edges: THREE.BufferGeometry;
  colours: number[];
  tris: number;
  radius: number;
}
const cache = new WeakMap<MeshData, PartGeometry>();
const bvhs = new WeakMap<MeshData, MeshBVH>();
const CREASE = Math.cos((38 * Math.PI) / 180);

export function partGeometry(def: PartDef, lod = false): PartGeometry {
  const m = lod && def.lod ? def.lod : def.mesh;
  let g = cache.get(m);
  if (!g) cache.set(m, (g = build(m)));
  return g;
}
function build(m: MeshData): PartGeometry {
  const nt = m.idx.length / 3,
    nv = m.pos.length / 3;
  const s = m.scale;
  const P = m.pos,
    I = m.idx;
  const fn = new Float32Array(nt * 3),
    un = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3,
      b = I[t * 3 + 1] * 3,
      c = I[t * 3 + 2] * 3;
    const ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      vx = P[c] - P[a],
      vy = P[c + 1] - P[a + 1],
      vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z) || 1;
    fn[t * 3] = x;
    fn[t * 3 + 1] = y;
    fn[t * 3 + 2] = z;
    un[t * 3] = x / l;
    un[t * 3 + 1] = y / l;
    un[t * 3 + 2] = z / l;
  }
  const head = new Uint32Array(nv + 1);
  for (let i = 0; i < I.length; i++) head[I[i] + 1]++;
  for (let v = 0; v < nv; v++) head[v + 1] += head[v];
  const fill = head.slice(),
    adj = new Uint32Array(I.length);
  for (let i = 0; i < I.length; i++) adj[fill[I[i]]++] = (i / 3) | 0;
  const pos: number[] = [],
    nor: number[] = [];
  const idx = new Uint32Array(I.length);
  const first = new Int32Array(nv).fill(-1),
    next: number[] = [];
  for (let i = 0; i < I.length; i++) {
    const v = I[i],
      t = ((i / 3) | 0) * 3;
    let x = 0,
      y = 0,
      z = 0;
    for (let k = head[v]; k < head[v + 1]; k++) {
      const f = adj[k] * 3;
      if (un[f] * un[t] + un[f + 1] * un[t + 1] + un[f + 2] * un[t + 2] > CREASE) {
        x += fn[f];
        y += fn[f + 1];
        z += fn[f + 2];
      }
    }
    const l = Math.hypot(x, y, z) || 1;
    x = Math.round((x / l) * 126);
    y = Math.round((y / l) * 126);
    z = Math.round((z / l) * 126);
    let q = first[v];
    while (q >= 0 && !(nor[q * 4] === x && nor[q * 4 + 1] === y && nor[q * 4 + 2] === z)) q = next[q];
    if (q < 0) {
      q = pos.length / 3;
      pos.push(P[v * 3] * s, P[v * 3 + 1] * s, P[v * 3 + 2] * s);
      nor.push(x, y, z, 0);
      next[q] = first[v];
      first[v] = q;
    }
    idx[i] = q;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor), 4, true));
  geo.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? idx : new Uint16Array(idx), 1));
  const colours: number[] = [];
  for (const [c, st, n] of m.groups) {
    let k = colours.indexOf(c);
    if (k < 0) {
      k = colours.length;
      colours.push(c);
    }
    geo.addGroup(st, n, k);
  }
  if (!colours.length) {
    colours.push(16);
    geo.addGroup(0, idx.length, 0);
  }
  geo.computeBoundingSphere();
  const edges = new THREE.BufferGeometry();
  const ep = new Float32Array(P.length);
  for (let i = 0; i < P.length; i++) ep[i] = P[i] * s;
  edges.setAttribute('position', new THREE.BufferAttribute(ep, 3));
  edges.setIndex(new THREE.BufferAttribute(m.edge.slice(), 1));
  const b = geo.boundingSphere!;
  return { geo, edges, colours, tris: nt, radius: b.radius + b.center.length() };
}
/** acceleration structure for exact ray picking, built on first use */
export function partBVH(def: PartDef): MeshBVH {
  let b = bvhs.get(def.mesh);
  if (!b) {
    b = new MeshBVH(partGeometry(def).geo, { indirect: true });
    bvhs.set(def.mesh, b);
  }
  return b;
}
