// Skyline Courier - everything that stands on the course.
//
// Gates, energy cells, rock pylons and rock spans are each drawn with a single
// InstancedMesh whose instance buffers are rewritten from the simulation's
// pools. Static items are only rewritten when the simulation's `version`
// changes; the spinning cells are rewritten every frame (there are at most a
// hundred or so, and one matrix copy each).

import * as THREE from "three";
import { CFG } from "./config.js";
import { PALETTE } from "./atmosphere.js";
import { valueNoise } from "./rng.js";
import { makeRockMaterial } from "./terrain.js";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** A weathered rock spire: a cylinder pushed around by noise, 1 unit tall. */
function pylonGeometry() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 7, 9);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const lump =
      0.66 +
      0.7 * valueNoise(x * 1.1 + y * 4.3 + 5, z * 1.1 + y * 3.1 + 9, 4242);
    const taper = 1 - 0.5 * Math.pow(y, 1.5);
    const flare = 0.55 * Math.pow(1 - y, 5);
    const k = lump * taper + flare;
    // A slow sideways wander with height keeps the spire from reading as a pipe.
    const wx = (valueNoise(y * 3.2, 1.5, 99) - 0.5) * 0.5 * y;
    const wz = (valueNoise(y * 3.2, 7.5, 98) - 0.5) * 0.5 * y;
    pos.setXYZ(i, x * k + wx, y, z * k + wz);
  }
  return geo;
}

/** A rough rock slab, 1 x 1 x 1, stretched per instance into an arch or ridge. */
function beamGeometry() {
  const geo = new THREE.BoxGeometry(1, 1, 1, 18, 3, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const ny = (valueNoise(x * 9 + 3, z * 2 + 1, 77) - 0.5) * 0.12;
    const nz = (valueNoise(x * 7 + 11, y * 3 + 5, 78) - 0.5) * 0.5;
    pos.setXYZ(i, x, y + ny, z + nz);
  }
  return geo;
}

/** Tall, thin light shaft above each gate so gates can be spotted from far away. */
function beaconGeometry() {
  const a = new THREE.PlaneGeometry(0.7, 46, 1, 1);
  a.translate(0, CFG.GATE_RADIUS + 23.5, 0);
  // Fade to black (invisible with additive blending) towards the top.
  const colors = new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1]);
  a.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return a;
}

function shadeAttribute(geo, count) {
  const attr = new THREE.InstancedBufferAttribute(
    new Float32Array(count).fill(1),
    1,
  );
  attr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("aShade", attr);
  return attr;
}

function instanced(scene, geo, mat, count) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; // instances move; skip stale bounding volumes
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

