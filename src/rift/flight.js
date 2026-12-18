import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { craft } from "./model.js";
import { createCourse, gates } from "./course.js";
import { advance, fresh, clamp } from "./engine.js";
import { makeOrbit } from "./orbit.js";
import { sound } from "./sound.js";
const $ = (id) => document.getElementById(id),
  canvas = $("space"),
  r = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
const scene = new T.Scene(),
  cam = new T.PerspectiveCamera(51, 1, 0.3, 5100);
const generator = new T.PMREMGenerator(r);
scene.environment = generator.fromScene(new RoomEnvironment(), 0.08).texture;
scene.environmentIntensity = 0.29;
generator.dispose();
r.toneMapping = T.ACESFilmicToneMapping;
r.toneMappingExposure = 1.01;
scene.fog = new T.FogExp2(0x101b30, 0.00119);
const key = new T.DirectionalLight(0xffcf94, 4.96);
key.position.set(5, 4, -9);
scene.add(key);
const rim = new T.DirectionalLight(0x8dbdff, 1.69);
rim.position.set(-6, 4, 2);
scene.add(rim);
const earthshine = new T.HemisphereLight(0x719fdc,0xa3dae6,.29);
const kick = new T.DirectionalLight(0x5cd9ff,1.43);
kick.position.set(-3,-3,-5);
scene.add(earthshine,kick);
const { ship, thrust } = craft();
scene.add(ship);
const environment = makeOrbit(r),
  world = createCourse(scene),
  audio = sound();
let w,
  h,
  small,
  cameraZ,
  dpr = 1,
  slow = 0,
  menuView = 1,
  mode = "title",
  p = fresh(),
  t = 0,
  last = 0,
  notice = 0,
  enabled = false,
  pressed = false;
const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
function resize() {
  w = innerWidth;
  h = innerHeight;
  small = w < h;
  dpr = Math.min(devicePixelRatio, 1.65, Math.sqrt(2048000 / (w * h)));
  r.setPixelRatio(dpr);
  r.setSize(w, h, false);
  cam.aspect = w / h;
  cameraZ = Math.max(25, 22 / cam.aspect);
  scene.background = environment(w, h);
  cam.updateProjectionMatrix();
  if(mode==="paused") r.render(scene, cam);
}
resize();
let delay;
window.onresize = () => {
  clearTimeout(delay);
  delay = setTimeout(resize, 120);
};
const keys = new Set(),
  input = { x: 0, y: 0, boost: false, drag: null };
