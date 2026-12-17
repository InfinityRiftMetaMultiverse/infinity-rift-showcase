import { gates, radius } from "./layout.js";
export const clamp = (x, l, h) => Math.max(l, Math.min(x, h));
export function fresh(watch = false) {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    d: 0,
    hit: 0,
    next: 0,
    shield: 3,
    watch,
    guided: watch,
    perfect: 0,
    charge: 1,
    time: 0,
    speed: 74,
    boost: 0,
    finished: false,
  };
}
export function advance(p, dt, input) {
  if (p.finished) return;
  const g = gates[p.next],
    b = input.boost && p.charge > 0 && !p.locked;
  p.charge = clamp(p.charge + (b ? -0.39 : 0.15) * dt, 0, 1);
  if (!p.charge) p.locked = true;
  if (p.charge > 0.26) p.locked = false;
  p.boost += (Number(b) - p.boost) * (1 - Math.exp(-dt * 5));
  p.speed = 74 + p.boost * 49;
  let vx = input.x * 37,
    vy = input.y * 30;
  const target = p.watch ? g : input.drag;
  if (target) {
    vx = clamp((target.x - p.x) * (p.watch ? 1.8 : 5), -42, 42);
    vy = clamp((target.y - p.y) * (p.watch ? 1.8 : 5), -35, 35);
  }
  const f = 1 - Math.exp(-dt * 8);
  p.vx += (vx - p.vx) * f;
  p.vy += (vy - p.vy) * f;
  p.x = clamp(p.x + p.vx * dt, -36, 36);
  p.y = clamp(p.y + p.vy * dt, -20, 20);
  p.time += dt;
  p.d += p.speed * dt;
  if (p.d >= g.z) {
    const err = Math.hypot(p.x - g.x, p.y - g.y);
    p.next++;
    if (err <= radius) {
      p.hit++;
      if (err <= 4) p.perfect++;
    } else p.shield--;
    if (!p.shield || p.next === gates.length) p.finished = true;
    return err <= 4
      ? "Perfect pass"
      : err <= radius
        ? "Gate cleared"
        : "Gate missed";
  }
}
