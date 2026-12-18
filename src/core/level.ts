import { BALANCE, type BatteryParams } from './balance';
import {
  PLACEABLE_TYPES,
  isPlaceable,
  type ConsumerKind,
  type Dir,
  type PlaceableType,
  type Profile,
} from './types';

export type Biome = 'tropical' | 'forest' | 'glacier' | 'volcanic' | 'ancient';

export interface FixedPieceDef {
  type: 'generator' | 'consumer';
  x: number;
  y: number;
  rot: Dir;
  output?: Profile;
  demand?: Profile;
  required?: boolean;
  kind?: ConsumerKind;
}

export interface PlacementDef {
  type: PlaceableType;
  x: number;
  y: number;
  rot: Dir;
}

/**
 * Terrain characters:
 *   '.' water (not buildable)
 *   'o' buildable land
 *   'x' blocked land (rock, tree, ruin; not buildable)
 */
export interface LevelData {
  id: number;
  biome: Biome;
  size: { w: number; h: number };
  terrain: string[];
  fixed: FixedPieceDef[];
  inventory: Partial<Record<PlaceableType, number>>;
  night: { ticks: number };
  battery?: Partial<BatteryParams>;
  stars: { three: number; two: number };
  /** Reference solution used by tests (and later by hints). */
  solution?: PlacementDef[];
}

const BIOMES: readonly string[] = ['tropical', 'forest', 'glacier', 'volcanic', 'ancient'];
const KINDS: readonly string[] = ['lighthouse', 'harbor_light', 'buoy'];

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

export function batteryParams(level: LevelData): BatteryParams {
  return { ...BALANCE.battery, ...(level.battery ?? {}) };
}

function checkProfile(p: unknown, where: string, fail: (m: string) => never): void {
  if (isInt(p)) {
    if (p < 0) fail(`${where}: negative value`);
    return;
  }
  if (Array.isArray(p) && p.length > 0 && p.every((v) => isInt(v) && v >= 0)) return;
  fail(`${where}: must be a non-negative integer or a non-empty array of them`);
}

/** Runtime validation of level JSON. Throws a descriptive Error on any problem. */
export function parseLevel(raw: unknown): LevelData {
  const id = isObj(raw) && isInt(raw.id) ? raw.id : -1;
  const fail = (m: string): never => {
    throw new Error(`Level ${id}: ${m}`);
  };
  if (!isObj(raw)) return fail('not an object');
  if (id < 1) fail('id must be a positive integer');
  if (typeof raw.biome !== 'string' || !BIOMES.includes(raw.biome)) fail('unknown biome');

  const size = raw.size;
  if (!isObj(size) || !isInt(size.w) || !isInt(size.h) || size.w < 1 || size.h < 1) fail('invalid size');
  const { w, h } = size as { w: number; h: number };

  const terrain = raw.terrain;
  if (!Array.isArray(terrain) || terrain.length !== h) fail('terrain must have one string per row');
  for (const row of terrain as unknown[]) {
    if (typeof row !== 'string' || row.length !== w || !/^[.ox]+$/.test(row)) {
      fail(`terrain rows must be ${w} chars of . o x`);
    }
  }
  const land = (x: number, y: number): boolean => (terrain as string[])[y][x] !== '.';

  const fixed = raw.fixed;
  if (!Array.isArray(fixed)) fail('fixed must be an array');
  const seen = new Set<string>();
  for (const f of fixed as unknown[]) {
    if (!isObj(f)) return fail('fixed entry is not an object');
    if (f.type !== 'generator' && f.type !== 'consumer') fail('fixed type must be generator or consumer');
    if (!isInt(f.x) || !isInt(f.y) || f.x < 0 || f.y < 0 || f.x >= w || f.y >= h) fail('fixed piece out of bounds');
    if (!land(f.x as number, f.y as number)) fail(`fixed piece at ${f.x},${f.y} is on water`);
    if (![0, 1, 2, 3].includes(f.rot as number)) fail('fixed rot must be 0..3');
    const key = `${f.x},${f.y}`;
    if (seen.has(key)) fail(`two fixed pieces at ${key}`);
    seen.add(key);
    if (f.type === 'generator') checkProfile(f.output, 'generator output', fail);
    if (f.type === 'consumer') {
      checkProfile(f.demand, 'consumer demand', fail);
      if (f.kind !== undefined && !KINDS.includes(f.kind as string)) fail('unknown consumer kind');
    }
  }

  const inv = raw.inventory;
  if (!isObj(inv)) return fail('inventory must be an object');
  const invKeys = Object.keys(inv);
  for (const k of invKeys) {
    if (!isPlaceable(k)) fail(`unknown inventory piece "${k}"`);
    if (!isInt(inv[k]) || (inv[k] as number) < 0) fail(`inventory count for ${k} must be a non-negative integer`);
  }
  const slots = invKeys.filter((k) => (inv[k] as number) > 0).length;
  if (slots > BALANCE.maxHotbarSlots) fail(`inventory needs ${slots} hotbar slots (max ${BALANCE.maxHotbarSlots})`);

  const night = raw.night;
  if (!isObj(night) || !isInt(night.ticks) || night.ticks < 1 || night.ticks > 64) fail('night.ticks must be 1..64');

  const stars = raw.stars;
  if (!isObj(stars) || !isInt(stars.three) || !isInt(stars.two) || stars.three > stars.two) {
    fail('stars needs integers with three <= two');
  }

  const level = raw as unknown as LevelData;

  if (raw.solution !== undefined) {
    if (!Array.isArray(raw.solution)) fail('solution must be an array');
    for (const s of raw.solution as unknown[]) {
      if (!isObj(s) || typeof s.type !== 'string' || !(PLACEABLE_TYPES as readonly string[]).includes(s.type)) {
        fail('solution has an invalid piece');
      }
    }
  }
  return level;
}
