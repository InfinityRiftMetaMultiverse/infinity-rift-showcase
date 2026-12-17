export function sound() {
  let ac, bus, engine, vol, noise;
  function init() {
    ac = new AudioContext();
    bus = ac.createGain();
    bus.gain.value = 0.28;
    bus.connect(ac.destination);
    vol = ac.createGain();
    vol.gain.value = 0;
    vol.connect(bus);
    engine = ac.createOscillator();
    engine.type = "triangle";
    engine.frequency.value = 52;
    engine.connect(vol);
    engine.start();
    const data = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
      ch = data.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = data;
    src.loop = true;
    noise = ac.createBiquadFilter();
    noise.type = "lowpass";
    noise.frequency.value = 310;
    src.connect(noise).connect(vol);
    src.start();
  }
  return {
    toggle(on) {
      if (!ac) init();
      if (on) ac.resume();
      bus.gain.setTargetAtTime(on ? 0.28 : 0, ac.currentTime, 0.02);
    },
    run(v) {
      if (!ac) return;
      vol.gain.setTargetAtTime(v < 0 ? 0 : 0.29, ac.currentTime, 0.12);
      engine.frequency.setTargetAtTime(52 + v * 24, ac.currentTime, 0.07);
      noise.frequency.setTargetAtTime(340 + v * 860, ac.currentTime, 0.1);
    },
    cue(good) {
      if (!ac) return;
      for (let i = 0; i < 3; i++) {
        let osc = ac.createOscillator(),
          gain = ac.createGain(),
          now = ac.currentTime + i * 0.066;
        osc.connect(gain).connect(bus);
        osc.type = good ? "sine" : "triangle";
        osc.frequency.value = (good ? [392, 587, 784] : [164, 123, 82])[i];
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.18, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
        osc.start(now);
        osc.stop(now + 0.55);
      }
    },
  };
}