function clear() {
  keys.clear();
  input.drag = null;
  pressed = false;
  input.boost = false;
}
function menu(on) {
  $("menu").hidden = $("brand").hidden = $("veil").hidden = !on;
  $("hud").hidden = $("pause").hidden = on;
  $("restart").hidden = mode !== "paused";
  $("watch").hidden = mode === "paused";
  $("take").hidden = !p.watch;
  $("boost").hidden = p.watch;
}
function toast(text) {
  $("toast").textContent = text;
  notice = t + 1.13;
}
function fly(watch = false, resume = false) {
  if (!resume) {
    p = fresh(watch);
    toast(watch ? "Guided flight · Unscored" : "Steer the dot into the ring");
  }
  clear();
  mode = "flight";
  menu(false);
  last = performance.now();
}
function pause() {
  if (mode !== "flight") return;
  mode = "paused";
  clear();
  audio.run(-1);
  menu(true);
  $("label").textContent = "Flight paused";
  $("headline").textContent = "On hold";
  $("headline").className = "long";
  $("brief").textContent =
    p.hit +
    (p.hit === 1 ? " gate" : " gates") +
    " cleared · " +
    p.shield +
    (p.shield === 1 ? " shield" : " shields") +
    " remaining.";
  $("launch").textContent = "Resume";
}
function finish() {
  mode = "result";
  clear();
  audio.run(-1);
  menu(true);
  let best = "";
  if (!p.guided && p.shield) {
    try {
      let prev = JSON.parse(localStorage.getItem("rift.orbit.score") || "null");
      if (
        !prev ||
        p.hit > prev.hit ||
        (p.hit === prev.hit && p.time < prev.time)
      ) {
        localStorage.setItem(
          "rift.orbit.score",
          JSON.stringify({ hit: p.hit, time: p.time }),
        );
        best = "Personal best";
      } else best = "Best " + prev.hit + "/8 · " + prev.time.toFixed(2) + " s";
    } catch {}
  }
  $("headline").textContent = !p.shield
    ? "Signal lost"
    : p.hit === 8
      ? "Clean run"
      : "In orbit";
  $("headline").className = "long";
  $("label").textContent = p.guided
    ? "Guided session · Unscored"
    : best || "Orbital relay";
  $("brief").textContent =
    p.hit +
    " of 8 gates · " +
    p.perfect +
    " perfect · " +
    p.time.toFixed(2) +
    " s. " +
    (!p.shield
      ? "Three missed gates ended the run."
      : p.guided
        ? "Take the controls for a scored run."
        : "Boost on the straightaways to shave off time.");
  $("launch").textContent = p.guided ? "Fly yourself" : "Fly again";
}
$("launch").onclick = () => fly(false, mode === "paused");
$("watch").onclick = () => fly(true);
$("pause").onclick = pause;
$("restart").onclick = () => fly();
$("sound").onclick = () => {
  enabled = !enabled;
  audio.toggle(enabled);
  $("sound").textContent = enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", enabled);
};
function handover() {
  if (p.watch) {
    p.watch = false;
    menu(false);
    toast("You have control · Practice");
  }
}
$("take").onclick = handover;
const boost = $("boost");
boost.onpointerdown = (e) => {
  pressed = true;
  boost.setPointerCapture(e.pointerId);
};
boost.onlostpointercapture = () => (pressed = false);
function steer(e) {
  if (mode !== "flight") return;
  const box = $("radar").getBoundingClientRect(),
    pad = e.currentTarget === $("radar");
  input.drag = {
    x: clamp(
      ((pad ? (e.clientX - box.left) / box.width : e.clientX / w) - 0.5) * 88,
      -36,
      36,
    ),
    y: clamp(
      (0.5 - (pad ? (e.clientY - box.top) / box.height : e.clientY / h)) * 51,
      -20,
      20,
    ),
  };
}
for (const el of [canvas, $("radar")]) {
  el.onpointerdown = (e) => {
    if (mode !== "flight") return;
    handover();
    el.setPointerCapture(e.pointerId);
    steer(e);
  };
  el.onpointermove = (e) => {
    if (el.hasPointerCapture(e.pointerId)) steer(e);
  };
  el.onlostpointercapture = () => (input.drag = null);
}
$("radar").style.cssText =
  "pointer-events:auto;touch-action:none;cursor:crosshair";
