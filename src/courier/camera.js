// Skyline Courier - chase camera.
//
// Sits behind and above the craft, turned to face down the canyon. It follows
// the craft's sideways and vertical movement with a little lag (so the craft
// slides around the frame instead of being nailed to its centre), widens its
// field of view under boost and shakes when the craft takes a hit.

import * as THREE from "three";
import { CFG } from "./config.js";

const _look = new THREE.Vector3();

export class ChaseCamera {
  constructor(camera, track) {
    this.camera = camera;
    this.track = track;
    this.offset = 0; // lagged sideways offset from the canyon centre
    this.height = 12; // lagged altitude
    this.heading = 0; // lagged canyon direction
    this.shake = 0;
    this.kick = 0; // extra field of view, degrees
    this.roll = 0;
    this.baseFov = 62;
    this.distance = 12;
    this.reducedMotion = false;
  }

  /** Choose a field of view that keeps the canyon framed on tall screens. */
  setAspect(aspect) {
    const fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.62 / aspect));
    this.baseFov = THREE.MathUtils.clamp(fov, 62, 84);
    this.distance = aspect < 1 ? 14 : 11.5;
  }

  /** Jump straight to the craft (after a restart). */
  reset(sim) {
    this.offset = sim.u;
    this.height = sim.y;
    this.heading = Math.atan(-this.track.centerSlope(sim.z));
    this.shake = 0;
    this.kick = 0;
    this.roll = 0;
  }

  addShake(amount) {
    if (!this.reducedMotion) this.shake = Math.min(1.4, this.shake + amount);
  }

  /**
   * @param {Sim} sim
   * @param {THREE.Vector3} craft   interpolated craft position
   * @param {number} dt
   * @param {number} time
   * @param {boolean} cinematic     wider, drifting framing for the attract mode
   */
  update(sim, craft, dt, time, cinematic) {
    const t = this.track;
    const z = craft.z;
    const centre = t.centerX(z);

    this.offset += (craft.x - centre - this.offset) * (1 - Math.exp(-5.5 * dt));
    this.height += (craft.y - this.height) * (1 - Math.exp(-4.5 * dt));
    this.heading +=
      (Math.atan(-t.centerSlope(z - 30)) - this.heading) *
      (1 - Math.exp(-3 * dt));

    const fx = Math.sin(this.heading),
      fz = -Math.cos(this.heading); // forward
    const rx = -fz,
      rz = fx; // right
    let back = this.distance,
      up = 4.2,
      side = 0;
    if (cinematic) {
      back += 5;
      up += 1.5 + Math.sin(time * 0.23) * 1.5;
      side = Math.sin(time * 0.17) * 5;
    }
    if (!sim.alive) {
      back += sim.deadTime * 4;
      up += sim.deadTime * 2.5;
    }

    const ax = centre + this.offset,
      ay = this.height;
    const cam = this.camera;
    cam.position.set(
      ax - fx * back + rx * side,
      ay + up,
      z - fz * back + rz * side,
    );

    // Boost and speed open the field of view; hits shake the camera.
    const boosting = sim.alive && sim.boostTime > 0;
    const speedKick =
      Math.max(0, (sim.speed - CFG.SPEED_START) / CFG.SPEED_GAIN) * 4;
    const wantKick =
      ((boosting ? 13 : 0) + speedKick) * (this.reducedMotion ? 0.3 : 1);
    this.kick += (wantKick - this.kick) * (1 - Math.exp(-4 * dt));
    const fov = this.baseFov + this.kick;
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    if (this.shake > 0.001) {
      const s = this.shake * 0.8;
      cam.position.x += Math.sin(time * 71) * s;
      cam.position.y += Math.sin(time * 93 + 1.3) * s * 0.8;
      this.shake *= Math.exp(-5 * dt);
    }
    if (boosting && !this.reducedMotion) {
      cam.position.x += Math.sin(time * 57) * 0.05;
      cam.position.y += Math.sin(time * 77) * 0.05;
    }

    // Look past the craft, blending between where it is and where the camera lags.
    _look.set(
      (craft.x + ax) * 0.5 + fx * 28,
      craft.y * 0.45 + ay * 0.55 + 1.4,
      z + fz * 28,
    );
    cam.lookAt(_look);

    // Lean a little into turns.
    const lean = this.reducedMotion
      ? 0
      : (-sim.vu / Math.max(sim.speed, 1)) * 0.22;
    this.roll += (lean - this.roll) * (1 - Math.exp(-4 * dt));
    cam.rotateZ(this.roll);
  }
}
