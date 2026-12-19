import { describe, expect, it } from 'vitest';
import { Board, simulateNight, type LevelData } from '../src/core';
import { LEVELS } from '../src/data/levels';
import { computeFlow } from '../src/game/flow';
import { Progress, type KV } from '../src/game/progress';
import { Session } from '../src/game/session';
import { LANGS, detectLang, format, setLang, t, tDyn, levelName, levelHint } from '../src/i18n';
import { en } from '../src/i18n/en';
import { tr } from '../src/i18n/tr';

const level = (id: number): LevelData => LEVELS.find((l) => l.id === id)!;

class MemoryKV implements KV {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
}

describe('Session tap rules', () => {
  it('auto-selects the first piece that is available', () => {
    expect(new Session(level(1)).selected).toBe('cable_straight');
    expect(new Session(level(6)).selected).toBe('cable_straight');
  });

  it('lists hotbar slots with counts', () => {
    const s = new Session(level(6));
    expect(s.slots()).toEqual([
      { type: 'cable_straight', remaining: 2, total: 2 },
      { type: 'cable_t', remaining: 1, total: 1 },
      { type: 'battery', remaining: 1, total: 1 },
    ]);
  });

  it('places the selected piece on a free buildable tile with the pending rotation', () => {
    const s = new Session(level(1));
    s.rotatePending();
    const r = s.tapCell(1, 1);
    expect(r).toEqual({ kind: 'placed', x: 1, y: 1, type: 'cable_straight', rot: 1 });
    expect(s.board.get(1, 1)).toMatchObject({ type: 'cable_straight', rot: 1, fixed: false });
    expect(s.board.remaining.cable_straight).toBe(4);
  });

  it('rejects water, fixed pieces and occupied tiles; taps outside the grid do nothing', () => {
    const s = new Session(level(1));
    expect(s.tapCell(0, 0)).toMatchObject({ kind: 'rejected', reason: 'not_buildable' });
    expect(s.tapCell(0, 1)).toMatchObject({ kind: 'rejected', reason: 'fixed' });
    expect(s.tapCell(-1, 5)).toEqual({ kind: 'noop' });
  });

  it('tapping a piece the player built rotates it', () => {
    const s = new Session(level(1));
    s.tapCell(1, 1);
    expect(s.tapCell(1, 1)).toEqual({ kind: 'rotated', x: 1, y: 1 });
    expect(s.board.get(1, 1)!.rot).toBe(1);
    expect(s.board.remaining.cable_straight).toBe(4);
  });

  it('erase mode removes a piece and returns it to the hotbar', () => {
    const s = new Session(level(1));
    s.tapCell(1, 1);
    s.toggleErase();
    expect(s.tapCell(1, 1)).toEqual({ kind: 'removed', x: 1, y: 1, type: 'cable_straight' });
    expect(s.board.remaining.cable_straight).toBe(5);
    expect(s.tapCell(2, 1)).toEqual({ kind: 'noop' });
  });

  it('selecting a slot switches back to place mode; selecting it again rotates the pending piece', () => {
    const s = new Session(level(6));
    s.toggleErase();
    expect(s.select('battery')).toBe('selected');
    expect(s.tool).toBe('place');
    expect(s.select('battery')).toBe('rotated');
    expect(s.rot).toBe(1);
    expect(s.select('distributor')).toBe('unavailable');
  });

  it('moves the selection on when a piece type runs out, and back when one is returned', () => {
    const s = new Session(level(6));
    s.select('battery');
    expect(s.tapCell(2, 2)).toMatchObject({ kind: 'placed', type: 'battery' });
    expect(s.selected).toBe('cable_straight');
    s.select('cable_t');
    s.tapCell(2, 1);
    expect(s.selected).toBe('cable_straight');
    s.tapCell(1, 1);
    s.tapCell(3, 1);
    expect(s.selected).toBeNull();
    expect(s.tapCell(1, 0)).toMatchObject({ kind: 'rejected', reason: 'no_selection' });
    s.toggleErase();
    s.tapCell(2, 2);
    expect(s.selected).toBe('battery');
  });

  it('reset restores the level', () => {
    const s = new Session(level(1));
    s.tapCell(1, 1);
    s.rotatePending();
    s.reset();
    expect(s.board.playerPieceCount()).toBe(0);
    expect(s.rot).toBe(0);
    expect(s.board.remaining.cable_straight).toBe(5);
  });

  it('forecast sums generation and demand per night tick', () => {
    const f = new Session(level(6)).forecast();
    expect(f.generation).toEqual([3, 3, 0, 0, 0]);
    expect(f.demand).toEqual([0, 0, 2, 2, 2]);
    const f10 = new Session(level(10)).forecast();
    expect(f10.generation).toEqual([4, 4, 4, 2, 2, 2]);
    expect(f10.demand).toEqual([2, 2, 2, 4, 4, 4]);
  });

  it('every level can be won by tapping its reference solution', () => {
    for (const lv of LEVELS) {
      const s = new Session(lv);
      for (const p of lv.solution!) {
        s.select(p.type);
        s.rot = p.rot;
        const r = s.tapCell(p.x, p.y);
        expect(r.kind, `level ${lv.id} ${p.type}@${p.x},${p.y}`).toBe('placed');
      }
      const run = s.runNight();
      expect(run.result.success, `level ${lv.id}`).toBe(true);
      expect(run.stars).toBe(3);
    }
  });
});

