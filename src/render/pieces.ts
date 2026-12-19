import * as THREE from 'three';
import { portsOf, type ConsumerKind, type Dir, type PieceType } from '../core';
import { Y_TOP } from './const';
import type { Palette } from './palette';
import { boxG, coneG, cylG, DIRV, easeOutBack, merge, paint, sphG } from './util';

export interface PieceOptions {
  kind?: ConsumerKind;
}

/** What the board view needs from every piece on the island. */
export interface PieceVisual {
  readonly group: THREE.Group;
  readonly type: PieceType;
  /** Cable carrying energy, turbine producing, lamp powered. */
  setPower(on: boolean): void;
  /** Battery charge as 0..1. */
  setCharge(frac: number): void;
  /** Red pulse under a device that did not get what it needed. */
  setAlert(on: boolean): void;
  setRotation(rot: Dir, animate: boolean): void;
  /** Play the little "built it" bounce. */
  pop(): void;
  update(dt: number, time: number): void;
}

const LINE_ON = 0x6af2ff;
const LINE_OFF = 0x7fa6c4;
const CREAM = 0xf6f0e4;
const CORAL = 0xf0664f;
const TEAL = 0x2fa6a8;
const NAVY = 0x353a63;

/** Shared geometries and materials for one level's pieces. */
export class PieceFactory {
  private readonly geos = new Map<string, THREE.BufferGeometry>();
  readonly mat: Record<string, THREE.Material>;
  private readonly lamp: { on: THREE.MeshBasicMaterial; off: THREE.MeshLambertMaterial };
  readonly ghostMat = new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.55, depthWrite: false });

  constructor(readonly palette: Palette) {
    const lit = (c: number): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: c });
    this.lamp = {
      on: new THREE.MeshBasicMaterial({ color: 0xfff0a0, toneMapped: false }),
      off: new THREE.MeshLambertMaterial({ color: 0xd8dee9 }),
    };
    this.mat = {
      vertex: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      blade: new THREE.MeshLambertMaterial({ color: CORAL, emissive: 0x8a3a2c }),
      smooth: new THREE.MeshLambertMaterial({ vertexColors: true }),
      plate: lit(palette.channel),
      rim: lit(0xfff3d6),
      lineOn: new THREE.MeshBasicMaterial({ color: LINE_ON, toneMapped: false }),
      lineOff: new THREE.MeshBasicMaterial({ color: LINE_OFF }),
      inOn: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
      inOff: new THREE.MeshBasicMaterial({ color: 0xa9b6d0 }),
      glow: new THREE.MeshBasicMaterial({
        color: 0x4fe6ff,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      beam: new THREE.MeshBasicMaterial({
        color: 0xffffff,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      halo: new THREE.MeshBasicMaterial({
        color: 0xffe58a,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      glass: new THREE.MeshLambertMaterial({ color: 0xe6fbf4, transparent: true, opacity: 0.38, depthWrite: false }),
      fill: new THREE.MeshBasicMaterial({ color: 0x86f5a6, toneMapped: false }),
      alert: new THREE.MeshBasicMaterial({
        color: 0xff4d5e,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    };
  }

  private geo(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geos.get(key);
    if (!g) {
      g = build();
      this.geos.set(key, g);
    }
    return g;
  }

  /** Cable arms from the cell centre to the edge in each direction (rotation 0 layout). */
  private arms(dirs: number[], width: number, y: number, h: number): THREE.BufferGeometry {
    return this.geo(`arms:${dirs.join('')}:${width}:${y}:${h}`, () => {
      const parts: THREE.BufferGeometry[] = [boxG(width, h, width, 0, y, 0, 0xffffff)];
      for (const d of dirs) {
        const [dx, dz] = DIRV[d];
        const len = 0.5;
        parts.push(boxG(dx ? len : width, h, dz ? len : width, (dx * len) / 2, y, (dz * len) / 2, 0xffffff));
      }
      return merge(parts);
    });
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material, cast = false): THREE.Mesh {
    const me = new THREE.Mesh(g, m);
    me.castShadow = cast;
    return me;
  }

  create(type: PieceType, rot: Dir, opts: PieceOptions = {}): PieceVisual {
    switch (type) {
      case 'cable_straight':
      case 'cable_corner':
      case 'cable_t':
        return this.cable(type, rot);
      case 'generator':
        return this.generator(rot);
      case 'consumer':
        return this.consumer(rot, opts.kind ?? 'lighthouse');
      case 'battery':
        return this.battery(rot);
      case 'distributor':
        return this.distributor(rot);
    }
  }

  /** A translucent copy for the placement preview. */
  ghost(type: PieceType, rot: Dir): PieceVisual {
    const v = this.create(type, rot, {});
    v.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.material = this.ghostMat;
        m.castShadow = false;
        m.receiveShadow = false;
      }
    });
    v.setRotation(rot, false);
    return v;
  }

  // ---- shared behaviour -------------------------------------------------------------------

  private base(type: PieceType, rot: Dir): {
    group: THREE.Group;
    rotGroup: THREE.Group;
    bodyGroup: THREE.Group;
    state: { angle: number; target: number; pop: number; alert: THREE.Mesh | null };
    common: Pick<PieceVisual, 'group' | 'type' | 'setRotation' | 'pop' | 'setAlert'>;
  } {
    const group = new THREE.Group();
    const rotGroup = new THREE.Group();
    const bodyGroup = new THREE.Group();
    group.add(rotGroup, bodyGroup);
    const angleOf = (r: Dir): number => -r * (Math.PI / 2);
    const state = { angle: angleOf(rot), target: angleOf(rot), pop: 1, alert: null as THREE.Mesh | null };
    rotGroup.rotation.y = state.angle;
    const common = {
      group,
      type,
      setRotation: (r: Dir, animate: boolean): void => {
        const t = angleOf(r);
        // pick the equivalent target closest to the current angle (always turn clockwise by 90)
        let tt = t;
        while (tt > state.angle + 0.01) tt -= Math.PI * 2;
        while (tt < state.angle - Math.PI * 2 + 0.01) tt += Math.PI * 2;
        state.target = tt;
        if (!animate) {
          state.angle = tt;
          rotGroup.rotation.y = tt;
        }
      },
      pop: (): void => {
        state.pop = 0;
      },
      setAlert: (on: boolean): void => {
        if (on && !state.alert) {
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.46, 32).rotateX(-Math.PI / 2), this.mat.alert);
          ring.position.y = Y_TOP + 0.06;
          group.add(ring);
          state.alert = ring;
        }
        if (state.alert) state.alert.visible = on;
      },
    };
    return { group, rotGroup, bodyGroup, state, common };
  }

  private stepBase(
    state: { angle: number; target: number; pop: number; alert: THREE.Mesh | null },
    rotGroup: THREE.Group,
    group: THREE.Group,
    dt: number,
    time: number,
  ): void {
    if (state.angle !== state.target) {
      const d = state.target - state.angle;
      const step = Math.min(Math.abs(d), dt * 14);
      state.angle += Math.sign(d) * step;
      if (Math.abs(state.target - state.angle) < 0.002) state.angle = state.target;
      rotGroup.rotation.y = state.angle;
    }
    if (state.pop < 1) {
      state.pop = Math.min(1, state.pop + dt / 0.28);
      const s = 0.25 + 0.75 * easeOutBack(state.pop);
      group.scale.setScalar(s);
    } else if (group.scale.x !== 1) group.scale.setScalar(1);
    if (state.alert?.visible) {
      const k = 1 + Math.sin(time * 8) * 0.12;
      state.alert.scale.set(k, 1, k);
    }
  }

  // ---- pieces -----------------------------------------------------------------------------

  private cable(type: PieceType, rot: Dir): PieceVisual {
    const { group, rotGroup, state, common } = this.base(type, rot);
    const dirs = portsOf(type, 0).map((p) => p.dir);
    // A channel carved into the tile: cream rim, dark bed, thin line on top (glows when it carries energy).
    const rim = this.mesh(this.arms(dirs, 0.44, Y_TOP + 0.03, 0.02), this.mat.rim);
    const plate = this.mesh(this.arms(dirs, 0.34, Y_TOP + 0.045, 0.045), this.mat.plate);
    plate.receiveShadow = true;
    const line = this.mesh(this.arms(dirs, 0.12, Y_TOP + 0.075, 0.035), this.mat.lineOff);
    const glow = this.mesh(this.arms(dirs, 0.3, Y_TOP + 0.07, 0.01), this.mat.glow);
    glow.visible = false;
    rotGroup.add(rim, plate, line, glow);
    return {
      ...common,
      setPower: (on) => {
        line.material = on ? this.mat.lineOn : this.mat.lineOff;
        glow.visible = on;
      },
      setCharge: () => {},
      update: (dt, time) => this.stepBase(state, rotGroup, group, dt, time),
    };
  }

  private stub(dirs: number[], inDir?: number): { meshes: THREE.Mesh[]; set(on: boolean): void } {
    const outs = dirs.filter((d) => d !== inDir);
    const out = this.mesh(this.arms(outs, 0.12, Y_TOP + 0.075, 0.035), this.mat.lineOff);
    const meshes = [out];
    let inn: THREE.Mesh | null = null;
    if (inDir !== undefined) {
      inn = this.mesh(this.arms([inDir], 0.12, Y_TOP + 0.075, 0.035), this.mat.inOff);
      meshes.push(inn);
    }
    return {
      meshes,
      set: (on) => {
        out.material = on ? this.mat.lineOn : this.mat.lineOff;
        if (inn) inn.material = on ? this.mat.inOn : this.mat.inOff;
      },
    };
  }

  private generator(rot: Dir): PieceVisual {
    const { group, rotGroup, bodyGroup, state, common } = this.base('generator', rot);
    const stub = this.stub(portsOf('generator', 0).map((p) => p.dir));
    rotGroup.add(...stub.meshes);

    const towerGeo = this.geo('gen:tower', () =>
      merge([
        cylG(0.29, 0.32, 0.1, 0, Y_TOP + 0.05, 0, 0xe6dccb, 20),
        cylG(0.075, 0.125, 0.82, 0, Y_TOP + 0.5, 0, CREAM, 14),
        cylG(0.088, 0.098, 0.1, 0, Y_TOP + 0.36, 0, CORAL, 14),
        boxG(0.15, 0.15, 0.24, 0, Y_TOP + 0.93, 0.04, CREAM),
        sphG(0.07, 0, Y_TOP + 0.93, -0.08, CREAM, 1),
      ]),
    );
    const tower = this.mesh(towerGeo, this.mat.smooth, true);
    const rotor = new THREE.Group();
    rotor.position.set(0, Y_TOP + 0.93, 0.19);
    const bladeGeo = this.geo('gen:blades', () =>
      merge([0, 1, 2].map((i) => paint(new THREE.BoxGeometry(0.095, 0.5, 0.022).translate(0, 0.28, 0).rotateZ((i * Math.PI * 2) / 3), 0xffffff)).concat([sphG(0.06, 0, 0, 0.01, CREAM, 1)])),
    );
    const blades = this.mesh(bladeGeo, this.mat.blade, true);
    rotor.add(blades);
    const face = new THREE.Group();
    face.rotation.y = Math.PI / 4; // the rotor faces the camera, whatever the port direction
    face.add(tower, rotor);
    bodyGroup.add(face);

    let active = false;
    let spin = Math.random() * 6;
    return {
      ...common,
      setPower: (on) => {
        active = on;
        stub.set(on);
      },
      setCharge: () => {},
      update: (dt, time) => {
        this.stepBase(state, rotGroup, group, dt, time);
        spin += dt * (active ? 4.2 : 0.7);
        rotor.rotation.z = -spin;
      },
    };
  }

  private consumer(rot: Dir, kind: ConsumerKind): PieceVisual {
    const { group, rotGroup, bodyGroup, state, common } = this.base('consumer', rot);
    const stub = this.stub(portsOf('consumer', 0).map((p) => p.dir), 3);
    rotGroup.add(...stub.meshes);

    let lampY: number;
    let towerGeo: THREE.BufferGeometry;
    let lampGeo: THREE.BufferGeometry;
    if (kind === 'lighthouse') {
      lampY = Y_TOP + 0.83;
      towerGeo = this.geo('con:lighthouse', () =>
        merge([
          cylG(0.31, 0.34, 0.1, 0, Y_TOP + 0.05, 0, 0xe6dccb, 20),
          cylG(0.2, 0.25, 0.22, 0, Y_TOP + 0.21, 0, CREAM, 16),
          cylG(0.175, 0.2, 0.22, 0, Y_TOP + 0.43, 0, TEAL, 16),
          cylG(0.15, 0.175, 0.2, 0, Y_TOP + 0.64, 0, CREAM, 16),
          cylG(0.21, 0.19, 0.05, 0, Y_TOP + 0.75, 0, NAVY, 16),
          coneG(0.17, 0.17, 0, Y_TOP + 1.0, 0, CORAL, 14),
          sphG(0.03, 0, Y_TOP + 1.11, 0, 0xffffff, 1),
        ]),
      );
      lampGeo = this.geo('con:lamp', () => new THREE.CylinderGeometry(0.1, 0.1, 0.14, 14).translate(0, lampY - 0.0, 0));
    } else if (kind === 'harbor_light') {
      lampY = Y_TOP + 0.74;
      towerGeo = this.geo('con:harbor', () =>
        merge([
          cylG(0.2, 0.24, 0.1, 0, Y_TOP + 0.05, 0, 0xe6dccb, 16),
          cylG(0.045, 0.06, 0.6, 0, Y_TOP + 0.4, 0, CREAM, 10),
          boxG(0.26, 0.05, 0.26, 0, Y_TOP + 0.64, 0, TEAL),
          coneG(0.2, 0.14, 0, Y_TOP + 0.91, 0, CORAL, 4),
        ]),
      );
      lampGeo = this.geo('con:harborlamp', () => new THREE.BoxGeometry(0.17, 0.17, 0.17).translate(0, lampY, 0));
    } else {
      lampY = Y_TOP + 0.58;
      towerGeo = this.geo('con:buoy', () =>
        merge([
          cylG(0.2, 0.24, 0.1, 0, Y_TOP + 0.05, 0, 0xe6dccb, 16),
          cylG(0.2, 0.17, 0.2, 0, Y_TOP + 0.2, 0, CORAL, 16),
          cylG(0.17, 0.14, 0.18, 0, Y_TOP + 0.39, 0, CREAM, 16),
          cylG(0.045, 0.045, 0.1, 0, Y_TOP + 0.53, 0, NAVY, 10),
        ]),
      );
      lampGeo = this.geo('con:buoylamp', () => new THREE.SphereGeometry(0.11, 14, 10).translate(0, lampY + 0.04, 0));
    }
    const tower = this.mesh(towerGeo, this.mat.smooth, true);
    const lamp = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(lampGeo, this.lamp.off);
    const halo = new THREE.Mesh(this.geo('con:halo', () => new THREE.SphereGeometry(0.34, 16, 12)), this.mat.halo);
    halo.position.y = lampY;
    halo.visible = false;
    const beams = new THREE.Group();
    beams.position.y = lampY;
    const beamGeo = this.geo('con:beam', () => {
      const g = new THREE.ConeGeometry(0.24, 1.7, 14, 1, true).rotateZ(-Math.PI / 2).translate(0.85, 0, 0);
      const pos = g.getAttribute('position');
      const col = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) {
        const k = Math.max(0, 1 - pos.getX(i) / 1.7); // bright at the lamp, fading outwards
        const a = 0.42 * Math.pow(k, 1.4);
        col.set([1, 0.93, 0.62, a], i * 4);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      return g;
    });
    const b1 = new THREE.Mesh(beamGeo, this.mat.beam);
    const b2 = new THREE.Mesh(beamGeo, this.mat.beam);
    b2.rotation.y = Math.PI;
    beams.add(b1, b2);
    beams.visible = false;
    bodyGroup.add(tower, lamp, halo, beams);

    let powered = false;
    return {
      ...common,
      setPower: (on) => {
        powered = on;
        lamp.material = on ? this.lamp.on : this.lamp.off;
        halo.visible = on;
        beams.visible = on && kind === 'lighthouse';
        stub.set(on);
      },
      setCharge: () => {},
      update: (dt, time) => {
        this.stepBase(state, rotGroup, group, dt, time);
        if (powered) {
          beams.rotation.y += dt * 1.7;
          halo.scale.setScalar(1 + Math.sin(time * 3) * 0.06);
        }
      },
    };
  }

  private battery(rot: Dir): PieceVisual {
    const { group, rotGroup, state, common } = this.base('battery', rot);
    const stub = this.stub(portsOf('battery', 0).map((p) => p.dir));
    const body = this.mesh(
      this.geo('bat:body', () =>
        merge([
          cylG(0.31, 0.31, 0.07, 0, Y_TOP + 0.035, 0, NAVY, 20),
          cylG(0.22, 0.25, 0.07, 0, Y_TOP + 0.575, 0, NAVY, 20),
          cylG(0.07, 0.07, 0.08, 0, Y_TOP + 0.65, 0, 0xffd166, 12),
        ]),
      ),
      this.mat.smooth,
      true,
    );
    const shell = this.mesh(this.geo('bat:shell', () => new THREE.CylinderGeometry(0.265, 0.265, 0.46, 20).translate(0, Y_TOP + 0.3, 0)), this.mat.glass);
    shell.renderOrder = 2;
    const fillGeo = this.geo('bat:fill', () => new THREE.CylinderGeometry(0.2, 0.2, 0.4, 16).translate(0, 0.2, 0));
    const fill = new THREE.Mesh(fillGeo, this.mat.fill);
    fill.position.y = Y_TOP + 0.08;
    fill.visible = false;
    rotGroup.add(body, shell, fill, ...stub.meshes);

    let frac = 0;
    let shown = 0;
    return {
      ...common,
      setPower: (on) => stub.set(on),
      setCharge: (f) => {
        frac = Math.max(0, Math.min(1, f));
      },
      update: (dt, time) => {
        this.stepBase(state, rotGroup, group, dt, time);
        shown += (frac - shown) * Math.min(1, dt * 6);
        fill.visible = shown > 0.02;
        fill.scale.y = Math.max(0.001, shown);
      },
    };
  }

  private distributor(rot: Dir): PieceVisual {
    const { group, rotGroup, state, common } = this.base('distributor', rot);
    const ports = portsOf('distributor', 0);
    const inDir = ports.find((p) => p.role === 'in')!.dir;
    const dirs = ports.map((p) => p.dir);
    const stub = this.stub(dirs, inDir);
    const arrow = (d: number, inward: boolean, color: number): THREE.BufferGeometry => {
      const [dx, dz] = DIRV[d];
      const g = new THREE.ConeGeometry(0.065, 0.15, 3).rotateZ(-Math.PI / 2); // tip towards +x
      g.rotateY(Math.atan2(-dz * (inward ? -1 : 1), dx * (inward ? -1 : 1)));
      g.translate(dx * 0.19, Y_TOP + 0.235, dz * 0.19);
      return paint(g, color);
    };
    const hub = this.mesh(
      this.geo('dist:hub', () =>
        merge([
          cylG(0.31, 0.33, 0.2, 0, Y_TOP + 0.1, 0, 0x9d7fe0, 6),
          cylG(0.23, 0.23, 0.05, 0, Y_TOP + 0.22, 0, 0xcdbcf6, 6),
          sphG(0.075, 0, Y_TOP + 0.27, 0, 0xffffff, 1),
          ...dirs.map((d) => arrow(d, d === inDir, d === inDir ? 0xffffff : 0x6af2ff)),
        ]),
      ),
      this.mat.vertex,
      true,
    );
    rotGroup.add(hub, ...stub.meshes);
    return {
      ...common,
      setPower: (on) => stub.set(on),
      setCharge: () => {},
      update: (dt, time) => this.stepBase(state, rotGroup, group, dt, time),
    };
  }

  dispose(): void {
    for (const g of this.geos.values()) g.dispose();
    for (const m of Object.values(this.mat)) m.dispose();
    this.lamp.on.dispose();
    this.lamp.off.dispose();
    this.ghostMat.dispose();
  }
}