export class Props {
  constructor(scene, sim) {
    this.sim = sim;
    this.track = sim.track;
    this.seenVersion = -1;
    this.spin = 0;

    // HDR colours (> 1) so the bloom pass picks the gates and cells out.
    const gateColor = PALETTE.gate.clone().multiplyScalar(1.5);
    const cellColor = PALETTE.cell.clone().multiplyScalar(2.6);
    this.gateLive = PALETTE.gate.clone().multiplyScalar(1.5);
    this.gateMissed = new THREE.Color(0.55, 0.2, 0.16);

    // --- Gates: glowing ring + faint disc + beacon ---------------------------
    this.rings = instanced(
      scene,
      new THREE.TorusGeometry(CFG.GATE_RADIUS, 0.3, 8, 56),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      sim.gates.length,
    );
    this.discs = instanced(
      scene,
      new THREE.CircleGeometry(CFG.GATE_RADIUS - 0.3, 40),
      new THREE.MeshBasicMaterial({
        color: gateColor,
        transparent: true,
        opacity: 0.035,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      sim.gates.length,
    );
    this.beacons = instanced(
      scene,
      beaconGeometry(),
      new THREE.MeshBasicMaterial({
        color: gateColor,
        vertexColors: true,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      sim.gates.length,
    );

    // The next gate to fly through gets a pulsing outer ring.
    this.marker = new THREE.Mesh(
      new THREE.TorusGeometry(CFG.GATE_RADIUS + 1.1, 0.12, 6, 56),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.2, 2.2, 2.0),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.marker.visible = false;
    scene.add(this.marker);

    // --- Energy cells --------------------------------------------------------------
    this.cells = instanced(
      scene,
      new THREE.OctahedronGeometry(0.8),
      new THREE.MeshBasicMaterial({ color: cellColor }),
      sim.cells.length,
    );

    // --- Rock obstacles (same strata shader as the canyon, slightly darker) -----
    const rock = makeRockMaterial(0xc9b4b4);
    const pg = pylonGeometry();
    this.pylonShade = shadeAttribute(pg, sim.pylons.length);
    this.pylons = instanced(scene, pg, rock, sim.pylons.length);
    const bg = beamGeometry();
    this.beamShade = shadeAttribute(bg, sim.beams.length);
    this.beams = instanced(scene, bg, rock, sim.beams.length);
  }

  /** Rewrite the instance buffers of everything that does not animate. */
  _syncStatic() {
    const sim = this.sim,
      t = this.track;

    // Gates.
    let n = 0;
    for (let i = 0; i < sim.gates.length; i++) {
      const g = sim.gates[i];
      if (!g.active) continue;
      _e.set(0, -g.yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(g.x, g.y, g.z), _q, _s.set(1, 1, 1));
      this.rings.setMatrixAt(n, _m);
      this.discs.setMatrixAt(n, _m);
      this.beacons.setMatrixAt(n, _m);
      this.rings.setColorAt(n, g.missed ? this.gateMissed : this.gateLive);
      n++;
    }
    this.rings.count = this.discs.count = this.beacons.count = n;
    this.rings.instanceMatrix.needsUpdate = true;
    this.discs.instanceMatrix.needsUpdate = true;
    this.beacons.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;

    // Pylons: sunk a little into the ground, turned by a position-derived angle.
    n = 0;
    for (let i = 0; i < sim.pylons.length; i++) {
      const p = sim.pylons[i];
      if (!p.active) continue;
      const ground = t.heightAt(p.x, p.z) - 3;
      _q.setFromAxisAngle(Y_AXIS, p.x * 1.7 + p.z * 0.31);
      _m.compose(
        _p.set(p.x, ground, p.z),
        _q,
        _s.set(p.r * 0.96, p.h + 3, p.r * 0.96),
      );
      this.pylons.setMatrixAt(n, _m);
      this.pylonShade.array[n] = 0.35 + 0.65 * t.shadeAt(p.x, 16, p.z);
      n++;
    }
    this.pylons.count = n;
    this.pylons.instanceMatrix.needsUpdate = true;
    this.pylonShade.needsUpdate = true;

    // Beams: arches hang from `edge` upwards, ridges rise from the ground to `edge`.
    n = 0;
    _q.identity();
    for (let i = 0; i < sim.beams.length; i++) {
      const b = sim.beams[i];
      if (!b.active) continue;
      const lo = b.dir > 0 ? b.edge : -4;
      const hi = b.dir > 0 ? Math.max(b.edge + 8, 25) : b.edge;
      _m.compose(
        _p.set(b.x, (lo + hi) / 2, b.z),
        _q,
        _s.set(b.halfLen * 2, hi - lo, 6.5),
      );
      this.beams.setMatrixAt(n, _m);
      this.beamShade.array[n] = 0.4 + 0.6 * t.shadeAt(b.x, hi, b.z);
      n++;
    }
    this.beams.count = n;
    this.beams.instanceMatrix.needsUpdate = true;
    this.beamShade.needsUpdate = true;
  }

  /**
   * @param {number} dt     frame time, seconds
   * @param {number} time   running time for the pulse animations
   */
  update(dt, time) {
    const sim = this.sim;
    if (sim.version !== this.seenVersion) {
      this.seenVersion = sim.version;
      this._syncStatic();
    }

    // Cells spin together; each one bobs with a phase taken from its position.
    this.spin += dt * 2.4;
    _e.set(0.5, this.spin, 0);
    _q.setFromEuler(_e);
    let n = 0;
    for (let i = 0; i < sim.cells.length; i++) {
      const c = sim.cells[i];
      if (!c.active) continue;
      _m.compose(
        _p.set(c.x, c.y + Math.sin(time * 3 + c.z * 0.4) * 0.25, c.z),
        _q,
        _s.set(1, 1.35, 1),
      );
      this.cells.setMatrixAt(n++, _m);
    }
    this.cells.count = n;
    this.cells.instanceMatrix.needsUpdate = true;

    // Pulse the marker on the nearest gate still ahead.
    let next = null;
    for (let i = 0; i < sim.gates.length; i++) {
      const g = sim.gates[i];
      if (g.active && !g.done && g.z < sim.z && (!next || g.z > next.z))
        next = g;
    }
    if (next) {
      const pulse = 1 + 0.07 * Math.sin(time * 9);
      this.marker.visible = true;
      this.marker.position.set(next.x, next.y, next.z);
      this.marker.rotation.set(0, -next.yaw, time * 0.8);
      this.marker.scale.setScalar(pulse);
    } else {
      this.marker.visible = false;
    }
  }
}
