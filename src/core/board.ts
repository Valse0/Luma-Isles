import type { LevelData, PlacementDef } from './level';
import {
  PLACEABLE_TYPES,
  isPlaceable,
  normDir,
  type Dir,
  type PieceState,
  type PlaceableType,
} from './types';

export type PlaceError =
  | 'out_of_bounds'
  | 'not_buildable'
  | 'occupied'
  | 'none_left'
  | 'invalid_type';

/** The island grid at a moment in time: fixed pieces from the level plus what the player placed. */
export class Board {
  readonly w: number;
  readonly h: number;
  readonly cells: (PieceState | null)[];
  /** Pieces still available in the hotbar. */
  readonly remaining: Record<PlaceableType, number>;

  constructor(readonly level: LevelData) {
    this.w = level.size.w;
    this.h = level.size.h;
    this.cells = new Array<PieceState | null>(this.w * this.h).fill(null);
    this.remaining = {} as Record<PlaceableType, number>;
    for (const t of PLACEABLE_TYPES) this.remaining[t] = level.inventory[t] ?? 0;

    for (const f of level.fixed) {
      this.cells[this.index(f.x, f.y)] = {
        type: f.type,
        rot: f.rot,
        fixed: true,
        output: f.output,
        demand: f.demand,
        required: f.type === 'consumer' ? (f.required ?? true) : undefined,
        kind: f.kind,
      };
    }
  }

  /** Builds a board and applies placements; throws if one is illegal (used by tests and hints). */
  static fromPlacements(level: LevelData, placements: readonly PlacementDef[]): Board {
    const b = new Board(level);
    for (const p of placements) {
      const err = b.place(p.type, p.x, p.y, p.rot);
      if (err) throw new Error(`Level ${level.id}: cannot place ${p.type} at ${p.x},${p.y}: ${err}`);
    }
    return b;
  }

  index(x: number, y: number): number {
    return y * this.w + x;
  }

  inBounds(x: number, y: number): boolean {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  get(x: number, y: number): PieceState | null {
    return this.inBounds(x, y) ? this.cells[this.index(x, y)] : null;
  }

  /** Land the player may build on (ignores whether the cell is currently occupied). */
  isBuildableTerrain(x: number, y: number): boolean {
    return this.inBounds(x, y) && this.level.terrain[y][x] === 'o';
  }

  canPlace(type: string, x: number, y: number): PlaceError | null {
    if (!isPlaceable(type)) return 'invalid_type';
    if (!this.inBounds(x, y)) return 'out_of_bounds';
    if (!this.isBuildableTerrain(x, y)) return 'not_buildable';
    if (this.cells[this.index(x, y)]) return 'occupied';
    if (this.remaining[type] <= 0) return 'none_left';
    return null;
  }

  /** Returns null on success, or the reason it failed. */
  place(type: string, x: number, y: number, rot: number = 0): PlaceError | null {
    const err = this.canPlace(type, x, y);
    if (err) return err;
    const t = type as PlaceableType;
    this.cells[this.index(x, y)] = { type: t, rot: normDir(rot), fixed: false };
    this.remaining[t]--;
    return null;
  }

  /** Removes a player piece and returns it to the hotbar. Fixed pieces cannot be removed. */
  remove(x: number, y: number): boolean {
    const p = this.get(x, y);
    if (!p || p.fixed) return false;
    this.cells[this.index(x, y)] = null;
    this.remaining[p.type as PlaceableType]++;
    return true;
  }

  /** Rotates a player piece 90 degrees clockwise. */
  rotate(x: number, y: number): boolean {
    const p = this.get(x, y);
    if (!p || p.fixed) return false;
    p.rot = normDir(p.rot + 1) as Dir;
    return true;
  }

  /** Number of pieces the player has placed (used for star rating). */
  playerPieceCount(): number {
    let n = 0;
    for (const c of this.cells) if (c && !c.fixed) n++;
    return n;
  }
}
