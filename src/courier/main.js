// Skyline Courier - entry point.
//
// Wires the modules together and owns the two loops:
//
//   * the fixed-timestep simulation loop (Sim.step at 120 Hz, fed from an
//     accumulator so game speed never depends on frame rate), and
//   * the render loop (once per animation frame, interpolating the craft
//     between the last two simulation ticks).
//
// URL parameters:
//   ?seed=N       pick the course (any integer; default 7)
//   ?autoplay=1   skip the title and let the autopilot fly an endless run
//   ?manual=1     do not run on a timer; advance only through window.__game.step()
//                 (used by the automated tests)

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { CFG } from "./config.js";
import { Track } from "./track.js";
import { Sim } from "./sim.js";
import { autopilot } from "./autopilot.js";
import { Input } from "./input.js";
import { GameAudio } from "./audio.js";
import { Hud } from "./hud.js";
import { PALETTE, sharedUniforms, sunVector } from "./atmosphere.js";
import { Terrain } from "./terrain.js";
import { makeSky } from "./sky.js";
import { Props } from "./props.js";
import { Craft } from "./craft.js";
import { ChaseCamera } from "./camera.js";
import { FinishShader, Particles, RingFlashes, makeDust } from "./effects.js";

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get("seed") || "7", 10) || 7;
const autoplay = params.get("autoplay") === "1";
const BEST_KEY = "skyline-courier-best";

const canvas = document.getElementById("view");
const app = document.getElementById("app");
const reducedMotionQuery = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
);

// --- Renderer -----------------------------------------------------------------

let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
} catch (err) {
  document.getElementById("fallback").hidden = false;
  document.getElementById("title").hidden = true;
  throw err;
}
let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping; // applied by the OutputPass
renderer.toneMappingExposure = 1.0;
renderer.info.autoReset = false; // we total draw calls across all passes ourselves

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(PALETTE.fog, CFG.FOG_DENSITY); // for the built-in materials
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 2600);

// Lights only affect the craft (terrain and rocks light themselves in their shader).
scene.add(new THREE.HemisphereLight(0xc4d8ff, 0xb46a44, 1.0));
const sunLight = new THREE.DirectionalLight(PALETTE.sun, 2.0);
sunLight.position.copy(sunVector);
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight(0xdfe8ff, 0.8); // from behind the camera
fillLight.position.set(0.25, 0.7, 1);
scene.add(fillLight);

// --- Game objects ----------------------------------------------------------------

const track = new Track(seed);
const sim = new Sim(track);

const sky = makeSky();
scene.add(sky);
const terrain = new Terrain(scene, track);
const props = new Props(scene, sim);
const craft = new Craft(scene, track);
const sparks = new Particles(scene);
const flashes = new RingFlashes(scene);
const dust = makeDust();
scene.add(dust);
const chase = new ChaseCamera(camera, track);

// --- Post-processing: scene -> bloom -> speed lines / flash -> tone mapping ------

const target = new THREE.WebGLRenderTarget(4, 4, {
  type: THREE.HalfFloatType,
  samples: pixelRatio < 1.5 ? 4 : 0, // MSAA only where pixels are large enough to need it
});
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.5, 1.0);
composer.addPass(bloom);
const finish = new ShaderPass(FinishShader);
composer.addPass(finish);
composer.addPass(new OutputPass());

// --- UI, input, audio ---------------------------------------------------------------

const hud = new Hud();
const audio = new GameAudio();
const input = new Input(
  canvas,
  document.getElementById("stick"),
  document.getElementById("btn-boost"),
);
const controls = { steer: 0, lift: 0, boost: false };

if (window.matchMedia("(pointer: coarse)").matches)
  document.body.classList.add("is-touch");
window.addEventListener(
  "touchstart",
  () => document.body.classList.add("is-touch"),
  { once: true, passive: true },
);

// Best score lives in memory; localStorage is an optional mirror.
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY)) || 0;
} catch (err) {
  /* storage unavailable */
}
hud.setBest(best);

// --- State ----------------------------------------------------------------------------
// 'attract'  title screen, autopilot flying behind it
// 'playing'  a run in progress (player or, with ?autoplay=1, the autopilot)
// 'paused'   run frozen behind the pause card
// 'over'     run finished, game-over card showing

let state = "attract";
let useAutopilot = true;
let override = null; // test hook: forced inputs
let manual = params.get("manual") === "1";
let accumulator = 0;
let alpha = 1; // interpolation factor for rendering
let clock = 0; // visual time, seconds
let hitStop = 0; // brief slow motion after a hit
let flash = 0;
let lastFrame = performance.now();
const lastInfo = { calls: 0, triangles: 0, points: 0 };

