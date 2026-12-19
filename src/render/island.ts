import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { LevelData } from '../core';
import { CAP_H, WATER_Y, Y_BOTTOM, Y_TOP } from './const';
import type { Palette } from './palette';
import type { Bounds } from './stage';
import { boxG, coneG, cylG, lerpColor, merge, paint, rng, sphG } from './util';

type DecorKind = 'cone' | 'round' | 'rock' | 'crystal' | 'spike' | 'pillar' | 'icepine';

const WEIGHTS: Record<LevelData['biome'], [DecorKind, number][]> = {
  tropical: [['cone', 6], ['round', 2], ['rock', 1]],
  forest: [['cone', 4], ['round', 4], ['rock', 1]],
  glacier: [['icepine', 4], ['crystal', 3], ['rock', 1]],
  volcanic: [['spike', 4], ['rock', 3], ['crystal', 1]],
  ancient: [['pillar', 3], ['rock', 2], ['round', 2]],
};

/** Foliage is painted white so the per-instance colour tints it; the trunk is a pale brown. */
const FOLIAGE = 0xffffff;
const TRUNK = 0xd2b08a;

function decorGeometry(kind: DecorKind, p: Palette): THREE.BufferGeometry {
  const y0 = Y_TOP;
  switch (kind) {
    case 'cone':
      return merge([
        cylG(0.05, 0.065, 0.2, 0, y0 + 0.1, 0, TRUNK, 6),
        coneG(0.31, 0.4, 0, y0 + 0.37, 0, FOLIAGE, 8),
        coneG(0.25, 0.36, 0, y0 + 0.6, 0, FOLIAGE, 8),
        coneG(0.17, 0.32, 0, y0 + 0.81, 0, FOLIAGE, 8),
      ]);
    case 'round':
      return merge([
        cylG(0.05, 0.07, 0.3, 0, y0 + 0.15, 0, TRUNK, 6),
        sphG(0.27, 0, y0 + 0.5, 0, FOLIAGE, 1),
        sphG(0.18, 0.15, y0 + 0.38, 0.1, FOLIAGE, 1),
      ]);
    case 'rock':
      return merge([
        paint(new THREE.IcosahedronGeometry(0.26, 0).scale(1, 0.7, 0.9).translate(-0.05, y0 + 0.14, 0), p.rock),
        paint(new THREE.IcosahedronGeometry(0.17, 0).scale(1, 0.75, 1).translate(0.2, y0 + 0.09, 0.14), lerpColor(p.rock, 0xffffff, 0.2)),
      ]);
    case 'crystal':
      return merge([
        paint(new THREE.ConeGeometry(0.1, 0.62, 5).translate(0, y0 + 0.31, 0), FOLIAGE),
        paint(new THREE.ConeGeometry(0.08, 0.4, 5).translate(0.17, y0 + 0.2, 0.08).rotateZ(-0.25), FOLIAGE),
        paint(new THREE.ConeGeometry(0.07, 0.32, 5).translate(-0.16, y0 + 0.16, -0.06).rotateZ(0.3), FOLIAGE),
      ]);
    case 'spike':
      return merge([
        coneG(0.16, 0.7, 0, y0 + 0.35, 0, FOLIAGE, 6),
        coneG(0.1, 0.42, 0.2, y0 + 0.21, 0.1, FOLIAGE, 6),
        coneG(0.12, 0.2, 0, y0 + 0.66, 0, p.accent, 6),
      ]);
    case 'pillar':
      return merge([
        boxG(0.42, 0.08, 0.42, 0, y0 + 0.04, 0, FOLIAGE),
        cylG(0.14, 0.16, 0.5, 0, y0 + 0.33, 0, FOLIAGE, 10),
        boxG(0.36, 0.07, 0.36, 0.02, y0 + 0.62, 0, FOLIAGE),
      ]);
    case 'icepine':
      return merge([
        cylG(0.05, 0.065, 0.18, 0, y0 + 0.09, 0, TRUNK, 6),
        coneG(0.29, 0.4, 0, y0 + 0.36, 0, FOLIAGE, 7),
        coneG(0.23, 0.34, 0, y0 + 0.57, 0, FOLIAGE, 7),
        coneG(0.15, 0.3, 0, y0 + 0.76, 0, 0xffffff, 7),
      ]);
  }
}