describe('Progress', () => {
  it('unlocks levels in order and keeps the best stars', () => {
    const p = new Progress(new MemoryKV());
    expect(p.isUnlocked(1)).toBe(true);
    expect(p.isUnlocked(2)).toBe(false);
    expect(p.complete(1, 2)).toBe(true);
    expect(p.complete(1, 1)).toBe(false);
    expect(p.stars(1)).toBe(2);
    expect(p.complete(1, 3)).toBe(false);
    expect(p.stars(1)).toBe(3);
    expect(p.isUnlocked(2)).toBe(true);
    expect(p.isUnlocked(3)).toBe(false);
    expect(p.nextLevel(10)).toBe(2);
    expect(p.totalStars()).toBe(3);
  });

  it('a failed run (0 stars) does not unlock anything', () => {
    const p = new Progress(new MemoryKV());
    expect(p.complete(1, 0)).toBe(false);
    expect(p.isUnlocked(2)).toBe(false);
  });

  it('persists and restores', () => {
    const kv = new MemoryKV();
    const a = new Progress(kv);
    a.complete(1, 3);
    a.complete(2, 1);
    a.lang = 'tr';
    a.sound = false;
    const b = new Progress(kv);
    expect(b.stars(1)).toBe(3);
    expect(b.stars(2)).toBe(1);
    expect(b.lang).toBe('tr');
    expect(b.sound).toBe(false);
  });

  it('survives missing, broken or throwing storage', () => {
    expect(new Progress(null).isUnlocked(1)).toBe(true);
    const bad = new MemoryKV();
    bad.setItem('luma-isles:v1', '{nope');
    expect(new Progress(bad).stars(1)).toBe(0);
    const throwing: KV = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const p = new Progress(throwing);
    p.complete(1, 2);
    expect(p.stars(1)).toBe(2);
  });

  it('unlockAll opens every level', () => {
    expect(new Progress(null, true).isUnlocked(10)).toBe(true);
  });
});

describe('i18n', () => {
  it('every language defines exactly the same keys', () => {
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
  });

  it('placeholders match between languages', () => {
    const ph = (s: string): string[] => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const k of Object.keys(en) as (keyof typeof en)[]) expect(ph(tr[k]), k).toEqual(ph(en[k]));
  });

  it('has a name and a hint for every level', () => {
    for (const lv of LEVELS) {
      expect(en[`level.${lv.id}.name` as keyof typeof en], `en name ${lv.id}`).toBeTruthy();
      expect(en[`level.${lv.id}.hint` as keyof typeof en], `en hint ${lv.id}`).toBeTruthy();
    }
  });

  it('detects the language and formats parameters', () => {
    expect(detectLang('tr-TR')).toBe('tr');
    expect(detectLang('es-PE')).toBe('en');
    expect(format('Ada {n}', { n: 3 })).toBe('Ada 3');
    expect(LANGS).toContain('tr');
    setLang('tr');
    expect(t('level.label', { n: 2 })).toBe('Ada 2');
    expect(levelName(1)).toBe('İlk Işık');
    expect(levelHint(99)).toBe('');
    expect(tDyn('nope', 'fallback')).toBe('fallback');
    setLang('en');
    expect(t('level.label', { n: 2 })).toBe('Island 2');
  });
});

describe('computeFlow', () => {
  it('level 1: energy runs generator -> consumer along every cable, in order', () => {
    const lv = level(1);
    const b = Board.fromPlacements(lv, lv.solution!);
    const r = simulateNight(b);
    const f = computeFlow(b, r, 0);
    expect(f.activeGenerators.size).toBe(1);
    const row = (x: number): number => b.index(x, 1);
    expect([...f.lit].sort((a, c) => a - c)).toEqual([1, 2, 3, 4, 5].map(row));
    expect(f.segs.map((s) => [s.cell, s.d, s.entry, s.exit])).toEqual([
      [row(1), 0, 3, 1],
      [row(2), 1, 3, 1],
      [row(3), 2, 3, 1],
      [row(4), 3, 3, 1],
      [row(5), 4, 3, 1],
    ]);
  });

  it('level 6: while the battery is charging only the generator side lights up', () => {
    const lv = level(6);
    const b = Board.fromPlacements(lv, lv.solution!);
    const r = simulateNight(b);
    const f0 = computeFlow(b, r, 0);
    // tick 0: generator 3 -> battery charges 3; the consumer needs nothing
    expect(f0.charging.size).toBe(1);
    const lit0 = [...f0.lit].sort((a, c) => a - c);
    expect(lit0).toEqual([b.index(1, 1), b.index(2, 1)]);
  });

  it('level 6: when the battery discharges, only the T and the cable to the lamp carry energy', () => {
    const lv = level(6);
    const b = Board.fromPlacements(lv, lv.solution!);
    const r = simulateNight(b);
    const f = computeFlow(b, r, 3);
    expect(f.activeGenerators.size).toBe(0);
    expect(f.discharging.size).toBe(1);
    expect([...f.lit].sort((a, c) => a - c)).toEqual([b.index(2, 1), b.index(3, 1)]);
  });

  it('nothing is lit on an empty board', () => {
    const b = new Board(level(1));
    const r = simulateNight(b);
    for (let t = 0; t < r.ticks.length; t++) expect(computeFlow(b, r, t).segs).toEqual([]);
  });

  it('a distributor feeds both branches (level 8 solution)', () => {
    const lv = level(8);
    const b = Board.fromPlacements(lv, lv.solution!);
    const r = simulateNight(b);
    expect(r.success).toBe(true);
    const f = computeFlow(b, r, 0);
    expect(f.lit.size).toBe(lv.solution!.filter((p) => p.type.startsWith('cable_')).length);
  });
});
