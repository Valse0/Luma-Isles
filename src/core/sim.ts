import type { Board } from './board';
import { batteryParams } from './level';
import { buildNetwork, type Network } from './network';
import { portsOf, profileAt, type ConsumerKind } from './types';
import { waterFill } from './waterfill';

/**
 * Why a required device did not get enough energy (GDD section 7).
 * Cable capacity and switch failures arrive with those mechanics (levels 26+).
 */
export type FailureReason = 'DISCONNECTED' | 'INSUFFICIENT_GENERATION' | 'BATTERY_EMPTY';

export interface Failure {
  reason: FailureReason;
  cell: number;
  x: number;
  y: number;
  tick: number;
  /** Energy units missing at that tick. */
  shortfall: number;
}

export interface ConsumerResult {
  cell: number;
  x: number;
  y: number;
  kind: ConsumerKind | undefined;
  required: boolean;
  demand: number[];
  delivered: number[];
  powered: boolean[];
  /** Powered at every tick. */
  ok: boolean;
}

export interface TickResult {
  tick: number;
  /** Total generator output this tick. */
  generation: number;
  /** Energy that reached a bus but nobody could use or store. */
  wasted: number;
  /** Energy moving through each bus this tick (index = bus id). Used for flow visuals. */
  busFlow: number[];
  /** Battery charge at the end of the tick, by cell. */
  batteries: { cell: number; charge: number }[];
}

export interface NightResult {
  /** Every required consumer is powered at every tick. */
  success: boolean;
  ticks: TickResult[];
  consumers: ConsumerResult[];
  failures: Failure[];
  /** Earliest failure of a required consumer (what the result screen explains first). */
  firstFailure: Failure | null;
  network: Network;
}

interface Draw {
  kind: 'consumer' | 'distributor';
  cell: number;
  capDemand: number;
  capFull: number;
}

/**
 * Runs the night. Deterministic: same board and level data always give the same result.
 *
 * Model (per tick, whole energy units):
 *  1. Generators put their output on their bus.
 *  2. Buses are processed in an order where a bus comes before the buses it feeds.
 *     On each bus, consumers and distributor inputs are "draws". Energy is split equally
 *     between draws, capped by what each can take; overflow goes to the others.
 *  3. A distributor splits what it receives equally between its connected outputs the
 *     same way, capped by what each downstream bus can absorb.
 *  4. If draws want more than arrives, batteries on the bus discharge (up to their rate
 *     and charge) to cover consumer demand. If more arrives than draws take, the surplus
 *     charges batteries on the bus; whatever remains is wasted.
 */
