import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
export function seed(x = 1924) {
  return () => (x = (Math.imul(1664525, x) + 1013904223) >>> 0) / 4294967296;
}
const rand = seed(),
  tau = Math.PI * 2;
// Consolidate non-moving pieces by surface finish.
export function batch(root) {
  const buckets = new Map();
  for (const obj of [...root.children]) {
    if (!obj.isMesh) continue;
    obj.updateMatrix();
    const g = (
      obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    ).applyMatrix4(obj.matrix);
    if (!buckets.has(obj.material)) buckets.set(obj.material, []);
    buckets.get(obj.material).push(g);
    root.remove(obj);
  }
  for (const [mat, geos] of buckets) {
    const m = new T.Mesh(mergeGeometries(geos), mat);
    root.add(m);
    geos.forEach((g) => g.dispose());
  }
}
export const paint = (color, metalness = 0.55, roughness = 0.36) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
export const lit = (color) =>
  new T.MeshBasicMaterial({ color, toneMapped: false });
export function kit(root) {
  function add(geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    root.add(o);
    return o;
  }
  function box(m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, r = 0) {
    return add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      m,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    );
  }
  function pipe(m, x, y, z, r, len, end = r, n = 32) {
    return add(new T.CylinderGeometry(end, r, len, n), m, x, y, z, Math.PI / 2);
  }
  function torus(m, x, y, z, r, w, s = 64, arc = tau) {
    return add(new T.TorusGeometry(r, w, 6, s, arc), m, x, y, z);
  }
  return { add, box, pipe, torus };
}
function panelMap() {
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  g.fillStyle = "#eee";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 4; j++) {
      const x = i * 128,
        y = j * 256,
        n = 194 + rand() * 55;
      g.fillStyle = "rgb(" + n + "," + n + "," + n + ")";
      g.fillRect(x, y, 128, 256);
      g.strokeStyle = "#505152";
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, 126, 254);
      g.strokeStyle = "#fafafa";
      g.strokeRect(x + 3, y + 3, 122, 250);
      for (let k = 0; k < 4; k++) {
        g.fillStyle = "#535454";
        g.fillRect(x + 8 + (k % 2) * 106, y + 8 + (k >> 1) * 234, 4, 4);
      }
      if (rand() > 0.45) {
        g.fillStyle = "#565a5f";
        for (let k = 0; k < 7; k++) g.fillRect(x + 18, y + 42 + k * 5, 32, 2);
      }
    }
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = rand() < 0.5 ? "#1113" : "#fff6";
    g.fillRect(1024 * rand(), 1024 * rand(), 1.5, rand() * 5);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const texture = panelMap();
export function glowMap() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"),
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let [r, a] of [
    [0, 1],
    [0.11, 0.94],
    [0.24, 0.53],
    [0.42, 0.19],
    [0.75, 0.038],
    [1, 0],
  ])
    grad.addColorStop(r, "rgba(255,255,255," + a + ")");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}
