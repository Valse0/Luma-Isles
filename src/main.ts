import * as THREE from 'three';
import { LEVELS } from './data/levels';
import type { LevelData } from './core';

// M0 scene: a fixed isometric orthographic camera showing a level's terrain with
// placeholder blocks. The real island generator replaces this in M2.

const canvas = document.getElementById('game') as HTMLCanvasElement;

const params = new URLSearchParams(location.search);
const wanted = Number(params.get('level') ?? 3);
const level: LevelData = LEVELS.find((l) => l.id === wanted) ?? LEVELS[2];

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e4d6b);

scene.add(new THREE.HemisphereLight(0xffffff, 0x4a6f8a, 1.15));
const sun = new THREE.DirectionalLight(0xfff0c8, 1.7);
sun.position.set(-6, 12, 4);
scene.add(sun);

const mat = (hex: number): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: hex });
const MAT = {
  sea: mat(0x1f86b0),
  grass: mat(0x7cc24a),
  dirt: mat(0x8b5a2b),
  rock: mat(0x8d8478),
  generator: mat(0xf2c230),
  consumer: mat(0xe8503a),
};
const unit = new THREE.BoxGeometry(1, 1, 1);

function block(
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const mesh = new THREE.Mesh(unit, m);
  mesh.scale.set(sx, sy, sz);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

const { w, h } = level.size;
const ox = -(w - 1) / 2;
const oz = -(h - 1) / 2;

// Sea: far larger than any screen, so its edge is never visible.
block(MAT.sea, 0, -0.55, 0, 160, 0.1, 160);

for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const t = level.terrain[y][x];
    if (t === '.') continue;
    const px = ox + x;
    const pz = oz + y;
    block(MAT.dirt, px, -0.25, pz, 1, 0.6, 1);
    block(MAT.grass, px, 0.1, pz, 1, 0.2, 1);
    if (t === 'x') block(MAT.rock, px, 0.5, pz, 0.8, 0.6, 0.8);
  }
}
for (const f of level.fixed) {
  const px = ox + f.x;
  const pz = oz + f.y;
  if (f.type === 'generator') block(MAT.generator, px, 0.45, pz, 0.7, 0.7, 0.7);
  else block(MAT.consumer, px, 0.8, pz, 0.55, 1.4, 0.55);
}

// Fixed isometric camera (GDD 2): looks at the island centre from a fixed yaw/pitch.
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const target = new THREE.Vector3(0, 0, 0);
camera.position.set(20, 17, 20);
camera.lookAt(target);
camera.updateMatrixWorld();

const bounds = new THREE.Box3(
  new THREE.Vector3(ox - 0.5, -0.55, oz - 0.5),
  new THREE.Vector3(ox + w - 0.5, 1.5, oz + h - 0.5),
);

/** Sizes the orthographic frustum so the whole island fits the screen with a margin. */
function fitCamera(aspect: number): void {
  const inv = camera.matrixWorldInverse;
  inv.copy(camera.matrixWorld).invert();
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const cx of [bounds.min.x, bounds.max.x]) {
    for (const cy of [bounds.min.y, bounds.max.y]) {
      for (const cz of [bounds.min.z, bounds.max.z]) {
        const v = new THREE.Vector3(cx, cy, cz).applyMatrix4(inv);
        minX = Math.min(minX, v.x);
        maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }
    }
  }
  const pad = 1.12;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let halfW = ((maxX - minX) / 2) * pad;
  let halfH = ((maxY - minY) / 2) * pad;
  if (halfW / halfH < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  camera.left = cx - halfW;
  camera.right = cx + halfW;
  camera.top = cy + halfH;
  camera.bottom = cy - halfH;
  camera.updateProjectionMatrix();
}

function resize(): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  fitCamera(width / height);
  renderer.render(scene, camera);
}

window.addEventListener('resize', resize);
resize();

// The scene is static, so it renders on resize only (saves battery). Used by screenshot tests.
(window as unknown as { __lumaReady: boolean }).__lumaReady = true;