function resetWorld() {
  sim.reset();
  accumulator = 0;
  alpha = 1;
  hitStop = 0;
  flash = 0;
  props.seenVersion = -1;
  sparks.clear();
  craft.reset(sim);
  chase.reset(sim);
  terrain.update(sim.z, true);
  hud.clearCallouts();
}

/**
 * On the title screen the menu covers part of the view, so slide the picture
 * out from under it: to the right on wide screens, upwards on tall ones.
 */
function applyFraming() {
  const w = Math.max(1, app.clientWidth);
  const h = Math.max(1, app.clientHeight);
  if (state !== "attract") camera.clearViewOffset();
  else if (w / h > 1.1) camera.setViewOffset(w, h, -w * 0.2, 0, w, h);
  else camera.setViewOffset(w, h, 0, h * 0.24, w, h);
}

function enterAttract() {
  state = "attract";
  applyFraming();
  useAutopilot = true;
  input.enabled = false;
  input.clear();
  resetWorld();
  hud.show("title", false);
  hud.setBest(best);
}

function beginRun() {
  state = "playing";
  applyFraming();
  useAutopilot = autoplay;
  input.enabled = !autoplay;
  input.clear();
  resetWorld();
  hud.setAutopilotTag(autoplay);
  hud.show(null, true);
  hud.update(sim);
  if (!autoplay) hud.callout("Go", "cool");
}

/** Start (or restart) a run. `instant` skips the short fade, for the tests. */
function startRun(instant = false) {
  // Both of these must happen inside the click that got us here.
  audio.unlock();
  audio.setRunning(true);
  try {
    canvas.focus({ preventScroll: true });
  } catch (err) {
    canvas.focus();
  }
  if (instant || manual) {
    beginRun();
    return;
  }
  hud.wipe(true);
  setTimeout(() => {
    beginRun();
    lastFrame = performance.now();
    hud.wipe(false);
  }, 170);
}

function pause() {
  if (state !== "playing" || !sim.alive) return;
  state = "paused";
  input.clear();
  audio.setRunning(false);
  hud.show("pause", true);
  document.getElementById("btn-resume").focus();
}

function resume() {
  if (state !== "paused") return;
  state = "playing";
  audio.setRunning(true);
  hud.show(null, true);
  lastFrame = performance.now();
  try {
    canvas.focus({ preventScroll: true });
  } catch (err) {
    canvas.focus();
  }
}

function finishRun() {
  const score = Math.floor(sim.score);
  const isNewBest = score > best;
  if (isNewBest) {
    best = score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch (err) {
      /* memory only */
    }
  }
  if (autoplay) {
    beginRun();
    return;
  } // the demo never stops on a card
  state = "over";
  input.enabled = false;
  input.clear();
  hud.showGameOver(sim, best, isNewBest);
  document.getElementById("btn-again").focus();
}

function toggleMute() {
  const muted = !audio.muted;
  audio.setMuted(muted);
  document
    .getElementById("btn-mute")
    .setAttribute("aria-pressed", String(muted));
  const soundBtn = document.getElementById("btn-sound");
  soundBtn.setAttribute("aria-pressed", String(!muted));
  soundBtn.textContent = muted ? "Sound off" : "Sound on";
}

// --- Buttons and keys ---------------------------------------------------------------------

const on = (id, fn) =>
  document.getElementById(id).addEventListener("click", fn);
on("btn-start", () => startRun());
on("btn-again", () => {
  audio.click();
  startRun();
});
on("btn-restart", () => {
  audio.click();
  startRun();
});
on("btn-resume", () => {
  audio.click();
  resume();
});
on("btn-pause", () => pause());
on("btn-quit", () => {
  audio.setRunning(true);
  enterAttract();
});
on("btn-title", () => enterAttract());
on("btn-mute", toggleMute);
on("btn-sound", toggleMute);

input.onPause = () => {
  if (state === "playing") pause();
  else if (state === "paused") resume();
};
input.onMute = toggleMute;
// Enter starts or restarts, unless a button has focus (its own click handles that).
input.onConfirm = () => {
  if (document.activeElement && document.activeElement.tagName === "BUTTON")
    return;
  if (state === "attract" || state === "over") startRun();
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (state === "playing" && !autoplay) pause();
  } else {
    lastFrame = performance.now(); // do not try to catch up on the time spent hidden
  }
});

// --- Simulation events -> effects, sound, HUD ---------------------------------------------------

