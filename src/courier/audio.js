// Skyline Courier - audio.
//
// Every sound is synthesised with the Web Audio API: there are no audio files.
// The AudioContext is only created from a user gesture (the Start button), and
// every entry point is wrapped so that a browser refusing audio simply leaves
// the game silent.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28]; // major pentatonic, semitones
const CHORDS = [
  // slow ambient progression (frequencies in Hz)
  [73.42, 110.0, 174.61, 261.63], // D  A  F  C
  [58.27, 87.31, 146.83, 220.0], // Bb F  D  A
  [87.31, 130.81, 220.0, 329.63], // F  C  A  E
  [65.41, 98.0, 164.81, 246.94], // C  G  E  B
];

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.chord = 0;
    this.chordTimer = 0;
  }

  /** Create or resume the context. Must be called from inside a click/tap handler. */
  unlock() {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this._build();
        this.ready = true;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    } catch (err) {
      this.ready = false; // play on in silence
    }
  }

  _build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(ctx.destination);

    // A short feedback echo gives the chimes some canyon.
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.23;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = "lowpass";
    echoTone.frequency.value = 2400;
    this.echo.connect(echoTone).connect(feedback).connect(this.echo);
    echoTone.connect(this.master);

    // One second of white noise, reused by wind, whoosh and thud.
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Engine: two detuned saws and a sub through a low-pass that opens with speed.
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = "lowpass";
    this.engineFilter.Q.value = 5;
    this.engineFilter.connect(this.engineGain).connect(this.master);
    this.engineOscs = [];
    for (const [type, ratio, level] of [
      ["sawtooth", 1, 0.5],
      ["sawtooth", 1.506, 0.28],
      ["sine", 0.5, 0.7],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(this.engineFilter);
      osc.start();
      this.engineOscs.push({ osc, ratio });
    }

    // Wind: band-passed noise that rises with speed.
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.Q.value = 0.7;
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    // Ambient bed: four soft voices drifting between chords.
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0;
    const padTone = ctx.createBiquadFilter();
    padTone.type = "lowpass";
    padTone.frequency.value = 1100;
    padTone.connect(this.padGain).connect(this.master);
    this.padGain.connect(this.echo);
    this.padOscs = CHORDS[0].map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? "triangle" : "sine";
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 6;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      // A slow tremolo per voice keeps the bed moving.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + i * 0.045;
      const depth = ctx.createGain();
      depth.gain.value = 0.12;
      lfo.connect(depth).connect(g.gain);
      lfo.start();
      osc.connect(g).connect(padTone);
      osc.start();
      return osc;
    });
  }

  setMuted(muted) {
    this.muted = muted;
    if (!this.ready) return;
    try {
      this.master.gain.setTargetAtTime(
        muted ? 0 : 0.8,
        this.ctx.currentTime,
        0.03,
      );
    } catch (err) {
      /* silent */
    }
  }

  /** Suspend/resume with the game (pause menu, hidden tab). */
  setRunning(running) {
    if (!this.ready) return;
    try {
      if (running) this.ctx.resume().catch(() => {});
      else this.ctx.suspend().catch(() => {});
    } catch (err) {
      /* silent */
    }
  }

  /**
   * Per-frame update of the continuous sounds.
   * @param {number} dt
   * @param {number} speed    craft speed, units/s
   * @param {boolean} flying  true while a run is in progress
   */
  update(dt, speed, flying) {
    if (!this.ready) return;
    // Twenty parameter updates a second is plenty for smooth glides.
    this.updateDebt = (this.updateDebt || 0) + dt;
    if (this.updateDebt < 0.05) return;
    dt = this.updateDebt;
    this.updateDebt = 0;
    try {
      const t = this.ctx.currentTime;
      const hz = 42 + speed * 0.4;
      for (const e of this.engineOscs)
        e.osc.frequency.setTargetAtTime(hz * e.ratio, t, 0.06);
      this.engineFilter.frequency.setTargetAtTime(260 + speed * 5.5, t, 0.08);
      this.engineGain.gain.setTargetAtTime(flying ? 0.12 : 0, t, 0.2);
      this.windFilter.frequency.setTargetAtTime(500 + speed * 7, t, 0.1);
      this.windGain.gain.setTargetAtTime(
        flying ? 0.03 + speed * 0.0007 : 0.02,
        t,
        0.2,
      );
      this.padGain.gain.setTargetAtTime(0.16, t, 1.5);

      this.chordTimer -= dt;
      if (this.chordTimer <= 0) {
        this.chordTimer = 8;
        this.chord = (this.chord + 1) % CHORDS.length;
        const notes = CHORDS[this.chord];
        this.padOscs.forEach((osc, i) =>
          osc.frequency.setTargetAtTime(notes[i], t, 1.2),
        );
      }
    } catch (err) {
      /* silent */
    }
  }

  /** One enveloped oscillator note. */
  _tone(type, freq, endFreq, attack, decay, level, echo = 0) {
    const ctx = this.ctx,
      t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq)
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    osc.connect(g).connect(this.master);
    if (echo > 0) {
      const send = ctx.createGain();
      send.gain.value = echo;
      g.connect(send).connect(this.echo);
    }
    osc.start(t);
    osc.stop(t + attack + decay + 0.05);
  }

  /** One enveloped, filtered burst of noise. */
  _noise(type, fromHz, toHz, attack, decay, level) {
    const ctx = this.ctx,
      t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(fromHz, t);
    f.frequency.exponentialRampToValueAtTime(toHz, t + attack + decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + attack + decay + 0.05);
  }

  _play(fn) {
    if (!this.ready || this.muted) return;
    try {
      fn();
    } catch (err) {
      /* silent */
    }
  }

  /** Gate chime: climbs the scale as the combo grows. */
  gate(combo) {
    this._play(() => {
      const step = SCALE[Math.min(combo - 1, SCALE.length - 1)];
      const f = 392 * Math.pow(2, step / 12);
      this._tone("triangle", f, f, 0.005, 0.5, 0.22, 0.5);
      this._tone("sine", f * 2, f * 2, 0.005, 0.3, 0.1, 0.4);
      this._tone("sine", f * 1.5, f * 1.5, 0.005, 0.18, 0.05);
    });
  }

  cell() {
    this._play(() => this._tone("sine", 1320, 1980, 0.004, 0.09, 0.07));
  }

  near() {
    this._play(() => {
      this._noise("bandpass", 2500, 600, 0.01, 0.22, 0.16);
      this._tone("square", 880, 1320, 0.005, 0.12, 0.04, 0.3);
    });
  }

  miss() {
    this._play(() => this._tone("triangle", 240, 150, 0.01, 0.25, 0.12));
  }

  hit() {
    this._play(() => {
      this._tone("sine", 150, 38, 0.004, 0.45, 0.7);
      this._noise("lowpass", 1800, 160, 0.004, 0.35, 0.45);
    });
  }

  boost() {
    this._play(() => {
      this._noise("bandpass", 260, 3200, 0.35, 0.9, 0.3);
      this._tone("sawtooth", 70, 210, 0.3, 0.8, 0.1);
    });
  }

  boostReady() {
    this._play(() => this._tone("sine", 660, 990, 0.01, 0.16, 0.06, 0.3));
  }

  gameOver() {
    this._play(() => {
      [392, 311.13, 233.08, 174.61].forEach((f, i) => {
        setTimeout(
          () =>
            this._play(() =>
              this._tone("triangle", f, f, 0.01, 0.7, 0.16, 0.5),
            ),
          i * 170,
        );
      });
    });
  }

  click() {
    this._play(() => this._tone("sine", 520, 780, 0.004, 0.08, 0.08));
  }
}
