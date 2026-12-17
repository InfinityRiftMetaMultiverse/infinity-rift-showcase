import { fresh, advance } from "./rift/engine.js";
import { gates } from "./rift/layout.js";
import assert from "node:assert/strict";
for (let kind of ["idle", "guided", "touch", "keys", "boost"]) {
  const player = fresh(kind === "guided");
  for (let i = 0; i < 120 * 35 && !player.finished; i++) {
    const target = gates[player.next],
      dx = target.x - player.x,
      dy = target.y - player.y;
    const control = { x: 0, y: 0, boost: kind === "boost" };
    if (kind === "keys") {
      control.x =
        Math.abs(dx - player.vx / 8) > 1 ? Math.sign(dx - player.vx / 8) : 0;
      control.y =
        Math.abs(dy - player.vy / 8) > 1 ? Math.sign(dy - player.vy / 8) : 0;
    }
    if (kind === "touch" || kind === "boost") control.drag = target;
    advance(player, 1 / 120, control);
  }
  assert.ok(player.finished);
  if (kind === "idle") assert.equal(player.shield, 0);
  else assert.equal(player.hit, 8);
  console.log(kind, player.hit, "gates", player.time.toFixed(2), "s");
}
