// Skyline Courier - the procedural course.
//
// A Track is a pure, deterministic description of the world for one seed. It
// has no three.js dependency and keeps no per-frame state, which means the
// renderer, the collision code and the autopilot can all ask it the same
// question ("how high is the ground at x, z?") and always get the same answer.
//
// Coordinates: the craft flies towards -Z. "u" is the sideways offset from the
// canyon centre line, so world x = centerX(z) + u.

import { CFG } from "./config.js";
import { clamp, hashInts, lerp, smoothstep, valueNoise } from "./rng.js";

// Direction towards the sun (unit vector). Low and ahead-left for long shadows.
const SUN_AZ = (32 * Math.PI) / 180;
const SUN_EL = (27 * Math.PI) / 180;
export const SUN_DIR = {
  x: -Math.sin(SUN_AZ) * Math.cos(SUN_EL),
  y: Math.sin(SUN_EL),
  z: -Math.cos(SUN_AZ) * Math.cos(SUN_EL),
};
const SUN_H = Math.hypot(SUN_DIR.x, SUN_DIR.z);
const SUN_HX = SUN_DIR.x / SUN_H;
const SUN_HZ = SUN_DIR.z / SUN_H;
const SUN_TAN = SUN_DIR.y / SUN_H;

// Distances (along the ground, towards the sun) sampled by the shadow bake.
const SHADE_STEPS = [4, 9, 16, 26, 40, 60, 88, 124];

const TERRACE = 15; // height of one canyon-wall terrace

export class Track {
  constructor(seed) {
    this.setSeed(seed);
  }

  /** Derive every phase offset of the course from one integer seed. */
  setSeed(seed) {
    this.seed = seed >>> 0;
    const p = (i) => (hashInts(this.seed, i) / 4294967296) * Math.PI * 2;
    this.p1 = p(1);
    this.p2 = p(2); // centre line
    this.p3 = p(3);
    this.p4 = p(4); // canyon width
    this.q1 = p(5);
    this.q2 = p(6); // racing line, sideways
    this.q3 = p(7);
    this.q4 = p(8); // racing line, altitude
    this.s1 = p(9); // stream meander
    this.nSeed = hashInts(this.seed, 77) | 0;
    this._rs = 0; // state of the per-beat PRNG
  }

  // --- Canyon shape ----------------------------------------------------------

  /** World x of the canyon centre line. */
  centerX(z) {
    return (
      42 * Math.sin(z * 0.004 + this.p1) + 13 * Math.sin(z * 0.0105 + this.p2)
    );
  }

  /** d(centerX)/dz, used to aim the craft and camera along the canyon. */
  centerSlope(z) {
    return (
      42 * 0.004 * Math.cos(z * 0.004 + this.p1) +
      13 * 0.0105 * Math.cos(z * 0.0105 + this.p2)
    );
  }

  /** Half width of the flat canyon floor. */
  halfWidth(z) {
    return (
      30 +
      5 * Math.sin(z * 0.0091 + this.p3) +
      3 * Math.sin(z * 0.023 + this.p4)
    );
  }

  // --- Racing line -------------------------------------------------------------
  // A smooth path that is always flyable. Gates and energy cells sit on it and
  // obstacles are only ever placed clear of it, which is what makes a run fair.

  lineU(z) {
    const room = (this.halfWidth(z) - 11) / 14;
    return (
      room *
      (8.5 * Math.sin(z * 0.0075 + this.q1) +
        5.5 * Math.sin(z * 0.017 + this.q2))
    );
  }

  lineY(z) {
    return (
      13 +
      4.2 * Math.sin(z * 0.011 + this.q3) +
      1.6 * Math.sin(z * 0.027 + this.q4)
    );
  }

  lineX(z) {
    return this.centerX(z) + this.lineU(z);
  }

  /** Sideways offset of the little stream that winds along the canyon floor. */
  streamU(z) {
    return 0.45 * (this.halfWidth(z) - 8) * Math.sin(z * 0.014 + this.s1);
  }

  // --- Terrain -----------------------------------------------------------------

  /**
   * Ground height at a world position. The canyon floor is gently rolling sand
   * with a stream bed cut into it; outside the floor the walls climb in
   * terraces up to mesa tops of varying height.
   */
  heightAt(x, z) {
    const s = this.nSeed;
    const u = x - this.centerX(z);
    const hw = this.halfWidth(z);
    const detail = valueNoise(x * 0.07 + 50, z * 0.07 + 50, s);
    const warp = valueNoise(x * 0.021, z * 0.021, s + 11);

    // Floor with the stream channel.
    const sd = Math.abs(u - this.streamU(z));
    const channel = 1 - smoothstep(1.5, 8.5, sd);
    const floor = 1.4 + 1.9 * detail - 2.9 * channel;

    // t > 0 means we are past the (noisy) foot of the wall.
    const t = Math.abs(u) - hw + (warp - 0.5) * 10;
    if (t <= 0) return floor;

    const big = valueNoise(x * 0.0055 + 9, z * 0.0055 + 3, s + 23);
    const top = 46 + 66 * big; // mesa height here
    const raw = t * 2.0 + detail * 7 * Math.min(1, t / 6);
    const f = raw / TERRACE;
    const i = Math.floor(f);
    // Each terrace: a steep riser followed by a narrow ledge.
    const h = (i + smoothstep(0, 0.62, f - i)) * TERRACE;
    return Math.min(floor + h, top) + (detail - 0.5) * 1.6;
  }

