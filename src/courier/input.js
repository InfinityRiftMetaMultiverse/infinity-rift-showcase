// Skyline Courier - player input.
//
// Collects keyboard, pointer (touch or mouse drag) and gamepad state into one
// small object the simulation can read every tick: steer and lift in [-1, 1]
// plus a boost flag. Pointer lock is never used, so the game works inside a
// sandboxed iframe.

import { clamp } from "./rng.js";

const STICK_RANGE = 64; // pixels of drag for full deflection

export class Input {
  /**
   * @param {HTMLElement} surface   element that receives drags (the canvas)
   * @param {HTMLElement} stick     visual for the floating touch stick
   * @param {HTMLElement} boostBtn  on-screen boost button
   */
  constructor(surface, stick, boostBtn) {
    this.keys = new Set();
    this.enabled = false; // gameplay keys are ignored on menus
    this.onPause = null; // callbacks for non-gameplay keys
    this.onMute = null;
    this.onConfirm = null;

    this.drag = { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };
    this.touchBoost = false;
    this.stick = stick;
    this.knob = stick.firstElementChild;
    this.padBoost = false;
    this.padSteer = 0;
    this.padLift = 0;
    this.padPauseHeld = false;
    this.padSeen = false; // only poll once a gamepad has announced itself
    window.addEventListener("gamepadconnected", () => {
      this.padSeen = true;
    });

    window.addEventListener("keydown", (e) => this._key(e, true));
    window.addEventListener("keyup", (e) => this._key(e, false));
    window.addEventListener("blur", () => this.clear());

    surface.addEventListener("pointerdown", (e) => {
      if (!this.enabled || this.drag.active) return;
      const d = this.drag;
      d.active = true;
      d.id = e.pointerId;
      d.ox = d.x = e.clientX;
      d.oy = d.y = e.clientY;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch (err) {
        /* not fatal */
      }
      this._showStick();
    });
    surface.addEventListener("pointermove", (e) => {
      const d = this.drag;
      if (!d.active || e.pointerId !== d.id) return;
      d.x = e.clientX;
      d.y = e.clientY;
      // Let the stick's origin trail the finger so it never runs out of travel.
      const dx = d.x - d.ox,
        dy = d.y - d.oy;
      if (Math.abs(dx) > STICK_RANGE) d.ox = d.x - Math.sign(dx) * STICK_RANGE;
      if (Math.abs(dy) > STICK_RANGE) d.oy = d.y - Math.sign(dy) * STICK_RANGE;
      this._showStick();
    });
    const end = (e) => {
      if (e.pointerId !== this.drag.id) return;
      this.drag.active = false;
      this.stick.classList.remove("on");
    };
    surface.addEventListener("pointerup", end);
    surface.addEventListener("pointercancel", end);
    surface.addEventListener("contextmenu", (e) => e.preventDefault());

    boostBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.touchBoost = true;
    });
    const release = () => {
      this.touchBoost = false;
    };
    boostBtn.addEventListener("pointerup", release);
    boostBtn.addEventListener("pointercancel", release);
    boostBtn.addEventListener("pointerleave", release);
  }

  _showStick() {
    const d = this.drag;
    this.stick.classList.add("on");
    this.stick.style.transform = `translate(${d.ox}px, ${d.oy}px)`;
    this.knob.style.transform = `translate(${d.x - d.ox}px, ${d.y - d.oy}px)`;
  }

  _key(e, down) {
    const code = e.code;
    if (down && !e.repeat) {
      if (code === "Escape" || code === "KeyP") {
        if (this.onPause) this.onPause();
      } else if (code === "KeyM") {
        if (this.onMute) this.onMute();
      } else if (code === "Enter") {
        if (this.onConfirm) this.onConfirm();
      }
    }
    if (!this.enabled) return;
    const gameplay =
      code.startsWith("Arrow") ||
      code === "Space" ||
      code === "KeyA" ||
      code === "KeyD" ||
      code === "KeyW" ||
      code === "KeyS";
    if (!gameplay) return;
    e.preventDefault(); // keep the page from scrolling under the game
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  clear() {
    this.keys.clear();
    this.drag.active = false;
    this.touchBoost = false;
    this.stick.classList.remove("on");
  }

  /** Poll the first connected gamepad (optional; silently absent otherwise). */
  _pollGamepad() {
    this.padSteer = this.padLift = 0;
    this.padBoost = false;
    if (!this.padSeen || !navigator.getGamepads) return;
    let pads;
    try {
      pads = navigator.getGamepads();
    } catch (err) {
      return;
    }
    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;
      const dead = (v) => (Math.abs(v) < 0.15 ? 0 : v);
      this.padSteer = dead(pad.axes[0] || 0);
      this.padLift = -dead(pad.axes[1] || 0);
      this.padBoost =
        !!(pad.buttons[0] && pad.buttons[0].pressed) ||
        !!(pad.buttons[7] && pad.buttons[7].pressed);
      const start = !!(pad.buttons[9] && pad.buttons[9].pressed);
      if (start && !this.padPauseHeld && this.onPause) this.onPause();
      this.padPauseHeld = start;
      return;
    }
  }

  /** Write the current controls into `out` ({steer, lift, boost}). Call once per frame. */
  read(out) {
    this._pollGamepad();
    const k = this.keys;
    let steer =
      (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) -
      (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    let lift =
      (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) -
      (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    if (this.drag.active) {
      steer += (this.drag.x - this.drag.ox) / STICK_RANGE;
      lift -= (this.drag.y - this.drag.oy) / STICK_RANGE;
    }
    out.steer = clamp(steer + this.padSteer, -1, 1);
    out.lift = clamp(lift + this.padLift, -1, 1);
    out.boost = k.has("Space") || this.touchBoost || this.padBoost;
  }
}
