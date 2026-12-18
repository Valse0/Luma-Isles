import { describe, expect, it } from 'vitest';
import {
  Board,
  buildNetwork,
  computeStars,
  parseLevel,
  portsOf,
  simulateNight,
  waterFill,
  type LevelData,
  type PlacementDef,
} from '../src/core';
import { LEVELS } from '../src/data/levels';

const level = (id: number): LevelData => LEVELS.find((l) => l.id === id)!;
const solved = (id: number, drop: (p: PlacementDef, i: number) => boolean = () => false): Board => {
  const lv = level(id);
  return Board.fromPlacements(lv, lv.solution!.filter((p, i) => !drop(p, i)));
};
const firstReason = (id: number, drop: (p: PlacementDef, i: number) => boolean): string | undefined => {
  const r = simulateNight(solved(id, drop));
  return r.firstFailure?.reason;
};

describe('waterFill (deterministic equal split with overflow)', () => {
  it('splits equally and overflows capped draws to the rest', () => {
    expect(waterFill(3, [1, 2])).toEqual([1, 2]);
    expect(waterFill(4, [3, 0, 1])).toEqual([3, 0, 1]);
    expect(waterFill(10, [2, 2])).toEqual([2, 2]);
  });
  it('hands out leftover units in order and never exceeds caps', () => {
    expect(waterFill(1, [5, 5])).toEqual([1, 0]);
    expect(waterFill(3, [5, 5])).toEqual([2, 1]);
    expect(waterFill(7, [2, 9, 9])).toEqual([2, 3, 2]);
  });
  it('gives nothing to draws with zero cap', () => {
    expect(waterFill(5, [0, 0])).toEqual([0, 0]);
    expect(waterFill(0, [3, 3])).toEqual([0, 0]);
  });
});

describe('ports and rotation', () => {
  it('rotates ports clockwise and sorts them N,E,S,W', () => {
    expect(portsOf('cable_corner', 0).map((p) => p.dir)).toEqual([0, 1]);
    expect(portsOf('cable_corner', 1).map((p) => p.dir)).toEqual([1, 2]);
    expect(portsOf('cable_corner', 3).map((p) => p.dir)).toEqual([0, 3]);
    expect(portsOf('cable_straight', 1).map((p) => p.dir)).toEqual([0, 2]);
    expect(portsOf('generator', 1).map((p) => p.dir)).toEqual([2]);
    expect(portsOf('consumer', 1).map((p) => p.dir)).toEqual([0]);
  });
});

describe('board rules', () => {
  it('only allows placement on empty buildable land with pieces left', () => {
    const b = new Board(level(1));
    expect(b.place('cable_straight', -1, 1)).toBe('out_of_bounds');
    expect(b.place('cable_straight', 1, 0)).toBe('not_buildable'); // water
    expect(b.place('cable_straight', 0, 1)).toBe('not_buildable'); // fixed generator cell
    expect(b.place('battery', 1, 1)).toBe('none_left'); // not in inventory
    expect(b.place('generator', 1, 1)).toBe('invalid_type');
    for (let x = 1; x <= 5; x++) expect(b.place('cable_straight', x, 1)).toBeNull();
    expect(b.place('cable_straight', 1, 1)).toBe('occupied');
    expect(b.remaining.cable_straight).toBe(0);
  });
  it('remove returns the piece, rotate turns it, fixed pieces are untouchable', () => {
    const b = new Board(level(1));
    b.place('cable_straight', 1, 1, 0);
    expect(b.rotate(1, 1)).toBe(true);
    expect(b.get(1, 1)!.rot).toBe(1);
    expect(b.remove(1, 1)).toBe(true);
    expect(b.remaining.cable_straight).toBe(5);
    expect(b.remove(0, 1)).toBe(false);
    expect(b.rotate(6, 1)).toBe(false);
  });
});

