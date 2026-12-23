/** Ground of the building studio: a stud grid that fades with distance, and a shadow catcher. */
import * as THREE from 'three';
export class Floor {
  root = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private shadow: THREE.ShadowMaterial;
  constructor() {
    const g = new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { color: { value: new THREE.Color('#fff') }, strength: { value: 0.2 }, center: { value: new THREE.Vector3() } },
      vertexShader:
        'varying vec3 w; varying float vd; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; vec4 q = viewMatrix * p; vd = -q.z; gl_Position = projectionMatrix * q; }',
      fragmentShader: `uniform vec3 color, center; uniform float strength; varying vec3 w; varying float vd;
      float grid(vec2 p, float s){ vec2 q = p / s; vec2 d = fwidth(q); vec2 a = abs(fract(q - 0.5) - 0.5) / max(d, vec2(1e-5)); float l = 1.0 - min(min(a.x, a.y), 1.0); return l * clamp(1.2 - max(d.x, d.y) * 3.0, 0.0, 1.0); }
      void main(){ float g = max(grid(w.xz, 0.8) * 0.45, grid(w.xz, 6.4)); float r = length(w.xz - center.xz); float f = exp(-r * 0.012); gl_FragColor = vec4(color, g * strength * f); if (gl_FragColor.a < 0.002) discard; }`,
    });
    const m = new THREE.Mesh(g, this.mat);
    m.position.y = 0.002;
    this.shadow = new THREE.ShadowMaterial({ opacity: 0.3 });
    const s = new THREE.Mesh(g, this.shadow);
    s.receiveShadow = true;
    m.renderOrder = -1;
    s.renderOrder = -2;
    this.root.add(s, m);
  }
  set y(v: number) {
    this.root.position.y = v;
  }
  get y() {
    return this.root.position.y;
  }
  theme(dark: boolean) {
    this.mat.uniforms.color.value.set(dark ? '#9fb4c8' : '#3b4754');
    this.mat.uniforms.strength.value = dark ? 0.3 : 0.34;
    this.shadow.opacity = dark ? 0.42 : 0.22;
  }
  center(x: number, z: number) {
    this.mat.uniforms.center.value.set(x, 0, z);
  }
}
export function gradient(top: string, bottom: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  x.fillStyle = g;
  x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
