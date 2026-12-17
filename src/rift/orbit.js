import * as T from "three";

// Bake a distant planet and stars once per viewport, keeping fragment cost out
// of the flight loop. All terrain, cloud cover and night lights are procedural.
export function makeOrbit(renderer) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  camera.position.z = 1;
  const layer = new T.Scene();
  const mat = new T.ShaderMaterial({
    uniforms: { aspect: { value: 1 } },
    vertexShader: `varying vec2 xy;
 void main(){xy=position.xy;gl_Position=vec4(xy,0.,1.);}`,
    fragmentShader: `
 varying vec2 xy;uniform float aspect;
 float rnd(vec2 p){vec3 u=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));u+=dot(u,u.yzx+33.33);return fract((u.x+u.y)*u.z);}
 float noise(vec2 x){
 vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(rnd(i),rnd(i+vec2(1.,0.)),f.x),mix(rnd(i+vec2(0.,1.)),rnd(i+1.),f.x),f.y);}
 float fb(vec2 p){float s=0.,w=.51;for(int i=0;i<7;i++){s+=noise(p)*w;p=mat2(1.72,1.16,-1.16,1.72)*p+1.9;w*=.51;}return s;}
 vec3 field(vec2 p,float scale,float gate){
 vec2 cell=floor(p*scale),f=fract(p*scale);
 float v=rnd(cell);vec2 center=vec2(rnd(cell+.83),rnd(cell+2.19))*.8+.1;
 float d=length(f-center);float l=step(gate,v)*(.08+.92*rnd(cell+9.));
 return mix(vec3(.57,.76,1.),vec3(1.,.82,.58),rnd(cell-24.))*l*(exp(-d*d*190.)+.12*exp(-d*16.));}
 void main(){
 float a=aspect;vec2 p=xy*vec2(a,1.);
 vec2 center=vec2(a*.74,-1.94);
 float radius=2.34;
 vec2 uv=p-center;float r=length(uv);float alt=r-radius;
 float sx=a*.32;
 vec2 sun=vec2(sx,sqrt(radius*radius-pow(sx-center.x,2.))+center.y+.034);
 float dist=length(p-sun);
 vec3 warm=vec3(1.,.52,.22),teal=vec3(.12,.45,.83);
 float dust=fb(p*2.+vec2(4.,2.));
 float fil=fb(p*vec2(2.,5.)+dust*3.7);
 float band=exp(-pow(abs(p.y-.54-p.x*.38)*2.5,2.));
 vec3 col=vec3(.005,.011,.032)+vec3(.06,.14,.23)*(dust*.63+pow(fil,3.)*3.6*band);
 col+=vec3(.28,.16,.19)*smoothstep(.36,.8,fil)*pow(dust,1.9)*band;
 col+=field(p,48.,.89)+field(p,122.,.97)*.6+field(p,17.,.976);
 if(alt<0.){
  float z=sqrt(max(0.,1.-r*r/(radius*radius)));
  vec3 n=normalize(vec3(uv/radius,z));
  vec3 l=normalize(vec3(-.61,1.,-.95));
  float day=smoothstep(-.23,.28,dot(n,l));
  vec2 m=vec2(atan(n.x,n.y),asin(z))*9.;
  float coast=fb(m*1.7+fb(m*2.));
  float land=smoothstep(.51,.54,coast);
  float ridges=fb(m*vec2(24.,12.));
  vec3 surf=mix(vec3(.018,.072,.13),vec3(.185,.204,.202)*(.4+ridges),land);
  vec2 shear=vec2(fb(m*2.2),fb(m*2.2+5.1));
  float cloud=fb(3.4*m+shear*1.7);
  float cover=smoothstep(.425,.745,cloud)*(.34+1.02*fb(m*26.+shear*4.));
  float rim=exp(alt*8.);
  vec3 night=surf*.18+vec3(.005,.017,.039);
  float cities=smoothstep(.41,.58,coast)*smoothstep(.54,.72,fb(m*10.))*step(.78,rnd(floor(m*220.)));
  night+=warm*cities*1.8*(1.-cover);
  col=mix(night,surf*1.25,day);
  col=mix(col,vec3(.72,.82,.91)*(.12+.89*day),cover*.95);
  col+=teal*(rim*.79+.18*day)*(.26+.82*day);
  col+=warm*exp(-dist*2.6)*(.52+rim+cover*.5);
 }
 col+=mix(teal,warm,smoothstep(.2,.94,1.-dist))*exp(-abs(alt)*12.)*.45;
 col+=vec3(.55,.79,1.)*exp(-abs(alt)*115.)*.72;
 col+=warm*(.11/(.08+dist*1.8)+.7*exp(-dist*8.));
 col+=vec3(1.,.81,.52)*(.85*exp(-dist*38.)+(1.-smoothstep(.016,.022,dist)));
 col+=vec3(1.,.58,.38)*exp(-abs(p.y-sun.y)*260.)*exp(-dist*2.5)*.82;
 col*=1.-.23*dot(xy,xy);
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  layer.add(plane);
  let target;
  return (w, h) => {
    const scale = Math.min(1.5, 1900 / Math.max(w, h));
    target?.dispose();
    target = new T.WebGLRenderTarget(
      Math.round(w * scale),
      Math.round(h * scale),
      { depthBuffer: false },
    );
    mat.uniforms.aspect.value = w / h;
    renderer.setRenderTarget(target);
    renderer.render(layer, camera);
    renderer.setRenderTarget(null);
    target.texture.colorSpace = T.SRGBColorSpace;
    return target.texture;
  };
}
