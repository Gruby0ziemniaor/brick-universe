/** Terrain mesh in chunks with levels of detail, its shader, the lake and the sky. */
import * as THREE from 'three';
import { HALF, WATER, LAKE, type TerrainData } from '../core/world/terrain.ts';

const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;
export function terrainMaterial(t: TerrainData, simple: boolean): THREE.MeshStandardMaterial {
  const half = new Uint16Array(t.a.length);
  for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(t.a[i]);
  const mk = (d: Uint16Array | Uint8Array, type: THREE.TextureDataType, fmt: THREE.PixelFormat = THREE.RGBAFormat) => {
    const x = new THREE.DataTexture(d as any, t.m, t.m, fmt, type);
    x.magFilter = x.minFilter = THREE.LinearFilter;
    x.needsUpdate = true;
    return x;
  };
  const tA = mk(half, THREE.HalfFloatType),
    tB = mk(t.b, THREE.UnsignedByteType),
    tC = mk(
      Uint16Array.from(t.r, v => THREE.DataUtils.toHalfFloat(v)),
      THREE.HalfFloatType,
      THREE.RedFormat,
    );
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.addEventListener('dispose', () => {
    tA.dispose();
    tB.dispose();
    tC.dispose();
  });
  m.onBeforeCompile = s => {
    s.uniforms.tA = { value: tA };
    s.uniforms.tB = { value: tB };
    s.uniforms.tC = { value: tC };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vW; varying vec3 vN; uniform sampler2D tA, tB, tC; float gRough; ${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        `
      vec2 q = vW.xz; vec2 uv0 = (q + ${HALF.toFixed(1)}) / ${(2 * HALF).toFixed(1)}; vec4 a = texture2D(tA, uv0), b = texture2D(tB, uv0); float n1 = vn(q * 0.035), n2 = vn(q * 0.21), n3 = ${simple ? '0.5' : 'vn(q * 1.7)'}, n4 = ${simple ? '0.5' : 'vn(q * 5.1)'}; gRough = 0.95;
      vec3 c = mix(vec3(0.115,0.235,0.045), vec3(0.205,0.33,0.075), n1 * 0.7 + n2 * 0.3) * (0.78 + 0.3 * n3 + 0.18 * n4);
      float slope = 1.0 - normalize(vN).y; float rock = smoothstep(0.09, 0.16, slope + (n2 - 0.5) * 0.05); c = mix(c, vec3(0.24,0.225,0.2) * (0.62 + 0.5 * n2 + 0.3 * n3), rock);
      c = mix(c, vec3(0.245,0.15,0.08) * (0.72 + 0.35 * n2 + 0.3 * n3), b.g * (1.0 - rock * 0.3)); c = mix(c, vec3(0.62,0.5,0.29) * (0.86 + 0.12 * n2 + 0.14 * n3), b.r); c = mix(c, vec3(0.86,0.9,0.95) * (0.94 + 0.08 * n3), b.b);
      float wet = smoothstep(${(WATER + 2.2).toFixed(1)}, ${(WATER - 0.5).toFixed(1)}, vW.y) * b.r; c *= 1.0 - 0.45 * wet;
      vec2 sl = abs(fract(q / 24.0) - 0.5) * 24.0; float joint = 1.0 - smoothstep(0.0, 0.35, 12.0 - max(sl.x, sl.y)); c = mix(c, vec3(0.42,0.43,0.43) * (0.9 + 0.12 * n2 + 0.08 * n4) * (1.0 - 0.3 * joint), smoothstep(0.35, 0.65, a.w));
      float w = mix(28.0, 37.0, step(0.5, a.z)); float r = texture2D(tC, uv0).r; float rs = abs(a.x); float aa = max(fwidth(r), 0.08); float flip = length(vec2(dFdx(a.x), dFdy(a.x))) / max(1e-5, length(vec4(dFdx(q), dFdy(q)))); float okc = 1.0 - step(1.8, flip); float on = (1.0 - smoothstep(w - aa, w + aa, r)) * (1.0 - smoothstep(0.35, 0.65, a.w) * (1.0 - step(0.5, a.z))); vec3 as = vec3(0.062,0.066,0.073) * (0.82 + 0.22 * n2 + 0.28 * n4); vec3 paint = vec3(0.72);
      float edge = (1.0 - smoothstep(0.45 - aa, 0.45 + aa, abs(r - (w - 4.2)))) * step(0.0, a.y + 1.001 - step(a.y, -0.999)); float mid = okc * (1.0 - smoothstep(0.5 - aa, 0.5 + aa, rs)) * smoothstep(-0.12, 0.12, a.y) * (1.0 - step(0.5, a.z)); as = mix(as, paint, clamp(edge * step(-0.995, a.y) + mid, 0.0, 1.0));
      float kerb = step(0.5, a.z) * smoothstep(w - 3.0 - aa, w - 3.0 + aa, r); as = mix(as, mix(vec3(0.75), vec3(0.6,0.045,0.03), smoothstep(-0.2, 0.2, a.y)), kerb); c = mix(c, as, on); c = mix(c, vec3(0.55,0.72,0.8) * (0.93 + 0.1 * n2), b.a); gRough = mix(gRough, 0.12, b.a); gRough = mix(gRough, 0.35, wet); diffuseColor.rgb = c;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;');
  };
  return m;
}
const CH = 8; // chunks per side
interface Chunk {
  mesh: THREE.Mesh;
  lod: number;
  c: THREE.Vector3;
}
export class Ground {
  root = new THREE.Group();
  private chunks: Chunk[] = [];
  private index: THREE.BufferAttribute[] = [];
  private mat: THREE.MeshStandardMaterial;
  private water: THREE.Mesh;
  private wm: THREE.ShaderMaterial;
  private sky: THREE.Mesh;
  constructor(t: TerrainData, simple: boolean) {
    const k = t.n / CH;
    const v = k + 3;
    /* one ring of skirt vertices hides the seams between detail levels */ this.mat = terrainMaterial(t, simple);
    const step = (2 * HALF) / t.n;
    const H = (i: number, j: number) => t.heights[Math.max(0, Math.min(t.n, j)) * (t.n + 1) + Math.max(0, Math.min(t.n, i))];
    for (const s of [1, 2, 5]) {
      const xs = [0];
      for (let i = 0; i <= k; i += s) xs.push(i + 1);
      xs.push(k + 2);
      const ix: number[] = [];
      for (let j = 0; j + 1 < xs.length; j++)
        for (let i = 0; i + 1 < xs.length; i++) {
          const a = xs[j] * v + xs[i],
            b = xs[j] * v + xs[i + 1],
            c = xs[j + 1] * v + xs[i],
            d = xs[j + 1] * v + xs[i + 1];
          ix.push(a, c, b, b, c, d);
        }
      this.index.push(new THREE.BufferAttribute(new Uint16Array(ix), 1));
    }
    for (let cj = 0; cj < CH; cj++)
      for (let ci = 0; ci < CH; ci++) {
        const pos = new Float32Array(v * v * 3),
          nor = new Float32Array(v * v * 3);
        let o = 0;
        for (let b = 0; b < v; b++)
          for (let a = 0; a < v; a++) {
            const skirt = a === 0 || b === 0 || a === v - 1 || b === v - 1;
            const i = ci * k + Math.max(0, Math.min(k, a - 1)),
              j = cj * k + Math.max(0, Math.min(k, b - 1));
            pos[o] = -HALF + i * step;
            pos[o + 1] = H(i, j) - (skirt ? 9 : 0);
            pos[o + 2] = -HALF + j * step;
            const nx = H(i - 1, j) - H(i + 1, j),
              nz = H(i, j - 1) - H(i, j + 1);
            const L = Math.hypot(nx, 2 * step, nz);
            nor[o] = nx / L;
            nor[o + 1] = (2 * step) / L;
            nor[o + 2] = nz / L;
            o += 3;
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        g.setIndex(this.index[2]);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, this.mat);
        m.receiveShadow = true;
        m.userData.own = true;
        this.root.add(m);
        this.chunks.push({ mesh: m, lod: 2, c: new THREE.Vector3(-HALF + (ci + 0.5) * k * step, 0, -HALF + (cj + 0.5) * k * step) });
      }
    this.wm = new THREE.ShaderMaterial({
      transparent: true,
      fog: true,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { t: { value: 0 }, sun: { value: new THREE.Vector3(0.45, 0.85, 0.55).normalize() } },
      ]),
      vertexShader:
        '#include <fog_pars_vertex>\nvarying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; vec4 mvPosition = viewMatrix * p; gl_Position = projectionMatrix * mvPosition; \n#include <fog_vertex>\n }',
      fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform float t; uniform vec3 sun; varying vec3 w; ${NOISE}
      void main(){ vec2 p = w.xz * 0.055; float e = 0.35; float a = vn(p*2.1 + t*0.35) + 0.5*vn(p*5.3 - t*0.5), b = vn((p+vec2(e,0.))*2.1 + t*0.35) + 0.5*vn((p+vec2(e,0.))*5.3 - t*0.5), c = vn((p+vec2(0.,e))*2.1 + t*0.35) + 0.5*vn((p+vec2(0.,e))*5.3 - t*0.5); vec3 n = normalize(vec3((a-b)*0.3, 1.0, (a-c)*0.3)); vec3 v = normalize(cameraPosition - w); float f = 0.04 + 0.96*pow(1.0 - max(dot(n, v), 0.0), 5.0); vec3 deep = vec3(0.012,0.12,0.17), sky = mix(vec3(0.42,0.62,0.82), vec3(0.75,0.86,0.94), pow(1.0-max(v.y,0.0), 3.0)); float s = pow(max(dot(reflect(-sun, n), v), 0.0), 160.0); gl_FragColor = vec4(mix(deep, sky, f) + s * 1.4, mix(0.8, 0.96, f)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n }`,
    });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(LAKE.rx * 2 + 150, LAKE.rz * 2 + 150).rotateX(-Math.PI / 2), this.wm);
    this.water.position.set(LAKE.x, WATER, LAKE.z);
    this.water.renderOrder = 1;
    this.water.userData.own = true;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(3000, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { sun: { value: new THREE.Vector3(0.45, 0.85, 0.55).normalize() } },
        vertexShader:
          'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
        fragmentShader: `uniform vec3 sun; varying vec3 d; ${NOISE} void main(){ vec3 v = normalize(d); float y = max(v.y, 0.0); vec3 c = mix(vec3(0.68,0.8,0.9), vec3(0.16,0.38,0.7), pow(y, 0.55)); vec2 p = v.xz / (v.y + 0.18) * 1.3; float n = vn(p*1.6)*0.55 + vn(p*3.7)*0.28 + vn(p*8.1)*0.14; c = mix(c, vec3(0.95), smoothstep(0.52, 0.78, n) * smoothstep(0.02, 0.25, v.y) * 0.75); c += vec3(1.0,0.85,0.6) * (pow(max(dot(v, sun), 0.0), 700.0) * 3.0 + pow(max(dot(v, sun), 0.0), 9.0) * 0.12); gl_FragColor = vec4(c, 1.0); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`,
      }),
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.sky.userData.own = true;
    this.root.add(this.water, this.sky);
  }
  update(cam: THREE.Camera, time: number, coarse: boolean) {
    this.wm.uniforms.t.value = time;
    for (const c of this.chunks) {
      const d = Math.max(Math.abs(cam.position.x - c.c.x), Math.abs(cam.position.z - c.c.z));
      const l = d < (coarse ? 170 : 330) ? 0 : d < (coarse ? 330 : 700) ? 1 : 2;
      if (l !== c.lod) {
        c.lod = l;
        c.mesh.geometry.setIndex(this.index[l]);
      }
    }
  }
  dispose() {
    for (const c of this.chunks) c.mesh.geometry.dispose();
    this.mat.dispose();
    this.water.geometry.dispose();
    this.wm.dispose();
    this.sky.geometry.dispose();
    (this.sky.material as THREE.Material).dispose();
    this.root.removeFromParent();
  }
}
