import {
  Board,
  PLACEABLE_TYPES,
  computeStars,
  normDir,
  profileAt,
  simulateNight,
  type Dir,
  type LevelData,
  type NightResult,
  type PlaceError,
  type PlaceableType,
} from '../core';

export type Tool = 'place' | 'erase';

export type Rejection = PlaceError | 'no_selection' | 'fixed';

export type TapOutcome =
  | { kind: 'placed'; x: number; y: number; type: PlaceableType; rot: Dir }
  | { kind: 'rotated'; x: number; y: number }
  | { kind: 'removed'; x: number; y: number; type: PlaceableType }
  | { kind: 'rejected'; x: number; y: number; reason: Rejection }
  | { kind: 'noop' };

export interface Slot {
  type: PlaceableType;
  remaining: number;
  total: number;
}

export interface NightRun {
  result: NightResult;
  stars: 0 | 1 | 2 | 3;
  pieces: number;
}

/**
 * The player's side of one level: what is selected, what has been built, and the night run.
 * No DOM and no rendering, so every tap rule is unit-testable.
 *
 * Tap rules:
 *  - free buildable tile + a selected piece  -> place it (using the pending rotation)
 *  - a piece the player built                -> rotate it (or remove it in erase mode)
 *  - fixed pieces and water                  -> nothing
 *  - tapping the already selected slot       -> rotates the pending piece
 */
export class Session {
  board!: Board;
  selected: PlaceableType | null = null;
  /** Rotation used for the next piece placed (and shown by the ghost). */
  rot: Dir = 0;
  tool: Tool = 'place';

  constructor(readonly level: LevelData) {
    this.reset();
  }

  reset(): void {
    this.board = new Board(this.level);
    this.rot = 0;
    this.tool = 'place';
    this.selected = this.firstAvailable();
  }

  private firstAvailable(): PlaceableType | null {
    return PLACEABLE_TYPES.find((t) => this.board.remaining[t] > 0) ?? null;
  }

  /** Hotbar contents: every piece type the level provides, in a fixed order. */
  slots(): Slot[] {
    return PLACEABLE_TYPES.filter((t) => (this.level.inventory[t] ?? 0) > 0).map((type) => ({
      type,
      remaining: this.board.remaining[type],
      total: this.level.inventory[type] ?? 0,
    }));
  }

  /** Picks a hotbar slot. Picking the selected one again rotates the pending piece. */
  select(type: PlaceableType): 'selected' | 'rotated' | 'unavailable' {
    if ((this.level.inventory[type] ?? 0) <= 0) return 'unavailable';
    this.tool = 'place';
    if (this.selected === type) {
      this.rotatePending();
      return 'rotated';
    }
    this.selected = type;
    return 'selected';
  }

  rotatePending(): void {
    this.rot = normDir(this.rot + 1);
  }

  setTool(tool: Tool): void {
    this.tool = tool;
  }

  toggleErase(): void {
    this.tool = this.tool === 'erase' ? 'place' : 'erase';
  }

  tapCell(x: number, y: number): TapOutcome {
    if (!this.board.inBounds(x, y)) return { kind: 'noop' };
    const piece = this.board.get(x, y);

    if (piece) {
      if (piece.fixed) return { kind: 'rejected', x, y, reason: 'fixed' };
      if (this.tool === 'erase') {
        const type = piece.type as PlaceableType;
        this.board.remove(x, y);
        if (!this.selected) this.selected = type;
        return { kind: 'removed', x, y, type };
      }
      this.board.rotate(x, y);
      return { kind: 'rotated', x, y };
    }

    if (this.tool === 'erase') return { kind: 'noop' };
    if (!this.selected) return { kind: 'rejected', x, y, reason: 'no_selection' };

    const type = this.selected;
    const rot = this.rot;
    const err = this.board.place(type, x, y, rot);
    if (err) return { kind: 'rejected', x, y, reason: err };
    if (this.board.remaining[type] <= 0) this.selected = this.firstAvailable();
    return { kind: 'placed', x, y, type, rot };
  }

  /** Per-tick total generation and total demand of the level's fixed devices. */
  forecast(): { generation: number[]; demand: number[] } {
    const n = this.level.night.ticks;
    const generation: number[] = [];
    const demand: number[] = [];
    for (let t = 0; t < n; t++) {
      let g = 0;
      let d = 0;
      for (const f of this.level.fixed) {
        if (f.type === 'generator') g += profileAt(f.output, t);
        else d += profileAt(f.demand, t);
      }
      generation.push(g);
      demand.push(d);
    }
    return { generation, demand };
  }

  /** Runs the night for the current board. Does not change the board. */
  runNight(): NightRun {
    const result = simulateNight(this.board);
    return { result, stars: computeStars(this.board, result), pieces: this.board.playerPieceCount() };
  }
}
