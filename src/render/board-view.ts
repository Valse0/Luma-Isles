import * as THREE from 'three';
import { batteryParams, type Board, type Dir, type NightResult, type PieceType, type PieceState } from '../core';
import type { TickFlow } from '../game/flow';
import { Y_TOP } from './const';
import type { IslandView } from './island';
import type { Palette } from './palette';
import { PieceFactory, type PieceVisual } from './pieces';
import { DIRV } from './util';

interface Entry {
  visual: PieceVisual;
  type: PieceType;
  rot: Dir;
}

const MAX_PULSES = 192;

/** Keeps the 3D pieces in step with the Board, shows the ghost preview and animates the energy flow. */
export class BoardView {
  readonly group = new THREE.Group();
  private readonly factory: PieceFactory;
  private readonly entries = new Map<number, Entry>();
  private readonly pulses: THREE.InstancedMesh;
  private readonly pulseGeo = new THREE.SphereGeometry(0.075, 10, 8);
  private readonly pulseMat = new THREE.MeshBasicMaterial({
    color: 0xd9fbff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  private flow: TickFlow | null = null;
  private ghost: { key: string; visual: PieceVisual } | null = null;
  private readonly dummy = new THREE.Object3D();

  constructor(
    private readonly island: IslandView,
    palette: Palette,
  ) {
    this.factory = new PieceFactory(palette);
    this.pulses = new THREE.InstancedMesh(this.pulseGeo, this.pulseMat, MAX_PULSES);
    this.pulses.count = 0;
    this.pulses.frustumCulled = false;
    this.pulses.renderOrder = 3;
    this.group.add(this.pulses);
  }

  private place(cell: number, w: number, v: PieceVisual): void {
    const { x, z } = this.island.cellCentre(cell % w, Math.floor(cell / w));
    v.group.position.set(x, 0, z);
  }

  /** Creates, replaces and removes piece visuals so they match the board. */
  sync(board: Board, animate = true): void {
    const seen = new Set<number>();
    board.cells.forEach((p, cell) => {
      if (!p) return;
      seen.add(cell);
      const cur = this.entries.get(cell);
      if (cur && cur.type === p.type) {
        if (cur.rot !== p.rot) {
          cur.visual.setRotation(p.rot, animate);
          cur.rot = p.rot;
        }
        return;
      }
      if (cur) this.remove(cell);
      this.add(board, cell, p, animate && !p.fixed);
    });
    for (const cell of [...this.entries.keys()]) if (!seen.has(cell)) this.remove(cell);
  }

  private add(board: Board, cell: number, p: PieceState, pop: boolean): void {
    const visual = this.factory.create(p.type, p.rot, { kind: p.kind });
    this.place(cell, board.w, visual);
    this.group.add(visual.group);
    if (pop) visual.pop();
    this.entries.set(cell, { visual, type: p.type, rot: p.rot });
  }

  private remove(cell: number): void {
    const e = this.entries.get(cell);
    if (!e) return;
    e.visual.group.removeFromParent();
    this.entries.delete(cell);
  }

  /** The preview of the piece about to be placed. Pass null to hide it. */
  showGhost(cell: { x: number; y: number } | null, type: PieceType | null, rot: Dir, valid: boolean): void {
    if (!cell || !type) {
      if (this.ghost) this.ghost.visual.group.visible = false;
      return;
    }
    const key = `${type}:${rot}`;
    if (!this.ghost || this.ghost.key !== key) {
      this.ghost?.visual.group.removeFromParent();
      const visual = this.factory.ghost(type, rot);
      this.group.add(visual.group);
      this.ghost = { key, visual };
    }
    const { x, z } = this.island.cellCentre(cell.x, cell.y);
    this.ghost.visual.group.position.set(x, 0.02, z);
    this.ghost.visual.group.visible = true;
    this.factory.ghostMat.color.set(valid ? 0x7dffb0 : 0xff6b7a);
  }

  /** Back to the building phase: nothing is energised. */
  resetPower(): void {
    this.flow = null;
    this.pulses.count = 0;
    for (const e of this.entries.values()) {
      e.visual.setPower(false);
      e.visual.setAlert(false);
      e.visual.setCharge(0);
    }
  }

  /** Shows what happens during one night tick. */
  showTick(board: Board, result: NightResult, flow: TickFlow): void {
    this.flow = flow;
    const bp = batteryParams(board.level);
    const tick = flow.tick;
    const tr = result.ticks[tick];
    for (const [cell, e] of this.entries) {
      switch (e.type) {
        case 'generator':
          e.visual.setPower(flow.activeGenerators.has(cell));
          break;
        case 'battery':
          e.visual.setPower(flow.charging.has(cell) || flow.discharging.has(cell));
          e.visual.setCharge((flow.charge.get(cell) ?? 0) / bp.capacity);
          break;
        case 'consumer': {
          const c = result.consumers.find((x) => x.cell === cell);
          const delivered = c?.delivered[tick] ?? 0;
          e.visual.setPower(delivered > 0);
          e.visual.setAlert(!!c && c.required && !c.powered[tick]);
          break;
        }
        case 'distributor': {
          const d = result.network.distributorAt.get(cell);
          e.visual.setPower(!!d && d.outs.some((o) => o.enabled && tr.busFlow[o.bus] > 0));
          break;
        }
        default:
          e.visual.setPower(flow.lit.has(cell));
      }
    }
  }

  /** Red pulse under one device (the lamp that went dark). */
  markAlert(cell: number): void {
    this.entries.get(cell)?.visual.setAlert(true);
  }

  /** After a winning night every lamp stays on. */
  celebrate(): void {
    for (const e of this.entries.values()) {
      if (e.type === 'consumer') {
        e.visual.setPower(true);
        e.visual.setAlert(false);
      }
    }
  }

  /** World position above a cell, for labels. */
  anchor(cell: number, w: number, height: number): THREE.Vector3 {
    const { x, z } = this.island.cellCentre(cell % w, Math.floor(cell / w));
    return new THREE.Vector3(x, Y_TOP + height, z);
  }

  update(dt: number, time: number): void {
    for (const e of this.entries.values()) e.visual.update(dt, time);
    this.ghost?.visual.update(dt, time);
    this.updatePulses(time);
  }

  private updatePulses(time: number): void {
    const flow = this.flow;
    if (!flow || flow.segs.length === 0) {
      this.pulses.count = 0;
      return;
    }
    const w = this.island.w;
    const n = Math.min(MAX_PULSES, flow.segs.length);
    const speed = 1.5;
    for (let i = 0; i < n; i++) {
      const s = flow.segs[i];
      const { x, z } = this.island.cellCentre(s.cell % w, Math.floor(s.cell / w));
      const u = (((time * speed - s.d) % 1) + 1) % 1;
      const ex = s.entry === null ? 0 : DIRV[s.entry][0] * 0.5;
      const ez = s.entry === null ? 0 : DIRV[s.entry][1] * 0.5;
      let px: number;
      let pz: number;
      let scale = 1;
      if (u < 0.5) {
        const k = u * 2;
        px = ex * (1 - k);
        pz = ez * (1 - k);
      } else if (s.exit === null) {
        px = 0;
        pz = 0;
        scale = Math.max(0, 1 - (u - 0.5) * 4);
      } else {
        const k = (u - 0.5) * 2;
        px = DIRV[s.exit][0] * 0.5 * k;
        pz = DIRV[s.exit][1] * 0.5 * k;
      }
      this.dummy.position.set(x + px, Y_TOP + 0.115, z + pz);
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.pulses.setMatrixAt(i, this.dummy.matrix);
    }
    this.pulses.count = n;
    this.pulses.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.factory.dispose();
    this.pulseGeo.dispose();
    this.pulseMat.dispose();
    this.pulses.dispose();
  }
}