function pickKind(kind: LevelData['biome'], r: () => number): DecorKind {
  const list = WEIGHTS[kind];
  const total = list.reduce((a, [, w]) => a + w, 0);
  let x = r() * total;
  for (const [k, w] of list) {
    x -= w;
    if (x <= 0) return k;
  }
  return list[0][0];
}

function instanceTint(kind: DecorKind, p: Palette, r: () => number): THREE.Color {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(r() * arr.length)];
  switch (kind) {
    case 'rock':
      return new THREE.Color(0xffffff).multiplyScalar(0.9 + r() * 0.15);
    case 'crystal':
      return new THREE.Color(p.accent).multiplyScalar(0.85 + r() * 0.3);
    case 'pillar':
      return new THREE.Color(p.rock).multiplyScalar(0.95 + r() * 0.1);
    case 'spike':
      return new THREE.Color(p.foliage[0]).multiplyScalar(0.9 + r() * 0.2);
    default:
      return new THREE.Color(pick(p.foliage)).multiplyScalar(0.92 + r() * 0.16);
  }
}

/** Soft ring, halo and reflection painted around the land, drawn once into a texture. */
function makeFoamTexture(level: LevelData, px = 56): { tex: THREE.CanvasTexture; cells: number } {
  const margin = 4;
  const cw = level.size.w + margin * 2;
  const ch = level.size.h + margin * 2;
  const W = cw * px;
  const H = ch * px;
  const mk = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return [c, c.getContext('2d')!];
  };

  const land: [number, number][] = [];
  for (let y = 0; y < level.size.h; y++) {
    for (let x = 0; x < level.size.w; x++) if (level.terrain[y][x] !== '.') land.push([x + margin, y + margin]);
  }
  const shape = (ctx: CanvasRenderingContext2D, grow: number): void => {
    ctx.beginPath();
    for (const [x, y] of land) {
      const r = (0.5 + grow) * px;
      ctx.roundRect((x + 0.5) * px - r, (y + 0.5) * px - r, r * 2, r * 2, Math.min(r, (0.2 + grow) * px));
    }
    ctx.fill();
  };
  // A blurred copy of the shapes without a filter (Safari lacks ctx.filter): draw the shape far
  // off-canvas and let only its shadow land inside.
  const blurred = (grow: number, blur: number, color: string): HTMLCanvasElement => {
    const [c, ctx] = mk();
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = W;
    ctx.translate(-W, 0);
    ctx.fillStyle = '#000';
    shape(ctx, grow);
    return c;
  };

  const [out, ctx] = mk();
  ctx.globalAlpha = 0.3;
  ctx.drawImage(blurred(0.02, px * 0.5, 'rgb(40,70,150)'), 0, px * 0.08);
  ctx.globalAlpha = 0.6;
  ctx.drawImage(blurred(0.26, px * 0.28, 'rgb(255,255,255)'), 0, 0);
  ctx.globalAlpha = 1;
  // crisp ring: filled union minus a slightly smaller union
  const [ring, rctx] = mk();
  rctx.fillStyle = 'rgba(255,255,255,0.92)';
  shape(rctx, 0.2);
  rctx.globalCompositeOperation = 'destination-out';
  rctx.fillStyle = '#000';
  shape(rctx, 0.135);
  ctx.drawImage(ring, 0, 0);
  // faint second ring further out
  const [ring2, r2ctx] = mk();
  r2ctx.fillStyle = 'rgba(255,255,255,0.5)';
  shape(r2ctx, 0.36);
  r2ctx.globalCompositeOperation = 'destination-out';
  r2ctx.fillStyle = '#000';
  shape(r2ctx, 0.325);
  ctx.drawImage(ring2, 0, 0);

  const tex = new THREE.CanvasTexture(out);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, cells: cw };
}

interface Islet {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  speed: number;
}

