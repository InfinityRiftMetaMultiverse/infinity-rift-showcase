import {
  foliage,
  city as mat,
  lake,
  ground,
  asphalt,
  night,
  time as elapsed,
  illuminate,
  changeLight,
  addSky,
} from "./atmosphere.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
const $ = (id) => document.getElementById(id),
  c = $("city"),
  r = new T.WebGLRenderer({ canvas: c, antialias: true }),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(48, 1, 4, 12500),
  orbit = new OrbitControls(cam, c);
r.setPixelRatio(Math.min(1.65, devicePixelRatio));
orbit.maxPolarAngle = 1.49;
orbit.minDistance = 180;
orbit.maxDistance = 3350;
orbit.enablePan = false;
const points = [
    [0, 828, 0],
    [482, 307, 331],
    [347, 192, -291],
  ],
  locations = ["Burj Khalifa", "Address Downtown", "Address Dubai Mall"],
  urls = [
    "https://www.propertyfinder.ae/en/plp/rent/apartment-for-rent-dubai-downtown-dubai-burj-khalifa-187327945.html",
    "https://www.propertyfinder.ae/en/plp/rent/apartment-for-rent-dubai-downtown-dubai-burj-lake-hotel-the-address-downtown-187787239.html",
    "https://www.propertyfinder.ae/en/plp/rent/apartment-for-rent-dubai-downtown-dubai-the-address-dubai-mall-186890856.html",
  ];
const listings = [
  [349999, "2 beds · 3 baths · 1,778 ft²", "Unfurnished"],
  [110000, "Studio · 1 bath · 519 ft²", "Furnished"],
  [120000, "Studio · 1 bath · 551 ft²", "Furnished"],
];
let tour = 0,
  selected = 0,
  fly,
  show = true;
let towerMesh, waterMesh;
const floor = new T.Mesh(new T.PlaneGeometry(24000, 24000), ground);
floor.geometry.rotateX(-Math.PI / 2);
scene.userData.floor = floor;
scene.add(floor);
addSky(scene);
function light(i) {
  changeLight(i);
  document
    .querySelectorAll("#times button")
    .forEach((b, j) => b.setAttribute("aria-pressed", i === j));
}
document
  .querySelectorAll("#times button")
  .forEach((b, i) => (b.onclick = () => light(i)));
light(1);
function mesh(p, m, normal = false) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  if (normal) geo.computeVertexNormals();
  let o = new T.Mesh(geo, m);
  scene.add(o);
  return o;
}
function tri(pts, y, a) {
  const path = pts.map((p) => new T.Vector2(...p));
  for (let face of T.ShapeUtils.triangulateShape(path, []))
    for (let i of face) a.push(path[i].x, y, path[i].y);
}
let routes = [],
  traffic,
  markers = [];
