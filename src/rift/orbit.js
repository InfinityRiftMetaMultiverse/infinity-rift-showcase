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
 vec2 center=vec2(a*.74,.29-max(2.34,a*.45));
 float radius=max(2.34,a*.45);
 vec2 uv=p-center;float r=length(uv);float alt=r-radius;
 float sx=a*.32;
 vec2 sun=vec2(sx,sqrt(max(0.,radius*radius-(sx-center.x)*(sx-center.x)))+center.y+.034);
 float dist=length(p-sun);
 vec3 warm=vec3(1.,.52,.22),teal=vec3(.12,.45,.83);
 float dust=fb(p*2.+vec2(4.,2.));
 float fil=fb(p*vec2(2.,5.)+dust*3.7);
 float band=exp(-pow(abs(p.y-.54-p.x*.38)*2.5,2.));
 vec3 col=vec3(.002,.003,.008)+vec3(.034,.066,.13)*(dust*.29+pow(fil,3.)*3.6*band);
 col+=vec3(.18,.091,.125)*smoothstep(.36,.8,fil)*pow(dust,1.9)*band;
 col+=field(p,48.,.89)+field(p,122.,.97)*.6+field(p,17.,.976);
 // An eclipsed satellite above the limb, lit by the same star.
 vec2 mp=p-vec2(a*.272,.733);
 float mr=.105;
 float d=length(mp)/mr;
 float rimMoon=exp(-22.*abs(d-1.));
 if(d<1.){
   vec3 mn=vec3(mp/mr,sqrt(max(0.,1.-d*d)));
   float light=max(0.,dot(mn,normalize(vec3(.42,-.85,-.37))));
   float maria=fb(mn.xy*4.+mn.z*2.),grain=fb(mn.xy*56.);
   float regolith=.32+.55*maria+.39*grain;
   col=(vec3(.004,.008,.016)+vec3(.83,.68,.48)*light)*regolith;
 }
 col+=vec3(.32,.38,.5)*rimMoon*.067;
 if(alt<0.){
  float z=sqrt(max(0.,1.-r*r/(radius*radius)));
  vec3 n=normalize(vec3(uv/radius,z));
  vec3 l=normalize(vec3(-.48,.93,-1.22));
  float day=smoothstep(-.29,.27,dot(n,l));
  vec2 m=vec2(atan(n.x,n.y),asin(z))*9.;
  float coast=fb(m*1.7+fb(m*2.));
  float land=smoothstep(.51,.54,coast);
  float ridges=fb(m*vec2(24.,12.));
  vec3 surf=mix(vec3(.004,.034,.089),vec3(.11,.14,.175)*(.4+ridges),land);
  vec2 shear=vec2(fb(m*2.2),fb(m*2.2+5.1));
  float cloud=fb(3.4*m+shear*1.7);
  float cover=smoothstep(.43,.765,cloud)*(.27+.85*fb(m*26.+shear*4.));
  float rim=exp(alt*8.);
  vec3 night=surf*.058+vec3(.001,.004,.013);
  float coastLight=exp(-abs(coast-.52)*37.);
  float grid=fb(m*12.);
  float towns=smoothstep(.41,.57,coast)*smoothstep(.51,.76,grid);
  vec2 blocks=m*322.; float lane=smoothstep(.49,.5,abs(fract(blocks.x*.17+sin(blocks.y*.041)*.66)-.5));
  night+=vec3(1.,.35,.11)*(.043*towns+.025*coastLight)*(.3+grid);
  night+=warm*lane*towns*1.63;
  float cities=towns*step(.72,rnd(floor(blocks)));
  night+=warm*cities*1.8*(1.-cover);
  col=mix(night,surf*.83,day);
  col=mix(col,vec3(.68,.8,.91)*(.042+.87*day),cover*.94);
  col+=teal*(rim*.51+.069*day)*(.26+.82*day);
  col+=warm*exp(-dist*2.6)*(.25+rim*.41+cover*.36);
 }
 col+=mix(teal,warm,smoothstep(.2,.94,1.-dist))*exp(-abs(alt)*12.)*.45;
 col+=vec3(.55,.79,1.)*exp(-abs(alt)*115.)*.72;
 col+=warm*(.029/(.082+dist*1.9)+.8*exp(-dist*9.));
 col+=vec3(.13,.31,.62)*exp(-abs(alt)*35.)*.52;
 // Light diffracted across the sensor by the bright limb.
 vec2 ghost=(p+sun*.55)*vec2(1.,1.4);
 col+=vec3(.14,.091,.026)*exp(-length(ghost)*11.)*.11;
 col+=vec3(.09,.14,.22)*exp(-abs(length(ghost)-.117)*100.)*.035;
 col+=vec3(1.,.81,.52)*(.85*exp(-dist*38.)+(1.-smoothstep(.016,.022,dist)));
 col+=vec3(1.,.58,.38)*exp(-abs(p.y-sun.y)*260.)*exp(-dist*2.5)*.82;
 col*=1.-.24*dot(xy,xy);
 col=col/(.90+col*.59);
 col+=vec3(1.,.83,.5)*exp(-dist*45.);
 col+=vec3((rnd(gl_FragCoord.xy)-.5)*.002);
 gl_FragColor=vec4(max(col,vec3(0.)),1.);
 }`,
  });
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  layer.add(plane);
  let target;
  return (w, h) => {
    const scale = Math.min(1.5, 2100 / Math.max(w, h));
    target?.dispose();
    target = new T.WebGLRenderTarget(
      Math.max(1,Math.round(w * scale)),
      Math.max(1,Math.round(h * scale)),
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