export function simulateNight(board: Board): NightResult {
  const level = board.level;
  const net = buildNetwork(board);
  const bp = batteryParams(level);
  const ticks = level.night.ticks;
  const nb = net.buses.length;

  const charge = new Map<number, number>();
  for (const bus of net.buses) {
    for (const c of bus.batteries) charge.set(c, Math.min(bp.initialCharge, bp.capacity));
  }
  const room = (c: number): number => Math.min(bp.rate, bp.capacity - (charge.get(c) ?? 0));

  const demandAt = (cell: number, t: number): number => profileAt(board.cells[cell]!.demand, t);
  const outputAt = (cell: number, t: number): number => profileAt(board.cells[cell]!.output, t);

  const consumerCells: number[] = [];
  board.cells.forEach((p, i) => {
    if (p?.type === 'consumer') consumerCells.push(i);
  });
  const consumers: ConsumerResult[] = consumerCells.map((cell) => {
    const p = board.cells[cell]!;
    return {
      cell,
      x: cell % board.w,
      y: Math.floor(cell / board.w),
      kind: p.kind,
      required: p.required ?? true,
      demand: [],
      delivered: [],
      powered: [],
      ok: true,
    };
  });
  const consumerIndex = new Map<number, number>(consumerCells.map((c, i) => [c, i]));

  const tickResults: TickResult[] = [];
  const failures: Failure[] = [];

  for (let t = 0; t < ticks; t++) {
    const startCharge = new Map(charge);

    // Bottom-up: how much can each bus absorb? absD = consumer demand only (what a
    // battery may discharge for); absF = demand + battery charging room.
    const absD = new Array<number>(nb).fill(0);
    const absF = new Array<number>(nb).fill(0);
    for (let i = net.order.length - 1; i >= 0; i--) {
      const bus = net.buses[net.order[i]];
      let d = 0;
      for (const c of bus.consumers) d += demandAt(c, t);
      let f = d;
      for (const b of bus.batteries) f += room(b);
      for (const dc of bus.distributorsIn) {
        for (const out of net.distributorAt.get(dc)!.outs) {
          if (!out.enabled) continue;
          d += absD[out.bus];
          f += absF[out.bus];
        }
      }
      absD[bus.id] = d;
      absF[bus.id] = f;
    }

    // Top-down: push energy through the buses.
    const inflow = new Array<number>(nb).fill(0);
    let generation = 0;
    for (const bus of net.buses) {
      for (const g of bus.generators) {
        const out = outputAt(g, t);
        inflow[bus.id] += out;
        generation += out;
      }
    }
    const delivered = new Map<number, number>();
    const busFlow = new Array<number>(nb).fill(0);
    let wasted = 0;

    for (const busId of net.order) {
      const bus = net.buses[busId];
      const draws: Draw[] = [];
      for (const c of bus.consumers) {
        const d = demandAt(c, t);
        draws.push({ kind: 'consumer', cell: c, capDemand: d, capFull: d });
      }
      for (const dc of bus.distributorsIn) {
        let capD = 0;
        let capF = 0;
        for (const out of net.distributorAt.get(dc)!.outs) {
          if (!out.enabled) continue;
          capD += absD[out.bus];
          capF += absF[out.bus];
        }
        draws.push({ kind: 'distributor', cell: dc, capDemand: capD, capFull: capF });
      }
      draws.sort((a, b) => a.cell - b.cell);

      const incoming = inflow[busId];
      let sumD = 0;
      let sumF = 0;
      for (const d of draws) {
        sumD += d.capDemand;
        sumF += d.capFull;
      }

      // Batteries cover missing consumer demand, never more.
      let available = 0;
      for (const b of bus.batteries) available += Math.min(startCharge.get(b)!, bp.rate);
      const discharge = Math.min(available, Math.max(0, sumD - incoming));
      const allocTotal = Math.min(sumF, incoming + discharge);
      const alloc = waterFill(allocTotal, draws.map((d) => d.capFull));

      let toDischarge = discharge;
      for (const b of bus.batteries) {
        if (toDischarge === 0) break;
        const take = Math.min(startCharge.get(b)!, bp.rate, toDischarge);
        charge.set(b, charge.get(b)! - take);
        toDischarge -= take;
      }

      let leftover = Math.max(0, incoming - allocTotal);
      for (const b of bus.batteries) {
        if (leftover === 0) break;
        const take = Math.min(leftover, room(b));
        if (take > 0) {
          charge.set(b, charge.get(b)! + take);
          leftover -= take;
        }
      }
      wasted += leftover;
      busFlow[busId] = incoming + discharge;

      draws.forEach((d, i) => {
        const amount = alloc[i];
        if (d.kind === 'consumer') {
          delivered.set(d.cell, (delivered.get(d.cell) ?? 0) + amount);
          return;
        }
        const dist = net.distributorAt.get(d.cell)!;
        const outs = dist.outs.filter((o) => o.enabled);
        const parts = waterFill(amount, outs.map((o) => absF[o.bus]));
        outs.forEach((o, k) => {
          inflow[o.bus] += parts[k];
        });
      });
    }

    // Record the tick and diagnose consumers that did not get enough.
    for (const cell of consumerCells) {
      const cr = consumers[consumerIndex.get(cell)!];
      const demand = demandAt(cell, t);
      const got = delivered.get(cell) ?? 0;
      const powered = got >= demand;
      cr.demand.push(demand);
      cr.delivered.push(got);
      cr.powered.push(powered);
      if (!powered) {
        cr.ok = false;
        failures.push({
          reason: diagnose(board, net, cell, t, startCharge, outputAt),
          cell,
          x: cr.x,
          y: cr.y,
          tick: t,
          shortfall: demand - got,
        });
      }
    }

    tickResults.push({
      tick: t,
      generation,
      wasted,
      busFlow,
      batteries: [...charge.entries()].sort((a, b) => a[0] - b[0]).map(([cell, c]) => ({ cell, charge: c })),
    });
  }

  const requiredFailures = failures.filter((f) => consumers[consumerIndex.get(f.cell)!].required);
  return {
    success: requiredFailures.length === 0,
    ticks: tickResults,
    consumers,
    failures,
    firstFailure: requiredFailures[0] ?? null,
    network: net,
  };
}

/** Finds the main reason a consumer is short, by looking upstream of its bus. */
function diagnose(
  board: Board,
  net: Network,
  cell: number,
  t: number,
  startCharge: Map<number, number>,
  outputAt: (cell: number, t: number) => number,
): FailureReason {
  const piece = board.cells[cell]!;
  const start = net.portBus.get(cell * 4 + portsOf(piece.type, piece.rot)[0].dir);
  if (start === undefined) return 'DISCONNECTED';

  const seen = new Set<number>();
  const stack = [start];
  const generators: number[] = [];
  const batteries: number[] = [];
  while (stack.length) {
    const b = stack.pop()!;
    if (seen.has(b)) continue;
    seen.add(b);
    generators.push(...net.buses[b].generators);
    batteries.push(...net.buses[b].batteries);
    stack.push(...net.upstream[b]);
  }
  if (generators.length === 0 && batteries.length === 0) return 'DISCONNECTED';

  const generation = generators.reduce((s, g) => s + outputAt(g, t), 0);
  const demand = profileAt(board.cells[cell]!.demand, t);
  const allEmpty = batteries.length > 0 && batteries.every((b) => (startCharge.get(b) ?? 0) === 0);
  if (allEmpty && generation < demand) return 'BATTERY_EMPTY';
  return 'INSUFFICIENT_GENERATION';
}
