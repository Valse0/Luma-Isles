// Core types. This folder is pure TypeScript: no DOM, no Three.js.

/** Directions, clockwise: 0 = North (up), 1 = East, 2 = South, 3 = West. */
export type Dir = 0 | 1 | 2 | 3;

export const DX: readonly number[] = [0, 1, 0, -1];
export const DY: readonly number[] = [-1, 0, 1, 0];

export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;
export const normDir = (n: number): Dir => ((((n % 4) + 4) % 4) as Dir);

export type PieceType =
  | 'generator'
  | 'consumer'
  | 'battery'
  | 'distributor'
  | 'cable_straight'
  | 'cable_corner'
  | 'cable_t';

/** Pieces the player can place from the hotbar. Generators and consumers are level-fixed. */
export type PlaceableType = 'cable_straight' | 'cable_corner' | 'cable_t' | 'battery' | 'distributor';

export const PLACEABLE_TYPES: readonly PlaceableType[] = [
  'cable_straight',
  'cable_corner',
  'cable_t',
  'battery',
  'distributor',
];

export const isPlaceable = (t: string): t is PlaceableType =>
  (PLACEABLE_TYPES as readonly string[]).includes(t);

export const isCable = (t: PieceType): boolean => t.startsWith('cable_');

/**
 * out     = pushes energy into the connected bus (generator, distributor output)
 * in      = draws energy from the connected bus (consumer, distributor input)
 * bidir   = charges from surplus and discharges on deficit (battery)
 * neutral = cable port; the whole cable piece is one conductor
 */
export type PortRole = 'out' | 'in' | 'bidir' | 'neutral';

export interface Port {
  dir: Dir;
  role: PortRole;
}

// Ports at rotation 0. Rotation adds 90 degrees clockwise per step.
const BASE_PORTS: Record<PieceType, readonly Port[]> = {
  generator: [{ dir: 1, role: 'out' }],
  consumer: [{ dir: 3, role: 'in' }],
  battery: [{ dir: 3, role: 'bidir' }],
  distributor: [
    { dir: 3, role: 'in' },
    { dir: 0, role: 'out' },
    { dir: 1, role: 'out' },
    { dir: 2, role: 'out' },
  ],
  cable_straight: [
    { dir: 1, role: 'neutral' },
    { dir: 3, role: 'neutral' },
  ],
  cable_corner: [
    { dir: 0, role: 'neutral' },
    { dir: 1, role: 'neutral' },
  ],
  cable_t: [
    { dir: 1, role: 'neutral' },
    { dir: 2, role: 'neutral' },
    { dir: 3, role: 'neutral' },
  ],
};

/** Ports of a piece at a rotation, always sorted by absolute direction (N, E, S, W). */
export function portsOf(type: PieceType, rot: Dir): Port[] {
  return BASE_PORTS[type]
    .map((p) => ({ dir: normDir(p.dir + rot), role: p.role }))
    .sort((a, b) => a.dir - b.dir);
}

/** A constant value, or one value per night tick (repeats if shorter than the night). */
export type Profile = number | readonly number[];

export function profileAt(p: Profile | undefined, tick: number): number {
  if (p === undefined) return 0;
  if (typeof p === 'number') return p;
  return p.length > 0 ? p[tick % p.length] : 0;
}

export type ConsumerKind = 'lighthouse' | 'harbor_light' | 'buoy';

export interface PieceState {
  type: PieceType;
  rot: Dir;
  /** Placed by the level (cannot be moved or removed by the player). */
  fixed: boolean;
  /** generator */
  output?: Profile;
  /** consumer */
  demand?: Profile;
  required?: boolean;
  kind?: ConsumerKind;
}
