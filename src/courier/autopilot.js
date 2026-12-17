// Skyline Courier - autopilot.
//
// Used for the attract mode behind the title screen and for ?autoplay=1.
// It simply chases the track's racing line a short distance ahead of the
// craft (feed-forward plus a little feedback). The line is always clear of
// obstacles by construction. It fires the
// boost whenever two bursts are banked.

import { CFG } from "./config.js";
import { clamp } from "./rng.js";

/**
 * Fill `out` ({steer, lift, boost}) with the autopilot's inputs for this tick.
 */
export function autopilot(sim, out) {
  const t = sim.track;
  const z = sim.z;
  const v = sim.speed;
  const maxLat = Math.max(CFG.LATERAL_MIN, CFG.LATERAL_RATIO * v);
  const maxLift = CFG.LIFT_BASE + CFG.LIFT_RATIO * v;

  // Sample the line just behind, at and just ahead of the craft.
  const h = 2;
  const u0 = t.lineU(z + h),
    u1 = t.lineU(z),
    u2 = t.lineU(z - h);
  const y0 = t.lineY(z + h),
    y1 = t.lineY(z),
    y2 = t.lineY(z - h);

  // Feed-forward: the sideways speed the line has at our forward speed, plus
  // a lead term (its acceleration times the craft's response lag) so the
  // craft's smoothed velocity arrives on time. Feedback mops up the rest.
  const velU = ((u2 - u0) / (2 * h)) * v;
  const accU = ((u2 - 2 * u1 + u0) / (h * h)) * v * v;
  const velY = ((y2 - y0) / (2 * h)) * v;
  const accY = ((y2 - 2 * y1 + y0) / (h * h)) * v * v;
  out.steer = clamp(
    (velU + accU / CFG.LATERAL_RESPONSE + (u1 - sim.u) * 8) / maxLat,
    -1,
    1,
  );
  out.lift = clamp(
    (velY + accY / CFG.LIFT_RESPONSE + (y1 - sim.y) * 8) / maxLift,
    -1,
    1,
  );

  // Tap (not hold) the boost so the simulation sees a fresh press each time.
  out.boost =
    sim.boost >= 2 * CFG.BOOST_COST - 1e-6 &&
    sim.boostTime <= 0 &&
    !sim.boostHeld;
}
