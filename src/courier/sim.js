// Skyline Courier - the simulation.
//
// All game rules live here: craft movement, collisions, scoring, the boost
// meter and the spawning of gates, cells and obstacles from the Track. The
// simulation never touches three.js or the DOM. It advances in fixed steps
// (see CFG.TICK) and reports what happened through a small event queue that
// the renderer, HUD and audio drain once per frame.
//
// Nothing in step() allocates: items and events come from fixed pools.

import { CFG } from "./config.js";
import { clamp } from "./rng.js";

function pool(size, make) {
  const a = new Array(size);
  for (let i = 0; i < size; i++) a[i] = make();
  return a;
}

/** Find an inactive slot in a pool, or null if it is (unexpectedly) full. */
function claim(items) {
  for (let i = 0; i < items.length; i++) {
    if (!items[i].active) return items[i];
  }
  return null;
}

// Per-tick smoothing factors, precomputed because the tick length is constant.
const K_LATERAL = 1 - Math.exp(-CFG.LATERAL_RESPONSE * CFG.TICK);
const K_LIFT = 1 - Math.exp(-CFG.LIFT_RESPONSE * CFG.TICK);
const K_BOOST = 1 - Math.exp(-6 * CFG.TICK);

export class Sim {
  constructor(track) {
    this.track = track;

    this.gates = pool(24, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      yaw: 0,
      done: false,
      missed: false,
    }));
    this.cells = pool(128, () => ({ active: false, x: 0, y: 0, z: 0 }));
    this.pylons = pool(96, () => ({
      active: false,
      x: 0,
      z: 0,
      r: 0,
      h: 0,
      minClear: 0,
      hit: false,
      done: false,
    }));
    // Beams span the canyon. dir = -1: ridge (fly over), dir = +1: arch (fly under).
    this.beams = pool(16, () => ({
      active: false,
      x: 0,
      z: 0,
      halfLen: 0,
      dir: 0,
      edge: 0,
      hit: false,
      done: false,
    }));

    this.events = pool(48, () => ({ type: "", x: 0, y: 0, z: 0, value: 0 }));
    this.eventCount = 0;

    // Bumped whenever the set of visible items changes, so the renderer knows
    // when to rewrite its instance buffers.
    this.version = 0;

    this.reset();
  }

  /** Start a fresh run on the current track. */
  reset() {
    const t = this.track;
    for (const list of [this.gates, this.cells, this.pylons, this.beams]) {
      for (let i = 0; i < list.length; i++) list[i].active = false;
    }
    this.eventCount = 0;
    this.version++;

    this.time = 0;
    this.z = 0;
    this.u = t.lineU(0);
    this.y = t.lineY(0);
    this.x = t.centerX(0) + this.u;
    this.vu = 0;
    this.vy = 0;
    // Previous-tick position, for render interpolation.
    this.px = this.x;
    this.py = this.y;
    this.pz = this.z;
    this.heading = 0; // radians, positive = nose to the right (+x)

    this.speed = CFG.SPEED_START;
    this.speedScale = 1;
    this.boostFactor = 1;
    this.boostTime = 0;
    this.boost = CFG.BOOST_COST; // start with one burst in the tank
    this.boostHeld = false;

    this.shields = CFG.SHIELDS;
    this.invuln = 0;
    this.alive = true;
    this.deadTime = 0;

    this.score = 0;
    this.combo = 0;
    this.mult = 1;
    this.bestCombo = 0;
    this.gatesPassed = 0;
    this.gatesMissed = 0;
    this.cellsCollected = 0;
    this.nearMisses = 0;
    this.hits = 0;
    this.topSpeed = 0;

    this.nextBeat = 0;
    this._spawnAhead();
  }

  get distance() {
    return -this.z;
  }

  // --- Spawning (called by Track.generateBeat) --------------------------------

  addGate(x, y, z, yaw) {
    const g = claim(this.gates);
    if (!g) return;
    g.active = true;
    g.done = false;
    g.missed = false;
    g.x = x;
    g.y = y;
    g.z = z;
    g.yaw = yaw;
  }

  addCell(x, y, z) {
    const c = claim(this.cells);
    if (!c) return;
    c.active = true;
    c.x = x;
    c.y = y;
    c.z = z;
  }

  addPylon(x, z, r, h) {
    const p = claim(this.pylons);
    if (!p) return;
    p.active = true;
    p.hit = false;
    p.done = false;
    p.minClear = 1e9;
    p.x = x;
    p.z = z;
    p.r = r;
    p.h = h;
  }

  addBeam(x, z, halfLen, dir, edge) {
    const b = claim(this.beams);
    if (!b) return;
    b.active = true;
    b.done = false;
    b.hit = false;
    b.x = x;
    b.z = z;
    b.halfLen = halfLen;
    b.dir = dir;
    b.edge = edge;
  }

  _spawnAhead() {
    const t = this.track;
    let spawned = false;
    while (t.beatZ(this.nextBeat) > this.z - CFG.VIEW_AHEAD) {
      t.generateBeat(this.nextBeat++, this);
      spawned = true;
    }
    if (spawned) this.version++;
  }

  _despawnBehind() {
    const limit = this.z + CFG.DESPAWN_BEHIND;
    let changed = false;
    const lists =
      this._lists ||
      (this._lists = [this.gates, this.cells, this.pylons, this.beams]);
    for (let l = 0; l < lists.length; l++) {
      const list = lists[l];
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it.active && it.z > limit) {
          it.active = false;
          changed = true;
        }
      }
    }
    if (changed) this.version++;
  }

  _emit(type, x, y, z, value) {
    if (this.eventCount >= this.events.length) return;
    const e = this.events[this.eventCount++];
    e.type = type;
    e.x = x;
    e.y = y;
    e.z = z;
    e.value = value;
  }

  // --- Rules --------------------------------------------------------------------

  _addBoost(amount) {
    const before = this.boost;
    this.boost = Math.min(1, this.boost + amount);
    // Tell the HUD/audio when another full burst becomes available.
    const c = CFG.BOOST_COST;
    if (Math.floor(this.boost / c + 1e-6) > Math.floor(before / c + 1e-6)) {
      this._emit("boostReady", this.x, this.y, this.z, 0);
    }
  }

  _setCombo(n) {
    this.combo = n;
    if (n > this.bestCombo) this.bestCombo = n;
    this.mult = Math.min(CFG.MULT_MAX, 1 + Math.floor(n / CFG.COMBO_PER_MULT));
  }

  _hit(kind) {
    if (this.invuln > 0 || !this.alive) return;
    this.shields--;
    this.hits++;
    this.invuln = CFG.INVULN_TIME;
    this.speedScale = CFG.HIT_SLOWDOWN;
    this.boostTime = 0;
    this._setCombo(0);
    this._emit("hit", this.x, this.y, this.z, kind);
    if (this.shields <= 0) {
      this.alive = false;
      this.deadTime = 0;
      this._emit("dead", this.x, this.y, this.z, 0);
    }
  }

  /**
   * Advance the simulation by one fixed tick.
   * @param {number} dt    tick length in seconds (always CFG.TICK)
   * @param {{steer:number, lift:number, boost:boolean}} input
   */
  step(dt, input) {
    const t = this.track;
    this.px = this.x;
    this.py = this.y;
    this.pz = this.z;

    if (!this.alive) {
      // After the last hit the wreck coasts to a stop; nothing else happens.
      this.deadTime += dt;
      this.speedScale *= Math.exp(-1.6 * dt);
      this.speed *= Math.exp(-1.6 * dt);
      this.vu *= Math.exp(-3 * dt);
      this.vy += (-6 - this.vy) * Math.min(1, 2 * dt);
      this.u += this.vu * dt;
      this.y = Math.max(2.5, this.y + this.vy * dt);
      this.z -= this.speed * dt;
      this.x = t.centerX(this.z) + this.u;
      this._spawnAhead();
      return;
    }

    this.time += dt;

    // --- Speed and boost -------------------------------------------------------
    const base =
      CFG.SPEED_START +
      CFG.SPEED_GAIN * (1 - Math.exp(-this.distance / CFG.SPEED_DIST));
    if (this.boostTime > 0) this.boostTime -= dt;
    const wantBoost = !!input.boost;
    if (
      wantBoost &&
      !this.boostHeld &&
      this.boostTime <= 0 &&
      this.boost >= CFG.BOOST_COST - 1e-6
    ) {
      this.boost = Math.max(0, this.boost - CFG.BOOST_COST);
      this.boostTime = CFG.BOOST_TIME;
      this._emit("boost", this.x, this.y, this.z, 0);
    }
    this.boostHeld = wantBoost;
    const boostTarget = this.boostTime > 0 ? CFG.BOOST_FACTOR : 1;
    this.boostFactor += (boostTarget - this.boostFactor) * K_BOOST;
    this.speedScale += (1 - this.speedScale) * Math.min(1, 0.9 * dt);
    this.speed = base * this.speedScale * this.boostFactor;
    if (this.speed > this.topSpeed) this.topSpeed = this.speed;

    // --- Steering ----------------------------------------------------------------
    const steer = clamp(input.steer, -1, 1);
    const lift = clamp(input.lift, -1, 1);
    const maxLat = Math.max(CFG.LATERAL_MIN, CFG.LATERAL_RATIO * this.speed);
    this.vu += (steer * maxLat - this.vu) * K_LATERAL;
    this.u += this.vu * dt;
    const maxLift = CFG.LIFT_BASE + CFG.LIFT_RATIO * this.speed;
    this.vy += (lift * maxLift - this.vy) * K_LIFT;
    this.y += this.vy * dt;
    if (this.y < CFG.ALT_MIN) {
      this.y = CFG.ALT_MIN;
      if (this.vy < 0) this.vy = 0;
    }
    if (this.y > CFG.ALT_MAX) {
      this.y = CFG.ALT_MAX;
      if (this.vy > 0) this.vy = 0;
    }

    this.z -= this.speed * dt;
    const hw = t.halfWidth(this.z);
    this.u = clamp(this.u, -hw - 4, hw + 4);
    this.x = t.centerX(this.z) + this.u;
    // Nose direction: the canyon's own bend plus our sideways drift.
    this.heading = Math.atan(
      -t.centerSlope(this.z) + this.vu / Math.max(this.speed, 1),
    );

    if (this.invuln > 0) this.invuln -= dt;
    this.score +=
      this.speed *
      dt *
      CFG.SCORE_PER_UNIT *
      this.mult *
      (this.boostTime > 0 ? 2 : 1);

    // --- Canyon walls ---------------------------------------------------------------
    const ground = t.heightAt(this.x, this.z);
    if (ground > this.y - CFG.CRAFT_HALF_HEIGHT) {
      const inward = this.u > 0 ? -1 : 1;
      this._hit(1);
      // Shove the craft back towards open air so it cannot grind along a wall.
      this.vu = inward * maxLat * 0.8;
      this.u += inward * 26 * dt;
    }

    this._collideItems();
    if (this.alive) {
      this._spawnAhead();
      this._despawnBehind();
    }
  }

  _collideItems() {
    const x = this.x,
      y = this.y,
      z = this.z,
      pz = this.pz;
    const CR = CFG.CRAFT_RADIUS,
      CH = CFG.CRAFT_HALF_HEIGHT;

    // Gates: decided at the moment the craft crosses the gate's plane.
    for (let i = 0; i < this.gates.length; i++) {
      const g = this.gates[i];
      if (!g.active || g.done || !(pz > g.z && z <= g.z)) continue;
      g.done = true;
      this.version++;
      const off = Math.hypot(x - g.x, y - g.y);
      if (off < CFG.GATE_PASS_RADIUS) {
        g.active = false; // the renderer replaces it with a burst
        this.gatesPassed++;
        this._setCombo(this.combo + 1);
        const pts = CFG.SCORE_GATE * this.mult;
        this.score += pts;
        this._emit("gate", g.x, g.y, g.z, pts);
        this._addBoost(CFG.BOOST_PER_GATE);
      } else {
        this.gatesMissed++;
        if (this.combo > 0) this._emit("miss", g.x, g.y, g.z, this.combo);
        this._setCombo(0);
        g.missed = true; // a missed gate stays standing and scrolls away behind
      }
    }

    // Energy cells: simple proximity pickup.
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i];
      if (!c.active) continue;
      const dz = c.z - z;
      if (dz > 3 || dz < -3) continue;
      const dx = c.x - x,
        dy = c.y - y;
      if (dx * dx + dy * dy + dz * dz < CFG.CELL_RADIUS * CFG.CELL_RADIUS) {
        c.active = false;
        this.version++;
        this.cellsCollected++;
        const pts = CFG.SCORE_CELL * this.mult;
        this.score += pts;
        this._addBoost(CFG.BOOST_PER_CELL);
        this._emit("cell", c.x, c.y, c.z, pts);
      }
    }

    // Pylons: vertical cylinders. Track the closest approach for near misses.
    for (let i = 0; i < this.pylons.length; i++) {
      const p = this.pylons[i];
      if (!p.active || p.done) continue;
      const ahead = z - p.z; // positive while the pylon is still in front
      if (ahead < -(p.r + 2)) {
        // Fully behind us now: was it a clean, close pass?
        p.done = true;
        if (!p.hit && this.invuln <= 0 && p.minClear < CFG.NEAR_MISS)
          this._nearMiss(p.x, y, p.z);
        continue;
      }
      if (ahead > p.r + 4) continue;
      const clear = Math.hypot(p.x - x, ahead) - p.r - CR;
      if (clear < p.minClear) p.minClear = clear;
      if (clear < 0 && !p.hit) {
        p.hit = true;
        if (this.invuln <= 0) {
          this._hit(2);
          this.vu += (x > p.x ? 1 : -1) * 18; // glance off to the nearer side
        }
      }
    }

    // Beams: full-width rock spans, passable only above (ridge) or below (arch).
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      if (!b.active || b.done) continue;
      const ahead = z - b.z;
      if (ahead > 4) continue;
      const clear = b.dir > 0 ? b.edge - (y + CH) : y - CH - b.edge;
      if (ahead < -4) {
        b.done = true;
        if (!b.hit && this.invuln <= 0 && clear < CFG.NEAR_MISS * 0.8)
          this._nearMiss(x, b.edge, b.z);
        continue;
      }
      if (clear < 0 && !b.hit) {
        b.hit = true;
        this._hit(3);
      }
    }
  }

  _nearMiss(x, y, z) {
    this.nearMisses++;
    const pts = CFG.SCORE_NEAR * this.mult;
    this.score += pts;
    this._addBoost(CFG.BOOST_PER_NEAR);
    this._emit("near", x, y, z, pts);
  }
}