  /**
   * How much direct sun reaches a point: 1 = fully lit, 0 = in shadow.
   * Marches a few samples towards the sun over the height field. This is baked
   * into terrain vertices, so it is only called when a chunk is (re)built.
   */
  shadeAt(x, y, z) {
    let occ = 0;
    for (let k = 0; k < SHADE_STEPS.length; k++) {
      const d = SHADE_STEPS[k];
      const ray = y + 0.6 + d * SUN_TAN;
      if (ray > 115) break; // nothing is taller than this
      const h = this.heightAt(x + SUN_HX * d, z + SUN_HZ * d);
      const o = (h - ray) / (1.5 + d * 0.07);
      if (o > occ) {
        occ = o;
        if (occ >= 1) return 0;
      }
    }
    return 1 - occ;
  }

  // --- Difficulty and course layout -----------------------------------------------

  /** 0 at the start of a run, 1 once the course is at full intensity. */
  difficulty(dist) {
    return clamp((dist - 300) / 9000, 0, 1);
  }

  beatZ(k) {
    return -(CFG.FIRST_BEAT + k * CFG.BEAT);
  }

  /** Next value of the per-beat PRNG (mulberry32, state kept on the track). */
  _rand() {
    this._rs = (this._rs + 0x6d2b79f5) >>> 0;
    let t = this._rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Generate everything that lives on beat k and hand it to `sink`
   * (the simulation). Beats alternate: even beats carry a gate, odd beats may
   * carry an obstacle. Each beat seeds its own PRNG from (seed, k), so the
   * course is identical no matter when or in which order beats are generated.
   */
  generateBeat(k, sink) {
    this._rs = hashInts(this.seed ^ 0x51ed27, k);
    const z = this.beatZ(k);
    const dist = -z;
    const d = this.difficulty(dist);

    if (k % 2 === 0) {
      // Gate, facing along the racing line.
      const slope = (this.lineX(z - 1) - this.lineX(z + 1)) / 2;
      sink.addGate(this.lineX(z), this.lineY(z), z, Math.atan(slope));
      // Later in the run a pylon may crowd the gate.
      if (dist > 700 && this._rand() < 0.1 + 0.55 * d) {
        this._pylon(
          sink,
          z + (this._rand() - 0.5) * 8,
          this._rand() < 0.5 ? -1 : 1,
          d,
        );
      }
    } else if (this._rand() < 0.55 + 0.42 * d) {
      const kind = this._rand();
      const ly = this.lineY(z);
      if (dist > 900 && kind < 0.14 + 0.1 * d && ly >= 11) {
        // Ridge: a low rock wall across the canyon. Fly over it.
        sink.addBeam(this.centerX(z), z, this.halfWidth(z) + 16, -1, ly - 4.6);
      } else if (dist > 900 && kind > 0.82 - 0.14 * d && ly <= 15) {
        // Arch: a rock span across the canyon. Fly under it.
        sink.addBeam(this.centerX(z), z, this.halfWidth(z) + 16, 1, ly + 4.6);
      } else {
        // One to three pylons, on alternating sides of the racing line.
        const n = 1 + Math.floor(this._rand() * (1.3 + 2.2 * d));
        let side = this._rand() < 0.5 ? -1 : 1;
        for (let i = 0; i < n; i++) {
          this._pylon(sink, z + (this._rand() - 0.5) * 30, side, d);
          side = -side;
        }
      }
    }

    // A string of energy cells leading towards the next beat.
    if (this._rand() < 0.72) {
      for (let i = 1; i <= 5; i++) {
        const cz = z - (CFG.BEAT * i) / 6;
        sink.addCell(this.lineX(cz), this.lineY(cz), cz);
      }
    }
  }

  /** Place one pylon beside the racing line, keeping a guaranteed gap. */
  _pylon(sink, z, side, d) {
    const r = 2.4 + this._rand() * 2.6;
    const clear = lerp(8, 4.2, d) + this._rand() * 7;
    const h = 36 + this._rand() * 26;
    const hw = this.halfWidth(z);
    const lu = this.lineU(z);
    const limit = hw - 7 - r * 0.5;
    let u = lu + side * (r + clear);
    if (Math.abs(u) > limit) {
      u = lu - side * (r + clear);
      if (Math.abs(u) > limit) return; // no room on either side: skip it
    }
    sink.addPylon(this.centerX(z) + u, z, r, h);
  }
}
