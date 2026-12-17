import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
const $ = (id) => document.getElementById(id),
  c = $("city"),
  r = new T.WebGLRenderer({ canvas: c, antialias: true }),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(48, 1, 4, 12500),
  orbit = new OrbitControls(cam, c);
r.setPixelRatio(Math.min(1.5, devicePixelRatio));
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
  mode = 1,
  night = { value: 0 },
  selected = 0,
  fly,
  show = true;
const colors = [
  ["#edf4f8", "#ffdfbd", "#132039"],
  ["#e4d6bd", "#eac099", "#152039"],
  ["#538ea3", "#558194", "#0b2035"],
  ["#817f76", "#806959", "#655139"],
  ["#8b9964", "#9d8958", "#1a342b"],
].map((l) => l.map((v) => new T.Color(v)));
scene.background = new T.Color();
scene.fog = new T.FogExp2(0xdfe4e2, 0.00041);
const basic = colors.map(() => new T.MeshBasicMaterial({ side: T.DoubleSide }));
let base = new T.Mesh(new T.PlaneGeometry(20000, 20000), basic[1]);
base.rotation.x = -Math.PI / 2;
base.position.y = -1;
scene.add(base);
function light(i) {
  night.value = [0, 0.35, 1][i];
  const art = document.createElement("canvas");
  mode = i;
  art.width = 1024;
  art.height = 512;
  let ctx = art.getContext("2d"),
    gradient = ctx.createLinearGradient(0, 0, 0, 113);
  gradient.addColorStop(0, ["#4886be", "#58749c", "#050814"][i]);
  gradient.addColorStop(0.35, ["#a7ccea", "#fdc69a", "#1b253d"][i]);
  gradient.addColorStop(1, ["#edf4f8", "#ffdfbd", "#132039"][i]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  const sun = ctx.createRadialGradient(757, 94, 0, 757, 94, 140);
  sun.addColorStop(0, "#ffffed");
  sun.addColorStop(0.086, "#fff4d8");
  sun.addColorStop(0.092, i === 2 ? "#abcaff33" : "#ffe3aa95");
  sun.addColorStop(1, "#ffffff00");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1024, 512);
  let seed = 42;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let a = 0; a < 20; a++) {
    const x = rand() * 1024,
      y = rand() * 62;
    for (let j = 0; j < 28; j++) {
      const u = x + rand() * 140,
        v = y + rand() * 9;
      let cloud = ctx.createRadialGradient(u, v, 0, u, v, 8 + rand() * 26);
      cloud.addColorStop(0, i === 2 ? "#aaaacc06" : "#fffefa17");
      cloud.addColorStop(1, "#ffffff00");
      ctx.fillStyle = cloud;
      ctx.fillRect(u - 34, v - 34, 68, 68);
    }
  }
  if (i === 2) {
    ctx.fillStyle = "#ecf5ffbd";
    for (let j = 0; j < 240; j++)
      ctx.fillRect(rand() * 1024, rand() * 116, 1, 1);
  }
  scene.background.dispose?.();
  scene.background = new T.CanvasTexture(art);
  scene.background.colorSpace = T.SRGBColorSpace;
  scene.fog.color.copy(colors[0][i]);
  basic.forEach((m, j) => m.color.copy(colors[j][i]));
  if (scene.userData.shadow)
    scene.userData.shadow.color.copy(basic[1].color).multiplyScalar(0.58);
  document
    .querySelectorAll("#times button")
    .forEach((b, j) => b.setAttribute("aria-pressed", i === j));
}
document
  .querySelectorAll("#times button")
  .forEach((b, i) => (b.onclick = () => light(i)));