/** The static scenery of one level: land tiles, trees and rocks, slots, ring on the water, floating islets. */
export class IslandView {
  readonly group = new THREE.Group();
  readonly w: number;
  readonly h: number;
  /** World position of cell (0,0)'s centre. */
  readonly ox: number;
  readonly oz: number;
  readonly bounds: Bounds;
  private readonly islets: Islet[] = [];
  private readonly foamMat: THREE.MeshBasicMaterial;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    readonly level: LevelData,
    readonly palette: Palette,
  ) {
    this.w = level.size.w;
    this.h = level.size.h;
    this.ox = -(this.w - 1) / 2;
    this.oz = -(this.h - 1) / 2;
    const landCells: [number, number][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) if (level.terrain[y][x] !== '.') landCells.push([x + this.ox, y + this.oz]);
    }
    this.bounds = { cx: 0, cz: 0, halfW: this.w / 2 + 0.9, halfD: this.h / 2 + 0.9, top: 1.35, cells: landCells };
    const r = rng(level.id * 7919 + 13);

    this.buildTiles(r);
    this.buildDecor(r);
    this.buildIslets(r);

    const { tex, cells } = makeFoamTexture(level);
    this.foamMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const foam = new THREE.Mesh(new THREE.PlaneGeometry(cells, (tex.image as HTMLCanvasElement).height / 56).rotateX(-Math.PI / 2), this.foamMat);
    foam.position.set(0, WATER_Y + 0.02, 0);
    foam.renderOrder = 1;
    this.group.add(foam);
    this.disposables.push(tex, foam.geometry, this.foamMat);
  }

  cellCentre(x: number, y: number): { x: number; z: number } {
    return { x: x + this.ox, z: y + this.oz };
  }

  /** Cell under a world point on the tile plane, or null outside the grid. */
  cellAt(wx: number, wz: number): { x: number; y: number } | null {
    const x = Math.round(wx - this.ox);
    const y = Math.round(wz - this.oz);
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? { x, y } : null;
  }

  private buildTiles(r: () => number): void {
    const p = this.palette;
    const land: { x: number; y: number; slot: boolean }[] = [];
    const fixedAt = new Set(this.level.fixed.map((f) => f.y * this.w + f.x));
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.level.terrain[y][x];
        if (c !== '.') land.push({ x, y, slot: c === 'o' && !fixedAt.has(y * this.w + x) });
      }
    }
    const bodyH = Y_TOP - CAP_H - Y_BOTTOM + 0.05;
    const body = new RoundedBoxGeometry(0.985, bodyH, 0.985, 3, 0.07);
    const cap = new RoundedBoxGeometry(0.99, CAP_H + 0.02, 0.99, 3, 0.06);
    const slot = new RoundedBoxGeometry(0.8, 0.05, 0.8, 2, 0.04);
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const capMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const slotMat = new THREE.MeshLambertMaterial({ color: p.slot });
    this.disposables.push(body, cap, slot, bodyMat, capMat, slotMat);

    const bodies = new THREE.InstancedMesh(body, bodyMat, land.length);
    const caps = new THREE.InstancedMesh(cap, capMat, land.length);
    const slots = new THREE.InstancedMesh(slot, slotMat, Math.max(1, land.filter((l) => l.slot).length));
    caps.receiveShadow = true;
    slots.receiveShadow = true;
    bodies.receiveShadow = true;
    const m = new THREE.Object3D();
    let si = 0;
    land.forEach((l, i) => {
      const { x, z } = this.cellCentre(l.x, l.y);
      m.rotation.set(0, 0, 0);
      m.scale.set(1, 1, 1);
      m.position.set(x, Y_BOTTOM + bodyH / 2 - 0.02, z);
      m.updateMatrix();
      bodies.setMatrixAt(i, m.matrix);
      bodies.setColorAt(i, new THREE.Color(lerpColor(p.side, p.sideDeep, 0.15 + r() * 0.25)));
      m.position.set(x, Y_TOP - CAP_H / 2 + 0.005, z);
      m.updateMatrix();
      caps.setMatrixAt(i, m.matrix);
      const jitter = 0.96 + r() * 0.08;
      caps.setColorAt(i, new THREE.Color(lerpColor(p.top, p.topAlt, r() * 0.9)).multiplyScalar(jitter));
      if (l.slot) {
        m.position.set(x, Y_TOP + 0.005, z);
        m.updateMatrix();
        slots.setMatrixAt(si++, m.matrix);
      }
    });
    slots.count = si;
    this.group.add(bodies, caps, slots);
  }

  private buildDecor(r: () => number): void {
    const p = this.palette;
    const fixedAt = new Set(this.level.fixed.map((f) => f.y * this.w + f.x));
    const byKind = new Map<DecorKind, { x: number; y: number }[]>();
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.level.terrain[y][x] !== 'x' || fixedAt.has(y * this.w + x)) continue;
        const k = pickKind(this.level.biome, r);
        if (!byKind.has(k)) byKind.set(k, []);
        byKind.get(k)!.push({ x, y });
      }
    }
    const m = new THREE.Object3D();
    for (const [kind, cells] of byKind) {
      const geo = decorGeometry(kind, p);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.disposables.push(geo, mat);
      const mesh = new THREE.InstancedMesh(geo, mat, cells.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      cells.forEach((c, i) => {
        const { x, z } = this.cellCentre(c.x, c.y);
        const s = 0.9 + r() * 0.3;
        m.position.set(x + (r() - 0.5) * 0.14, 0, z + (r() - 0.5) * 0.14);
        m.rotation.set(0, r() * Math.PI * 2, 0);
        m.scale.set(s, s * (0.9 + r() * 0.3), s);
        m.updateMatrix();
        mesh.setMatrixAt(i, m.matrix);
        mesh.setColorAt(i, instanceTint(kind, p, r));
      });
      this.group.add(mesh);
    }
  }

  private buildIslets(r: () => number): void {
    const p = this.palette;
    const count = 7;
    const { halfW, halfD } = this.bounds;
    const thick = 0.42;
    const body = () => new RoundedBoxGeometry(0.97, thick, 0.97, 2, 0.07);
    const cap = () => new RoundedBoxGeometry(0.985, CAP_H + 0.02, 0.985, 2, 0.06);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
    this.disposables.push(mat);
    const placed: { x: number; z: number; r: number }[] = [];

    for (let n = 0, tries = 0; n < count && tries < 80; tries++) {
      const ang = r() * Math.PI * 2;
      const dist = 1.2 + r() * 3.2;
      const x = Math.cos(ang) * (halfW + dist) * 1.05;
      const z = Math.sin(ang) * (halfD + dist) * 1.05;
      if (Math.abs(x) < halfW + 1.1 && Math.abs(z) < halfD + 1.1) continue;
      if (placed.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 2.2)) continue;
      // grow a small polyomino
      const cells: [number, number][] = [[0, 0]];
      const size = 1 + Math.floor(r() * 4);
      while (cells.length < size) {
        const [cx, cz] = cells[Math.floor(r() * cells.length)];
        const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(r() * 4)];
        if (!cells.some(([a, b]) => a === cx + d[0] && b === cz + d[1])) cells.push([cx + d[0], cz + d[1]]);
      }
      const parts: THREE.BufferGeometry[] = [];
      cells.forEach(([cx, cz]) => {
        parts.push(paint(body().translate(cx, -thick / 2 + 0.02, cz), lerpColor(p.side, p.sideDeep, r() * 0.35)));
        parts.push(paint(cap().translate(cx, CAP_H / 2 - 0.0, cz), lerpColor(p.top, p.topAlt, r())));
      });
      const [tx, tz] = cells[Math.floor(r() * cells.length)];
      const kind = pickKind(this.level.biome, r);
      if (kind !== 'pillar' || r() > 0.5) {
        const dg = decorGeometry(kind, p);
        const tint = instanceTint(kind, p, r);
        const col = dg.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < col.count; i++) col.setXYZ(i, col.getX(i) * tint.r, col.getY(i) * tint.g, col.getZ(i) * tint.b);
        dg.translate(tx, -Y_TOP + CAP_H, tz);
        parts.push(dg);
      }
      const geo = merge(parts);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const baseY = Y_TOP - CAP_H - 0.12 + r() * 0.5;
      mesh.position.set(x, baseY, z);
      mesh.rotation.y = r() < 0.5 ? 0 : Math.PI / 2;
      this.group.add(mesh);
      this.islets.push({ mesh, baseY, phase: r() * 6.28, speed: 0.5 + r() * 0.5 });
      this.disposables.push(geo);
      placed.push({ x, z, r: Math.sqrt(cells.length) * 0.8 });
      n++;
    }
  }

  setIsletsVisible(on: boolean): void {
    for (const i of this.islets) i.mesh.visible = on;
  }

  update(time: number, night: number): void {
    for (const i of this.islets) i.mesh.position.y = i.baseY + Math.sin(time * i.speed + i.phase) * 0.06;
    this.foamMat.opacity = 1 - night * 0.35;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
