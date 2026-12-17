import * as T from "three";
import { seed, kit, batch, paint, lit, glow } from "./model.js";
const rng = seed(607),
  tau = Math.PI * 2;
const hull = paint(0x596371, 0.58, 0.44),
  bone = paint(0xb1b1a4, 0.39, 0.59),
  metal = paint(0x232933, 0.62, 0.44),
  copper = paint(0x914321, 0.46, 0.54);
function ring() {
  const base = new T.Group(),
    { box, torus } = kit(base),
    gold = lit(0xffb33c),
    white = lit(0xffebac);
  torus(metal, 0, 0, 0, 15.1, 1.44, 64);
  torus(hull, 0, 0, 0.87, 15.95, 0.86);
  torus(copper, 0, 0, 0.36, 13.94, 0.44);
  torus(gold, 0, 0, 1, 13.64, 0.24);
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      X = Math.cos(a),
      Y = Math.sin(a);
    const pad = (m, r, z, w, h, d) => box(m, r * X, r * Y, z, w, h, d, 0, 0, a);
    pad(i % 4 === 0 ? copper : bone, 15.26, 1.41, 1.31, 2.87, 1.04);
    pad(metal, 15.25, 2, 1.01, 2.25, 0.15);
    pad(i % 2 ? gold : white, 14.44, 1.88, 0.24, 2.32, 0.32);
    pad(hull, 16.6, 1.02, 0.82, 2.68, 1.25);
    if (i % 4 === 0) {
      pad(metal, 17.81, 0, 4, 2.55, 6.2);
      pad(copper, 18, 2.64, 3.4, 2.76, 1.46);
      pad(white, 17.24, 3.45, 1.26, 1.63, 0.19);
      pad(hull, 20.3, 0, 1.92, 1.88, 4);
    }
  }
  batch(base);
  for (let j = 0; j < 8; j++) {
    let a = (j * tau) / 8;
    glow(
      base,
      17.24 * Math.cos(a),
      17.24 * Math.sin(a),
      3.65,
      9,
      0xff7909,
      0.72,
    );
  }
  return base;
}
function rock(i) {
  const geo = new T.IcosahedronGeometry(1, i ? 2 : 8),
    pos = geo.attributes.position,
    rgb = [];
  const surf = (x, y, z) =>
    Math.sin(4 * x + 3 * y) *
    Math.cos(3 * y - 2 * z) *
    Math.sin(3 * z + 1.7 * x);
  for (let j = 0; j < pos.count; j++) {
    let a = pos.getX(j),
      b = pos.getY(j),
      c = pos.getZ(j);
    let k =
      1 +
      0.24 * surf(a, b, c) +
      0.13 * surf(a * 2, b * 2, c * 2) +
      0.055 * surf(a * 6, b * 6, c * 6) +
      0.03 * surf(a * 12, b * 12, c * 12);
    let l =
      0.43 +
      0.27 * surf(a * 5, c * 3, b * 5) +
      0.19 * surf(a * 15, b * 15, c * 9) +
      0.3 * (k - 1);
    pos.setXYZ(j, a * k, b * k * 0.72, c * k * 0.91);
    rgb.push(l * 1.09, l, l * 0.88);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.computeVertexNormals();
  const normals = geo.attributes.normal,
    n = new T.Vector3(),
    v = new T.Vector3();
  for (let j = 0; j < pos.count; j++) {
    n.fromBufferAttribute(normals, j);
    v.fromBufferAttribute(pos, j).normalize();
    n.lerp(v, 0.45).normalize();
    normals.setXYZ(j, n.x, n.y, n.z);
  }
  return geo;
}
function asteroidField(parent) {
  const tmp = new T.Object3D(),
    stone = new T.MeshStandardMaterial({
      color: 0x716a65,
      metalness: 0.13,
      roughness: 0.94,
      vertexColors: true,
    });
  const surface = document.createElement("canvas");
  surface.width = surface.height = 512;
  const ctx = surface.getContext("2d"),
    rand = seed(9182);
  ctx.fillStyle = "#98938e";
  ctx.fillRect(0, 0, 512, 512);
  for (let scale = 48; scale >= 1; scale = Math.floor(scale / 2)) {
    for (let j = 0; j < (512 * 512) / scale / scale; j++) {
      let b = rand() > 0.43 ? "255" : "0";
      ctx.fillStyle =
        "rgba(" + b + "," + b + "," + b + "," + (0.1 + rand() * 0.32) + ")";
      ctx.beginPath();
      ctx.ellipse(
        rand() * 512,
        rand() * 512,
        scale * 0.5,
        scale * 0.32,
        rand() * 6,
        0,
        tau,
      );
      ctx.fill();
    }
  }
  const map = new T.CanvasTexture(surface);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 2);
  stone.map = map;
  stone.bumpMap = map;
  stone.bumpScale = 1.84;
  for (let i = 0; i < 2; i++) {
    let count = i ? 532 : 78;
    const rocks = new T.InstancedMesh(rock(i), stone, count);
    for (let j = 0; j < count; j++) {
      const side = j % 2 ? 1 : -1,
        size = i ? 0.4 + rng() ** 4 * 12 : 8 + rng() ** 2 * 47;
      tmp.position.set(
        side * (47 + size + rng() ** 2 * (i ? 520 : 230)),
        (rng() - 0.48) * (i ? 383 : 201),
        -310 - rng() * 2400,
      );
      if (j === 0 && !i) tmp.position.set(-135, -76, -118);
      if (j === 1 && !i) tmp.position.set(102, 44, -126);
      if (tmp.position.x < 0 && tmp.position.z > -860) tmp.position.x *= 0.39;
      if (j === 0 && !i) tmp.position.set(-168, -92, -117);
      tmp.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      tmp.scale.setScalar(j < 2 && !i ? 33 : size);
      tmp.updateMatrix();
      rocks.setMatrixAt(j, tmp.matrix);
    }
    parent.add(rocks);
  }
  const p = [],
    col = [];
  for (let i = 0; i < 9000; i++) {
    let x = 4000 * (rng() - 0.5),
      y = x * 0.24 + (rng() + rng() + rng() - 1.5) * 274;
    p.push(x, y, -1800 - rng() * 2300);
    let l = 0.16 + rng() * 0.65;
    col.push(l, l * 0.86, l * 0.69);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  parent.add(
    new T.Points(
      g,
      new T.PointsMaterial({
        vertexColors: true,
        size: 4,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    ),
  );
}
function relay() {
  const root = new T.Group(),
    { box, torus, pipe } = kit(root),
    light = lit(0x95ddff);
  for (let z of [-21, 21]) {
    torus(metal, 0, 0, z, 96, 8, 80);
    torus(bone, 0, 0, z, 91, 3, 80);
    torus(light, 0, 0, z + 8, 96, 0.61, 80);
    for (let i = 0; i < 72; i++) {
      let a = (tau * i) / 72,
        x = Math.cos(a),
        y = Math.sin(a);
      box(i % 4 ? bone : copper, 100 * x, 100 * y, z, 13, 8, 18, 0, 0, a);
      box(hull, 99 * x, 99 * y, z + 9, 9, 6, 4, 0, 0, a);
      if (i % 6 === 0) {
        box(hull, 50 * x, 50 * y, z, 93, 3, 4, 0, 0, a);
        box(metal, 104 * x, 104 * y, 0, 8, 6, 41, 0, 0, a);
        box(copper, 109 * x, 109 * y, 0, 5, 4, 22, 0, 0, a);
      }
    }
  }
  pipe(hull, 0, 0, 0, 17, 173, 16);
  for (let i = -6; i < 7; i++) pipe(i % 3 ? metal : bone, 0, 0, i * 11, 21, 8);
  for (let j = 0; j < 4; j++) {
    let a = (tau * j) / 4;
    for (let i = 0; i < 7; i++)
      box(
        metal,
        (29 + i * 14) * Math.cos(a),
        (29 + i * 14) * Math.sin(a),
        -65,
        13,
        1,
        40,
        0.15,
        0,
        a,
      );
  }
  batch(root);
  return root;
}
export function createCourse(scene) {
  const world = new T.Group();
  scene.add(world);
  asteroidField(world);
  const beacon = ring(),
    hoops = gates.map(({ x, y, z }) => {
      let m = beacon.clone();
      m.position.set(x, y, -z);
      world.add(m);
      return m;
    });
  const hubs = [];
  const base = relay();
  for (const [x, y, z, s] of [
    [295, 92, -567, 1],
    [-238, -92, -1158, 0.92],
    [260, 111, -2010, 1.32],
  ]) {
    const mount = new T.Group();
    mount.position.set(x, y, z);
    mount.rotation.set(0.17, x > 0 ? -0.64 : 0.81, 0.51);
    mount.scale.setScalar(s);
    const disc = base.clone();
    mount.add(disc);
    world.add(mount);
    hubs.push(disc);
  }
  // Reflective navigation studs trace the corridor without steering the ship.
  const marks = new T.InstancedMesh(
      new T.OctahedronGeometry(0.48),
      lit(0xb3ddff),
      32 * 7,
    ),
    node = new T.Object3D();
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 16; j++) {
      const w = j / 16,
        a = gates[i],
        b = gates[i + 1],
        u = w * w * (3 - 2 * w);
      for (let side = 0; side < 2; side++) {
        node.position.set(
          a.x + (b.x - a.x) * u + 13 * (side ? 1 : -1),
          a.y + (b.y - a.y) * u - 7,
          -a.z - (b.z - a.z) * w,
        );
        node.scale.set(1, 1, 3);
        node.updateMatrix();
        marks.setMatrixAt(32 * i + j * 2 + side, node.matrix);
      }
    }
  world.add(marks);
  const dust = new T.Group(),
    stream = new T.InstancedMesh(
      new T.BoxGeometry(0.04, 0.04, 1),
      lit(0xafd5eb),
      290,
    );
  for (let i = 0; i < 290; i++) {
    const a = rng() * tau,
      d = 9 + rng() * 40;
    node.position.set(Math.cos(a) * d, Math.sin(a) * d, -rng() * 120);
    node.scale.set(1, 1, 0.25 + rng() ** 3);
    node.updateMatrix();
    stream.setMatrixAt(i, node.matrix);
  }
  dust.add(stream);
  scene.add(dust);
  return function tick(dist, time, x, y, boost) {
    world.position.z = dist;
    hoops.forEach((o, i) => {
      o.rotation.z = time * 0.065 + i * 0.66;
      o.visible = dist < gates[i].z + 48;
    });
    hubs.forEach((o) => (o.rotation.z = time * 0.036));
    dust.position.set(x, y, dist % 120);
    stream.scale.z = 1 + boost;
  };
}
import { gates } from "./layout.js";
export { gates } from "./layout.js";
