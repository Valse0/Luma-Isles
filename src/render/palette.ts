import type { Biome } from '../core';

export interface Palette {
  top: number;
  topAlt: number;
  side: number;
  sideDeep: number;
  /** Lighter plate that marks a buildable tile. */
  slot: number;
  /** Dark plate under cables. */
  channel: number;
  /** Sea colours: far (top of the screen) and near (bottom), by day and by night. */
  waterFar: number;
  waterNear: number;
  nightFar: number;
  nightNear: number;
  cloud: number;
  foliage: number[];
  trunk: number;
  rock: number;
  accent: number;
}

export const PALETTES: Record<Biome, Palette> = {
  tropical: {
    top: 0xf6b645,
    topAlt: 0xf0a23a,
    side: 0xdc7f2a,
    sideDeep: 0xb55a20,
    slot: 0xffcf72,
    channel: 0x2c3563,
    waterFar: 0xd6e6fa,
    waterNear: 0x93b9ec,
    nightFar: 0x34407f,
    nightNear: 0x151d4a,
    cloud: 0xffffff,
    foliage: [0xe9553a, 0xf28a3a, 0xf6c445, 0xd7432f],
    trunk: 0x8a5a3a,
    rock: 0xb9a79a,
    accent: 0xffd27a,
  },
  forest: {
    top: 0x93d36b,
    topAlt: 0x80c75c,
    side: 0x8d6b47,
    sideDeep: 0x634a31,
    slot: 0xb5e78c,
    channel: 0x24404a,
    waterFar: 0xd8f1e6,
    waterNear: 0x88cfc2,
    nightFar: 0x2d4a73,
    nightNear: 0x122a45,
    cloud: 0xffffff,
    foliage: [0x3f9d4f, 0x58b656, 0x2f8a52, 0x7ccb6c],
    trunk: 0x7b5a3a,
    rock: 0xa7ada3,
    accent: 0xf5d26a,
  },
  glacier: {
    top: 0xf1fafe,
    topAlt: 0xdff1fa,
    side: 0xa6d2e8,
    sideDeep: 0x76aacb,
    slot: 0xffffff,
    channel: 0x2b4575,
    waterFar: 0xe8f5fc,
    waterNear: 0xa0d3ee,
    nightFar: 0x2c4a85,
    nightNear: 0x132a55,
    cloud: 0xffffff,
    foliage: [0xdff3fa, 0xc3e6f3, 0xa5d6ea],
    trunk: 0x7a8fa6,
    rock: 0xbfd3e0,
    accent: 0x8fe3ff,
  },
  volcanic: {
    top: 0x76616c,
    topAlt: 0x68535f,
    side: 0x45353f,
    sideDeep: 0x2d232b,
    slot: 0x96808c,
    channel: 0x1f2340,
    waterFar: 0xf7d6c4,
    waterNear: 0xd89aa8,
    nightFar: 0x4a2f5c,
    nightNear: 0x1f1236,
    cloud: 0xfff1e8,
    foliage: [0x55424d, 0x6a4f5a],
    trunk: 0x3b2c35,
    rock: 0x5d4a55,
    accent: 0xff6a3a,
  },
  ancient: {
    top: 0xeedca8,
    topAlt: 0xe3cf95,
    side: 0xc2a76b,
    sideDeep: 0x927b49,
    slot: 0xfaefc8,
    channel: 0x28405a,
    waterFar: 0xf4ead0,
    waterNear: 0x93d2c7,
    nightFar: 0x2f4375,
    nightNear: 0x132446,
    cloud: 0xffffff,
    foliage: [0x7fba6b, 0x5ea35a, 0x93c97a],
    trunk: 0x8a6b45,
    rock: 0xd6cdb8,
    accent: 0x7fe0d0,
  },
};
