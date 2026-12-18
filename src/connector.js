import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
const $ = (id) => document.getElementById(id),
  canvas = $("part"),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(32, 1, 0.1, 400),
  r = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  }),
  orbit = new OrbitControls(cam, canvas);
r.setPixelRatio(Math.min(2, devicePixelRatio));
r.toneMapping = T.ACESFilmicToneMapping;
r.toneMappingExposure = 1.35;
scene.environment = new T.PMREMGenerator(r).fromScene(
  new RoomEnvironment(),
  0.04,
).texture;
orbit.enablePan = false;
orbit.minDistance = 7;
orbit.maxDistance = 230;
const key = new T.DirectionalLight(0xfff1db, 3);
key.position.set(3, 10, 6);
scene.add(key);
const body = new T.MeshStandardMaterial({
    color: 0x283443,
    roughness: 0.35,
    metalness: 0.32,
  }),
  gold = new T.MeshStandardMaterial({
    color: 0xffb747,
    metalness: 0.92,
    roughness: 0.24,
  }),
  red = new T.MeshStandardMaterial({ color: 0xff5026, roughness: 0.36 }),
  group = new T.Group();
scene.add(group);
const cfg = [
  ["pins", "Pins", 2, 32, 1, 12],
  ["rows", "Rows", 1, 2, 1, 2],
  ["pitch", "Pitch · mm", 1, 4, 0.01, 2.54],
  ["width", "Pin · mm", 0.3, 1.2, 0.01, 0.64],
];
$("fields").innerHTML = cfg
  .map(
    ([id, l, min, max, step, v]) =>
      "<label>" +
      l +
      '<input type="number" id="' +
      id +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      v +
      '"></label>',
  )
  .join("");
let spec,
  size,
  split = false,
  topView = false,
  scad,
  svg,
  plan = false,
  backup,
  dirty = false;

