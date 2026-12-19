import {
  DX,
  DY,
  isCable,
  opposite,
  portsOf,
  profileAt,
  type Board,
  type Dir,
  type NightResult,
} from '../core';
import { batteryParams } from '../core/level';

/**
 * One piece of the energy path inside a single cable cell: energy enters through the
 * `entry` edge (towards its source), runs to the cell centre and leaves through `exit`
 * (towards a consumer or the next cable). `d` is the cell's distance from the source,
 * so pulses in neighbouring cells line up into one travelling light.
 */
export interface FlowSeg {
  cell: number;
  d: number;
  entry: Dir | null;
  exit: Dir | null;
}

export interface TickFlow {
  tick: number;
  segs: FlowSeg[];
  /** Cable cells carrying energy this tick. */
  lit: Set<number>;
  /** Generators producing this tick. */
  activeGenerators: Set<number>;
  charging: Set<number>;
  discharging: Set<number>;
  /** Battery charge at the end of this tick (cell -> units). */
  charge: Map<number, number>;
}

interface Endpoint {
  /** The cable cell touching the device. */
  cable: number;
  /** Direction from that cable towards the device. */
  toward: Dir;
}

/**
 * Where does the energy go during one tick? Purely visual: it follows the numbers that
 * simulateNight already produced and never changes them.
 *
 * For every bus that moves energy, take the cables between its sources (generators,
 * distributor outputs, discharging batteries) and its sinks (powered consumers,
 * distributors passing energy on, charging batteries). Cables that are only dead ends stay dark.
 */