function populate(data) {
  let a = [],
    attrs = [],
    seed = 24;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paint = document.createElement("canvas");
  const resolution = innerWidth < 740 ? 1024 : 2048;
  paint.width = paint.height = resolution;
  const ctx = paint.getContext("2d");
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, resolution, resolution);
  ctx.translate(resolution / 2, resolution / 2);
  ctx.scale(resolution / 4400, resolution / 4400);
  ctx.lineJoin = "round";
  const path = (pts) => {
    ctx.beginPath();
    ctx.moveTo(...pts[0]);
    for (let j = 1; j < pts.length; j++) ctx.lineTo(...pts[j]);
  };
  for (let pts of data.park) {
    path(pts);
    ctx.fillStyle = "#00e600";
    ctx.fill();
  }
  for (let pts of data.water) {
    path(pts);
    ctx.strokeStyle = "#008751";
    ctx.lineWidth = 27;
    ctx.stroke();
    ctx.strokeStyle = "#001afa";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  const seen = new Set();
  for (let [h, min, pts] of data.buildings) {
    if (h <= min || pts.length < 3) continue;
    const [bx, bz] = pts[0],
      d = Math.hypot(bx, bz);
    if ((d > 4020 && h < 45) || d > 4800) continue;
    const id = [h, min, pts.length, ...pts[0], ...pts[1]].join(",");
    if (seen.has(id)) continue;
    seen.add(id);
    if (d < 2150 && min < 4) {
      path(pts);
      ctx.strokeStyle = "#521500";
      ctx.lineWidth = 27;
      ctx.stroke();
      ctx.strokeStyle = "#ac0900";
      ctx.lineWidth = 8;
      ctx.stroke();
    }
    const start = a.length;
    tri(pts, h, a);
    for (let j = 1; j < pts.length; j++) {
      let [x, z] = pts[j - 1],
        [u, v] = pts[j];
      if (x === u && v === z) continue;
      a.push(x, min, z, x, h, z, u, h, v, x, min, z, u, h, v, u, min, v);
    }
    const tint = rng();
    for (let k = start; k < a.length; k += 3) attrs.push(tint, h);
  }
  towerMesh = mesh(a, mat, true);
  towerMesh.geometry.setAttribute(
    "building",
    new T.Float32BufferAttribute(attrs, 2),
  );
  let water = [];
  for (let pts of data.water) if (pts.length > 2) tri(pts, 0.3, water);
  waterMesh = mesh(water, lake);
  const trees = [];
  // Abstracted aerial tree crowns by road verges. Static mesh totals one draw call.
  const crown = new T.IcosahedronGeometry(1, 0).attributes.position;
  function plant(x, z) {
    const radius = 2.1 + rng() * 2.1;
    const high = radius + 1.25 + rng() * 1.75;
    for (let j = 0; j < crown.count; j++)
      trees.push(
        x + crown.getX(j) * radius,
        high + crown.getY(j) * radius,
        z + crown.getZ(j) * radius,
      );
    ctx.beginPath();
    ctx.fillStyle = "#54a400";
    ctx.arc(x, z, radius * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  let road = [],
    stripe = [];
  for (let [w, pts] of data.roads) {
    if (w >= 7 && Math.hypot(...pts[0]) < 1850) {
      path(pts);
      ctx.lineWidth = w + 10;
      ctx.strokeStyle = "#151679";
      ctx.stroke();
    }
    let uvStart = 0;
    for (let i = 1; i < pts.length; i++) {
      let [x, z] = pts[i - 1],
        [u, v] = pts[i],
        len = Math.hypot(u - x, v - z);
      if (!len) continue;
      let dx = (((v - z) * w) / len) * 0.5,
        dz = (((x - u) * w) / len) * 0.5;
      if (
        w >= 5 &&
        w <= 10 &&
        len > 11 &&
        Math.hypot(x, z) < 1260 &&
        rng() > 0.26
      ) {
        const sign = rng() < 0.5 ? -1 : 1;
        for (let off = 7; off < len - 2; off += 10 + rng() * 4)
          plant(
            x + ((u - x) * off) / len + dx * sign * 1.88,
            z + ((v - z) * off) / len + dz * sign * 1.88,
          );
      }
      stripe.push(
        -1,
        uvStart,
        1,
        uvStart,
        1,
        uvStart + len,
        -1,
        uvStart,
        1,
        uvStart + len,
        -1,
        uvStart + len,
      );
      uvStart += len;
      road.push(
        x - dx,
        0.5,
        z - dz,
        x + dx,
        0.5,
        z + dz,
        u + dx,
        0.5,
        v + dz,
        x - dx,
        0.5,
        z - dz,
        u + dx,
        0.5,
        v + dz,
        u - dx,
        0.5,
        v - dz,
      );
      if (w >= 7 && len > 30 && Math.hypot(x, z) < 1800)
        routes.push([x, z, u - x, v - z, len]);
    }
  }
  mesh(trees, foliage, true);
  const streets = mesh(road, asphalt);
  streets.geometry.setAttribute(
    "stripe",
    new T.Float32BufferAttribute(stripe, 2),
  );
  const atlas = new T.CanvasTexture(paint);
  atlas.flipY = false;
  ground.uniforms.atlas.value = atlas;
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(routes.length * 3), 3),
  );
  traffic = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { night },
      transparent: true,
      depthWrite: false,
      vertexShader: `void main(){ vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(3200./-v.z,1.,11.);}`,
      fragmentShader: `uniform float night;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.84,.58,(1.-smoothstep(.05,.5,d))*(.48+.52*night));}`,
    }),
  );
  traffic.frustumCulled = false;
  scene.add(traffic);
}
function resize() {
  r.setSize(c.clientWidth, c.clientHeight, false);
  cam.aspect = c.clientWidth / c.clientHeight;
  cam.updateProjectionMatrix();
}
window.onresize = resize;
resize();
const wide = () => innerWidth > 740;
function go(i, instant = false) {
  document
    .querySelectorAll(".homes article")
    .forEach((v, j) => (v.dataset.active = String(i === j)));
  selected = i;
  let [x, h, z] = points[i],
    dist = wide() ? 1 : 1.09;
  let eye = new T.Vector3(
      x + (i === 0 ? 705 : 520) * dist,
      i === 0 ? 565 : h * 0.45 + 203,
      z + (i === 0 ? 1175 : 550) * dist,
    ),
    aim = new T.Vector3(x, h * 0.44, z);
  if (i === 0) {
    aim.x += wide() ? 54 : 10;
    aim.z -= 65;
  }
  fly = {
    eye,
    aim,
    p: cam.position.clone(),
    t: orbit.target.clone(),
    start: performance.now(),
    ms:
      instant || matchMedia("(prefers-reduced-motion:reduce)").matches
        ? 0
        : tour
          ? 2400
          : 1250,
  };
  $("name").textContent = locations[i];
  $("price").textContent =
    "AED " + listings[i][0].toLocaleString("en-US") + " / year";
  $("facts").textContent = listings[i][1] + " · " + listings[i][2];
  $("source").href = urls[i];
  markers.forEach((m, j) => m.setAttribute("aria-pressed", i === j));
  document
    .querySelectorAll("#options button")
    .forEach((m, j) => m.setAttribute("aria-pressed", i === j));
}
function stop() {
  tour = 0;
  fly = null;
  $("tour").textContent = "Fly through";
  orbit.autoRotate = false;
}
$("tour").onclick = () => {
  if (tour) return stop();
  go(0);
  tour = performance.now();
  $("tour").textContent = "Stop flight";
  orbit.autoRotate = !matchMedia("(prefers-reduced-motion:reduce)").matches;
  orbit.autoRotateSpeed = 0.72;
  light(0);
};
document.querySelectorAll("[data-fly]").forEach((b) => {
  b.hidden = false;
  b.onclick = () => {
    stop();
    show = true;
    $("labels").textContent = "Hide pins";
    go(+b.dataset.fly);
    $("stage").scrollIntoView({
      block: "center",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  };
});
orbit.addEventListener("start", stop);
locations.forEach((l, i) => {
  let b = document.createElement("button");
  b.textContent = l;
  b.onclick = () => {
    stop();
    go(i);
  };
  $("options").append(b);
  let m = b.cloneNode(true);
  m.className = "pin";
  m.onclick = () => {
    stop();
    go(i);
  };
  $("stage").append(m);
  markers.push(m);
});
$("labels").onclick = () => {
  show = !show;
  $("labels").textContent = show ? "Hide pins" : "Show pins";
};
$("reset").onclick = () => {
  stop();
  go(0);
};
go(0, true);
let onscreen = true,
  failed = false,
  changed = true,
  firstFrame = true;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
new IntersectionObserver((entries) => {
  onscreen = entries[0].isIntersecting;
  if (onscreen) changed = true;
  else if (tour) stop();
}).observe(c);
orbit.addEventListener("change", () => (changed = true));
document.addEventListener("click", () => (changed = true));
document.addEventListener("visibilitychange", () => {
  if (document.hidden && tour) stop();
});
window.addEventListener("resize", () => (changed = true));
let last = 0;
function animate(t) {
  if (failed) return;
  requestAnimationFrame(animate);
  if (!onscreen || document.hidden) {
    if (tour) stop();
    return;
  }
  if (!changed && !tour && !fly && (reduced.matches || t - last < 75)) return;
  if (t - last < 25) return;
  const delta = Math.min(0.1, (t - last) * 0.001);
  last = t;
  elapsed.value = reduced.matches ? 0 : t * 0.001;
  if (tour) {
    let step = Math.floor((t - tour) / 6550);
    if (step >= 3) stop();
    else if (step >= 0 && step !== selected) {
      go(step);
      light(step);
    }
  }
  if (fly) {
    let k = fly.ms ? Math.min(1, (t - fly.start) / fly.ms) : 1;
    k = k * k * (3 - 2 * k);
    cam.position.lerpVectors(fly.p, fly.eye, k);
    orbit.target.lerpVectors(fly.t, fly.aim, k);
    if (k >= 1) fly = null;
  }

  orbit.update(delta);
  cam.updateMatrixWorld();
  if (traffic) {
    let p = traffic.geometry.attributes.position;
    routes.forEach(([x, z, u, v, len], i) => {
      let k = ((elapsed.value * 16) / len + i * 0.618) % 1;
      p.setXYZ(i, x + k * u, 2, z + k * v);
    });
    p.needsUpdate = true;
  }
  const placed = [];
  const order = [selected, ...[0, 1, 2].filter((i) => i !== selected)];
  order.forEach((i) => {
    const m = markers[i];
    let v = new T.Vector3(...points[i]);
    v.y *= i === 2 ? 1.26 : i === 1 ? 0.995 : 0.85;
    v.project(cam);
    m.hidden =
      !show ||
      v.z > 1 ||
      Math.abs(v.x) > 0.94 ||
      Math.abs(v.y) > 0.96 ||
      (!wide() && i !== selected) ||
      (!!i && wide() && i !== selected && v.x < -0.42 && v.y < 0.12);
    if (m.hidden) return;
    const width = c.clientWidth;
    const x = Math.max(76, Math.min(width - 76, ((v.x + 1) * width) / 2));
    const offset = i === 0 && x < width - 132 && x > 56;
    m.classList.toggle("offset", offset);
    const center = offset ? x + 78 : x;
    let top = Math.max(43, ((1 - v.y) * c.clientHeight) / 2);
    // Resolve screen-space overlaps without displacing the selected pin.
    for (const [px, py] of placed) {
      if (Math.abs(center - px) < 144 && Math.abs(top - py) < 43) top = py - 45;
    }
    if (
      top < 34 ||
      placed.some(
        ([px, py]) => Math.abs(center - px) < 144 && Math.abs(top - py) < 39,
      )
    ) {
      m.hidden = true;
      return;
    }
    placed.push([center, top]);
    m.style.left = x + "px";
    m.style.top = top + "px";
  });
  illuminate(r, scene, cam, towerMesh, waterMesh, changed);
  changed = false;
  r.render(scene, cam);
  if (firstFrame) {
    $("loading").hidden = true;
    firstFrame = false;
  }
}
function unavailable(reason) {
  failed = true;
  stop();
  $("reason").textContent = reason;
  document.documentElement.removeAttribute("data-map");
}
c.addEventListener("webglcontextlost", () => {
  unavailable("The 3D view lost its graphics connection.");
});
fetch("/dubai.json")
  .then((res) => {
    if (!res.ok) throw new Error("Map request failed");
    return res.json();
  })
  .then((data) => {
    if (failed) return;
    populate(data);
    requestAnimationFrame(animate);
  })
  .catch(() => unavailable("The 3D map data could not load."));
