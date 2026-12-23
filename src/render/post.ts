/** Final image: ambient occlusion computed from depth, tone mapping and output colour space. */
import * as THREE from 'three';
const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DEPTH = `uniform sampler2D tDepth; uniform mat4 invProj; uniform vec2 res; varying vec2 vUv;
vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = invProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;
export class Post {
  private rt: THREE.WebGLRenderTarget;
  private ao: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private aoMat: THREE.ShaderMaterial;
  private outMat: THREE.ShaderMaterial;
  strength = 0.85;
  constructor(samples = 4) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.aoMat = new THREE.ShaderMaterial({
      vertexShader: QUAD,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tDepth: { value: this.rt.depthTexture },
        invProj: { value: new THREE.Matrix4() },
        proj: { value: new THREE.Matrix4() },
        res: { value: new THREE.Vector2() },
        radius: { value: 1 },
      },
      fragmentShader: `${DEPTH} uniform mat4 proj; uniform float radius;
      float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      void main(){ float d = texture2D(tDepth, vUv).x; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; } vec3 p = viewPos(vUv); vec2 e = 1.0 / res;
        vec3 px1 = viewPos(vUv + vec2(e.x, 0.0)) - p, px0 = p - viewPos(vUv - vec2(e.x, 0.0)), py1 = viewPos(vUv + vec2(0.0, e.y)) - p, py0 = p - viewPos(vUv - vec2(0.0, e.y));
        vec3 n = normalize(cross(abs(px1.z) < abs(px0.z) ? px1 : px0, abs(py1.z) < abs(py0.z) ? py1 : py0)); float R = clamp(-p.z * 0.045, 0.12, 40.0) * radius; float rp = R * proj[1][1] / -p.z * 0.5; float a0 = hash(gl_FragCoord.xy) * 6.2831853; float occ = 0.0;
        for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + 0.5) / 14.0), a = a0 + float(i) * 2.399963; vec3 q = viewPos(vUv + vec2(cos(a) * res.y / res.x, sin(a)) * r * rp); vec3 v = q - p; float vv = dot(v, v), vn = dot(v, n) - 0.0015 * -p.z; float f = max(0.0, 1.0 - vv / (R * R)); occ += f * max(0.0, vn / sqrt(vv + 1e-5)); }
        gl_FragColor = vec4(vec3(clamp(1.0 - occ * 2.4 / 14.0, 0.0, 1.0)), 1.0); }`,
    });
    this.outMat = new THREE.ShaderMaterial({
      vertexShader: QUAD,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tColor: { value: this.rt.texture },
        tAO: { value: this.ao.texture },
        tDepth: { value: this.rt.depthTexture },
        invProj: { value: new THREE.Matrix4() },
        res: { value: new THREE.Vector2() },
        k: { value: 1 },
      },
      fragmentShader: `${DEPTH} uniform sampler2D tColor, tAO; uniform float k;
      void main(){ vec4 c = texture2D(tColor, vUv); float z = viewPos(vUv).z, s = 0.0, w = 0.0; for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) { vec2 o = (vec2(float(i), float(j)) + 0.5) / res; float g = 1.0 / (0.02 + abs(viewPos(vUv + o).z - z) * 40.0 / max(1.0, -z)); s += texture2D(tAO, vUv + o).r * g; w += g; }
        gl_FragColor = vec4(c.rgb * mix(1.0, s / w, k), c.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.aoMat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }
  size(w: number, h: number) {
    this.rt.setSize(w, h);
    const hw = Math.max(1, w >> 1),
      hh = Math.max(1, h >> 1);
    this.ao.setSize(hw, hh);
    this.aoMat.uniforms.res.value.set(hw, hh);
    this.outMat.uniforms.res.value.set(hw, hh);
  }
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(scene, cam);
    this.aoMat.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
    this.aoMat.uniforms.proj.value.copy(cam.projectionMatrix);
    this.outMat.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
    this.outMat.uniforms.k.value = this.strength;
    this.quad.material = this.aoMat;
    r.setRenderTarget(this.ao);
    r.render(this.scene, this.cam);
    this.quad.material = this.outMat;
    r.setRenderTarget(null);
    r.render(this.scene, this.cam);
  }
  dispose() {
    this.rt.depthTexture?.dispose();
    this.rt.dispose();
    this.ao.dispose();
    this.aoMat.dispose();
    this.outMat.dispose();
    this.quad.geometry.dispose();
  }
}