light(0);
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
const mat = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: { night },
  vertexShader: `
 varying vec3 pos,N;
 void main(){pos=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,
  fragmentShader: `
 varying vec3 pos,N;uniform float night;
 float hash(vec2 v){return fract(sin(dot(v,vec2(17.13,91.7)))*39473.72);}
 void main(){
 vec3 n=normalize(N);float shade=.52+.46*abs(dot(n,normalize(vec3(.74,.44,.26))));
 float side=dot(pos.xz,vec2(-n.z,n.x));
 float block=hash(vec2(floor(dot(pos.xz,n.xz)*.5),floor(n.x*50.)));
 vec2 grid=vec2(side/3.1,pos.y/3.9);
 vec2 uv=fract(grid);
 float fade=1.-smoothstep(.22,1.4,max(fwidth(grid.x),fwidth(grid.y)));
 float glass=mix(.55,step(.1,uv.x)*step(.19,uv.y),fade);
 vec3 stone=mix(vec3(.43,.51,.58),vec3(.96,.85,.71),block);
 vec3 sky=mix(vec3(.14,.23,.33),vec3(.74,.84,.88),clamp(.26+pos.y*.002+.18*n.x+.12*sin(side*.075),0.,1.));
 float facing=abs(dot(n,normalize(cameraPosition-pos)));
 float glint=pow(1.-facing,3.);
 vec3 reflected=mix(vec3(.055,.19,.29),vec3(.52,.78,.93),clamp(.24+pos.y*.0012+.24*n.x+.15*cos(n.z*20.),0.,1.));
 reflected+=glint*vec3(.48,.4,.3)+vec3(.13,.09,.05)*smoothstep(90.,260.,pos.y);
 vec3 col=mix(stone,mix(reflected,sky,.17),glass)*shade;
 col*=.74+.26*smoothstep(0.,100.,pos.y);
 col+=vec3(.085)*step(.935,uv.y)*fade;
 if(abs(n.y)>.5)col=stone*.8;
 else {
 float lit=mix(.22,step(.64,hash(floor(grid)+block)),fade)*glass;
 col=mix(col,col*.14+lit*mix(vec3(.95,.54,.24),vec3(1.,.94,.69),block),night);
 col+=vec3(.22,.12,.05)*pow(abs(n.x),14.)*(1.-night);
 }
 if(abs(n.y)>.5)col*=1.-night*.82;
 gl_FragColor=vec4(mix(col,mix(mix(vec3(.76,.85,.91),vec3(1.,.83,.67),min(1.,night*3.)),vec3(.09,.14,.24),night),smoothstep(1200.,3550.,distance(cameraPosition,pos))),1.);
 }`,
});
let routes = [],
  traffic,
  markers = [];
const elapsed = { value: 0 };
const lake = new T.ShaderMaterial({
  side: T.DoubleSide,
  uniforms: { elapsed, night },
  vertexShader: `varying vec3 q;void main(){q=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec3 q; uniform float night;uniform float elapsed;
 void main(){vec3 V=normalize(cameraPosition-q);vec2 p=q.xz;
 float ripple=sin(p.x*.13+p.y*.15+elapsed*1.2)*sin(p.x*.033+p.y*.47+elapsed*.82)+.46*sin(p.x*.22-p.y*.23+elapsed*1.91);
 vec3 N=normalize(vec3(.065*ripple,1.,.075*sin(p.x*.38+p.y*.36+elapsed)));
 float f=pow(1.-max(dot(V,N),0.),2.1);
 float sun=pow(max(dot(V,reflect(normalize(vec3(.65,-.33,.78)),N)),0.),68.);
 vec3 color=mix(vec3(.035,.39,.49),vec3(.18,.74,.79),.45+ripple*.08);
 color=mix(color,vec3(.58,.85,.94),f*.73);
 color=mix(color,vec3(.015,.06,.15),night);
 color+=sun*vec3(1.,.79,.43)*(.7+night*.5);
 gl_FragColor=vec4(color,1.);}`,
});
function populate(data) {
  let a = [],
    shadows = [];
  for (let [h, min, pts] of data.buildings) {
    if (h <= min || pts.length < 3) continue;
    tri(pts, h, a);
    for (let j = 1; j < pts.length; j++) {
      let [x, z] = pts[j - 1],
        [u, v] = pts[j];
      if (x === u && v === z) continue;
      if (h > 14 && min < 2 && Math.hypot(x, z) < 2300) {
        let dx = h * 0.66,
          dz = h * 0.32;
        shadows.push(
          x,
          0.12,
          z,
          u,
          0.12,
          v,
          u + dx,
          0.12,
          v + dz,
          x,
          0.12,
          z,
          u + dx,
          0.12,
          v + dz,
          x + dx,
          0.12,
          z + dz,
        );
      }
      a.push(x, min, z, x, h, z, u, h, v, x, min, z, u, h, v, u, min, v);
    }
  }
  mesh(a, mat, true);
  const shadowMat = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    color: basic[1].color.clone().multiplyScalar(0.58),
  });
  mesh(shadows, shadowMat);
  scene.userData.shadow = shadowMat;
  for (let [name, i] of [
    ["water", 2],
    ["park", 4],
  ]) {
    let p = [];
    for (let pts of data[name]) if (pts.length > 2) tri(pts, 0.3, p);
    mesh(p, i === 2 ? lake : basic[i]);
  }
  let road = [];
  for (let [w, pts] of data.roads) {
    for (let i = 1; i < pts.length; i++) {
      let [x, z] = pts[i - 1],
        [u, v] = pts[i],
        len = Math.hypot(u - x, v - z);
      if (!len) continue;
      let dx = (((v - z) * w) / len) * 0.5,
        dz = (((x - u) * w) / len) * 0.5;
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
  mesh(road, basic[3]);
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(routes.length * 3), 3),
  );
  traffic = new T.Points(
    geo,
    new T.PointsMaterial({ color: 0xffdf94, size: 4 }),
  );
  traffic.frustumCulled = false;
  scene.add(traffic);
  $("loading").hidden = true;
}
function resize() {
  r.setSize(c.clientWidth, c.clientHeight, false);
  cam.aspect = c.clientWidth / c.clientHeight;
  cam.updateProjectionMatrix();
}
window.onresize = resize;
resize();
const wide = () => innerWidth > 720;
function go(i, instant = false) {
  document
    .querySelectorAll(".homes article")
    .forEach((v, j) => (v.dataset.active = String(i === j)));
  selected = i;
  let [x, h, z] = points[i],
    dist = wide() ? 1 : 1.23;
  let eye = new T.Vector3(
      x + (i === 0 ? 1030 : 520) * dist,
      h * 0.58 + 260,
      z + (i === 0 ? 940 : 550) * dist,
    ),
    aim = new T.Vector3(x, h * 0.38, z);
  if (i === 0) {
    aim.x += 145;
    aim.z -= 85;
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
orbit.addEventListener("start", () => {
  fly = null;
  stop();
});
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
const plane = new T.Group();
scene.add(plane);
for (const [w, h, d, x, y, z] of [
  [32, 2, 2, 0, 0, 0],
  [7, 0.65, 30, -2, 0, 0],
  [4, 5, 0.6, -13, 2, 0],
  [6, 0.6, 11, -12, 0, 0],
]) {
  let piece = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshBasicMaterial({ color: 0xf2f2eb }),
  );
  piece.position.set(x, y, z);
  plane.add(piece);
}
let last = 0;
function animate(t) {
  requestAnimationFrame(animate);
  if (t - last < 30) return;
  last = t;
  elapsed.value = t * 0.001;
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
  plane.position.set(-3000 + ((t * 0.048) % 5200), 610, -1330);
  orbit.update();
  cam.updateMatrixWorld();
  if (traffic) {
    let p = traffic.geometry.attributes.position;
    routes.forEach(([x, z, u, v, len], i) => {
      let k = ((t * 0.016) / len + i * 0.618) % 1;
      p.setXYZ(i, x + k * u, 2, z + k * v);
    });
    p.needsUpdate = true;
  }
  markers.forEach((m, i) => {
    let v = new T.Vector3(...points[i]);
    v.y *= i ? 0.95 : 0.86;
    v.project(cam);
    m.hidden =
      !show ||
      v.z > 1 ||
      Math.abs(v.x) > 0.94 ||
      Math.abs(v.y) > 0.96 ||
      (!wide() && i !== selected);
    m.style.left =
      Math.max(
        76,
        Math.min(c.clientWidth - 76, ((v.x + 1) * c.clientWidth) / 2),
      ) + "px";
    m.style.top = Math.max(40, ((1 - v.y) * c.clientHeight) / 2) + "px";
  });
  r.render(scene, cam);
}
fetch("/dubai.json")
  .then((res) => res.json())
  .then((data) => {
    populate(data);
    requestAnimationFrame(animate);
  })
  .catch((e) => {
    $("loading").textContent = "3D map unavailable. Property links below.";
    console.error(e);
  });