function mode(show) {
  plan = show;
  $("plan").setAttribute("aria-pressed", show);
  $("drawing").hidden = !show;
  canvas.style.visibility = show ? "hidden" : "visible";
  $("home").setAttribute("aria-pressed", !show && !topView);
  $("top").setAttribute("aria-pressed", !show && topView);
}
function dimensionSheet(w, h, points, hole, width, pitch, pass) {
  const scale = Math.min(510 / w, 196 / h),
    a = w * scale,
    b = h * scale,
    x = (720 - a) / 2,
    y = (374 - b) / 2;
  const accent = pass ? "#8ce9d2" : "#ff946c";
  const rings = points
    .map(([u, v], i) => {
      const size = width * scale,
        opening = hole * scale;
      return `<g transform="translate(${360 + u * scale} ${187 + v * scale})"><rect x="${-opening / 2}" y="${-opening / 2}" width="${opening}" height="${opening}" stroke="${accent}" fill="none"/><rect fill="${i === 0 ? "#ffe0a4" : "#a7c6d9"}" x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}"/></g>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 430" role="img" aria-label="Dimensioned header, top view"><defs><pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="#283645"/></pattern></defs>
 <rect width="720" height="430" fill="#101721" rx="16"/><rect width="720" height="430" fill="url(#grid)"/>
 <g fill="#d3e0ea" font-family="monospace" text-anchor="middle" font-size="18"><text x="360" y="36" fill="${accent}">PLAN   /   ${points.length} CONTACTS   /   mm</text>
 <rect x="${x}" y="${y}" width="${a}" height="${b}" rx="4" stroke="white" stroke-width="2" fill="#1e2b3a"/>${rings}
 <path stroke="${accent}" stroke-width="1.5" d="M${x} ${y + b + 5} V330 M${x + a} ${y + b + 5} V330 M${x} 319 H${x + a} M${x - 5} ${y} H62 M${x - 5} ${y + b} H62 M72 ${y} V${y + b}" fill="none"/>
 <text x="360" y="345">${w.toFixed(2)}</text><text transform="translate(56 187) rotate(-90)">${h.toFixed(2)}</text>
 <text x="360" y="384" fill="#ffdfa4">Pitch ${pitch.toFixed(2)}  ·  Pin ${width.toFixed(2)}  ·  Hole ${hole.toFixed(2)}</text>
 <text x="360" y="412" font-size="15">INFINITY RIFT   /   CONCEPT   /   DO NOT SCALE</text></g></svg>`;
}
function camera() {
  const d = (size * 2.15) / Math.min(1, cam.aspect);
  cam.position
    .copy(topView ? new T.Vector3(0, 1, 0.00001) : new T.Vector3(0.54, 0.74, 1))
    .normalize()
    .multiplyScalar(d);
  orbit.maxDistance = d * 3;
  orbit.target.set(0, split ? 1 : 0, 0);
  orbit.update();
}
function render() {
  r.render(scene, cam);
}
orbit.addEventListener("change", render);
function draw() {
  const [pins, rows, pitch, width] = cfg.map(([id]) => $(id).valueAsNumber),
    cols = pins / rows,
    hole = width + 0.1,
    web = pitch - hole;
  const invalid = cfg.find(([id]) => !$(id).value || !$(id).validity.valid);
  const error = invalid
    ? invalid[1] +
      " must be " +
      invalid[2] +
      "–" +
      invalid[3] +
      " in steps of " +
      invalid[4] +
      "."
    : !Number.isInteger(cols)
      ? "Use an equal number of pins in each row."
      : "";
  const pass = !error && web >= 0.4 - 1e-8;
  $("svg").disabled = $("json").disabled = $("cad").disabled = !pass || dirty;
  $("status").className = "status" + (dirty ? " pending" : pass ? "" : " bad");
  $("status").textContent = dirty
    ? "Preview only. Generate a valid model to check spacing and enable exports."
    : error ||
      (pass ? "Spacing passes" : "Spacing conflict") +
        " · " +
        web.toFixed(2) +
        " mm between holes. " +
        (pass
          ? "Minimum 0.40 mm."
          : "Increase pitch to at least " + (hole + 0.4).toFixed(2) + " mm.");
  group.visible = !error;
  if (error) {
    $("drawing").replaceChildren();
    $("dim").textContent = "Check dimensions";
    render();
    return;
  }
  const w = (cols - 1) * pitch + 3,
    h = (rows - 1) * pitch + 3;
  spec = { pins, rows, pitch_mm: pitch, pin_width_mm: width };
  size = Math.max(w, split ? 18 : 12);
  $("dim").textContent =
    cols +
    " × " +
    rows +
    "   /   " +
    w.toFixed(2) +
    " × " +
    h.toFixed(2) +
    " × 3 mm";
  const disposed = new Set();
  group.children.forEach((o) => disposed.add(o.geometry));
  disposed.forEach((g) => g.dispose());
  group.clear();
  const shape = new T.Shape();
  shape.moveTo(-w / 2, -h / 2);
  shape.lineTo(w / 2, -h / 2);
  shape.lineTo(w / 2, h / 2);
  shape.lineTo(-w / 2, h / 2);
  shape.closePath();
  const pin = new RoundedBoxGeometry(width, 10, width, 3, 0.055),
    points = [];
  for (let i = 0; i < pins; i++) {
    const x = ((i % cols) - (cols - 1) / 2) * pitch,
      z = (Math.floor(i / cols) - (rows - 1) / 2) * pitch;
    points.push([+x.toFixed(4), +z.toFixed(4)]);
    if (web > 0.09) {
      const a = hole / 2,
        path = new T.Path();
      path.moveTo(x - a, -z - a);
      path.lineTo(x - a, -z + a);
      path.lineTo(x + a, -z + a);
      path.lineTo(x + a, -z - a);
      path.closePath();
      shape.holes.push(path);
    }
    const contact = new T.Mesh(pin, pass ? gold : red);
    contact.position.set(x, split ? 5.8 : 0.7, z);
    group.add(contact);
  }
  svg = dimensionSheet(w, h, points, hole, width, pitch, pass);
  $("drawing").innerHTML = svg;
  const rail = new T.ExtrudeGeometry(shape, {
    depth: 2.94,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
  });
  rail.rotateX(-Math.PI / 2);
  rail.translate(0, split ? -5 : -1.47, 0);
  group.add(new T.Mesh(rail, body));
  scad =
    "// Concept dimensions in mm. Engineering review required.\npoints=" +
    JSON.stringify(points) +
    ';\ncolor("SlateGray") difference(){cube([' +
    w +
    "," +
    h +
    ",3],center=true);for(p=points)translate([p[0],p[1],0])cube([" +
    hole +
    "," +
    hole +
    ',4],center=true);}\ncolor("Gold") for(p=points)translate([p[0],p[1],0.7])cube([' +
    width +
    "," +
    width +
    ",10],center=true);";
  if (dirty) $("dim").textContent = "Last generated model · Draft pending";
  camera();
  render();
}
function syncBrief() {
  const [n, rows, pitch, pin] = cfg.map(([id]) => $(id).valueAsNumber);
  if ([n, rows, pitch, pin].every(Number.isFinite))
    $("brief").value =
      n +
      " pins in " +
      rows +
      " row" +
      (rows === 1 ? "" : "s") +
      ", " +
      pitch +
      " mm pitch, " +
      pin +
      " mm square pins";
}
function apply(values) {
  dirty = false;
  cfg.forEach(([id], i) => ($(id).value = values[i]));
  $("error").textContent = "";
  syncBrief();
  draw();
}
$("brief").oninput = () => {
  dirty = true;
  $("error").textContent =
    "Draft pending. Generate the model to enable export.";
  draw();
};
$("build").onclick = () => {
  const q = $("brief")
    .value.toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:please )?(?:make|design|build|create) (?:a |an )?/, "")
    .replace(/\bone\b/g, "1")
    .replace(/\btwo\b/g, "2")
    .replace(/×/g, "x");
  const m = q.match(
    /^(?:(\d+)[ -]pins?(?: (?:header|connector))? (?:in|across) (\d+) rows?|(\d+)\s*x\s*(\d+)(?: (?:header|connector|pins?))?)(?:,? (?:with |at )?)(\d*\.?\d+)\s*mm pitch(?:,? (?:and )?)(\d*\.?\d+)\s*mm (?:square )?pins?\.?$/,
  );
  if (!m) {
    dirty = true;
    $("error").textContent =
      "Model unchanged. Include the pin layout, pitch and pin width in mm. Try the example below.";
    draw();
    return;
  }
  const n = m[1] ? +m[1] : m[3] * m[4];
  apply([n, +(m[2] || m[3]), +m[5], +m[6]]);
};
$("fields").oninput = () => {
  dirty = false;
  $("error").textContent = "";
  syncBrief();
  draw();
};
$("conflict").onclick = () => {
  if (!backup)
    backup = {
      text: $("brief").value,
      values: cfg.map(([id]) => $(id).value),
      dirty,
    };
  $("undo").hidden = false;
  apply([12, 2, 1, 0.8]);
};
$("undo").onclick = () => {
  if (!backup) return;
  const snap = backup;
  backup = null;
  $("undo").hidden = true;
  apply(snap.values);
  $("brief").value = snap.text;
  if (snap.dirty) $("brief").oninput();
};
$("split").onclick = () => {
  mode(false);
  split = !split;
  $("split").setAttribute("aria-pressed", split);
  $("split").textContent = split ? "Assemble" : "Explode";
  draw();
};
$("plan").onclick = () => mode(!plan);
$("top").onclick = () => {
  topView = true;
  mode(false);
  camera();
  render();
};
$("home").onclick = () => {
  topView = false;
  mode(false);
  camera();
  render();
};
$("reset").onclick = () => {
  if (split) $("split").click();
  topView = false;
  mode(false);
  backup = null;
  $("undo").hidden = true;
  apply(cfg.map((c) => c[5]));
};
$("svg").onclick = () => download(svg, "svg");
mode(false);
function download(data, ext) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  a.download = "header." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("json").onclick = () => download(JSON.stringify(spec, null, 2), "json");
$("cad").onclick = () => download(scad, "scad");
new ResizeObserver(() => {
  r.setSize(canvas.clientWidth, canvas.clientHeight, false);
  cam.aspect = canvas.clientWidth / canvas.clientHeight;
  cam.updateProjectionMatrix();
  camera();
  render();
}).observe(canvas);
draw();
