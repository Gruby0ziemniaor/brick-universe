/** Owns the WebGL renderer, camera, lights and frame loop. Draws only when something changed. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Post } from './post.ts';

export type Quality = 'low' | 'medium' | 'high';
export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 6000);
  controls: OrbitControls;
  sun = new THREE.DirectionalLight('#fff4e2', 2.5);
  hemi = new THREE.HemisphereLight('#dfeaff', '#8b8479', 0.55);
  env: THREE.Texture;
  quality: Quality = 'high';
  software = false;
  gpu = 'unknown';
  fps = 60;
  /** seconds since the last frame, not limited like the dt handed to onFrame */ realDt = 0;
  frameMs = 0;
  continuous = false;
  onFrame = new Set<(dt: number, now: number) => void>();
  onLost?: (lost: boolean) => void;
  private post: Post | null = null;
  private dirty = 3;
  private raf = 0;
  private last = 0;
  private ro: ResizeObserver;
  private host: HTMLElement;
  private tween: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; k: number } | null = null;
  width = 1;
  height = 1;
  frames = 0;
  constructor(host: HTMLElement, quality?: Quality) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    const r = this.renderer;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    host.appendChild(r.domElement);
    r.domElement.style.cssText = 'display:block;width:100%;height:100%;outline:none;touch-action:none';
    r.domElement.tabIndex = 0;
    const gl = r.getContext();
    const ex = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(ex ? gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(this.gpu);
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
    pm.dispose();
    this.scene.environment = this.env;
    this.scene.environmentIntensity = 0.62;
    this.sun.position.set(30, 60, 40);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.camera.position.set(28, 22, 34);
    const c = (this.controls = new OrbitControls(this.camera, r.domElement));
    c.enableDamping = true;
    c.dampingFactor = 0.18;
    c.zoomToCursor = true;
    c.mouseButtons = { LEFT: null as any, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    c.touches = { ONE: null as any, TWO: THREE.TOUCH.DOLLY_ROTATE };
    c.minDistance = 1;
    c.maxDistance = 3000;
    c.zoomSpeed = 1.1;
    c.addEventListener('change', () => this.invalidate());
    c.addEventListener('start', () => {
      this.tween = null;
    });
    this.setQuality(quality ?? (this.software ? 'low' : 'high'));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    r.domElement.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.onLost?.(true);
    });
    r.domElement.addEventListener('webglcontextrestored', () => {
      this.onLost?.(false);
      this.invalidate();
    });
    this.raf = requestAnimationFrame(this.loop);
  }
  setQuality(q: Quality) {
    this.quality = q;
    this.post?.dispose();
    this.post = q === 'high' ? new Post(4) : null;
    const s = q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024;
    this.renderer.shadowMap.enabled = true;
    this.sun.castShadow = q !== 'low' || !this.software;
    if (this.sun.shadow.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null as any;
    }
    this.sun.shadow.mapSize.set(s, s);
    this.resize();
  }
  /** let the quality step down by itself when moving pictures become slow */
  auto = true;
  /** share of the full resolution that is drawn */ scale = 1;
  private since = 0;
  private raises = 2;
  onQuality?: (q: Quality) => void;
  private adapt(now: number) {
    if (!this.continuous) {
      if (this.scale !== 1) {
        this.scale = 1;
        this.resize();
      }
      this.raises = 2;
      this.since = now;
      return;
    }
    if (document.hidden || this.realDt > 3) {
      this.since = now;
      return;
    }
    if (now - this.since < 1800) return;
    this.since = now;
    if (this.fps < 28) {
      if (this.auto && this.quality !== 'low') {
        this.setQuality(this.quality === 'high' ? 'medium' : 'low');
        this.onQuality?.(this.quality);
      } else if (this.scale > 0.55) {
        this.scale = Math.max(0.55, this.scale * (this.fps < 14 ? 0.55 : 0.8));
        this.resize();
      }
    } else if (this.fps > 52 && this.scale < 1 && this.raises > 0) {
      this.raises--;
      this.scale = Math.min(1, this.scale * 1.25);
      this.resize();
    }
  }
  resize() {
    const w = Math.max(1, this.host.clientWidth),
      h = Math.max(1, this.host.clientHeight);
    this.width = w;
    this.height = h;
    let pr =
      this.quality === 'low' ? (this.software ? 0.75 : 1) : Math.min(this.quality === 'high' ? 2 : 1.5, window.devicePixelRatio || 1);
    pr *= this.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.post?.size(Math.round(w * pr), Math.round(h * pr));
    this.camera.aspect = w / h;
    if (this.shift[0] || this.shift[1]) this.camera.setViewOffset(w, h, this.shift[0], this.shift[1], w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }
  private shift = [0, 0];
  /** move the picture inside the view (px), to keep it clear of panels */
  offset(x: number, y: number) {
    this.shift = [x, y];
    this.resize();
  }
  invalidate(n = 2) {
    this.dirty = Math.max(this.dirty, n);
  }
  /** point the sun and fit its shadow to a region */
  fitSun(center: THREE.Vector3, radius: number, dir = new THREE.Vector3(0.45, 0.85, 0.55)) {
    const s = this.sun;
    s.target.position.copy(center);
    s.position.copy(center).addScaledVector(dir.clone().normalize(), radius * 2.5 + 20);
    const c = s.shadow.camera;
    c.left = c.bottom = -radius * 1.35;
    c.right = c.top = radius * 1.35;
    c.near = 1;
    c.far = radius * 6 + 60;
    c.updateProjectionMatrix();
    s.shadow.normalBias = Math.min(0.2, 0.01 + radius * 0.0011);
    s.target.updateMatrixWorld();
    this.invalidate();
  }
  /** move the camera so the box fills the view */
  frame(box: THREE.Box3, dir?: THREE.Vector3, animate = true) {
    if (box.isEmpty()) box = new THREE.Box3(new THREE.Vector3(-6, 0, -6), new THREE.Vector3(6, 4, 6));
    const s = box.getBoundingSphere(new THREE.Sphere());
    const v = (dir ?? this.camera.position.clone().sub(this.controls.target)).normalize();
    const f = Math.sin((this.camera.fov * Math.PI) / 360) * Math.min(1, this.camera.aspect);
    const p1 = s.center.clone().addScaledVector(v, Math.max(3, (s.radius / f) * 1.12));
    if (!animate) {
      this.camera.position.copy(p1);
      this.controls.target.copy(s.center);
      this.controls.update();
      this.invalidate();
      return;
    }
    this.tween = { p0: this.camera.position.clone(), p1, t0: this.controls.target.clone(), t1: s.center.clone(), k: 0 };
    this.invalidate();
  }
  /** like `frame`, but as close as these points allow rather than the ball around them */
  fit(points: THREE.Vector3[], dir?: THREE.Vector3, margin = 1.12) {
    if (!points.length) return;
    const back = (dir ?? this.camera.position.clone().sub(this.controls.target)).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(),
      up = back.clone().cross(right);
    const c = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
    const ty = Math.tan((this.camera.fov * Math.PI) / 360) / margin,
      tx = ty * this.camera.aspect;
    // slide the middle until the picture has as much room on one side as on the other
    let d = 3;
    const p = points.map(v => {
      const q = v.clone().sub(c);
      return [q.dot(right), q.dot(up), q.dot(back)];
    });
    let ox = 0,
      oy = 0;
    for (let i = 0; i < 4; i++) {
      d = Math.max(3, ...p.map(([x, y, z]) => z + Math.max(Math.abs(x - ox) / tx, Math.abs(y - oy) / ty)));
      const X = p.map(([x, , z]) => (x - ox) / (d - z)),
        Y = p.map(([, y, z]) => (y - oy) / (d - z));
      ox += ((Math.max(...X) + Math.min(...X)) / 2) * d;
      oy += ((Math.max(...Y) + Math.min(...Y)) / 2) * d;
    }
    const t1 = c.addScaledVector(right, ox).addScaledVector(up, oy);
    this.tween = {
      p0: this.camera.position.clone(),
      p1: t1.clone().addScaledVector(back, d),
      t0: this.controls.target.clone(),
      t1,
      k: 0,
    };
    this.invalidate();
  }
  /** triangles a model may use before distant and small parts get simpler */
  get budget() {
    return this.software ? 1.5e5 : this.quality === 'low' ? 6e5 : this.quality === 'medium' ? 1.5e6 : 3e6;
  }
  ray(x: number, y: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const c = new THREE.Raycaster();
    c.setFromCamera(v, this.camera);
    return c.ray;
  }
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    this.realDt = (now - (this.last || now)) / 1000;
    const dt = Math.min(0.1, this.realDt);
    this.last = now;
    if (this.tween) {
      const t = this.tween;
      t.k = Math.min(1, t.k + dt / 0.45);
      const e = 1 - (1 - t.k) ** 3;
      this.camera.position.lerpVectors(t.p0, t.p1, e);
      this.controls.target.lerpVectors(t.t0, t.t1, e);
      if (t.k >= 1) this.tween = null;
      this.invalidate();
    }
    if (this.controls.enabled) this.controls.update();
    for (const f of this.onFrame) f(dt, now);
    if (this.continuous) this.dirty = Math.max(this.dirty, 1);
    if (dt > 0 && this.dirty > 0) this.fps += (1 / this.realDt - this.fps) * Math.max(0.08, Math.min(0.5, this.realDt * 2));
    if (this.dirty > 0) {
      this.dirty--;
      this.render();
    }
    this.adapt(now);
  };
  render() {
    const t = performance.now();
    this.renderer.info.reset();
    if (this.post && !this.renderer.getContext().isContextLost()) this.post.render(this.renderer, this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
    this.frameMs += (performance.now() - t - this.frameMs) * 0.1;
    this.frames++;
  }
  screenshot(w = 0): string {
    this.render();
    const src = this.renderer.domElement;
    if (!w) return src.toDataURL('image/png');
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.round((w * src.height) / src.width);
    c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.post?.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
