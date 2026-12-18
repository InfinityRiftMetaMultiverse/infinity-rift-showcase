import * as T from "three";
import { seed, kit, batch, paint, lit, glow,texture } from "./model.js";
const rng = seed(607),
  tau = Math.PI * 2;
const hull = paint(0x596371, 0.58, 0.44),
  bone = paint(0xb1b1a4, 0.39, 0.59),
  metal = paint(0x232933, 0.62, 0.44),
  copper = paint(0x914321, 0.46, 0.54);
for (const material of [bone,hull,copper]) {
  material.map=texture;
  material.bumpMap=texture;
  material.bumpScale=.094;
}
function ring() {
  const base = new T.Group(),
    { box, torus } = kit(base),
    gold = lit(0xffb33c),
    white = lit(0xffebac);
  torus(metal, 0, 0, 0, 15.1, 1.44, 64);
  torus(hull, 0, 0, 0.87, 15.95, 0.86);
  torus(copper, 0, 0, 0.36, 13.94, 0.44);
  torus(gold,0,0,1,13.64,.204);
  torus(white,0,0,1.234,13.64,.046);
  torus(metal,0,0,1.54,16.37,.22);
  torus(copper,0,0,1.64,16.75,.124);
  torus(white,0,0,.51,16.99,.055);
  torus(hull,0,0,-1.14,14.7,.75);
  torus(gold,0,0,-1.53,13.83,.122);
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      X = Math.cos(a),
      Y = Math.sin(a);
    const pad = (m, r, z, w, h, d) => box(m, r * X, r * Y, z, w, h, d, 0, 0, a);
    pad(i % 4 === 0 ? copper : bone, 15.26, 1.41, 1.31, 2.87, 1.04);
    pad(metal, 15.25, 2, 1.01, 2.25, 0.15);
    pad(i % 2 ? gold : white, 14.44, 1.88, 0.24, 2.32, 0.32);
    pad(hull, 16.6, 1.02, 0.82, 2.68, 1.25);
    pad(hull,15.21,2.102,.68,1.94,.107);
    pad(i%2 ? copper : bone,15.23,2.194,.21,1.83,.12);
    for(const edge of [-1,1]){
      box(metal,16.3*X+edge*Y,16.3*Y-edge*X,1.94,1.36,.21,.42,0,.12,a);
      pad(edge===1?white:gold,16.597+edge*.256,1.82,.123,.88,.08);
    }
    if (i % 4 === 0) {
      pad(metal, 17.81, 0, 4, 2.55, 6.2);
      pad(copper, 18, 2.64, 3.4, 2.76, 1.46);
      pad(metal,17.24,3.45,1.73,2.37,.19);
      pad(gold,17.24,3.58,1.24,1.84,.24);
      pad(white,17.24,3.714,.91,1.61,.05);
      for(let h=-1;h<=1;h++)pad(metal,17.24+h*.42,3.78,.084,1.84,.08);
      for(let k=0;k<3;k++)pad(bone,18.38+k*.4,3.491,.151,2.17,.22);
      pad(metal,20.13,2.18,1.76,1.88,.28);
      pad(hull,20.06,2.43,.99,1.49,.24);
      pad(gold,20.49,2.6,.104,1.37,.18);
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
      3.89,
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
      0.28 * surf(a, b, c) +
      0.13 * surf(a * 2, b * 2, c * 2) +
      0.055 * surf(a * 6, b * 6, c * 6) +
      0.03 * surf(a * 12, b * 12, c * 12);
    // Impact basins with a raised fractured rim.
    for(const [x,y,z,r] of [[.3,.88,.36,.39],[-.63,.24,.74,.26],[.7,-.65,.26,.19]]){
      const d=Math.hypot(a-x,b-y,c-z)/r;
      k+=.036*Math.exp(-38*(d-1)**2)-.137*Math.max(0,1-d*d);
    }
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
  // One low-cost image upload replaces hundreds of thousands of Canvas
  // draw calls. Periodic octaves keep the bump field seamless at both axes.
  const pixels=ctx.createImageData(512,512),grain=new Float32Array(512*512);
  for(let tiles=8;tiles<=512;tiles*=2){
    const mask=tiles-1;
    const values=Float32Array.from({length:tiles*tiles},()=>rand()-.5);
    const weight=106*Math.pow(8/tiles,.176);
    for(let y=0;y<512;y++){
      const oy=y*tiles/512, top=Math.floor(oy),u=oy-top;
      const A=top*tiles,B=((top+1)&mask)*tiles;
      for(let x=0;x<512;x++){
        const ox=x*tiles/512, left=Math.floor(ox),right=(left+1)&mask,v=ox-left;
        grain[y*512+x]+=weight*((values[A+left]*(1-v)+values[A+right]*v)*(1-u)
         +(values[B+left]*(1-v)+values[B+right]*v)*u);
      }
    }
  }
  for(let i=0;i<grain.length;i++){
    const l=124+grain[i]+(rand()-.5)*65;
    pixels.data[i*4]=l;pixels.data[i*4+1]=l*.987;pixels.data[i*4+2]=l*.97;pixels.data[i*4+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const map = new T.CanvasTexture(surface);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 2);
  stone.map = map;
  stone.bumpMap = map;
  stone.bumpScale = 1.19;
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



      if(j===0&&!i)tmp.position.set(-243,-62,-160);
      if(j===1&&!i)tmp.position.set(112,-76,-196);
      tmp.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      tmp.scale.setScalar(j < 2 && !i ? 23 : size);
      tmp.updateMatrix();
      rocks.setMatrixAt(j, tmp.matrix);
    }
    parent.add(rocks);
  }
  const p = [],
    col = [];
  for (let i = 0; i < 2200; i++) {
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
        size: 2,
        transparent: true,
        opacity: 0.41,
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
    torus(light,0,0,z+9,92,.48,96);
    torus(metal,0,0,z+11,99,2,96);
    torus(hull,0,0,z+11,102,1,96);
    torus(light,0,0,z+12,102,.34,96);
    torus(metal,0,0,z,80,1.34,96);
    for (let i = 0; i < 72; i++) {
      let a = (tau * i) / 72,
        x = Math.cos(a),
        y = Math.sin(a);
      box(i % 4 ? bone : copper, 100 * x, 100 * y, z, 13, 8, 18, 0, 0, a);
      box(hull, 99 * x, 99 * y, z + 9, 9, 6, 4, 0, 0, a);
      if(z>0){
        box(metal,99*x,99*y,z+11.45,7.1,5.9,1.64,0,0,a);
        box(i%4?light:bone,99*x,99*y,z+12.5,.64,5.2,1.58,0,0,a);
        if(i%6===0){
          box(copper,107*x,107*y,z,8,12,25,0,0,a);
          box(light,111*x,111*y,z+13,.91,9,1,0,0,a);
        }
      }
      if (i % 6 === 0) {
        box(hull, 50 * x, 50 * y, z, 93, 3, 4, 0, 0, a);
        box(metal, 104 * x, 104 * y, 0, 8, 6, 41, 0, 0, a);
        box(copper, 109 * x, 109 * y, 0, 5, 4, 22, 0, 0, a);
      }
    }
  }
  pipe(hull,0,0,0,17,173,16);
  for(let i=0;i<4;i++){
    pipe(i%2?metal:bone,0,0,87+i*3,16-i*3,4,15-i*3);
    torus(i%2?copper:light,0,0,89+i*3,14-i*3,.72);
  }
  pipe(light,0,0,98,4,2,3);
  torus(hull,0,0,24,46,4);
  torus(light,0,0,28,46,.54);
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
    [254, 77, -631, 1],
    [-269, -109, -1034, 0.91],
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
        node.scale.set(.71,.71,3.15);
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
      o.visible = dist < gates[i].z + 48 && gates[i].z-dist < 930;
      // Limit additive glare to the next two gates.
      if(o.visible)for(const part of o.children)
        if(part.isSprite)part.visible=gates[i].z-dist<485;
    });
    hubs.forEach((o) => (o.rotation.z = time * 0.036));
    dust.position.set(x, y, dist % 120);
    stream.scale.z = 1 + boost;
  };
}
import { gates } from "./layout.js";
export { gates } from "./layout.js";