const glowTexture = glowMap();
export function glow(parent, x, y, z, size, color, alpha = 1) {
  const o = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture,
      color,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
  o.position.set(x, y, z);
  o.scale.setScalar(size);
  parent.add(o);
  return o;
}
export function craft() {
  const ship = new T.Group(),
    { add, box, pipe, torus } = kit(ship);
  const shell = paint(0xd6dee2, 0.48, 0.36),
    armor = paint(0x405664, 0.77, 0.36),
    joint = paint(0x172029, 0.72, 0.4),
    steel = paint(0x929fa5, 0.83, 0.29),
    coal = paint(0x070d14, 0.38, 0.37),
    oxide = paint(0xe35619, 0.4, 0.36),
    glass = paint(0x244457, 0.85, 0.13);
  for (let m of [shell, armor, steel]) {
    m.map = texture;
    m.bumpMap = texture;
    m.bumpScale = 0.028;
  }
  const edge = lit(0x8df5ff),
    hot = lit(0xf0ffff),
    amber = lit(0xff8a32);
  const flames = [];
  // A faceted pressure body with a forward cabin and a high dorsal keel.
  function loft(m, segments, n = 10) {
    const pts = [],
      tex = [],
      indices = [];
    segments.forEach(([z, y, w, h], i) => {
      for (let j = 0; j <= n; j++) {
        const a = ((j + 0.5) * tau) / n;
        pts.push(w * Math.cos(a), y + h * Math.sin(a), z);
        tex.push(j / n, i / (segments.length - 1));
        if (j < n && i) {
          const b = i * (n + 1) + j;
          indices.push(b - n - 1, b - n, b, b, b - n, b + 1);
        }
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(tex, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    add(geo, m);
  }
  loft(joint, [
    [-6.6, 0, 0.06, 0.05],
    [-5.4, 0.05, 0.52, 0.33],
    [-2, 0.16, 1.12, 0.78],
    [1, 0.1, 1.4, 0.84],
    [3.7, 0.12, 0.93, 0.58],
    [3.91, 0.1, 0.02, 0.02],
  ]);
  loft(shell, [
    [-6.52, 0.04, 0.07, 0.045],
    [-5.3, 0.09, 0.54, 0.34],
    [-2, 0.13, 1.18, 0.8],
    [-0.8, 0.12, 1.27, 0.83],
  ]);
  loft(
    glass,
    [
      [-4.66, 0.44, 0.04, 0.05],
      [-3.4, 0.72, 0.58, 0.36],
      [-2.2, 0.87, 0.76, 0.66],
      [-1.05, 0.92, 0.71, 0.59],
      [-0.32, 0.83, 0.05, 0.06],
    ],
    12,
  );
  loft(shell, [
    [-1.27, 0.95, 0.76, 0.62],
    [-0.5, 0.92, 0.84, 0.55],
    [0.21, 0.91, 0.77, 0.41],
    [1.5, 0.69, 0.54, 0.36],
    [3.15, 0.5, 0.36, 0.22],
  ]);
  for (let i = 0; i < 10; i++)
    box(
      joint,
      0,
      1.34 - i * 0.057,
      0.25 + 0.23 * i,
      1.03 - 0.035 * i,
      0.092,
      0.124,
      0.18,
    );
  box(oxide, 0, 0.89, 2.52, 0.32, 0.1, 0.86, 0.185);
  for (let s of [-1, 1]) {
    // Separate sloped wing spars and individually plated stabilizers.
    const fin = new T.Shape();
    fin.moveTo(0.73, -2.4);
    fin.lineTo(2.1, -1.3);
    fin.lineTo(6.6, 2.96);
    fin.lineTo(6.5, 3.79);
    fin.lineTo(2.28, 2.85);
    fin.lineTo(0.75, 3.03);
    fin.closePath();
    function wing(m, h, y, scale) {
      const g = new T.ExtrudeGeometry(fin, {
        depth: h,
        bevelThickness: 0.024,
        bevelSize: 0.05,
        bevelSegments: 2,
      });
      g.rotateX(Math.PI / 2);
      const uv = g.attributes.uv;
      for (let j = 0; j < uv.count; j++)
        uv.setXY(j, uv.getX(j) * 0.16, uv.getY(j) * 0.17);
      const o = add(g, m, 0, y, 0, 0, 0, -s * 0.075);
      o.scale.set(s * scale, 1, scale);
    }
    wing(joint, 0.27, 0.11, 1);
    wing(shell, 0.08, 0.18, 0.978);
    box(
      armor,
      3.82 * s,
      -0.175,
      1.07,
      0.49,
      0.16,
      5.09,
      0,
      s * 0.822,
      -s * 0.07,
      0.04,
    );
    box(
      oxide,
      4.72 * s,
      -0.16,
      2.23,
      0.86,
      0.093,
      2.32,
      0,
      s * 0.2,
      -s * 0.08,
      0.025,
    );
    box(joint, 5.31 * s, -0.2, 2.58, 0.13, 0.09, 1.75, 0, s * 0.2, -s * 0.08);
    box(steel, 6.32 * s, -0.39, 2.82, 0.19, 0.23, 2.32, 0, 0, 0, 0.06);
    pipe(armor, 6.32 * s, -0.4, 1.37, 0.08, 1.26);
    box(edge, 6.32 * s, -0.385, 3.985, 0.12, 0.14, 0.045);
    glow(ship, 6.32 * s, -0.38, 4, 0.84, s > 0 ? 0x68eeff : 0xff4110);
    for (let j = 0; j < 8; j++) {
      const x = 3.05 + j * 0.35;
      box(
        joint,
        s * x,
        0.081 - x * 0.075,
        2.99 + (x - 3) * 0.223,
        0.24,
        0.16,
        0.35,
        0,
        -s * 0.2,
        0,
      );
      box(
        steel,
        s * x,
        0.085 - x * 0.075,
        3.18 + (x - 3) * 0.223,
        0.13,
        0.083,
        0.04,
      );
    }
    // Twin axial engines, segmented vector nozzles and heat sinks.
    const x = s * 2.04;
    pipe(joint, x, 0.08, 0.62, 0.86, 5.3, 0.91);
    pipe(shell, x, 0.08, -1.23, 0.66, 1.95, 0.94, 12);
    pipe(armor, x, 0.08, -2.34, 0.61, 0.32, 0.68);
    pipe(steel, x, 0.08, 0.93, 0.96, 2.3, 0.97, 16);
    pipe(oxide, x, 0.08, 1.67, 0.986, 0.42, 0.99, 16);
    for (let j = 0; j < 4; j++)
      torus(joint, x, 0.08, 2.12 + j * 0.23, 0.884, 0.091, 32);
    pipe(armor, x, 0.08, 3.04, 0.94, 0.9, 0.81, 20);
    for (let j = 0; j < 18; j++) {
      const a = (tau * j) / 18;
      box(
        steel,
        x + 0.869 * Math.cos(a),
        0.08 + 0.869 * Math.sin(a),
        3.12,
        0.105,
        0.232,
        0.77,
        0,
        0,
        a,
      );
      box(
        joint,
        x + 0.949 * Math.cos(a),
        0.08 + 0.949 * Math.sin(a),
        0.15,
        0.082,
        0.13,
        2.44,
        0,
        0,
        a,
      );
    }
    pipe(coal, x, 0.08, 3.524, 0.82, 0.095);
    torus(steel, x, 0.08, 3.56, 0.78, 0.064, 36);
    torus(edge, x, 0.08, 3.602, 0.616, 0.046, 36);
    pipe(hot, x, 0.08, 3.6, 0.43, 0.09);
    torus(edge, x, 0.08, 3.644, 0.435, 0.074);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      box(
        armor,
        x + 0.66 * Math.cos(a),
        0.08 + 0.66 * Math.sin(a),
        3.66,
        0.175,
        0.089,
        0.09,
        0,
        0,
        a,
      );
    }
    flames.push(glow(ship, x, 0.08, 3.76, 4.15, 0x46bcff, 0.84));
    glow(ship, x, 0.08, 3.86, 2.2, 0x95fbff, 0.95);
    const glare = glow(ship, x, 0.08, 3.84, 1, 0x549dff, 0.42);
    glare.scale.set(9, 0.18, 1);
    const plume = add(
      new T.CylinderGeometry(0.034, 0.39, 2.6, 20, 1, true),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 v;void main(){gl_FragColor=vec4(.08,.56,1.,.72*pow(1.-v.y,2.));}`,
      }),
      x,
      0.08,
      4.98,
      Math.PI / 2,
    );
    ship.remove(plume);
    flames.push(plume);
    box(shell, x, 0.86, -0.96, 0.47, 0.135, 2.13, -0.127, 0, 0, 0.05);
    // V-shaped aft tail and navigation strips.
    const blade = new T.Shape();
    blade.moveTo(0, 0);
    blade.lineTo(2.23, 2.18);
    blade.lineTo(2.96, 2.16);
    blade.lineTo(2.53, 0.11);
    const tail = new T.ExtrudeGeometry(blade, {
      depth: 0.16,
      bevelThickness: 0.015,
      bevelSize: 0.025,
    });
    add(tail, armor, s * 2.55, 0.45, 0.05, 0, -Math.PI / 2, 0).rotateX(
      -s * 0.39,
    );
    box(oxide, s * 3.21 - 0.08, 2.25, 2.58, 0.22, 0.19, 0.76, 0, 0, -s * 0.4);
    box(amber, s * 3.25 - 0.08, 2.39, 2.88, 0.22, 0.08, 0.22);
    box(joint, s * 1.12, 0.54, 0.52, 0.39, 0.32, 3.42, 0, 0, 0, 0.08);
    box(shell, s * 0.78, 0.41, 2.42, 0.53, 0.47, 1.44, 0.28, 0, 0, 0.08);
    for (let j = 0; j < 5; j++)
      box(amber, s * 0.78, 0.315, 3.152 - j * 0.097, 0.32, 0.045, 0.034, 0.28);
    for (let j = 0; j < 30; j++)
      box(
        joint,
        s * (0.69 + rand() * 0.52),
        0.726,
        0.13 + rand() * 1.65,
        0.04 + rand() * 0.15,
        0.04 + rand() * 0.23,
        0.12 + rand() * 0.25,
      );
  }
  pipe(joint, 0, 0.07, 3.61, 0.485, 0.59, 0.36, 8);
  pipe(amber, 0, 0.07, 3.92, 0.235, 0.06, 0.25, 8);
  glow(ship, 0, 0.07, 4, 1.25, 0xff480e, 0.65);
  batch(ship);
  flames.filter((x) => x.isMesh).forEach((o) => ship.add(o));
  return {
    ship,
    thrust: (u, t) => {
      flames.forEach((o) => {
        if (o.isSprite)
          o.scale.setScalar(3.6 + 1.6 * u + 0.18 * Math.sin(t * 43));
        else {
          o.scale.y = 0.64 + u * 1.68;
          o.position.z = 3.68 + 1.3 * o.scale.y;
        }
      });
    },
  };
}