function handleEvents() {
  // The attract mode shows the visual effects but stays quiet and off the HUD.
  const live = state === "playing";
  for (let i = 0; i < sim.eventCount; i++) {
    const e = sim.events[i];
    switch (e.type) {
      case "gate": {
        const yaw = Math.atan(
          (track.lineX(e.z - 1) - track.lineX(e.z + 1)) / 2,
        );
        flashes.spawn(e.x, e.y, e.z, yaw);
        sparks.ring(
          e.x,
          e.y,
          e.z,
          CFG.GATE_RADIUS,
          28,
          0.6,
          2.4,
          2.1,
          -sim.speed * 0.8,
        );
        if (live) {
          audio.gate(sim.combo);
          if (
            sim.combo % CFG.COMBO_PER_MULT === 0 &&
            sim.combo / CFG.COMBO_PER_MULT < CFG.MULT_MAX
          ) {
            hud.callout(`Chain \u00d7${sim.mult}`, "cool");
          }
        }
        break;
      }
      case "cell":
        sparks.burst(
          e.x,
          e.y,
          e.z,
          5,
          9,
          0.3,
          0.5,
          2.6,
          1.9,
          0.6,
          -sim.speed * 0.6,
        );
        if (live) audio.cell();
        break;
      case "near":
        sparks.burst(
          sim.x,
          sim.y,
          sim.z,
          12,
          16,
          0.4,
          0.6,
          2.4,
          2.2,
          1.8,
          -sim.speed * 0.5,
        );
        if (live) {
          audio.near();
          hud.callout(`Near miss +${e.value}`, "good");
        }
        break;
      case "miss":
        if (live) {
          audio.miss();
          hud.callout("Chain lost", "bad");
        }
        break;
      case "boost":
        sparks.burst(
          sim.x,
          sim.y,
          sim.z + 2,
          18,
          20,
          0.4,
          0.5,
          2.6,
          1.5,
          0.6,
          -sim.speed * 0.5,
        );
        if (live) audio.boost();
        break;
      case "boostReady":
        if (live) audio.boostReady();
        break;
      case "hit":
        sparks.burst(
          e.x,
          e.y,
          e.z,
          46,
          30,
          0.7,
          1.1,
          2.8,
          1.0,
          0.35,
          -sim.speed * 0.4,
        );
        chase.addShake(1);
        if (!chase.reducedMotion) {
          hitStop = 0.14;
          flash = 0.55;
        } else {
          flash = 0.3;
        }
        if (live) {
          audio.hit();
          if (sim.shields > 0)
            hud.callout(
              sim.shields === 1 ? "Last shield" : "Shield hit",
              "bad",
            );
        }
        break;
      case "dead":
        sparks.burst(
          e.x,
          e.y,
          e.z,
          130,
          44,
          1.3,
          2.4,
          2.8,
          1.3,
          0.4,
          -sim.speed * 0.5,
        );
        sparks.burst(
          e.x,
          e.y,
          e.z,
          60,
          18,
          1.6,
          3.0,
          0.9,
          0.8,
          0.75,
          -sim.speed * 0.4,
        );
        chase.addShake(1.4);
        if (live) audio.gameOver();
        break;
      default:
        break;
    }
  }
  sim.eventCount = 0;
}

// --- Frame ------------------------------------------------------------------------------------------

/** Advance simulation and visuals by `dt` seconds of real time (no GPU work). */
function advance(dt) {
  const running = state !== "paused";
  let simDt = running ? dt : 0;
  if (hitStop > 0) {
    hitStop -= dt;
    simDt *= 0.3;
  } // a beat of slow motion sells the impact

  if (running) {
    input.read(controls);
    accumulator += simDt;
    while (accumulator >= CFG.TICK) {
      if (override) {
        controls.steer = override.steer;
        controls.lift = override.lift;
        controls.boost = override.boost;
      } else if (useAutopilot) autopilot(sim, controls);
      sim.step(CFG.TICK, controls);
      accumulator -= CFG.TICK;
    }
    alpha = accumulator / CFG.TICK;
    handleEvents();

    if (state === "attract" && !sim.alive) resetWorld();
    if (state === "playing" && !sim.alive && sim.deadTime > 1.5) finishRun();
  }

  // Visuals (these keep their own smoothed state, so they take the frame time).
  clock += simDt;
  sharedUniforms.uTime.value = clock;
  terrain.update(sim.z);
  props.update(simDt, clock);
  craft.update(sim, alpha, simDt, clock, sparks);
  sparks.update(simDt);
  flashes.update(simDt, sim.speed);
  chase.reducedMotion = reducedMotionQuery.matches;
  chase.update(sim, craft.position, simDt, clock, state === "attract");
  sky.position.copy(camera.position);

  // Speed lines fade in over the top half of the speed range and peak under boost.
  const fast = THREE.MathUtils.clamp((sim.speed - 105) / 85, 0, 1);
  const lines =
    chase.reducedMotion || !sim.alive
      ? 0
      : Math.max(fast * 0.55, sim.boostTime > 0 ? 1 : 0);
  const u = finish.uniforms;
  u.uSpeed.value += (lines - u.uSpeed.value) * (1 - Math.exp(-6 * dt));
  u.uTime.value = clock;
  flash *= Math.exp(-7 * dt);
  u.uFlash.value = flash;
  bloom.strength = 0.4 + (sim.boostTime > 0 ? 0.12 : 0);

  if (state === "playing" || state === "paused") hud.update(sim);
  audio.update(dt, sim.speed, state === "playing" && sim.alive);
}

