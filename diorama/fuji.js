import * as T from '/diorama/assets/vendor/three.module.min.js';

export const fujiLight=Object.freeze({
  direction:173,elevation:6,brightness:104,warmth:80,shadow:72,softness:5,
});

const rad=Math.PI/180;
const az=fujiLight.direction*rad, el=fujiLight.elevation*rad;
const FUJI_SUN=new T.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
const {sin,cos,exp}=Math;
function ease(t) {
  t=Math.max(0,Math.min(t,1));
  return t*t*(3-2*t);
}

// A single radial mesh retains the irregular caldera, the northern
// shoulder and the broad western ravine of the winter silhouette.
function mountain() {
  const rows=44, cols=136;
  const coords=[0,3530,0], faces=[];
  for(let row=1;row<=rows;row++){
    const r=10900*(row/rows)**1.61;
    for(let col=0;col<cols;col++){
      const u=(2*col/cols-1)*Math.PI, a=u-.35*sin(u), s=sin(a), c=cos(a);
      const rim=377-39*sin(a+1.3)+45*cos(2*a+1.87)+16*sin(5*a);
      const lip=3718+53*exp(-30*(a-1.18)**2)+26*exp(-25*(a+.77)**2)+9*sin(12*a)+5*sin(23*a);
      const d=Math.max(0,r-rim);
      const profile=lip-192*(1-ease(r/rim))-2940*(1-exp(-d*(.000215+.000000005*d)));
      const shoulder=(-115*s-42*c+112*cos(2*a+1.4))*ease(d/4200);
      const ravine=exp(-(((s*.91-c*.415)*r/(75+.07*r))**2))*ease(c*r/620)*(1-ease((r-2200)/1150));
      const h=profile+shoulder-153*ravine;
      // Roll the foot down to the horizon. No terrain extends below it.
      coords.push(r*s,900+Math.max(0,h-900)*(1-ease((r-4950)/5950)),r*c);
      const i=1+(row-1)*cols+col, next=col+1===cols?i+1-cols:i+1;
      faces.push(row===1?0:i-cols,i,next);
      if(row>1)faces.push(i-cols,next,next-cols);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geometry.setIndex(faces);
  return geometry;
}

// Palette stops are in display sRGB. Convert back to linear light before
// Three's output transform, including the offscreen depth-of-field pass.
const finish=`
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(col+grain/255.,0.,1.),1.));
  #include <colorspace_fragment>
`;

// One sky colour on both sides of the silhouette avoids a cut edge on
// the lower slopes. Below the horizon leave the warm open background.
const atmosphere=`
  uniform vec3 sunDir;
  varying vec3 ray;
  vec3 sky(vec3 dir){
    vec3 horizon=vec3(.99,.81,.67);
    if(dir.y<=0.)return horizon;
    float h=dir.y, d=length(dir-sunDir);
    float dawn=exp(-1.65*d*d);
    vec3 low=mix(vec3(.63,.62,.72),vec3(1.,.64,.43),dawn);
    vec3 blush=mix(vec3(.46,.54,.72),vec3(.94,.68,.66),dawn);
    vec3 col=mix(low,blush,smoothstep(.055,.16,h));
    col=mix(col,vec3(.23,.39,.62),smoothstep(.115,.26,h));
    col=mix(col,vec3(.058,.16,.36),smoothstep(.23,.62,h));
    float scatter=exp(-d*d*38.)*(1.-smoothstep(.11,.225,h));
    col=mix(col,vec3(1.,.634,.302),.82*scatter);
    col=mix(col,vec3(1.,.904,.574),.92*exp(-d*18.));
    col+=vec3(.08,.11,.156)*exp(-d*53.);
    float edge=max(.00012,fwidth(d)*.55);
    float disk=1.-smoothstep(.011-edge,.011+edge,d);
    col=mix(col,vec3(1.,1.,.95),disk);
    return mix(horizon,col,smoothstep(0.,.071,h));
  }
`;
const skyFragment=`
  ${atmosphere}
  void main(){
    vec3 col=sky(normalize(ray));
    ${finish}
  }
`;

const landVertex=`
  varying vec3 ray, local;
  void main(){
    local=position;
    ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    // Keep the real parallax and lens projection. Only the depth buffer
    // range is compressed into the last ~65 m of the 520 m camera.
    float range=min(length(ray)/40000.,.98);
    gl_Position.z=gl_Position.w*(.999959+.000040*range);
  }
`;
const landFragment=`
  ${atmosphere}
  varying vec3 local;
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float rock(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
  }
  void main(){
    vec3 dir=normalize(ray);
    if(dir.y<=0.)discard;
    float r=length(local.xz), a=atan(local.x,local.z);
    vec2 fan=vec2(a*46.,r*.0019);
    fan.x+=2.7*rock(fan*vec2(.27,1.1))+.54*rock(fan*vec2(.82,3.7));
    float channels=rock(fan)+.56*rock(fan*vec2(2.81,1.66))+.16*rock(local.xz*.012);
    float gully=1.-smoothstep(.05,.20,abs(a-.43));
    float snow=smoothstep(-.19,.31,(local.y-2650.)/1540.+channels-.48*gully-.15*sin(a));
    float light=exp(-length(dir-sunDir)*10.);
    vec3 shade=vec3(.118,.154,.252)+vec3(.048,.054,.07)*snow;
    shade=mix(shade,vec3(.96,.537,.365),.68*light);
    vec3 col=mix(sky(dir),shade,smoothstep(0.,.047,dir.y));
    ${finish}
  }
`;

export function createFuji() {
  const group=new T.Group();
  group.name='Fuji';
  group.visible=false;
  const uniforms={sunDir:{value:FUJI_SUN}};
  const sky=new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:skyFragment,
  }));
  sky.name='Sunrise';
  sky.frustumCulled=false;
  sky.renderOrder=1000;
  group.add(sky);
  const peak=new T.Mesh(mountain(),new T.ShaderMaterial({
    uniforms,vertexShader:landVertex,fragmentShader:landFragment,
  }));
  peak.name='Mount Fuji';
  peak.frustumCulled=false;
  const angle=4*rad;
  peak.position.set(-20500*sin(angle),-900,-20500*cos(angle));
  peak.rotation.y=angle;
  group.add(peak);
  return group;
}
