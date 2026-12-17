import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
const el = document.getElementById("orb"),
  canvas = el.querySelector("canvas"),
  reduce = matchMedia("(prefers-reduced-motion: reduce)");
function init() {
  const r = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.21;
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(34, 1, 0.1, 55),
    core = new THREE.Group();
  const env = new RoomEnvironment(),
    pm = new THREE.PMREMGenerator(r);
  scene.environment = pm.fromScene(env, 0.035).texture;
  pm.dispose();
  env.dispose();
  scene.environmentIntensity = 0.94;
  cam.position.z = 9.1;
  scene.add(core);
  const V = THREE.Vector3,
    T = Math.PI * 2;
  function point(t) {
    return new V(
      Math.cos(t) * 2.61,
      Math.sin(2 * t) * 1.12,
      Math.sin(t) * 0.83 + 0.19 * Math.cos(t * 3),
    );
  }
  function pos(t, off, z) {
    const p = point(t),
      u = point(t + 0.001)
        .sub(p)
        .normalize(),
      a = new V(-u.y, u.x, 0).normalize().applyAxisAngle(u, t * 1.5 + 0.24),
      b = u.clone().cross(a);
    return p.addScaledVector(a, off).addScaledVector(b, z);
  }
  const mat = (hex, metal = 0.65, rough = 0.23, em = 0x000000) =>
    new THREE.MeshPhysicalMaterial({
      color: hex,
      metalness: metal,
      roughness: rough,
      clearcoat: 1,
      clearcoatRoughness: 0.16,
      emissive: em,
      side: THREE.DoubleSide,
    });
  const mats = [
    mat(0xd9e2ff, 0.86, 0.2),
    mat(0x4238ef, 0.58, 0.2, 0x140975),
    mat(0x8d51f4, 0.35, 0.17, 0x180442),
    mat(0xcdf7ff, 0.3, 0.18, 0x1664b0),
    mat(0x142047, 0.82, 0.27),
  ];
  function band(w, off, z, depth, m) {
    const geo = new THREE.BufferGeometry(),
      pts = [],
      idx = [],
      N = 288,
      K = 12;
    for (let i = 0; i <= N; i++) {
      const t = (T * i) / N;
      for (let j = 0; j <= K; j++) {
        const an = (j * T) / K,
          c = Math.cos(an),
          s = Math.sin(an),
          pp = pos(
            t,
            off + w * Math.sign(c) * Math.pow(Math.abs(c), 0.56),
            z + depth * Math.sign(s) * Math.pow(Math.abs(s), 0.56),
          );
        pts.push(...pp.toArray());
        if (i < N && j < K) {
          let a = i * (K + 1) + j,
            b = a + K + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    core.add(new THREE.Mesh(geo, mats[m]));
  }
  for (const sign of [-1, 1]) {
    band(0.083, 0.39 * sign, 0, 0.067, 0);
    band(0.086, 0.21 * sign, 0, 0.053, 1);
    band(0.012, 0.518 * sign, 0, 0.012, 2);
    for (let i = -3; i <= 3; i++)
      band(0.005, (0.39 + i * 0.019) * sign, 0.068 * sign, 0.006, 4);
    band(0.014, 0.103 * sign, 0, 0.014, 3);
  }
  band(0.077, 0, 0, 0.088, 2);
  const sparks = [];
  const ball = new THREE.SphereGeometry(1, 16, 12);
  for (let k = 0; k < 36; k++) {
    const dot = new THREE.Mesh(ball, k % 6 === 0 ? mats[3] : mats[0]);
    core.add(dot);
    sparks.push(dot);
  }
  const vertices = [];
  for (let i = 0; i < 650; i++) {
    let a = 31 * i,
      b = i % 13,
      d = 2.3 + Math.sin(i * 31.5) * 1.46;
    vertices.push(Math.cos(a) * d, Math.sin(a) * d * 0.72, Math.sin(b) * 1.3);
  }
  const dust = new THREE.Points(
    new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.Float32BufferAttribute(vertices, 3),
    ),
    new THREE.PointsMaterial({
      size: 0.012,
      color: 0xc1daff,
      transparent: true,
      opacity: 0.63,
    }),
  );
  core.add(dust);
  for (let [x, y, z, c, p] of [
    [1, 4, 5, 0xc0dcff, 3],
    [-5, 1, 1, 0x7761ff, 5],
    [3, -3, 2, 0x45c6ff, 3],
  ]) {
    const l = new THREE.DirectionalLight(c, p);
    l.position.set(x, y, z);
    scene.add(l);
  }
  let frame,
    t = 0,
    prev = 0,
    hoverX = 0,
    hoverY = 0,
    visible = true,
    paused = reduce.matches;
  function render(now = 0) {
    cancelAnimationFrame(frame);
    let dt = prev ? Math.min(0.055, (now - prev) / 1000) : 0;
    prev = now;
    if (!paused) t += dt;
    core.rotation.x = 0.13 + Math.cos(t * 0.53) * 0.14 + hoverY;
    core.rotation.y = -0.16 + 0.2 * Math.sin(t * 0.32) + hoverX;
    core.rotation.z = 0.31 + 0.035 * Math.sin(t);
    sparks.forEach((obj, i) => {
      let a = t * 0.58 + i * 1.0472 + Math.floor(i / 6) * 0.016;
      obj.position.copy(pos(a, 0, 0.146));
      obj.scale.setScalar(0.058 / (1 + 0.46 * Math.floor(i / 6)));
    });
    dust.rotation.z = t * 0.018;
    r.render(scene, cam);
    el.classList.add("ready");
    if (!paused && visible && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  new ResizeObserver(() => {
    let w = el.clientWidth,
      h = el.clientHeight;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.position.z = Math.max(8.2, 11.15 / cam.aspect);
    cam.updateProjectionMatrix();
    render();
  }).observe(el);
  new IntersectionObserver((e) => {
    visible = e[0].isIntersecting;
    render();
  }).observe(el);
  document.addEventListener("visibilitychange", () => render());
  el.addEventListener("pointermove", (e) => {
    if (paused || e.pointerType === "touch") return;
    const d = el.getBoundingClientRect();
    hoverX = ((e.clientX - d.left) / d.width - 0.5) * 0.62;
    hoverY = ((e.clientY - d.top) / d.height - 0.5) * 0.51;
  });
  el.addEventListener("pointerleave", () => {
    hoverX = hoverY = 0;
  });
  const btn = el.querySelector("button");
  function label() {
    btn.textContent = paused ? "Play motion" : "Pause motion";
  }
  label();
  btn.hidden = false;
  btn.onclick = () => {
    paused = !paused;
    label();
    render();
  };
  reduce.addEventListener("change", () => {
    paused = reduce.matches;
    label();
    render();
  });
}
try {
  init();
} catch {
  canvas.hidden = true;
}