function render() {
  renderer.info.reset();
  composer.render();
  const r = renderer.info.render;
  lastInfo.calls = r.calls;
  lastInfo.triangles = r.triangles;
  lastInfo.points = r.points;
}

// Drop the resolution a notch if the frame rate stays low (integrated GPUs, big screens).
let slowFrames = 0;
let frameCount = 0;
function watchPerformance(dt) {
  frameCount++;
  if (dt > 1 / 45) slowFrames++;
  if (frameCount < 90) return;
  if (slowFrames > 60 && pixelRatio > 1) {
    pixelRatio = Math.max(1, pixelRatio - 0.25);
    resize();
  }
  frameCount = 0;
  slowFrames = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (manual || document.hidden) {
    lastFrame = now;
    return;
  }
  const dt = Math.min((now - lastFrame) / 1000, CFG.MAX_FRAME);
  lastFrame = now;
  if (dt <= 0) return;
  advance(dt);
  render();
  watchPerformance(dt);
}

function resize() {
  const w = Math.max(1, app.clientWidth);
  const h = Math.max(1, app.clientHeight);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  camera.aspect = w / h;
  chase.setAspect(camera.aspect);
  applyFraming(); // also refreshes the projection matrix
  camera.updateProjectionMatrix();
  finish.uniforms.uAspect.value = camera.aspect;
  // Point sprites are sized in pixels: keep them proportional to the view.
  const scale =
    (h * pixelRatio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  sparks.material.uniforms.uScale.value = scale;
  dust.material.uniforms.uScale.value = scale;
}

if (typeof ResizeObserver !== "undefined")
  new ResizeObserver(resize).observe(app);
window.addEventListener("resize", resize);
resize();

// --- Boot ---------------------------------------------------------------------------------------------

if (autoplay) beginRun();
else enterAttract();
advance(0);
render();
requestAnimationFrame(frame);

// --- Test / automation hook -------------------------------------------------------------------------------
// Lets a script drive the game deterministically without depending on frame rate.

window.__game = {
  sim,
  track,
  renderer,
  config: CFG,
  get state() {
    return state;
  },
  get best() {
    return best;
  },
  /** Stop (true) or resume (false) the real-time loop. */
  setManual(value) {
    manual = !!value;
    lastFrame = performance.now();
  },
  /** Advance by `seconds` in 1/60 s frames without drawing. */
  advance(seconds = 1 / 60) {
    const frames = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < frames; i++) advance(1 / 60);
    return this.snapshot();
  },
  /** Advance by `seconds`, then draw one frame. */
  step(seconds = 1 / 60) {
    this.advance(seconds);
    render();
    return this.snapshot();
  },
  render,
  start() {
    startRun(true);
  },
  pause,
  resume,
  toTitle: enterAttract,
  /** Force the autopilot on or off for the current run. */
  setAutopilot(value) {
    useAutopilot = !!value;
  },
  /** Force inputs ({steer, lift, boost}); pass null to hand control back. */
  setInput(value) {
    override = value
      ? { steer: value.steer || 0, lift: value.lift || 0, boost: !!value.boost }
      : null;
  },
  /** Draw calls / triangles of the last frame, summed over every render pass. */
  info() {
    return {
      ...lastInfo,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      programs: renderer.info.programs ? renderer.info.programs.length : 0,
      pixelRatio,
    };
  },
  /** Plain-data copy of the interesting simulation state. */
  snapshot() {
    return {
      state,
      time: sim.time,
      distance: sim.distance,
      speed: sim.speed,
      x: sim.x,
      y: sim.y,
      z: sim.z,
      u: sim.u,
      score: Math.floor(sim.score),
      combo: sim.combo,
      mult: sim.mult,
      shields: sim.shields,
      boost: sim.boost,
      boostTime: sim.boostTime,
      alive: sim.alive,
      hits: sim.hits,
      gatesPassed: sim.gatesPassed,
      gatesMissed: sim.gatesMissed,
      cells: sim.cellsCollected,
      nearMisses: sim.nearMisses,
      invuln: sim.invuln,
    };
  },
};
