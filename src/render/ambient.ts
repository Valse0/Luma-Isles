import * as THREE from 'three';
import { WATER_Y } from './const';
import type { IslandView } from './island';
import type { Stage } from './stage';
import { boxG, coneG, cylG, merge, paint, sphG } from './util';

/** Little scenery that makes the sea feel alive: a sailboat and a seagull crossing the screen. */
export class Ambient {
  readonly group = new THREE.Group();
  private readonly boat = new THREE.Group();
  private readonly gull = new THREE.Group();
  private readonly wings: THREE.Mesh[] = [];
  private readonly lantern: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly right = new THREE.Vector3(1, 0, -1).normalize();
  private readonly down = new THREE.Vector3(1, 0, 1).normalize();
  private boatDepth = 6;
  private gullDepth = -6;

  constructor(
    private readonly stage: Stage,
    island: IslandView,
  ) {
    // How far the island reaches towards and away from the camera, so the boat passes below it
    // and the gull above it.
    let near = -Infinity;
    let far = Infinity;
    for (const [x, z] of island.bounds.cells ?? [[0, 0]]) {
      const d = x * this.down.x + z * this.down.z;
      near = Math.max(near, d);
      far = Math.min(far, d);
    }
    this.boatDepth = near + 2.6;
    this.gullDepth = far - 2.2;

    const hull = merge([
      paint(this.hullGeometry(), 0x2f8fa0),
      boxG(0.34, 0.05, 0.7, 0, 0.17, 0.05, 0xf3e8d2),
      boxG(0.2, 0.15, 0.22, 0, 0.27, 0.2, 0xffffff),
      boxG(0.23, 0.04, 0.26, 0, 0.36, 0.2, 0xf0664f),
      cylG(0.018, 0.018, 0.85, 0, 0.6, -0.1, 0x8a6a45, 6),
      sphG(0.03, 0, 1.03, -0.1, 0xf0664f, 0),
    ]);
    const hullMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const hullMesh = new THREE.Mesh(hull, hullMat);
    hullMesh.castShadow = true;
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0.42, 0);
    sailShape.lineTo(0, 0.85);
    const sailGeo = new THREE.ShapeGeometry(sailShape);
    const sailMat = new THREE.MeshLambertMaterial({ color: 0xfffaf0, side: THREE.DoubleSide, emissive: 0x4a463c });
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.rotation.y = Math.PI / 2;
    sail.position.set(0, 0.2, -0.1);
    sail.castShadow = true;
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffe28a, toneMapped: false });
    this.lantern = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lanternMat);
    this.lantern.position.set(0, 0.45, 0.2);
    this.lantern.visible = false;

    // a soft V of foam behind the stern
    const wake = new THREE.BufferGeometry();
    wake.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.45, -0.55, 0, 2.2, 0.55, 0, 2.2]), 3));
    wake.setAttribute('color', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 0.7, 1, 1, 1, 0, 1, 1, 1, 0]), 4));
    const wakeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const wakeMesh = new THREE.Mesh(wake, wakeMat);
    wakeMesh.position.y = 0.01;
    wakeMesh.renderOrder = 1;

    const inner = new THREE.Group();
    inner.add(hullMesh, sail, this.lantern, wakeMesh);
    this.boat.add(inner);
    this.boat.rotation.y = -Math.PI / 4; // bow (local -z) towards screen-right
    this.boat.scale.setScalar(1.15);

    const body = new THREE.Mesh(
      merge([sphG(0.07, 0, 0, 0, 0xffffff, 1).scale(1, 0.8, 1.7), coneG(0.035, 0.12, 0, 0, -0.14, 0xf5b942, 5).rotateX(-Math.PI / 2)]),
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    this.gull.add(body);
    const wingGeo = new THREE.BoxGeometry(0.3, 0.012, 0.12).translate(0.15, 0, 0);
    const wingMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x444444 });
    for (const side of [1, -1]) {
      const w = new THREE.Mesh(wingGeo, wingMat);
      w.scale.x = side;
      this.gull.add(w);
      this.wings.push(w);
    }
    this.gull.rotation.y = Math.PI * 0.75; // heading towards screen-left
    this.gull.scale.setScalar(1.3);

    this.group.add(this.boat, this.gull);
    this.disposables.push(hull, hullMat, sailGeo, sailMat, lanternMat, wake, wakeMat, wingGeo, wingMat, body.geometry, body.material as THREE.Material, this.lantern.geometry);
  }

  /** Pointed boat hull: a flat outline extruded upwards. Bow towards -z. */
  private hullGeometry(): THREE.BufferGeometry {
    const s = new THREE.Shape();
    s.moveTo(-0.2, -0.38);
    s.lineTo(0.2, -0.38);
    s.lineTo(0.25, 0.1);
    s.lineTo(0, 0.55);
    s.lineTo(-0.25, 0.1);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.0, 0);
    return g;
  }

  update(time: number, night: number): void {
    const halfW = (this.stage.camera.right - this.stage.camera.left) / 2;
    const span = halfW + 3;

    const s = ((time * 0.5) % (span * 2 + 6)) - span - 3;
    this.boat.position
      .copy(this.right)
      .multiplyScalar(s)
      .addScaledVector(this.down, this.boatDepth);
    this.boat.position.y = WATER_Y + 0.05 + Math.sin(time * 1.7) * 0.025;
    this.boat.rotation.z = Math.sin(time * 1.3) * 0.03;
    this.lantern.visible = night > 0.5;

    const g = (((time * 0.9 + 7) % (span * 2 + 10)) - span - 5) * -1;
    this.gull.position
      .copy(this.right)
      .multiplyScalar(g)
      .addScaledVector(this.down, this.gullDepth + Math.sin(time * 0.4) * 0.5);
    this.gull.position.y = 3.2 + Math.sin(time * 1.1) * 0.15;
    const flap = Math.sin(time * 8) * 0.55;
    this.wings[0].rotation.z = flap;
    this.wings[1].rotation.z = -flap;
    this.gull.visible = night < 0.6;
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.group.removeFromParent();
  }
}
