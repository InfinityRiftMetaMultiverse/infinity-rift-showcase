// Skyline Courier - HUD and menus (plain DOM on top of the canvas).
//
// The HUD is written to every frame, so each field remembers the last value
// it showed and only touches the DOM when that value actually changes.

import { CFG } from "./config.js";

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.floor(n).toLocaleString("en-US");

/** Display speed. The scale is a presentation choice: 72 units/s reads as 180 km/h. */
export const toKmh = (unitsPerSecond) => Math.round(unitsPerSecond * 2.5);

export class Hud {
  constructor() {
    this.el = {
      hud: $("hud"),
      dist: $("hud-dist"),
      score: $("hud-score"),
      mult: $("hud-mult"),
      combo: $("hud-combo"),
      chain: $("hud-chain").children,
      pips: $("hud-pips"),
      speed: $("hud-speed"),
      boost: $("hud-boost"),
      boostFill: $("hud-boost-fill"),
      boostBtn: $("btn-boost"),
      auto: $("hud-auto"),
      title: $("title"),
      pause: $("pause"),
      over: $("over"),
      titleBest: $("title-best"),
      wipe: $("wipe"),
      callouts: Array.from($("callouts").children),
    };
    this.last = {
      dist: -1,
      score: -1,
      mult: -1,
      chain: -1,
      shields: -1,
      speed: -1,
      boost: -1,
      ready: null,
      firing: null,
    };
    this.calloutCursor = 0;
  }

  /** Show exactly one of the overlay screens (or none) and toggle the HUD. */
  show(screen, hudVisible) {
    this.el.title.hidden = screen !== "title";
    this.el.pause.hidden = screen !== "pause";
    this.el.over.hidden = screen !== "over";
    this.el.hud.hidden = !hudVisible; // the touch boost button follows the HUD via CSS
  }

  setAutopilotTag(on) {
    this.el.auto.hidden = !on;
  }

  setBest(best) {
    this.el.titleBest.textContent = fmt(best);
  }

  wipe(on) {
    this.el.wipe.classList.toggle("on", on);
  }

  /** Refresh the in-run readouts from the simulation. */
  update(sim) {
    const l = this.last,
      el = this.el;

    const dist = Math.floor(sim.distance);
    if (dist !== l.dist) {
      l.dist = dist;
      el.dist.textContent = fmt(dist);
    }

    const score = Math.floor(sim.score);
    if (score !== l.score) {
      l.score = score;
      el.score.textContent = fmt(score);
    }

    if (sim.mult !== l.mult) {
      if (sim.mult > l.mult && l.mult > 0) this._restart(el.combo, "bump");
      l.mult = sim.mult;
      el.mult.textContent = String(sim.mult);
      el.combo.dataset.mult = String(sim.mult);
    }

    // Three ticks show progress towards the next multiplier step.
    const chain =
      sim.mult >= CFG.MULT_MAX
        ? CFG.COMBO_PER_MULT
        : sim.combo % CFG.COMBO_PER_MULT;
    if (chain !== l.chain) {
      l.chain = chain;
      for (let i = 0; i < el.chain.length; i++)
        el.chain[i].classList.toggle("on", i < chain);
    }

    if (sim.shields !== l.shields) {
      if (sim.shields < l.shields) this._restart(el.pips, "shake");
      l.shields = sim.shields;
      const pips = el.pips.children;
      for (let i = 0; i < pips.length; i++)
        pips[i].classList.toggle("off", i >= sim.shields);
    }

    const speed = toKmh(sim.speed);
    if (speed !== l.speed) {
      l.speed = speed;
      el.speed.textContent = String(speed);
    }

    const boost = Math.round(sim.boost * 200) / 200;
    if (boost !== l.boost) {
      l.boost = boost;
      el.boostFill.style.transform = `scaleX(${boost})`;
    }
    const ready = sim.boost >= CFG.BOOST_COST - 1e-6;
    if (ready !== l.ready) {
      l.ready = ready;
      el.boost.classList.toggle("ready", ready);
      el.boostBtn.classList.toggle("ready", ready);
    }
    const firing = sim.boostTime > 0;
    if (firing !== l.firing) {
      l.firing = firing;
      el.boost.classList.toggle("firing", firing);
    }
  }

  /** Re-trigger a CSS animation class. */
  _restart(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth; // force a reflow so the animation starts over
    node.classList.add(cls);
  }

  /**
   * Flash a short message in the upper middle of the screen.
   * @param {string} text
   * @param {'good'|'cool'|'bad'|''} tone
   */
  callout(text, tone = "") {
    const node = this.el.callouts[this.calloutCursor];
    this.calloutCursor = (this.calloutCursor + 1) % this.el.callouts.length;
    // Push any message still on screen out of the way of the new one.
    for (const other of this.el.callouts)
      if (other !== node) other.classList.remove("show");
    node.textContent = text;
    node.className = "callout " + tone;
    void node.offsetWidth;
    node.classList.add("show");
  }

  clearCallouts() {
    for (const node of this.el.callouts) node.classList.remove("show");
  }

  /** Fill in and reveal the game-over card. */
  showGameOver(sim, best, isNewBest) {
    $("over-score").textContent = fmt(sim.score);
    $("over-dist").textContent = fmt(sim.distance) + " m";
    $("over-gates").textContent = fmt(sim.gatesPassed);
    $("over-chain").textContent = fmt(sim.bestCombo);
    $("over-near").textContent = fmt(sim.nearMisses);
    $("over-speed").textContent = toKmh(sim.topSpeed) + " km/h";
    $("over-best").textContent = fmt(best);
    $("over-best").parentElement.classList.toggle("new", isNewBest);
    this.show("over", false);
  }
}
