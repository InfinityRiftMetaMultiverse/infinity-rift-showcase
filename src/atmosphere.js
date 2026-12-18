import * as T from "three";

// Render in display-space to keep sky, glass and reflected water on one photographic curve.
export const sun = { value: new T.Vector3() },
  dusk = { value: 1 },
  night = { value: 0 },
  time = { value: 0 };
const sunCamera = new T.OrthographicCamera(-1792, 1792, 1792, -1792, 1, 7800);
const depth = new T.WebGLRenderTarget(2048, 2048, {
  depthTexture: new T.DepthTexture(2048, 2048),
});
const depthMaterial = new T.MeshDepthMaterial({ side: T.DoubleSide });
const shadowMatrix = { value: new T.Matrix4() };
const mirror = new T.WebGLRenderTarget(512, 256);
const view = new T.PerspectiveCamera();
const reflectedProjection = { value: new T.Matrix4() };
const common = {
  sun,
  dusk,
  night,
  time,
  shadowMatrix,
  sunDepth: { value: depth.depthTexture },
};
let dirty = true,
  reflected = false;
export function changeLight(i) {
  night.value = Number(i === 2);
  dusk.value = Number(i === 1);
  sun.value
    .set(
      ...[
        [0.52, 0.86, -0.36],
        [-0.125, 0.129, -1],
        [-0.165, 0.126, -1],
      ][i],
    )
    .normalize();
  dirty = true;
  reflected = false;
}
export function illuminate(r, scene, camera, buildings, water, moving) {
  if (dirty) {
    if (!night.value) {
      // One static orthographic shadow pass per daylight change.
      sunCamera.position.copy(sun.value).multiplyScalar(3850);
      sunCamera.lookAt(0, 0, 0);
      sunCamera.updateMatrixWorld();
      shadowMatrix.value.multiplyMatrices(
        sunCamera.projectionMatrix,
        sunCamera.matrixWorldInverse,
      );
      const original = buildings.material;
      buildings.material = depthMaterial;
      r.setRenderTarget(depth);
      r.render(buildings, sunCamera);
      r.setRenderTarget(null);
      buildings.material = original;
    }
    dirty = false;
  }
  if (reflected && !moving && view.aspect === camera.aspect) return;
  const width = innerWidth < 740 ? 256 : 512;
  mirror.setSize(width, Math.max(110, Math.round(width / camera.aspect)));
  // View from below the lake plane, reflected in Y and reprojected at each fragment.
  const dir = camera.getWorldDirection(new T.Vector3());
  dir.y *= -1;
  view.position.copy(camera.position);
  view.position.y = 0.6 - camera.position.y;
  view.up.set(0, -1, 0);
  view.lookAt(dir.add(view.position));
  view.aspect = camera.aspect;
  view.fov = camera.fov;
  view.near = camera.near;
  view.far = camera.far;
  view.updateProjectionMatrix();
  view.updateMatrixWorld();
  reflectedProjection.value.multiplyMatrices(
    view.projectionMatrix,
    view.matrixWorldInverse,
  );
  const floor = scene.userData.floor;
  floor.visible = false;
  water.visible = false;
  r.setRenderTarget(mirror);
  r.render(scene, view);
  r.setRenderTarget(null);
  floor.visible = true;
  water.visible = true;
  reflected = true;
}
const helpers = `
uniform vec3 sun;
uniform float dusk,night,time;
uniform mat4 shadowMatrix;
uniform sampler2D sunDepth;
float hash(vec2 uv){
  vec3 h=fract(uv.xyx*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float noise(vec2 p){
  vec2 u=fract(p);u=u*u*(3.-2.*u);
  vec2 i=floor(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float sunlight(vec3 p) {
  if(night>.5)return 0.;
  vec3 q=(shadowMatrix*vec4(p,1.)).xyz*.5+.5;
  if(max(abs(q.x-.5),abs(q.y-.5))>.499)return 1.;
  float bias=.00023;
  vec2 d=vec2(.00026,0.);
  return .25*(step(q.z-bias,texture2D(sunDepth,q.xy+d.xy).r)
   +step(q.z-bias,texture2D(sunDepth,q.xy-d.xy).r)
   +step(q.z-bias,texture2D(sunDepth,q.xy+d.yx).r)
   +step(q.z-bias,texture2D(sunDepth,q.xy-d.yx).r));
}
vec3 horizon(vec3 rd){
  float cosSun=pow(max(dot(rd,sun),0.),6.);
  vec3 h=mix(vec3(.89,.898,.9),vec3(.888,.692,.611),dusk);
  h+=vec3(.16,.145,.08)*cosSun;
  return mix(h,vec3(.125,.155,.255)+vec3(.16,.083,.025)*pow(1.-abs(rd.y),12.),night);
}
vec3 air(vec3 rgb,vec3 p) {
  vec3 ray=p-cameraPosition;
  float d=length(ray);
  float haze=smoothstep(1080.,3950.,d);
  haze=1.-(1.-haze)*(1.-.125*smoothstep(220.,2180.,d));
  float edge=smoothstep(2350.,3650.,max(abs(p.x),abs(p.z)));
  return mix(rgb,horizon(ray/d),max(haze,edge));
}
vec3 sky(vec3 rd) {
  vec3 haze=horizon(rd);
  float alt=max(rd.y,0.);
  vec3 upper=mix(vec3(.16,.43,.66),vec3(.168,.264,.498),dusk);
  vec3 col=mix(haze,mix(upper,vec3(.012,.025,.073),night),1.-exp(-alt*6.7));
  float a=max(0.,dot(rd,sun));
  float disk=1.-a;
  col+=mix(vec3(1.,.71,.36),vec3(.4,.58,.8),night)
    *(.22*exp(-disk*22.)+.28*exp(-disk*325.)+.32*exp(-disk*2800.));
  col+=vec3(1.,1.,.87)*(1.-smoothstep(.000061,.00011,disk));
  return mix(haze,col,smoothstep(0.,.07,rd.y));
}
`;
const vertexShader = `varying vec3 p;varying vec3 N;
void main(){p=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
function paint(body, extra = {}, vertex = vertexShader) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { ...common, ...extra },
    vertexShader: vertex,
    fragmentShader: helpers + "\nvarying vec3 p;varying vec3 N;\n" + body,
  });
}
export function addSky(scene) {
  const material = paint(
    `
 void main(){
   vec3 dir=normalize(p);vec3 col=sky(dir);
   if(dir.y>.015){
    vec2 uv=dir.xz/(dir.y+.05)*vec2(1.93,4.1);
    float wisps=noise(uv)*.48+noise(uv*2.14)*.29+noise(uv*5.3)*.15+noise(uv*14.5)*.08;
    col=mix(col,mix(vec3(.995,.97,.93),vec3(1.,.815,.67),dusk),(.42-night*.4)*smoothstep(.44,.82,wisps)*smoothstep(.04,.17,dir.y));
    if(night>.5)col+=smoothstep(.9988,1.,hash(floor(dir.xz*750.)))*.49;
   }
   gl_FragColor=vec4(col+(.5-hash(gl_FragCoord.xy))*.003,1.);
 }`,
    {},
    `varying vec3 p;varying vec3 N;void main(){p=position;N=normal;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w;}`,
  );
  material.depthWrite = false;
  const dome = new T.Mesh(new T.SphereGeometry(1, 36, 22), material);
  dome.frustumCulled = false;
  dome.renderOrder = 9;
  scene.add(dome);
}
export const city = paint(
  `
 varying vec2 info;
 void main(){
  vec3 n=normalize(N);vec3 V=normalize(cameraPosition-p);
  if(dot(V,n)<0.)n=-n;
  float seed=info.x,height=info.y,lit=sunlight(p+n*.86);
  float side=dot(p.xz,vec2(-n.z,n.x));
  float incidence=max(dot(sun,n),0.);
  vec3 warm=mix(vec3(.94,.90,.81),vec3(1.,.605,.284),dusk);
  vec3 albedo=mix(vec3(.46,.54,.61),vec3(.92,.845,.72),seed);
  vec3 light=vec3(.43,.51,.635)+warm*lit*(.16+.64*incidence);
  vec3 col;
  if(abs(n.y)>.5){
   // Blockwork, service wells and rooftop terrazzo seams.
   vec2 tiles=p.xz/12.;
   float roof=hash(floor(tiles)+seed);
   vec2 b=abs(fract(tiles)-.5);
   float hvac=step(.69,roof)*step(max(b.x,b.y*1.45),.33);
   float gutter=smoothstep(.47,.5,max(b.x,b.y));
   vec3 slab=albedo*.52+vec3(.25,.24,.235);
   col=slab*light*(.85+roof*.15-.29*hvac-.12*gutter);
   col=mix(col,col*vec3(.135,.155,.23)+.048*step(.936,roof),night);
  } else {
   float burj=1.-step(83.,length(p.xz-vec2(2.,-20.)));
   float facade=mix(seed,.1,burj);
   vec2 g=vec2(side/(2.55+.82*facade),p.y/(3.69+.46*facade));
   vec2 tile=floor(g);vec2 uv=fract(g);vec2 aa=fwidth(g);
   float detail=1.-smoothstep(.58,1.87,max(aa.x,aa.y));
   float pane=hash(tile+seed*43.);
   float floorSeed=hash(vec2(tile.y,seed));
   float floors=step(.75,facade)*.22+.125;
   float mask=smoothstep(floors*.5,.01+floors*.5+aa.y*.42,abs(uv.y-.5)*-1.+.5)
      *smoothstep(.033,.047+aa.x*.42,min(uv.x,1.-uv.x));
   float glass=mix(.84-floors,mask,mix(.25,1.,detail));
   vec3 R=reflect(-V,n);R.y+=detail*(pane-.5)*.033;
   // Iridescent sky tint with broken reflections beneath the skyline.
   float fresnel=pow(1.-max(dot(V,n),0.),3.);
   float tower=hash(floor(R.xz*16.+p.xz*.003));
   float obscured=1.-smoothstep(.025,.075,R.y+p.y*.0014-.23*tower);
   vec3 reflection=sky(R)*mix(vec3(.336,.525,.646),vec3(.68,.754,.815),fresnel);
   reflection=mix(reflection,vec3(.093,.152,.21)+.14*tower,obscured*.86);
   reflection*=.84+.16*lit+.12*detail*(pane-.5);
   float spec=pow(max(dot(R,sun),0.),116.);
   reflection+=warm*lit*1.6*spec;
   vec3 wall=albedo*light;
   col=mix(wall,reflection,glass);
   float band=step(.86,fract((g.y+.04)/13.))*step(75.,height);
   float strip=step(.81,uv.y)*detail;
   col*=1.-.22*band;
   col+=strip*vec3(.10,.088,.075)*lit;
   col+=burj*vec3(.21,.24,.275)*(.4+incidence+.46*abs(n.x));
   col+=vec3(.087,.073,.052)*smoothstep(.91,.995,uv.y);
   float lamp=smoothstep(.58,.97,pane)*(.56+.44*floorSeed);
   vec3 glow=mix(vec3(1.,.51,.21),vec3(1.,.92,.76),floorSeed);
   float amount=mix(.085,lamp,mix(.46,1.,detail))*glass*(1.-band);
   vec3 nightGlass=vec3(.045,.073,.126)+vec3(.088,.11,.153)*fresnel;
   vec3 lightWindows=glow*amount*(1.41+.6*burj);
   float outline=(1.-smoothstep(.01,.048+aa.y*.11,abs(fract(g.y/13.)-.915)))*step(100.,height);
   vec3 accent=mix(vec3(.42,.8,1.),vec3(1.,.662,.333),step(.32,seed));
   col=mix(col+lightWindows*.50*dusk,nightGlass+lightWindows,night);
   col+=accent*outline*(night+.27*dusk)*(.3+.68*burj+.21*seed);
  }
  col*=.69+.31*smoothstep(0.,110.,p.y);
  gl_FragColor=vec4(air(col,p),1.);
 }`,
  {},
  "attribute vec2 building;varying vec2 info;" +
    vertexShader.replace("p=position;", "p=position;info=building;"),
);
export const lake = paint(
  `
 uniform mat4 reflection;
 uniform sampler2D mirrorMap;
 void main(){
  vec3 V=normalize(cameraPosition-p);vec2 w=p.xz;
  vec2 wave=vec2(noise(w*.23+time*.35),noise(w*.17-time*.415))-.5;
  wave+=.31*(vec2(sin(dot(w,vec2(.155,.373))+time),cos(w.x*.28+time))+.47*sin(w*.93+time));
  float sunpath=pow(max(dot(reflect(-V,normalize(vec3(.107*wave.x,1.,.107*wave.y))),sun),0.),128.);
  float f=pow(1.-max(V.y,0.),2.);
  vec4 proj=reflection*vec4(p,1.);
  vec2 uv=proj.xy/proj.w*.5+.5+wave*vec2(.004,.012);
  vec3 bounce=texture2D(mirrorMap,uv).rgb;
  float lit=sunlight(p);
  vec3 base=mix(vec3(.016,.366,.424),vec3(.031,.505,.538),lit)+wave.x*.014;
  base=mix(base,vec3(.033,.205,.24),dusk);
  base=mix(base,vec3(.011,.153,.187),night);
  vec3 col=mix(base,bounce,clamp(.325+.55*f+.17*dusk+.22*night,.2,.88));
  col+=sunpath*vec3(.97,.721,.464)*(.12+.85*lit);
  gl_FragColor=vec4(air(col,p),1.);
 }`,
  { mirrorMap: { value: mirror.texture }, reflection: reflectedProjection },
);
export const ground = paint(
  `
 uniform sampler2D atlas;
 void main(){
   vec2 uv=p.xz/4400.+.5;
   vec3 marks=texture2D(atlas,uv).rgb;
   float center=1.-smoothstep(.48,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
   marks*=center;
   float grain=noise(p.xz*.12)*.09+noise(p.xz*.022)*.21;
   vec3 soil=mix(vec3(.485,.45,.4),vec3(.876,.782,.653),.16+grain*2.6);
   soil=mix(soil,vec3(.254,.34,.206)+grain*.5,marks.g);
   float lit=sunlight(p);
   vec3 col=soil*(.72+.3*lit)*vec3(1.,1.-dusk*.1,1.-dusk*.225);
   col*=1.-.47*marks.r;
   col=mix(col,vec3(.069,.077,.113)+grain*.078,night);
   col+=marks.b*vec3(.59,.335,.112)*(night+.35*dusk);
   gl_FragColor=vec4(air(col,p),1.);
 }`,
  { atlas: { value: null } },
);
export const asphalt = paint(
  `
 varying vec2 lane;
 void main(){
  float curb=smoothstep(.79,.99,abs(lane.x));
  float dash=(1.-smoothstep(.014,.04+fwidth(lane.x),abs(lane.x)))*step(.52,fract(lane.y*.084));
  float lit=sunlight(p);
  vec3 col=vec3(.27,.278,.29)*(.79+.28*lit)+curb*.215+dash*.22;
  col*=vec3(1.,1.-dusk*.12,1.-dusk*.22);
  col=mix(col,vec3(.149,.122,.126)+vec3(.55,.34,.14)*curb,night);
  gl_FragColor=vec4(air(col,p),1.);
 }`,
  {},
  "attribute vec2 stripe;varying vec2 lane;" +
    vertexShader.replace("p=position;", "p=position;lane=stripe;"),
);

export const foliage = paint(`
void main(){
  vec3 n=normalize(N);
  float facing=.6+.4*max(dot(n,sun),0.);
  vec3 leaves=mix(vec3(.091,.191,.139),vec3(.304,.412,.135),facing);
  leaves*=mix(.57,.98,sunlight(p))*mix(1.,.27,night);
  gl_FragColor=vec4(air(leaves,p),1.);
}`);