describe('level data', () => {
  it('has the 10 test levels in order', () => {
    expect(LEVELS.map((l) => l.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it('rejects malformed levels with a clear message', () => {
    const base = JSON.parse(JSON.stringify(level(1)));
    expect(() => parseLevel({ ...base, terrain: ['.......'] })).toThrow(/one string per row/);
    expect(() => parseLevel({ ...base, inventory: { wire: 3 } })).toThrow(/unknown inventory piece/);
    expect(() =>
      parseLevel({ ...base, fixed: [{ type: 'generator', x: 0, y: 0, rot: 0, output: 1 }] }),
    ).toThrow(/on water/);
    expect(() => parseLevel({ ...base, stars: { three: 9, two: 5 } })).toThrow(/stars/);
    expect(() => parseLevel({ ...base, night: { ticks: 0 } })).toThrow(/night.ticks/);
  });
});

describe.each(LEVELS.map((l) => [l.id] as const))('level %i', (id) => {
  const lv = level(id);

  it('reference solution fits the inventory and wins with 3 stars', () => {
    const board = solved(id);
    const result = simulateNight(board);
    expect(result.failures.filter((f) => result.consumers.find((c) => c.cell === f.cell)!.required)).toEqual([]);
    expect(result.success).toBe(true);
    expect(board.playerPieceCount()).toBeLessThanOrEqual(lv.stars.three);
    expect(computeStars(board, result)).toBe(3);
  });

  it('does not win with an empty board', () => {
    const result = simulateNight(new Board(lv));
    expect(result.success).toBe(false);
    expect(result.firstFailure?.reason).toBe('DISCONNECTED');
  });

  it('every piece of the reference solution is needed', () => {
    for (let i = 0; i < lv.solution!.length; i++) {
      const r = simulateNight(solved(id, (_, j) => j === i));
      expect(r.success, `level ${id}: removing piece #${i} should break it`).toBe(false);
    }
  });

  it('is deterministic: 200 runs give the identical result', () => {
    const strip = (r: ReturnType<typeof simulateNight>) => JSON.stringify({ ...r, network: undefined });
    const first = strip(simulateNight(solved(id)));
    for (let i = 0; i < 200; i++) expect(strip(simulateNight(solved(id)))).toBe(first);
  });
});

describe('connection rules (GDD 4.3)', () => {
  it('a cable turned the wrong way does not conduct', () => {
    const lv = level(1);
    const placements = lv.solution!.map((p, i) => (i === 2 ? { ...p, rot: 1 as const } : p));
    const r = simulateNight(Board.fromPlacements(lv, placements));
    expect(r.success).toBe(false);
    expect(r.firstFailure?.reason).toBe('DISCONNECTED');
  });
  it('a generator facing away from the cable does not connect', () => {
    const lv = JSON.parse(JSON.stringify(level(1))) as LevelData;
    lv.fixed[0].rot = 2; // generator now outputs West, away from the line
    const r = simulateNight(Board.fromPlacements(lv, level(1).solution!));
    expect(r.success).toBe(false);
    expect(r.firstFailure?.reason).toBe('DISCONNECTED');
  });
  it('a gap in the line breaks it', () => {
    expect(firstReason(1, (_, i) => i === 2)).toBe('DISCONNECTED');
  });
});

describe('energy behaviour', () => {
  it('battery charges from surplus and discharges for demand (level 6)', () => {
    const r = simulateNight(solved(6));
    expect(r.ticks.map((t) => t.batteries[0].charge)).toEqual([3, 6, 4, 2, 0]);
    expect(r.consumers[0].delivered).toEqual([0, 0, 2, 2, 2]);
  });
  it('without storage the late demand fails: insufficient generation (level 6)', () => {
    const r = simulateNight(solved(6, (p) => p.type === 'battery'));
    expect(r.success).toBe(false);
    expect(r.firstFailure).toMatchObject({ reason: 'INSUFFICIENT_GENERATION', tick: 2, shortfall: 2 });
  });
  it('one battery is not enough in level 7: battery empty at the last tick', () => {
    const lv = level(7);
    let kept = false;
    const r = simulateNight(
      Board.fromPlacements(
        lv,
        lv.solution!.filter((p) => {
          if (p.type !== 'battery') return true;
          if (kept) return false;
          kept = true;
          return true;
        }),
      ),
    );
    expect(r.success).toBe(false);
    expect(r.firstFailure).toMatchObject({ reason: 'BATTERY_EMPTY', tick: 5 });
  });
  it('distributor splits equally and overflows (levels 8, 9, 10)', () => {
    expect(simulateNight(solved(8)).consumers.map((c) => c.delivered[0])).toEqual([1, 2]); // buoy, lighthouse (row-major)
    expect(simulateNight(solved(9)).consumers.map((c) => c.delivered[0])).toEqual([1, 3]);
    const l10 = simulateNight(solved(10));
    expect(l10.consumers.map((c) => c.delivered)).toEqual([
      [1, 1, 1, 3, 3, 3], // lighthouse
      [1, 1, 1, 1, 1, 1], // harbor light
    ]);
  });
  it('level 10 needs the battery: without it the lighthouse starves when output drops', () => {
    const r = simulateNight(solved(10, (p) => p.type === 'battery'));
    expect(r.firstFailure).toMatchObject({ reason: 'INSUFFICIENT_GENERATION', tick: 3 });
  });
  it('energy is never created: delivered + stored + wasted <= generated', () => {
    for (const lv of LEVELS) {
      const r = simulateNight(solved(lv.id));
      const generated = r.ticks.reduce((s, t) => s + t.generation, 0);
      const delivered = r.consumers.reduce((s, c) => s + c.delivered.reduce((a, b) => a + b, 0), 0);
      const wasted = r.ticks.reduce((s, t) => s + t.wasted, 0);
      const stored = (r.ticks.at(-1)?.batteries ?? []).reduce((s, b) => s + b.charge, 0);
      expect(delivered + wasted + stored, `level ${lv.id}`).toBeLessThanOrEqual(generated);
    }
  });
  it('a loop through a distributor is detected, ignored and does not hang', () => {
    const lv = parseLevel({
      id: 99,
      biome: 'tropical',
      size: { w: 4, h: 3 },
      terrain: ['oooo', 'oooo', 'oooo'],
      fixed: [],
      inventory: { cable_corner: 3, distributor: 1 },
      night: { ticks: 2 },
      stars: { three: 4, two: 4 },
    });
    const b = new Board(lv);
    expect(b.place('cable_corner', 1, 0, 1)).toBeNull();
    expect(b.place('cable_corner', 2, 0, 2)).toBeNull();
    expect(b.place('cable_corner', 1, 1, 0)).toBeNull();
    expect(b.place('distributor', 2, 1, 0)).toBeNull();
    const net = buildNetwork(b);
    expect(net.loops).toHaveLength(1);
    const r = simulateNight(b);
    expect(r.ticks).toHaveLength(2);
  });
});
