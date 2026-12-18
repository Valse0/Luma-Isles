import type { Board } from './board';
import { DX, DY, isCable, opposite, portsOf, type Dir } from './types';

/**
 * A bus is one connected conductor: a set of cables that touch port-to-port, plus the
 * device ports attached to it. Energy on a bus is pooled; devices with direction
 * (distributors) are what move energy from one bus to another.
 *
 * Two pieces connect only if each has a port facing the other (GDD 4.3).
 */
export interface Bus {
  id: number;
  /** Cable cells that make up this bus (row-major). */
  cables: number[];
  generators: number[];
  consumers: number[];
  batteries: number[];
  /** Distributors whose input port is on this bus. */
  distributorsIn: number[];
}

export interface DistributorOut {
  dir: Dir;
  bus: number;
  /** False when this output would close a loop; it is then ignored (and reported). */
  enabled: boolean;
}

export interface Distributor {
  cell: number;
  inBus: number;
  outs: DistributorOut[];
}

export interface Network {
  w: number;
  h: number;
  buses: Bus[];
  /** Bus id for each cable cell, or -1. */
  cableBus: Int32Array;
  /** Bus id for a device port: key = cell * 4 + dir. */
  portBus: Map<number, number>;
  distributors: Distributor[];
  /** Distributor by cell. */
  distributorAt: Map<number, Distributor>;
  /** Bus ids upstream of each bus through enabled distributor outputs. */
  upstream: number[][];
  /** Buses in processing order: every bus comes before the buses it feeds. */
  order: number[];
  /** Distributor outputs disabled because they close a loop. */
  loops: { cell: number; dir: Dir }[];
}

class UnionFind {
  private parent: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i++) this.parent[i] = i;
  }
  find(a: number): number {
    while (this.parent[a] !== a) {
      this.parent[a] = this.parent[this.parent[a]];
      a = this.parent[a];
    }
    return a;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[Math.max(ra, rb)] = Math.min(ra, rb);
  }
}

export function buildNetwork(board: Board): Network {
  const { w, h } = board;
  const n = w * h;
  // Union-find nodes: 0..n-1 = cable cells; n + cell*4 + dir = device ports.
  const uf = new UnionFind(n + n * 4);
  const nodeOf = (cell: number, dir: Dir): number => {
    const p = board.cells[cell]!;
    return isCable(p.type) ? cell : n + cell * 4 + dir;
  };

  // 1. Connect facing ports of neighbouring pieces.
  for (let cell = 0; cell < n; cell++) {
    const p = board.cells[cell];
    if (!p) continue;
    const x = cell % w;
    const y = Math.floor(cell / w);
    for (const port of portsOf(p.type, p.rot)) {
      const nx = x + DX[port.dir];
      const ny = y + DY[port.dir];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ncell = ny * w + nx;
      const q = board.cells[ncell];
      if (!q) continue;
      const back = opposite(port.dir);
      if (portsOf(q.type, q.rot).some((qp) => qp.dir === back)) {
        uf.union(nodeOf(cell, port.dir), nodeOf(ncell, back));
      }
    }
  }

  // 2. Number the buses in row-major discovery order (deterministic).
  const busOfRoot = new Map<number, number>();
  const buses: Bus[] = [];
  const busFor = (node: number): Bus => {
    const root = uf.find(node);
    let id = busOfRoot.get(root);
    if (id === undefined) {
      id = buses.length;
      busOfRoot.set(root, id);
      buses.push({ id, cables: [], generators: [], consumers: [], batteries: [], distributorsIn: [] });
    }
    return buses[id];
  };

  const cableBus = new Int32Array(n).fill(-1);
  const portBus = new Map<number, number>();
  const distributors: Distributor[] = [];
  const distributorAt = new Map<number, Distributor>();

  for (let cell = 0; cell < n; cell++) {
    const p = board.cells[cell];
    if (!p) continue;
    if (isCable(p.type)) {
      const bus = busFor(cell);
      bus.cables.push(cell);
      cableBus[cell] = bus.id;
      continue;
    }
    const ports = portsOf(p.type, p.rot);
    if (p.type === 'distributor') {
      const d: Distributor = { cell, inBus: -1, outs: [] };
      for (const port of ports) {
        const bus = busFor(n + cell * 4 + port.dir);
        portBus.set(cell * 4 + port.dir, bus.id);
        if (port.role === 'in') {
          d.inBus = bus.id;
          bus.distributorsIn.push(cell);
        } else {
          d.outs.push({ dir: port.dir, bus: bus.id, enabled: true });
        }
      }
      distributors.push(d);
      distributorAt.set(cell, d);
      continue;
    }
    const port = ports[0];
    const bus = busFor(n + cell * 4 + port.dir);
    portBus.set(cell * 4 + port.dir, bus.id);
    if (p.type === 'generator') bus.generators.push(cell);
    else if (p.type === 'consumer') bus.consumers.push(cell);
    else if (p.type === 'battery') bus.batteries.push(cell);
  }

  // 3. Order buses so a bus is processed before every bus it feeds.
  //    A distributor output that would close a loop is disabled (deterministic DFS).
  const edgesFrom: { d: Distributor; out: DistributorOut }[][] = buses.map(() => []);
  for (const d of distributors) for (const out of d.outs) edgesFrom[d.inBus].push({ d, out });

  const state = new Uint8Array(buses.length); // 0 = new, 1 = on stack, 2 = done
  const post: number[] = [];
  const loops: { cell: number; dir: Dir }[] = [];
  const visit = (b: number): void => {
    state[b] = 1;
    for (const { d, out } of edgesFrom[b]) {
      if (state[out.bus] === 1) {
        out.enabled = false;
        loops.push({ cell: d.cell, dir: out.dir });
      } else if (state[out.bus] === 0) {
        visit(out.bus);
      }
    }
    state[b] = 2;
    post.push(b);
  };
  for (const bus of buses) if (state[bus.id] === 0) visit(bus.id);
  const order = post.reverse();

  const upstream: number[][] = buses.map(() => []);
  for (const d of distributors) {
    for (const out of d.outs) if (out.enabled) upstream[out.bus].push(d.inBus);
  }

  return { w, h, buses, cableBus, portBus, distributors, distributorAt, upstream, order, loops };
}
