import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
function build(el) {
  const r = new T.WebGLRenderer({
    canvas: el.querySelector("canvas"),
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  r.toneMapping = T.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.36;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 1, 0.1, 30),
    machine = new T.Group(),
    rotor = new T.Group(),
    env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(r);
  scene.environment = pm.fromScene(env, 0.025).texture;
  pm.dispose();
  env.dispose();
  scene.add(machine);
  machine.add(rotor);
  const paint = (color, metalness = 0.5, roughness = 0.32) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const white = paint(0xe5eff9, 0.42, 0.33),
    dark = paint(0x0c1927, 0.42, 0.41),
    metal = paint(0x768899, 0.9, 0.31),
    blue = paint(0x017acb, 0.4),
    fan = paint(0x354354, 0.62, 0.38);
  function mesh(g, m, x, y, z, parent = machine) {
    let o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  const box = (w, h, d, x, y, z, m, rad = 0.025) =>
    mesh(
      rad
        ? new RoundedBoxGeometry(w, h, d, 2, rad)
        : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
    );
  box(3, 2, 1.31, 0, 0, 0, white, 0.083);
  box(3.035, 0.085, 1.345, 0, 0.97, 0, white);
  box(2.93, 0.08, 1.24, 0, -1, 0, metal);
  for (const sign of [1, -1]) {
    box(0.05, 1.55, 1.08, sign * 1.49, 0, 0, dark, 0.02);
    for (let k = 0; k < 23; k++)
      box(0.06, 1.52, 0.012, sign * 1.495, 0, -0.496 + k * 0.045, metal, 0);
    for (let k = 0; k < 4; k++)
      box(0.09, 0.024, 1.07, sign * 1.496, -0.71 + k * 0.47, metal, 0);
    box(0.16, 0.14, 1.41, sign * 1.02, -1.06, 0, metal);
    box(0.3, 0.04, 1.5, sign * 1.02, -1.13, 0, dark);
  }
  box(0.012, 1.87, 0.01, 0.655, -0.018, 0.657, metal, 0);
  box(0.655, 0.23, 0.03, 1.056, 0.58, 0.664, blue);
  let label = document.createElement("canvas");
  label.width = 440;
  label.height = 144;
  let c = label.getContext("2d");
  c.fillStyle = "#0a457b";
  c.fillRect(0, 0, 440, 144);
  c.fillStyle = "#fff";
  c.font = "italic bold 83px Arial";
  c.fillText("CoolFlow", 24, 103);
  let map = new T.CanvasTexture(label);
  map.colorSpace = T.SRGBColorSpace;
  mesh(
    new T.PlaneGeometry(0.637, 0.213),
    new T.MeshBasicMaterial({ map }),
    1.056,
    0.58,
    0.685,
  );
  box(0.29, 0.31, 0.02, 1.19, -0.4, 0.662, white);
  for (let i = 0; i < 10; i++)
    box(
      0.225 - (i % 4) * 0.026,
      0.009,
      0.008,
      1.18,
      -0.32 - i * 0.02,
      0.68,
      metal,
      0,
    );
  const cx = -0.395;
  rotor.position.set(cx, -0.018, 0.698);
  mesh(new T.CircleGeometry(0.887, 64), dark, cx, -0.018, 0.66);
  for (let i = 0; i < 6; i++) {
    const s = new T.Shape();
    s.moveTo(-0.06, 0.11);
    s.bezierCurveTo(-0.25, 0.37, -0.22, 0.86, 0.27, 0.75);
    s.quadraticCurveTo(0.41, 0.69, 0.26, 0.52);
    s.quadraticCurveTo(0.1, 0.34, 0.12, 0.07);
    s.closePath();
    const blade = mesh(
      new T.ExtrudeGeometry(s, {
        depth: 0.015,
        bevelSize: 0.014,
        bevelThickness: 0.014,
        bevelSegments: 3,
      }),
      fan,
      0,
      0,
      0,
      rotor,
    );
    blade.rotation.z = (i * Math.PI) / 3;
  }
  for (let i = 0; i < 14; i++) {
    const g = mesh(
      new T.TorusGeometry(0.184 + i * 0.054, i === 13 ? 0.033 : 0.009, 6, 72),
      i === 13 ? white : metal,
      cx,
      -0.018,
      0.789,
    );
    g.scale.z = 0.72;
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    box(
      0.017,
      0.884,
      0.02,
      cx + Math.sin(a) * 0.435,
      -0.018 + Math.cos(a) * 0.435,
      0.802,
      metal,
      0,
    ).rotation.z = -a;
  }
  const hub = mesh(
    new T.CylinderGeometry(0.18, 0.18, 0.11, 40),
    metal,
    cx,
    -0.018,
    0.788,
  );
  hub.rotation.x = Math.PI / 2;
  const bolt = new T.SphereGeometry(0.019, 10, 6);
  for (let x of [-1.38, 0.718, 1.39])
    for (let y of [-0.865, 0.83]) mesh(bolt, metal, x, y, 0.655);
  const light = new T.DirectionalLight(0xffffff, 2.3);
  light.position.set(3, 5, 6);
  scene.add(light);
  const fill = new T.DirectionalLight(0x79c5ff, 3.4);
  fill.position.set(-3, 0, -2);
  scene.add(fill);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let visible = true,
    frame,
    angle = -0.54,
    drag = null,
    t = 0,
    last = 0;
  function paintFrame(now = 0) {
    cancelAnimationFrame(frame);
    if (!reduce.matches && last) t += Math.min(0.06, (now - last) / 1000);
    last = now;
    rotor.rotation.z = -t * 2;
    machine.rotation.set(0.23, angle + Math.cos(t * 0.55) * 0.075, 0, "XYZ");
    r.render(scene, cam);
    el.classList.add("loaded");
    if (visible && !document.hidden && !reduce.matches)
      frame = requestAnimationFrame(paintFrame);
  }
  new ResizeObserver(() => {
    const w = el.clientWidth,
      h = el.clientHeight;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.position.z = Math.max(6.38, 7.75 / cam.aspect);
    cam.updateProjectionMatrix();
    paintFrame();
  }).observe(el);
  new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    paintFrame();
  }).observe(el);
  el.onpointerdown = (e) => {
    drag = { a: angle, x: e.clientX };
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (drag) {
      angle = Math.min(
        1.4,
        Math.max(-1.4, drag.a + (e.clientX - drag.x) * 0.014),
      );
      paintFrame();
    }
  };
  el.onlostpointercapture = () => (drag = null);
  el.onkeydown = (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      angle = Math.max(
        -1.4,
        Math.min(1.4, angle + (e.key === "ArrowRight" ? 0.2 : -0.2)),
      );
      paintFrame();
      e.preventDefault();
    }
  };
  document.addEventListener("visibilitychange", () => paintFrame());
  reduce.addEventListener("change", () => paintFrame());
}
try {
  build(document.querySelector(".air"));
} catch {}
