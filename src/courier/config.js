// Skyline Courier - tuning constants.
// Everything that shapes how the game plays or looks at a coarse level lives
// here so the feel can be adjusted without hunting through the modules.

export const CFG = {
  // --- Simulation -----------------------------------------------------------
  TICK: 1 / 120, // fixed simulation step, seconds
  MAX_FRAME: 0.1, // longest real frame the sim will try to catch up on

  // --- Craft handling ---------------------------------------------------------
  SPEED_START: 72, // forward speed at the start of a run (units/s)
  SPEED_GAIN: 70, // extra speed approached asymptotically with distance
  SPEED_DIST: 8000, // distance constant of that approach
  LATERAL_RATIO: 0.42, // max sideways speed as a fraction of forward speed
  LATERAL_MIN: 28,
  LATERAL_RESPONSE: 7.5, // how quickly sideways velocity follows the stick (1/s)
  LIFT_BASE: 15, // max climb/dive speed = LIFT_BASE + LIFT_RATIO * speed
  LIFT_RATIO: 0.05,
  LIFT_RESPONSE: 7,
  ALT_MIN: 5, // altitude band the craft can use
  ALT_MAX: 21,
  CRAFT_RADIUS: 1.3, // horizontal collision radius
  CRAFT_HALF_HEIGHT: 0.8, // vertical collision half extent

  // --- Run rules ----------------------------------------------------------------
  SHIELDS: 3,
  INVULN_TIME: 1.6, // seconds of grace after a hit
  HIT_SLOWDOWN: 0.62, // speed multiplier applied on a hit (recovers over time)
  BOOST_COST: 1 / 3, // one boost burns a third of the meter
  BOOST_TIME: 1.7,
  BOOST_FACTOR: 1.45,
  BOOST_PER_GATE: 0.07,
  BOOST_PER_CELL: 0.006,
  BOOST_PER_NEAR: 0.06,
  GATE_RADIUS: 5.2, // visual ring radius
  GATE_PASS_RADIUS: 4.7, // how close to the centre counts as "through"
  CELL_RADIUS: 2.7,
  NEAR_MISS: 2.3, // clearance under which a clean pass is a near miss
  COMBO_PER_MULT: 3, // gates in a row per multiplier step
  MULT_MAX: 8,
  SCORE_GATE: 100,
  SCORE_CELL: 10,
  SCORE_NEAR: 50,
  SCORE_PER_UNIT: 0.25,

  // --- Track layout ---------------------------------------------------------------
  FIRST_BEAT: 240, // clear runway before the first gate
  BEAT: 58, // spacing between track "beats" (gate, obstacle, gate, ...)
  VIEW_AHEAD: 1000, // how far ahead of the craft items are spawned
  DESPAWN_BEHIND: 45,

  // --- Terrain rendering ----------------------------------------------------------
  CHUNK_LEN: 96,
  CHUNK_ROWS: 32,
  CHUNK_COLS: 72,
  CHUNK_HALF_WIDTH: 150,
  CHUNKS: 13,
  FOG_DENSITY: 0.00185,
};