export function computeFlow(board: Board, result: NightResult, tick: number): TickFlow {
  const net = result.network;
  const tr = result.ticks[tick];
  const bp = batteryParams(board.level);

  const charge = new Map<number, number>();
  const prev = new Map<number, number>();
  for (const b of tr.batteries) charge.set(b.cell, b.charge);
  for (const b of tr.batteries) {
    prev.set(b.cell, tick === 0 ? Math.min(bp.initialCharge, bp.capacity) : (result.ticks[tick - 1].batteries.find((x) => x.cell === b.cell)?.charge ?? 0));
  }

  const out: TickFlow = {
    tick,
    segs: [],
    lit: new Set(),
    activeGenerators: new Set(),
    charging: new Set(),
    discharging: new Set(),
    charge,
  };

  const cableNeighbour = (cell: number, dir: Dir): number => {
    const x = (cell % board.w) + DX[dir];
    const y = Math.floor(cell / board.w) + DY[dir];
    return board.inBounds(x, y) ? board.index(x, y) : -1;
  };

  const endpointOf = (deviceCell: number, dir: Dir, bus: number): Endpoint | null => {
    const nb = cableNeighbour(deviceCell, dir);
    if (nb >= 0 && net.cableBus[nb] === bus) return { cable: nb, toward: opposite(dir) };
    return null;
  };

  const deviceDir = (cell: number): Dir => {
    const p = board.cells[cell]!;
    return portsOf(p.type, p.rot)[0].dir;
  };

  for (const bus of net.buses) {
    if (tr.busFlow[bus.id] <= 0) continue;

    const sources: Endpoint[] = [];
    const sinks: Endpoint[] = [];

    for (const g of bus.generators) {
      if (profileAt(board.cells[g]!.output, tick) <= 0) continue;
      out.activeGenerators.add(g);
      const e = endpointOf(g, deviceDir(g), bus.id);
      if (e) sources.push(e);
    }
    for (const d of net.distributors) {
      for (const o of d.outs) {
        if (o.bus !== bus.id || !o.enabled || tr.busFlow[d.inBus] <= 0) continue;
        const e = endpointOf(d.cell, o.dir, bus.id);
        if (e) sources.push(e);
      }
    }
    for (const b of bus.batteries) {
      const now = charge.get(b) ?? 0;
      const before = prev.get(b) ?? 0;
      if (now < before) {
        out.discharging.add(b);
        const e = endpointOf(b, deviceDir(b), bus.id);
        if (e) sources.push(e);
      } else if (now > before) {
        out.charging.add(b);
        const e = endpointOf(b, deviceDir(b), bus.id);
        if (e) sinks.push(e);
      }
    }
    for (const c of result.consumers) {
      if (!bus.consumers.includes(c.cell) || (c.delivered[tick] ?? 0) <= 0) continue;
      const e = endpointOf(c.cell, deviceDir(c.cell), bus.id);
      if (e) sinks.push(e);
    }
    for (const dc of bus.distributorsIn) {
      const d = net.distributorAt.get(dc)!;
      if (!d.outs.some((o) => o.enabled && tr.busFlow[o.bus] > 0)) continue;
      const inPort = portsOf('distributor', board.cells[dc]!.rot).find((p) => p.role === 'in')!;
      const e = endpointOf(dc, inPort.dir, bus.id);
      if (e) sinks.push(e);
    }

    // Breadth-first search over the bus's cables, starting at the source cables.
    const dist = new Map<number, number>();
    const entry = new Map<number, Dir>();
    const parent = new Map<number, number>();
    const queue: number[] = [];
    for (const s of sources) {
      if (dist.has(s.cable)) continue;
      dist.set(s.cable, 0);
      entry.set(s.cable, s.toward);
      parent.set(s.cable, -1);
      queue.push(s.cable);
    }
    for (let qi = 0; qi < queue.length; qi++) {
      const c = queue[qi];
      const p = board.cells[c]!;
      for (const port of portsOf(p.type, p.rot)) {
        const nb = cableNeighbour(c, port.dir);
        if (nb < 0 || dist.has(nb) || net.cableBus[nb] !== bus.id) continue;
        const q = board.cells[nb]!;
        const back = opposite(port.dir);
        if (!isCable(q.type) || !portsOf(q.type, q.rot).some((qp) => qp.dir === back)) continue;
        dist.set(nb, dist.get(c)! + 1);
        entry.set(nb, back);
        parent.set(nb, c);
        queue.push(nb);
      }
    }
    if (dist.size === 0) continue;

    // Which cables are on a path to a sink? Without a reachable sink, light everything reached.
    const children = new Map<number, Set<Dir>>();
    const sinkExit = new Map<number, Set<Dir>>();
    const lit = new Set<number>();
    const link = (from: number, to: number): void => {
      for (const port of portsOf(board.cells[from]!.type, board.cells[from]!.rot)) {
        if (cableNeighbour(from, port.dir) === to) {
          if (!children.has(from)) children.set(from, new Set());
          children.get(from)!.add(port.dir);
        }
      }
    };
    const reachableSinks = sinks.filter((s) => dist.has(s.cable));
    if (reachableSinks.length > 0) {
      for (const s of reachableSinks) {
        if (!sinkExit.has(s.cable)) sinkExit.set(s.cable, new Set());
        sinkExit.get(s.cable)!.add(s.toward);
        for (let c = s.cable; c !== -1; c = parent.get(c)!) {
          lit.add(c);
          const pc = parent.get(c)!;
          if (pc !== -1) link(pc, c);
        }
      }
    } else {
      for (const [c, pc] of parent) {
        lit.add(c);
        if (pc !== -1) link(pc, c);
      }
    }

    for (const c of [...lit].sort((a, b) => a - b)) {
      out.lit.add(c);
      const exits = [...(children.get(c) ?? []), ...(sinkExit.get(c) ?? [])].sort((a, b) => a - b);
      const d = dist.get(c)!;
      const e = entry.get(c) ?? null;
      if (exits.length === 0) out.segs.push({ cell: c, d, entry: e, exit: null });
      for (const x of exits) out.segs.push({ cell: c, d, entry: e, exit: x });
    }
  }
  return out;
}
