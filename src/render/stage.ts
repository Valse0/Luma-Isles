import * as THREE from 'three';
import { CAM_DIR, WATER_Y } from './const';
import type { Palette } from './palette';

export interface Bounds {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  /** Highest point above the ground that must stay on screen. */
  top: number;
  /** Centres (x, z) of the land cells; when given, the camera frames these instead of the whole box. */
  cells?: [number, number][];
}

export interface Insets {
  top: number;
  bottom: number;
  /** Optional side margins, used when the interface sits in a column next to the island (landscape phones). */
  left?: number;
  right?: number;
}

const WATER_VERT = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

// A pastel sea that doubles as the sky: soft gradient, drifting clouds, faint wave lines and sparkles.
const WATER_FRAG = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uFar;
uniform vec3 uNear;
uniform vec3 uCloud;
varying vec3 vW;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; }
  return s;
}

void main() {
  vec2 p = vW.xz;
  float g = clamp(dot(p, vec2(-0.7071, -0.7071)) / 26.0 + 0.5, 0.0, 1.0);
  vec3 col = mix(uNear, uFar, g);

  // soft clouds drifting slowly
  float c = fbm(p * 0.06 + vec2(uTime * 0.012, uTime * 0.006));
  c = smoothstep(0.40, 0.70, c);
  float c2 = fbm(p * 0.13 + vec2(-uTime * 0.01, 3.3));
  col = mix(col, uCloud, c * (0.55 + 0.3 * c2) * (1.0 - uNight * 0.8));

  // faint wide swell bands
  float sw = sin((p.x - p.y) * 0.55 + fbm(p * 0.2) * 4.0 + uTime * 0.25);
  col += smoothstep(0.6, 1.0, sw) * 0.025;

  // tiny round sparkles
  vec2 gp = p * 3.2;
  vec2 cell = floor(gp);
  float hh = hash(cell);
  vec2 jit = vec2(hash(cell + 1.7), hash(cell + 5.3)) * 0.6 + 0.2;
  float d = length(fract(gp) - jit);
  float tw = smoothstep(0.5, 1.0, sin(uTime * 1.3 + hh * 60.0) * 0.5 + 0.5);
  float sparkle = (1.0 - smoothstep(0.02, 0.07, d)) * step(0.9, hh) * tw;
  col += sparkle * 0.55 * (1.0 - uNight * 0.3);

  // stars at night
  vec2 gq = p * 5.0;
  vec2 cq = floor(gq);
  float hs = hash(cq + 3.7);
  vec2 jq = vec2(hash(cq + 9.1), hash(cq + 2.2)) * 0.6 + 0.2;
  float ds = length(fract(gq) - jq);
  float star = step(0.93, hs) * (1.0 - smoothstep(0.02, 0.09, ds)) * (0.55 + 0.45 * sin(uTime * 2.0 + hs * 90.0));
  col += star * uNight * 0.95;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export type QualityMode = 'auto' | 'high' | 'low';

/** The renderer, a fixed isometric camera, light and the sea. The island itself is added to `world`. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 400);
  readonly world = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  readonly hemi = new THREE.HemisphereLight(0xdfeaff, 0xb9a08a, 1.15);
  readonly water: THREE.Mesh;
  private readonly waterMat: THREE.ShaderMaterial;

  width = 1;
  height = 1;
  time = 0;
  /** 0 = day, 1 = night (eased towards `nightTarget`). */
  night = 0;
  nightTarget = 0;
  insets: Insets = { top: 0, bottom: 0 };
  bounds: Bounds = { cx: 0, cz: 0, halfW: 4, halfD: 3, top: 2 };

  private quality: QualityMode;
  private shadowsOn = true;
  private slowFrames = 0;
  private frames = 0;
  private emaDt = 1 / 60;
  private dayColors = { far: new THREE.Color(), near: new THREE.Color() };
  private nightColors = { far: new THREE.Color(), near: new THREE.Color() };

  readonly fwd = new THREE.Vector3(-CAM_DIR[0], -CAM_DIR[1], -CAM_DIR[2]).normalize();
  readonly right = new THREE.Vector3().crossVectors(this.fwd, new THREE.Vector3(0, 1, 0)).normalize();
  readonly camUp = new THREE.Vector3().crossVectors(this.right, this.fwd).normalize();

  constructor(
    readonly canvas: HTMLCanvasElement,
    quality: QualityMode = 'auto',
  ) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.shadowsOn = quality !== 'low';

    this.scene.add(this.world);
    this.scene.add(this.hemi);
    this.sun.position.set(-4, 11, 7);
    this.sun.castShadow = this.shadowsOn;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uNight: { value: 0 },
        uFar: { value: new THREE.Color(0xd6e6fa) },
        uNear: { value: new THREE.Color(0x93b9ec) },
        uCloud: { value: new THREE.Color(0xffffff) },
      },
    });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), this.waterMat);
    this.water.position.y = WATER_Y;
    this.water.receiveShadow = false;
    this.scene.add(this.water);

    this.resize();
  }

  setPalette(p: Palette): void {
    this.dayColors.far.set(p.waterFar);
    this.dayColors.near.set(p.waterNear);
    this.nightColors.far.set(p.nightFar);
    this.nightColors.near.set(p.nightNear);
    (this.waterMat.uniforms.uCloud.value as THREE.Color).set(p.cloud);
    this.applyNight();
  }

  setNight(on: boolean): void {
    this.nightTarget = on ? 1 : 0;
  }

  /** Reads the canvas size from the page and updates the renderer and camera. */
  resize(): void {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'low' ? 1.25 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.width = w;
    this.height = h;
    this.fit();
  }

  /** Frames the island in the part of the screen that is not covered by the interface. */
  fit(bounds: Bounds = this.bounds, insets: Insets = this.insets): void {
    this.bounds = bounds;
    this.insets = insets;
    const { cx, cz, halfW, halfD, top } = bounds;
    let rMin = Infinity;
    let rMax = -Infinity;
    let uMin = Infinity;
    let uMax = -Infinity;
    const corners: [number, number][] = [];
    if (bounds.cells && bounds.cells.length > 0) {
      for (const [x, z] of bounds.cells) for (const sx of [-0.62, 0.62]) for (const sz of [-0.62, 0.62]) corners.push([x + sx, z + sz]);
    } else {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) corners.push([cx + sx * halfW, cz + sz * halfD]);
    }
    for (const [x, z] of corners) {
      for (const y of [-1.0, top]) {
        const v = new THREE.Vector3(x, y, z);
        const r = v.dot(this.right);
        const u = v.dot(this.camUp);
        rMin = Math.min(rMin, r);
        rMax = Math.max(rMax, r);
        uMin = Math.min(uMin, u);
        uMax = Math.max(uMax, u);
      }
    }
    const cw = this.width;
    const ch = this.height;
    const freeH = Math.max(80, ch - insets.top - insets.bottom);
    const left = insets.left ?? 0;
    const freeW = Math.max(120, cw - left - (insets.right ?? 0));
    const upp = Math.max((rMax - rMin) / (freeW * 0.94), (uMax - uMin) / (freeH * 0.92));
    const hw = (cw * upp) / 2;
    const hh = (ch * upp) / 2;
    this.camera.left = -hw;
    this.camera.right = hw;
    this.camera.top = hh;
    this.camera.bottom = -hh;
    const dy = insets.top + freeH / 2 - ch / 2; // px the island centre sits below the screen centre
    const dx = left + freeW / 2 - cw / 2; // px the island centre sits right of the screen centre
    const tR = (rMin + rMax) / 2 - dx * upp;
    const tU = (uMin + uMax) / 2 + dy * upp;
    const target = new THREE.Vector3().addScaledVector(this.right, tR).addScaledVector(this.camUp, tU);
    this.camera.position.copy(target).addScaledVector(this.fwd, -80);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    // Keep the shadow camera tight around the island.
    const R = Math.max(halfW, halfD) * 1.5 + 4;
    const sc = this.sun.shadow.camera;
    sc.left = -R;
    sc.right = R;
    sc.top = R;
    sc.bottom = -R;
    sc.near = 1;
    sc.far = 60;
    sc.updateProjectionMatrix();
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx - 4, 11, cz + 7);
    this.sun.target.updateMatrixWorld();
  }

  private applyNight(): void {
    const n = this.night;
    const u = this.waterMat.uniforms;
    (u.uFar.value as THREE.Color).copy(this.dayColors.far).lerp(this.nightColors.far, n);
    (u.uNear.value as THREE.Color).copy(this.dayColors.near).lerp(this.nightColors.near, n);
    u.uNight.value = n;
    this.hemi.intensity = 1.15 - 0.3 * n;
    this.hemi.color.set(0xdfeaff).lerp(new THREE.Color(0x93a8f2), n);
    this.hemi.groundColor.set(0xb9a08a).lerp(new THREE.Color(0x4a4f8c), n);
    this.sun.intensity = 2.4 - 1.3 * n;
    this.sun.color.set(0xfff1d6).lerp(new THREE.Color(0xaabfff), n);
  }

  update(dt: number): void {
    this.time += dt;
    this.waterMat.uniforms.uTime.value = this.time;
    if (Math.abs(this.night - this.nightTarget) > 0.001) {
      const k = 1 - Math.exp(-dt * 2.4);
      this.night += (this.nightTarget - this.night) * k;
      if (Math.abs(this.night - this.nightTarget) < 0.002) this.night = this.nightTarget;
      this.applyNight();
    }
    this.watchPerformance(dt);
  }

  /** Switches shadows off, then lowers the resolution, when frames stay slow (automatic mode only). */
  private watchPerformance(dt: number): void {
    if (this.quality !== 'auto') return;
    this.frames++;
    this.emaDt += (Math.min(dt, 0.25) - this.emaDt) * 0.05;
    if (this.frames < 90) return;
    this.slowFrames = this.emaDt > 1 / 26 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames < 60) return;
    this.slowFrames = 0;
    if (this.shadowsOn) {
      this.shadowsOn = false;
      this.renderer.shadowMap.enabled = false;
      this.sun.castShadow = false;
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(m)) m.forEach((x) => (x.needsUpdate = true));
        else if (m) m.needsUpdate = true;
      });
    } else if (this.renderer.getPixelRatio() > 1.2) {
      this.renderer.setPixelRatio(1.2);
      this.renderer.setSize(this.width, this.height, false);
    }
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  /** Converts a world point to CSS pixels inside the canvas. */
  project(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }
}
