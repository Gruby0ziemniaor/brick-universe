/** Painted textures and merged meshes for scenery. */
import * as THREE from 'three';
import type { Mat, Solid } from '../core/world/layout.ts';
const canvas = (w: number, h: number, f: (c: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
const PLAIN: Record<string, [string, number, number]> = {
  red: ['#c4281b', 0.38, 0],
  white: ['#f2f3f2', 0.4, 0],
  yellow: ['#f5c518', 0.38, 0],
  blue: ['#1f5fae', 0.38, 0],
  green: ['#2f8d46', 0.4, 0],
  grey: ['#9ba3a8', 0.5, 0],
  dark: ['#3b4248', 0.55, 0],
  tan: ['#d9c08c', 0.5, 0],
  orange: ['#ee7a1c', 0.4, 0],
  metal: ['#8f989f', 0.35, 0.7],
  concrete: ['#b9bcbb', 0.9, 0],
  pave: ['#a9adab', 0.85, 0],
};
const WALLS = ['#d8b48a', '#c9543f', '#e8e3d6', '#8fb1c4', '#e0c36b', '#a7b89a'];
const cache = new Map<Mat, { m: THREE.MeshStandardMaterial; u: number; v: number }>();
/** material and the size in cm that one texture repeat covers */
export function material(k: Mat): { m: THREE.MeshStandardMaterial; u: number; v: number } {
  let r = cache.get(k);
  if (r) return r;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
  if (PLAIN[k]) {
    const [color, roughness, metalness] = PLAIN[k];
    const t = canvas(64, 64, c => {
      c.fillStyle = '#fff';
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = 'rgba(0,0,0,.09)';
      c.fillRect(0, 62, 64, 2);
      c.fillRect(62, 0, 2, 32);
      c.fillRect(30, 32, 2, 32);
      c.fillRect(0, 30, 64, 2);
    });
    r = { m: std({ color, roughness, metalness, map: k === 'metal' || k === 'concrete' ? null : t }), u: 6.4, v: 3.84 };
  } else if (k.startsWith('wall-')) {
    const col = WALLS[+k.slice(5) % WALLS.length];
    r = {
      m: std({
        roughness: 0.55,
        map: canvas(256, 256, c => {
          c.fillStyle = col;
          c.fillRect(0, 0, 256, 256);
          c.strokeStyle = 'rgba(0,0,0,.13)';
          c.lineWidth = 1.5;
          for (let y = 0; y < 256; y += 256 / 11) {
            c.beginPath();
            c.moveTo(0, y);
            c.lineTo(256, y);
            c.stroke();
            for (let x = (Math.round(y / 23.3) % 2) * 24; x < 256; x += 51.2) {
              c.beginPath();
              c.moveTo(x, y);
              c.lineTo(x, y + 23);
              c.stroke();
            }
          }
          for (const x of [30, 158]) {
            c.fillStyle = '#f4f5f4';
            c.fillRect(x - 7, 56, 82, 114);
            const g = c.createLinearGradient(x, 62, x + 60, 166);
            g.addColorStop(0, '#a7d3ec');
            g.addColorStop(0.5, '#5a8fb0');
            g.addColorStop(1, '#3a6684');
            c.fillStyle = g;
            c.fillRect(x, 63, 68, 100);
            c.fillStyle = '#f4f5f4';
            c.fillRect(x + 31, 63, 6, 100);
            c.fillRect(x, 108, 68, 5);
            c.fillStyle = 'rgba(0,0,0,.2)';
            c.fillRect(x - 7, 170, 82, 5);
          }
        }),
      }),
      u: 20,
      v: 11,
    };
  } else if (k === 'checker')
    r = {
      m: std({
        map: canvas(64, 64, c => {
          c.fillStyle = '#fff';
          c.fillRect(0, 0, 64, 64);
          c.fillStyle = '#15191d';
          c.fillRect(0, 0, 32, 32);
          c.fillRect(32, 32, 32, 32);
        }),
      }),
      u: 6,
      v: 6,
    };
  else if (k === 'stripe')
    r = {
      m: std({
        map: canvas(64, 64, c => {
          c.fillStyle = '#f5c518';
          c.fillRect(0, 0, 64, 64);
          c.strokeStyle = '#1b1f23';
          c.lineWidth = 15;
          for (const x of [-32, 0, 32, 64]) {
            c.beginPath();
            c.moveTo(x - 10, 74);
            c.lineTo(x + 74, -10);
            c.stroke();
          }
        }),
      }),
      u: 10,
      v: 10,
    };
  else if (k === 'wood')
    r = {
      m: std({
        roughness: 0.75,
        map: canvas(128, 128, c => {
          c.fillStyle = '#b98a52';
          c.fillRect(0, 0, 128, 128);
          for (let i = 0; i < 240; i++) {
            c.fillStyle = `rgba(${i % 2 ? '70,40,10' : '255,220,170'},.07)`;
            c.fillRect(0, (i * 37) % 128, 128, 1 + (i % 3));
          }
          c.fillStyle = 'rgba(40,20,0,.45)';
          for (const y of [0, 32, 64, 96]) c.fillRect(0, y, 128, 2);
        }),
      }),
      u: 8,
      v: 8,
    };
  else if (k.startsWith('container')) {
    const col = { A: '#b5432e', B: '#2b6c9c', C: '#4d8a4f' }[k.slice(9)]!;
    r = {
      m: std({
        roughness: 0.5,
        map: canvas(64, 16, c => {
          const g = c.createLinearGradient(0, 0, 64, 0);
          g.addColorStop(0, col);
          g.addColorStop(0.35, col);
          g.addColorStop(0.45, '#0003');
          c.fillStyle = col;
          c.fillRect(0, 0, 64, 16);
          c.fillStyle = 'rgba(0,0,0,.28)';
          c.fillRect(24, 0, 8, 16);
          c.fillStyle = 'rgba(255,255,255,.16)';
          c.fillRect(56, 0, 8, 16);
          void g;
        }),
      }),
      u: 2.4,
      v: 14,
    };
  } else r = { m: std({ color: '#8fb7cf', roughness: 0.1 }), u: 10, v: 10 };
  r.m.name = k;
  cache.set(k, r);
  return r;
}
/** geometry of one solid with texture coordinates in real size, standing on y = 0 */
export function solidGeometry(s: Solid, u: number, v: number): THREE.BufferGeometry {
  const [w, h, d] = s.s;
  let g: THREE.BufferGeometry;
  if (s.shape === 'cyl') {
    g = new THREE.CylinderGeometry(w / 2, w / 2, h, 20);
    g.translate(0, h / 2, 0);
  } else if (s.shape === 'pipe') {
    g = new THREE.CylinderGeometry(w / 2, w / 2, d, 20);
    g.rotateX(Math.PI / 2);
    g.translate(0, w / 2, 0);
  } else {
    g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(0, h / 2, 0);
    if (s.shape === 'wedge') {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) > h / 2 && p.getZ(i) > 0) p.setY(i, 0.001);
      g.computeVertexNormals();
    }
  }
  if (g.index) {
    const q = g.toNonIndexed();
    g.dispose();
    g = q;
  }
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    t = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const a = Math.abs(n.getX(i)),
      b = Math.abs(n.getY(i)),
      c = Math.abs(n.getZ(i));
    const [x, y] = b > a && b > c ? [p.getX(i), p.getZ(i)] : a > c ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    const k = b > a && b > c ? 0 : 1;
    const W = a > c ? d : w;
    t[i * 2] = (k ? x + W / 2 : x) / u;
    t[i * 2 + 1] = y / v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(t, 2));
  return g;
}
/** one mesh per material for everything that never moves */
export function mergeSolids(list: Solid[]): THREE.Mesh[] {
  const by = new Map<Mat, THREE.BufferGeometry[]>();
  const M = new THREE.Matrix4();
  const put = (m: Mat, g: THREE.BufferGeometry) => (by.get(m) ?? by.set(m, []).get(m)!).push(g);
  for (const s of list) {
    const q = material(s.mat);
    const g = solidGeometry(s, q.u, q.v);
    M.makeRotationY(s.yaw ?? 0);
    M.setPosition(...s.p);
    g.applyMatrix4(M);
    put(s.mat, g);
    if (s.top) {
      const t = material(s.top);
      const c = solidGeometry({ ...s, s: [s.s[0], 0.12, s.s[2]] }, t.u, t.v);
      M.setPosition(s.p[0], s.p[1] + s.s[1], s.p[2]);
      c.applyMatrix4(M);
      put(s.top, c);
    }
  }
  return [...by].map(([m, l]) => {
    const n = l.reduce((a, g) => a + g.getAttribute('position').count, 0);
    const out = new THREE.BufferGeometry();
    for (const [k, c] of [
      ['position', 3],
      ['normal', 3],
      ['uv', 2],
    ] as const) {
      const a = new Float32Array(n * c);
      let o = 0;
      for (const g of l) {
        const b = g.getAttribute(k).array as Float32Array;
        a.set(b, o);
        o += b.length;
      }
      out.setAttribute(k, new THREE.BufferAttribute(a, c));
    }
    for (const g of l) g.dispose();
    const mesh = new THREE.Mesh(out, material(m).m);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.own = true;
    mesh.name = 'solid:' + m;
    return mesh;
  });
}