window.onkeydown = (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if ((k === "p" || k === "escape") && !e.repeat) {
    if (mode === "paused") fly(false, true);
    else pause();
    return;
  }
  if (k === "r" && !e.repeat && mode !== "title") return fly();
  if (
    mode !== "flight" ||
    ![
      "w",
      "a",
      "s",
      "d",
      "arrowleft",
      "arrowup",
      "arrowright",
      "arrowdown",
      " ",
    ].includes(k)
  )
    return;
  e.preventDefault();
  handover();
  keys.add(k);
  input.drag = null;
};
window.onkeyup = (e) => keys.delete(e.key.toLowerCase());
window.onblur = pause;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
const guide=$("gateGuide"), projection=new T.Vector3();
if(matchMedia("(pointer: coarse)").matches) $("tip").textContent="Drag anywhere to steer · Hold Boost for speed";
const keyDown = (a, b) => Number(keys.has(a) || keys.has(b));
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || mode === "paused") return;
  let delta = last ? (now - last) * 0.001 : 0;
  if (delta < (reduce ? .25 : .032) && mode !== "flight" && last) return;
  last = now;
  if (delta > 0.049 && mode === "flight") {
    if (++slow >= 12 && dpr > 0.65) {
      dpr = Math.max(0.65, dpr * 0.8);
      r.setPixelRatio(dpr);
      slow = 0;
    }
  } else slow = Math.max(0, slow - 1);
  const dt = Math.min(0.25, delta);
  if(!reduce || mode==="flight") t += dt;
  if (mode === "flight") {
    input.x = keyDown("arrowright", "d") - keyDown("arrowleft", "a");
    input.y = keyDown("arrowup", "w") - keyDown("arrowdown", "s");
    input.boost = pressed || keys.has(" ");
    for (let d = dt; d > 0 && !p.finished; d -= 1 / 120) {
      const event = advance(p, Math.min(d, 1 / 120), input);
      if (event) {
        toast(event);
        const ok = event !== "Gate missed";
        audio.cue(ok);
        if (!reduce)
          $("flash").animate(
            [
              {
                opacity: 0.72,
                boxShadow: "inset 0 0 100px " + (ok ? "#87ffea" : "#ff5621"),
              },
              { opacity: 0 },
            ],
            360,
          );
      }
    }
    if (p.finished) finish();
  }
  const live = mode === "flight";
  if (live) {
    const g = gates[p.next];
    $("count").textContent = p.hit + " / 8";
    $("life").textContent = "◆".repeat(p.shield) + "◇".repeat(3 - p.shield);
    $("clock").textContent = p.time.toFixed(1);
    $("speed").textContent = Math.round(p.speed * 3.6) + " km/h";
    $("meter").style.width = (100 * p.d) / gates[7].z + "%";
    $("charge").style.transform = "scaleX(" + p.charge + ")";
    $("charge").style.background = p.locked ? "#ff7c41" : "#58e6ff";
    for (const [id, point] of [
      ["player", p],
      ["aim", g],
    ]) {
      $(id).style.left = (0.5 + point.x / 88) * 100 + "%";
      $(id).style.top = (0.5 - point.y / 51) * 100 + "%";
    }
    if (notice < t) $("toast").textContent = "";
    audio.run(p.boost);
  }
  const lerp = 1 - Math.exp(-dt * 3.3);
  menuView += ((live ? 0 : 1) - menuView) * (reduce ? 1 : lerp);
  const m = menuView,
    u = reduce ? 0 : Math.sin(t * 0.38),
    bank = (1 - m) * clamp(-p.vx * 0.014, -0.54, 0.54) - m * 0.18;
  ship.position.set(p.x, p.y + 0.085 * u, 0);
  ship.rotation.z += (bank - ship.rotation.z) * (!t ? 1 : lerp * 1.44);
  ship.rotation.x = (1 - m) * p.vy * 0.007 - 0.035;
  ship.rotation.y = (1 - m) * -p.vx * 0.004 + m * (-0.14 + u * 0.045);
  thrust(live ? p.boost : 0.17, t);
  cam.position.set(
    p.x + ((small ? 9 : 11) + u * 1.35) * m,
    p.y + 6.1 + m * 4.9,
    T.MathUtils.lerp(cameraZ, small ? Math.max(29, 18 / cam.aspect) : 16.5, m),
  );
  cam.fov = 51 + (reduce ? 0 : p.boost * 5) * (1 - m);
  cam.updateProjectionMatrix();
  cam.lookAt(
    p.x - (small ? 1.05 : 9.2) * m,
    p.y + 4.6 - (small ? cameraZ * 0.212 : 6.75) * m,
    -3,
  );
  world(p.d, t, p.x, p.y, p.boost);
  // Project the next gate and its true radius into screen space. The guide
  // stays above the aperture and fades as the pilot reaches the hoop.
  if(live) {
    cam.updateMatrixWorld();
    const g=gates[p.next], meters=g.z-p.d;
    projection.set(g.x,g.y,g.z*-1+p.d).project(cam);
    const arc=8.7*h/((meters+cam.position.z)*Math.tan(cam.fov*Math.PI/360));
    const px=clamp((projection.x*.5+.5)*w,58,w-58);
    const py=clamp((.5-projection.y*.5)*h-arc,95,h-112);
    guide.style.left=px+"px";guide.style.top=py+"px";
    guide.style.opacity=clamp((meters-23)/37,0,1);
    guide.classList.toggle('ready',Math.hypot(g.x-p.x,g.y-p.y)<=13.5);
    guide.textContent="0"+(p.next+1)+"  /  "+Math.ceil(meters)+" m";
  }
  r.render(scene, cam);
  if ($("launch").disabled) {
    $("launch").disabled = $("watch").disabled = false;
    $("launch").textContent = "Start flight";
  }
}
requestAnimationFrame(frame);
