import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Small deterministic random generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Paints a geometry with a single vertex colour so several parts can be merged into one mesh. */
export function paint(g: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const n = ng.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts, false);
  if (!g) throw new Error('merge failed');
  g.computeBoundingSphere();
  return g;
}

export const at = <T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number): T => {
  g.translate(x, y, z);
  return g;
};

export function boxG(w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry {
  return paint(at(new THREE.BoxGeometry(w, h, d), x, y, z), color);
}

export function cylG(
  rTop: number,
  rBot: number,
  h: number,
  x: number,
  y: number,
  z: number,
  color: number,
  seg = 12,
): THREE.BufferGeometry {
  return paint(at(new THREE.CylinderGeometry(rTop, rBot, h, seg), x, y, z), color);
}

export function coneG(r: number, h: number, x: number, y: number, z: number, color: number, seg = 10): THREE.BufferGeometry {
  return paint(at(new THREE.ConeGeometry(r, h, seg), x, y, z), color);
}

export function sphG(r: number, x: number, y: number, z: number, color: number, detail = 1): THREE.BufferGeometry {
  return paint(at(new THREE.IcosahedronGeometry(r, detail), x, y, z), color);
}

/** Direction vectors for N, E, S, W on the ground plane (x east, z south). */
export const DIRV: readonly [number, number][] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const lerpColor = (a: number, b: number, t: number): number =>
  new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
