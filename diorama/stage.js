import * as T from '/diorama/assets/vendor/three.module.min.js';
import { toRad, legsOf } from '/diorama/models.js?v=18.52.1';
import { detailedProp, prepareProp as prepareScenery } from '/diorama/scenery.js?v=18.35';
import { sheep, sheepContact, sheepPose } from '/diorama/sheep.js?v=18.54';
const exhibits={
  kemRound:'MGM-166 KEM', javelinRound:'FGM-148 ジャヴェリン', stingerRound:'AIM-92 スティンガー',
  hydraEmpty:'ハイドラ70ポッド', apfsds140:'APFSDS（装弾筒あり）', apfsds140Dart:'APFSDS（飛翔体のみ）',
};

// Use the same hemisphere as the machine paint. This also survives
// material.clone() in the translucent placement preview.
class PropFinish extends T.MeshStandardMaterial {
  onBeforeCompile(shader){
    if(!this.vertexColors)return;
    shader.vertexShader='attribute vec2 finish; varying vec2 surface;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n surface=finish;');
    shader.fragmentShader='varying vec2 surface;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surface.y;')
      .replace('#include <opaque_fragment>',`
        #if NUM_HEMI_LIGHTS > 0
        if(metalnessFactor>.2 || roughnessFactor<.6) {
          // No environment map on the workbench. Use the scene's sky and
          // ground lighting for the broad reflection across curved steel.
          float height=dot(reflect(-geometryViewDir,normal),hemisphereLights[0].direction);
          float blur=roughnessFactor*roughnessFactor;
          float elevation=smoothstep(-.08-blur,.08+blur,height);
          vec3 reflectedLightColor=mix(hemisphereLights[0].groundColor,hemisphereLights[0].skyColor,elevation);
          float grazing=pow(1.-saturate(dot(normal,geometryViewDir)),5.);
          vec3 f0=mix(vec3(.04),diffuseColor.rgb,metalnessFactor);
          outgoingLight+=RECIPROCAL_PI*reflectedLightColor*mix(f0,vec3(1.-roughnessFactor),grazing)*(1.-blur);
        }
        #endif
        #include <opaque_fragment>
    `);
  }
}

// Hard material boundaries are split at source. A normalized byte
// pair per vertex supplies both factors without another texture or draw.
function finishSurface(mesh,values){
  mesh.geometry.setAttribute('finish',new T.Uint8BufferAttribute(values,2,true));
}
function finishCode(percent){return Math.round(255*.01*percent)}

const distantShapes=new WeakMap();
function indexLevels(geometry,indices,far){
  geometry.setIndex(indices);
  if(!far?.length || far.length>=indices.length)return;
  const coarse=new T.BufferGeometry();
  for(const [name,attribute] of Object.entries(geometry.attributes))coarse.setAttribute(name,attribute);
  coarse.setIndex(far);
  sharedGeometry.add(coarse);
  distantShapes.set(geometry,coarse);
}

function displayMesh([vertices,indices,far]) {
  const count=vertices.length/11;
  const position=new Float32Array(count*3),normal=new Int8Array(count*3),color=new Uint8Array(count*3);
  const finish=new Uint8Array(count*2);
  for(let i=0;i<count;i++){
    for(let j=0;j<3;j++){
      position[i*3+j]=vertices[i*11+j]/100000;
      normal[i*3+j]=vertices[i*11+j+3];
      color[i*3+j]=vertices[i*11+j+6];
    }
    finish[i*2]=finishCode(vertices[i*11+9]);
    finish[i*2+1]=finishCode(vertices[i*11+10]);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new T.BufferAttribute(color,3,true));
  const mesh=new T.Mesh(geometry,new PropFinish({vertexColors:true}));
  finishSurface(mesh,finish);
  indexLevels(geometry,indices,far);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

let exhibitLoad;
async function loadExhibits(){
  const response=await fetch('/diorama/assets/scenery/exhibits.bin?v=18.35');
  if(!response.ok)throw Error('展示用の小物を取得できませんでした。');
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  const data=await new Response(stream).json();
  const meshes=Object.keys(exhibits).map(type=>[type,displayMesh(data[type])]);
  for(const [type,mesh] of meshes)registerProp(type,mesh);
}

export function prepareProp(type){
  if(type==='javelinKadomatsu')return prepareProp('javelinRound');
  if(!Object.hasOwn(exhibits,type))return prepareScenery(type);
  if(!templates.has(type)){
    exhibitLoad??=loadExhibits().finally(()=>{exhibitLoad=null});
    return exhibitLoad;
  }
}

const V = (x,y,z) => new T.Vector3(x,y,z);
const PI = Math.PI;
export const width = 24, depth = 18;
export const stages = {
  road: '草原の道路', steppe: '荒地', city: '市街地', runway: '飛行場', snow: '雪原', plain: '無地の台座', none:'地面無し',
};
export const props = {
  barrier: '防護壁', ruin: '崩れた壁', gravel: '瓦礫', bags: '土嚢', obstacle: '対戦車障害物',
  pine: '針葉樹', tree: '広葉樹', bush: '茂み', house: '建物', container: 'コンテナ',
  pole: '電柱', lamp: '街路灯', drums: 'ドラム缶', rail: 'ガードレール', sheep: '羊',
  ...exhibits,
};
// Loadable in saved works without adding a seasonal tile to the catalogue.
Object.defineProperty(props,'javelinKadomatsu',{value:'門松（ジャヴェリン）'});

export const initialStage = () => ({
  terrain:'road', style:'model', sky:'clear', horizon:'hills', time:'day',
  direction:-42, elevation:47, brightness:100, shadow:82, softness:3, warmth:0, backdrop:'mist',
});
export const backgrounds = {
  mist:['ウォームグレー','#e7e4df'], graphite:['チャコール','#484a4c'],
  steel:['ブルーグレー','#b7c4ce'], green:['グリーンバック','#00ff00'],
};
export const legacyBackgrounds={sand:'#e1d1b5',white:'#fafafa'};
const backdrop=s=>s.backdrop==='custom'?s.backdropColor:legacyBackgrounds[s.backdrop]??(backgrounds[s.backdrop]??backgrounds.mist)[1];

function rng(seed) {
  return () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
}
function canvas(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c.getContext('2d',{willReadFrequently:true});
}
function tex(c) {
  const map=new T.CanvasTexture(c.canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function strokes(c, rand, strength) {
  for(const [span,alpha] of [[100,.12],[40,.09],[12,.085],[4,.095],[1,.15]]) {
    const w=Math.ceil(c.canvas.width/span), h=Math.ceil(c.canvas.height/span);
    const n=canvas(w,h), im=n.createImageData(w,h);
    const a=im.data;
    for(let i=0;i<a.length;i+=4) {
      const val=rand()*255;
      a[i]=val; a[i+1]=val; a[i+2]=val; a[i+3]=255;
    }
    n.putImageData(im,0,0);
    c.globalAlpha=alpha*strength;
    c.drawImage(n.canvas,0,0,c.canvas.width,c.canvas.height);
  }
  c.globalAlpha=1;
}

// x/z are metres on the tabletop. The back edge maps to the top of the canvas.
const lane={left:-1.6,right:6.1};
const crossing={x:8.15,kerb:5.54};
// Street level stays at zero on both flat surfaces, including the AWGS
// contact plane. Only the two drainage channels sit below the surface.
function streetBed(){
  const k=crossing.kerb,vertices=[],uv=[],indices=[];
  // UVs are continuous around the rolled edge, so a joint follows the
  // whole section. Duplicate vertices at each crease for flat normals.
  const section=x=>{
    const slope=T.MathUtils.smoothstep(Math.abs(x-crossing.x),1.62,2.22);
    const low=-.012-.041*slope;
    return [[0,0],[k-.34,0],[k-.331,-.003],[k-.018,low],[k-.01,low+.004],
      [k-.004,-.006],[k+.002,-.0015],[k+.011,0],[depth/2,0]];
  };
  const xs=[-12,...[-2.22,-1.92,-1.62,1.62,1.92,2.22].map(d=>crossing.x+d),12];
  for(const sign of [-1,1])for(let i=1;i<xs.length;i++){
    const x=xs[i-1],X=xs[i],left=section(x),right=section(X);
    for(let j=1;j<left.length;j++){
      const n=vertices.length/3;
      for(const [a,[z,y]] of [[x,left[j-1]],[x,left[j]],[X,right[j]],[X,right[j-1]]]){
        vertices.push(a,-sign*z,y);uv.push(.5+a/width,.5-sign*z/depth);
      }
      if(sign===1)indices.push(n,n+1,n+2,n,n+2,n+3);
      else indices.push(n,n+2,n+1,n,n+3,n+2);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);g.computeVertexNormals();
  return g;
}

function shopPaving(c,rect,front){
  const k=crossing.kerb,walk=k+.106,lot=7.29;
  // Both footways use the same unjointed asphalt and the ground's
  // fine grain. Only the building side has a tiled private apron.
  rect(-12,walk,24,9-walk,'#767675');
  if(!front)return;
  const random=rng(2881068874); // original tile sequence, starting at the first tile
  rect(-12,lot-.082,24,.082,'#b3a79a');
  rect(-12,lot-.014,24,.014,'#665d54');
  rect(-12,lot,24,1.71,'#a39f96');
  for(let j=0;j<17;j++)for(let i=0;i<240;i++){
    const x=i*.1-12,z=lot+j*.1,v=184+Math.floor(random()*16);
    rect(x,z,.092,.092,'rgb('+(v+7)+','+(v+5)+','+(v-6)+')');
  }
  for(const x of [-3.24,4.22])rect(x,lot,.024,1.71,'#7c7570');
  // Tile markings and contact darkening under the recessed entrance.
  for(let j=0;j<7;j++){
    const x=-11.67+j*.52;
    c.beginPath();c.moveTo(x,8.35);c.lineTo(x-.21,7.6);
    c.strokeStyle='#fffcf1ba';c.lineWidth=.062;c.stroke();
  }
  for(const [x,end,z] of [[-12,-3.24,8.65],[-3.16,4.18,8.94],[4.26,12,8.15],[-4.87,-3.70,7.77]]){
    const shade=c.createLinearGradient(0,z-.30,0,z);
    shade.addColorStop(0,'#211d1800');shade.addColorStop(1,'#211d1863');
    rect(x,z-.30,end-x,.34,shade);
  }
}

function pavement(c,r,kind,s,w,h){
  const city=kind==='city';
  const rect=(x,z,a,b,color)=>{c.fillStyle=color;c.fillRect(x,z,a,b)};
  c.save();c.scale(s,s);c.translate(width/2,depth/2);
  if(city){
    for(const sign of [-1,1]){
      c.save();c.scale(1,sign);
      shopPaving(c,rect,sign<0);
      c.restore();
    }
    c.rotate(-PI/2);
  }else{
    // Long bands of growth, then smaller variations within each patch.
    rect(-12,-9,24,18,'#87904f');
    for(let i=0;i<1650;i++){
      const x=24*r()-12,z=18*r()-9;
      c.fillStyle=Math.sin(.66*x+.23*z)+Math.cos(z*.74-x*.28)+r()>.85?
        'rgba(183,176,91,.16)':'rgba(62,98,45,.13)';
      c.beginPath();c.ellipse(x,z,.25+r()*1.45,.06+r()*.42,-.28+.15*r(),0,2*PI);c.fill();
    }
    for(let i=0;i<38000;i++){
      const x=24*r()-12,z=18*r()-9;
      rect(x,z,.012+r()*.065,.009+r()*.024,r()>.55?'rgba(218,203,112,.36)':'rgba(33,57,21,.25)');
    }
  }
  const left=city?-crossing.kerb:lane.left,right=city?crossing.kerb:lane.right;
  const mid=(left+right)/2,half=city?12:9;
  if(!city)for(const edge of [left,right]){
    const g=c.createLinearGradient(edge-.85,0,edge+.85,0);
    g.addColorStop(0,'rgba(164,152,105,0)');g.addColorStop(.5,'#a89972');g.addColorStop(1,'rgba(164,152,105,0)');
    rect(edge-.85,-half,1.7,half*2,g);
    for(let i=0;i<2400;i++)rect(edge+(r()-.5)*r()*1.52,r()*18-9,r()*.068,.02+r()*.047,r()<.4?'#746e50':'#b2aa80');
  }
  rect(left,-half,right-left,2*half,city?'#67686a':'#646363');
  const track=(right-left)*.25;
  for(const offset of [-track,track])for(const side of [-.92,.92]){
    const x=mid+offset+side,g=c.createLinearGradient(x-.56,0,x+.56,0);
    g.addColorStop(0,'rgba(29,27,31,0)');g.addColorStop(.5,'rgba(29,27,31,.2)');g.addColorStop(1,'rgba(29,27,31,0)');
    rect(x-.56,-half,1.12,half*2,g);
  }
  const white='#e5e4d9';
  if(city){
    // After rotation local x runs from the near pavement to the far one.
    const a=crossing.x-1.6,b=crossing.x+1.6;
    for(const sign of [-1,1]){
      c.save();c.scale(sign,1);
      // One section per joint, from the channel apron to the outside
      // of the upstand. Cast inlet covers replace a section, never a stripe.
      const damper=rng(sign>0?192:532);
      rect(right-.34,-12,.446,24,'#635f5b');
      for(let j=0;j<40;j++){
        const y=-12+j*.6,n=Math.floor(damper()*17);
        rect(right-.332,y+.007,.431,.587,'rgb('+(156+n)+','+(153+n)+','+(146+n)+')');
        rect(right-.09,y+.007,.092,.587,'#40362a27');
        rect(right-.028,y+.007,.024,.587,'#403c3448');
        rect(right+.004,y+.007,.09,.587,'#fff5de30');
        rect(right-.325,y+.009,.416,.01,'#ebe4d85c');
        if(j===(sign>0?7:10)||j===(sign>0?27:25)||j===38){
          const u=right-.302;
          rect(u,y+.044,.25,.51,'#373a3a');
          rect(u+.012,y+.056,.226,.486,'#767774');
          for(let m=0;m<14;m++){
            for(const t of [.025,.132])rect(u+t,y+.068+m*.0335,.093,.021,'#292c2c');
          }
        }
      }
      for(const [y,len] of [[-12,12+a],[b,12-b]])rect(right-.62,y,.13,len,white);
      c.restore();
    }
    for(let j=0;j<12;j++)rect(-4.6+j*.8,a,.4,3.2,white);
    rect(.12,a-.94,right-.67,.32,white);rect(left+.55,b+.62,right-.67,.32,white);
    rect(-.08,-12,.16,a+12,'#e39a3c');rect(-.08,b,.16,12-b,'#e39a3c');
    for(const [x,y] of [[1.12,-7.85],[-1.48,.8]]){
      for(const [rad,col] of [[.36,'#383a3d'],[.317,'#555759']]){
        c.fillStyle=col;c.beginPath();c.arc(x,y,rad,0,2*PI);c.fill();
      }
      for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)if(i*i+j*j<15)rect(x+i*.075-.022,y+j*.075-.011,.044,.022,'#383b3e');
    }
  }else{
    for(const x of [left+.3,right-.42])rect(x,-9,.12,18,white);
    for(const z of [-8.5,.5])rect(mid-.075,z,.15,4.5,white);
    for(let i=0;i<900;i++)rect((r()>.5?right:left)+(r()-.5)*.17,r()*18-9,.02+r()*.064,.014+r()*.097,r()>.5?'#69675d':'#847e69');
  }
  c.restore();
  strokes(c,r,.52);
}

function apron(c,r,s,w,h) {
  // Bare cast slabs. Vary the pour slightly across the joints.
  const size=6*s;
  for(let y=0;y<h;y+=size) for(let x=0;x<w;x+=size) {
    const v=159+Math.floor(r()*11);
    c.fillStyle='rgb('+(v+4)+','+(v+2)+','+(v-5)+')';c.fillRect(x,y,size,size);
    c.fillStyle='#858480';c.fillRect(x,y,1.55,size);c.fillRect(x,y,size,1.55);
    c.fillStyle='#c8c5bd';c.fillRect(x+1.55,y+1.55,1,size);c.fillRect(x+1.55,y+1.55,size,1);
  }
  strokes(c,r,.48);
}

function surface(kind, shoulder=null) {
  const r=rng(812), s=72, w=s*width, h=s*depth;
  const c=canvas(w,h);
  const rect=(x,y,sx,sy,color)=>{c.fillStyle=color;c.fillRect(x,y,sx,sy)};
  const base={road:'#ae976f', city:'#857e71', steppe:'#ab926a', snow:'#eef2f1', plain:'#bbb8b1', runway:'#a1a194'}[kind];
  rect(0,0,w,h,base);
  const road=kind==='road'||kind==='city';
  if (kind==='steppe' || kind==='snow') {
    for(let i=0;i<5200;i++) {
      const x=r()*w,y=r()*h,rad=(r()**5*90+1);
      c.fillStyle=kind==='snow'?'rgba(103,118,132,.025)':(r()<.5?'rgba(63,65,31,.09)':'rgba(210,191,153,.12)');
      c.beginPath();c.ellipse(x,y,rad,rad*(.15+.6*r()),r()*PI,0,2*PI);c.fill();
    }
  }
  if(road) pavement(c,r,kind,s,w,h);
  else if(kind==='runway') apron(c,r,s,w,h);
  else if (kind!=='plain') {
    for(let i=0;i<48000;i++) {
      const x=r()*w,y=r()*h;
      const m=kind==='snow'?.09:.3;
      rect(x,y,r()**3*5+.5,r()**3*4+.5,r()>.5?'rgba(248,240,214,'+m+')':'rgba(48,38,24,'+m+')');
    }
    if (kind!=='snow') for(let i=0;i<68;i++) {
      let x=r()*w,y=r()*h;
      c.beginPath();c.moveTo(x,y);
      for(let j=0;j<r()*20+4;j++) {
        x+=r()*28-10; y+=r()*24-7; c.lineTo(x,y);
      }
      c.strokeStyle='rgba(43,34,28,'+(.08+r()*.33)+')';c.lineWidth=.8+r()*2;c.stroke();
    }
    strokes(c,r,kind==='snow'?.28:.85);
  } else strokes(c,r,.12);
  if(shoulder) {
    // Fade either side of the road into the same pixels as the adjacent field.
    const fade=c.createLinearGradient(0,0,w,0);
    for(const [position,alpha] of [[0,1],[.15,0],[.918,0],[1,1]])
      fade.addColorStop(position,'rgba(0,0,0,'+alpha+')');
    c.globalCompositeOperation='destination-out';
    rect(0,0,w,h,fade);
    c.globalCompositeOperation='destination-over';
    c.drawImage(shoulder.image,0,0);
    c.globalCompositeOperation='source-over';
  }
  const t=tex(c);
  t.wrapS=t.wrapT=T.MirroredRepeatWrapping;
  return t;
}

// Batch untextured props and terrain by vertex colour.
const block=new T.BoxGeometry(1,1,1), rock=new T.IcosahedronGeometry(1,0);
const cylinder=new T.CylinderGeometry(1,1,1,12);
const taperedPost=new T.CylinderGeometry(.72,1,1,80);
const v=V(), nrm=V(), matrix=new T.Matrix4(), q=new T.Quaternion();
const normalMatrix=new T.Matrix3();

class Batch {
  constructor(seed=42) { this.p=[];this.n=[];this.c=[];this.r=rng(seed) }
  add(geo,center,size,paint,rot=null) {
    const color=new T.Color(paint);
    const norm=geo.attributes.normal, pos=geo.attributes.position;
    matrix.compose(center,rot || q.identity(),size);
    normalMatrix.getNormalMatrix(matrix);
    const total=geo.index?.count || pos.count;
    for(let i=0;i<total;i++) {
      const j=geo.index ? geo.index.getX(i) : i;
      v.fromBufferAttribute(pos,j).applyMatrix4(matrix);
      nrm.fromBufferAttribute(norm,j).applyNormalMatrix(normalMatrix);
      this.p.push(v.x,v.y,v.z);
      this.n.push(nrm.x,nrm.y,nrm.z);
      this.c.push(color.r,color.g,color.b);
    }
  }
  box(x,y,z,w,h,d,color,rx=0,ry=0,rz=0) {
    this.add(block,V(x,y,z),V(w,h,d),color,q.setFromEuler(new T.Euler(rx,ry,rz)));
  }
  rod(a,b,r,color,geo=cylinder) {
    const direction=b.clone().sub(a);
    this.add(geo,a.clone().lerp(b,.5),V(r,direction.length(),r),color,
      q.setFromUnitVectors(V(0,1,0),direction.normalize()));
  }
  tri(a,b,c,color) {
    const norm=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const col=new T.Color(color);
    for (const point of [a,b,c]) {
      this.p.push(point.x,point.y,point.z);
      this.n.push(norm.x,norm.y,norm.z);
      this.c.push(col.r,col.g,col.b);
    }
  }
  make() {
    const g=new T.BufferGeometry();
    for(const [key,a] of [['position',this.p],['normal',this.n],['color',this.c]]) g.setAttribute(key,new T.Float32BufferAttribute(a,3));
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91}));
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
}

// The four courses press into one another. The end folds taper, while
// the long sides bulge around a pinched seam. Keep the bottom course flat.
function sandbags(b) {
  const fabric=['#8b7b59','#998963','#93805a','#a0906c'];
  const sections=[[-1,.14,.76],[-.93,.40,.87],[-.79,.82,.94],[-.58,.98,1],
    [-.23,1,1],[.2,1,1],[.53,.97,1],[.75,.86,.92],[.91,.54,.85],[1,.17,.76]];
  const rim=[[1,0],[.93,.68],[.69,.93],[.27,1],[.04,.955],[-.16,1],[-.65,.93],
    [-.95,.67],[-1,0],[-.95,-.67],[-.65,-.93],[-.16,-1],[.04,-.955],[.27,-1],[.69,-.93],[.93,-.68]];
  const count=rim.length;
  const faces=[];
  for(let j=0;j<sections.length-1;j++)for(let k=0;k<count;k++){
    const a=j*count+k, c=j*count+(k+1)%count;
    faces.push(a,c,a+count,c,c+count,a+count);
  }
  const last=(sections.length-1)*count;
  for(let i=1;i<count-1;i++)faces.push(0,i+1,i,last,last+i,last+i+1);
  for(let row=0;row<4;row++)for(let i=0;i<7-(row%2);i++) {
    // A wider second course supports both ends of the next row.
    const x=(i-3+row%2*.5)*(row===1?.613:.54), z=x*x*.093+(b.r()-.5)*.04;
    const cloth=fabric[Math.floor(b.r()*fabric.length)];
    const phase=b.r()*2*PI, wide=.213+.019*b.r();
    const vertices=[];
    for(const [u,h,w] of sections){
      const pinch=.009*Math.sin(phase+u*6);
      for(const [y,t] of rim) {
        const fold=Math.sin(phase+u*13+t*2);
        const rise=.091*y*h+pinch*(1-Math.abs(y))+.006*fold;
        vertices.push(u*(.283+.012*t*t),row===0?Math.max(-.084,rise):rise,
          (wide*w+.008*fold)*t+.009*Math.sin(phase+u*4));
      }
    }
    const skin=new T.BufferGeometry();
    skin.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    skin.setIndex(faces);
    skin.computeVertexNormals();
    const turn=new T.Quaternion().setFromEuler(new T.Euler(0,-x*.185+.048*(b.r()-.5),row?.026*Math.sin(phase):0));
    const scale=V(row===1?1.133:1,1,1),center=V(x,.084+row*.161,z);
    b.add(skin,center,scale,cloth,turn);
    // Raised selvage follows the actual creased edge of the sack.
    for(const k of [4,12]){
      const point=(j,h)=>V().fromArray(vertices,3*(count*j+k)).add(V(0,h,k===4?.002:-.002))
        .multiply(scale).applyQuaternion(turn).add(center);
      for(let j=1;j<sections.length;j++){
        const a=point(j-1,-.006),d=point(j,-.006),e=point(j,.006),f=point(j-1,.006);
        b.tri(a,d,e,'#726342');b.tri(a,e,f,'#726342');
      }
    }
    skin.dispose();
  }
}

function obstacle(b) {
  const beam='#564e44',edge='#6d6150',plate='#484640',pin='#878374';
  const angle=.80, height=1.14*Math.cos(angle)+.095*Math.sin(angle);
  const center=V(0,height,0);
  for(const orientation of [new T.Euler(0,0,angle),new T.Euler(0,0,-angle),new T.Euler(PI/2,0,0)]){
    const rotation=new T.Quaternion().setFromEuler(orientation);
    const point=(x,y,z)=>V(x,y,z).applyQuaternion(rotation).add(center);
    for(const z of [-.084,.084]){
      b.add(block,point(0,0,z),V(.19,2.28,.022),edge,rotation);
      for(const sign of [-1,1]) {
        const y=sign*1.08;
        b.add(block,point(0,y,z*1.15),V(.079,.037,.006),beam,rotation);
      }
    }
    b.add(block,center,V(.022,2.28,.161),beam,rotation);
    for(const y of [-.32,.32])b.add(block,point(0,y,0),V(.158,.021,.15),plate,rotation);
  }
  for(const side of [-1,1]) {
    b.box(0,height,side*.115,.45,.45,.036,plate,0,0,PI/4);
    for(const sign of [-1,1])for(const pos of [.142,.222]){
      for(const [x,y] of [[sign*pos,0],[0,sign*pos]])
        b.rod(V(x,height+y,side*.13),V(x,height+y,side*.151),.024,pin);
    }
  }
}

// Roll-formed beam with two raised ribs and a short offset for the lap
// between neighbouring sections along the road.
function guardRail(b) {
  const steel='#858c8b',edge='#aeb2ae',frame='#626965';
  const section=[[.417,.172],[.437,.189],[.475,.249],[.51,.249],[.563,.185],
    [.59,.185],[.642,.249],[.678,.249],[.716,.189],[.73,.172]];
  for(let j=1;j<section.length;j++){
    const [y,z]=section[j-1], [h,d]=section[j];
    const finish=j===1||j===9?frame:j===3||j===7?edge:steel;
    for(const [x,length,offset] of [[-.04,4.50,0],[2.25,.08,.015]]){
      b.box(x,(y+h)/2,(z+d)/2+offset,length,Math.hypot(h-y,d-z)+.004,.012,finish,Math.atan2(d-z,h-y));
    }
  }
  for(const x of [-2.15,0,2.15]){
    b.box(x,.375,0,.106,.75,.099,frame);
    b.box(x,.749,0,.115,.027,.104,steel);
    b.box(x,.57,.11,.104,.18,.13,frame);
    b.box(x,.574,.168,.154,.25,.025,steel);
    for(const dx of [-.041,.041])b.rod(V(x+dx,.576,.177),V(x+dx,.576,.206),.019,frame);
    b.rod(V(x,.57,-.067),V(x,.57,-.042),.035,steel);
    b.rod(V(x,.57,-.081),V(x,.57,-.062),.019,frame);
    b.box(x,.744,.117,.053,.063,.218,steel);
    b.rod(V(x,.78,.19),V(x,.78,.229),.055,frame);
    b.rod(V(x,.78,.229),V(x,.78,.235),.045,'#d88d3b');
  }
}

function oilDrums(b) {
  const shell=new T.CylinderGeometry(1,1,1,80);
  const bead=new T.TorusGeometry(.286,.014,12,80);
  const steel='#73766e';
  for(let i=0;i<3;i++){
    const x=(i-1)*.62, z=i===1?.37:0, angle=[-.35,.32,.74][i];
    const coat=['#61644e','#8d4937','#555e50'][i];
    const disk=(dx,dz,y,h,r,c)=>b.rod(V(x+dx,y,z+dz),V(x+dx,y+h,z+dz),r,c,r>.1?shell:undefined);
    disk(0,0,.012,.88,.286,coat);
    for(const y of [.014,.31,.58,.895]){
      b.add(bead,V(x,y,z),V(1,1,1),y<.02||y>.8?steel:coat,q.setFromAxisAngle(V(1,0,0),PI/2));
    }
    disk(0,0,.891,.004,.27,coat);
    for(const sign of [-1,1]){
      const dx=sign*.196*Math.cos(angle), dz=sign*.196*Math.sin(angle), r=sign===1?.041:.027;
      disk(dx,dz,.894,.015,r+.009,steel);
      disk(dx,dz,.908,.012,r,'#404339');
      b.box(x+dx,.922,z+dz,r*1.27,.006,.012,steel,0,-angle);
    }
    // Weld seam along the wall and two pressed shoulders at each rolling hoop.
    b.box(x+.284*Math.sin(angle),.452,z+.284*Math.cos(angle),.017,.847,.007,coat,0,angle);
    for(const y of [.31,.58]){
      for(const s of [-1,1])b.add(bead,V(x,y+.021*s,z),V(.983,.983,.53),coat,q.setFromAxisAngle(V(1,0,0),PI/2));
    }
  }
  shell.dispose();bead.dispose();
}

// 20 ft x 8 ft box with a pair of doors on the end and on one side.
// The sheet folds are continuous, including the slopes into each valley.
function freightContainer(b){
  const red='#904f3d',rim='#784237',steel='#9a9991',hinge='#76564a',seal='#312e2b';
  const quad=(a,c,d,e,color)=>{b.tri(a,c,d,color);b.tri(a,d,e,color)};
  function folds(at,half,height,count,depth){
    const pitch=2*half/count;
    let x=-half,z=0;
    for(let i=0;i<count;i++){
      for(const [u,rise] of [[.17,0],[.32,depth],[.68,depth],[.83,0],[1,0]]){
        const end=(i+u)*pitch-half;
        quad(at(x,0,z),at(end,0,rise),at(end,height,rise),at(x,height,z),z||rise?red:'#834837');
        x=end;z=rise;
      }
    }
  }
  // Recessed slot in the corner casting. The lip is rounded at both ends.
  function slot(center,u,v,normal){
    let prev;
    for(let i=0;i<=32;i++){
      const a=2*PI*i/32,x=Math.cos(a),y=Math.sin(a);
      const at=(k,h)=>center.clone().addScaledVector(u,k*x).addScaledVector(v,k*y).addScaledVector(normal,h);
      const ring=[at(1.16,.001),at(1,.004),at(.88,.001)];
      if(prev){
        quad(prev[0],ring[0],ring[1],prev[1],hinge);
        quad(prev[1],ring[1],ring[2],prev[2],'#482d26');
        b.tri(prev[2],ring[2],at(0,.001),seal);
      }
      prev=ring;
    }
  }
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      b.box(2.942*s,1.219,1.137*t,.146,2.218,.134,rim);
      for(const j of [-1,1]){
        const center=V(s*2.94,1.219+j*1.16,t*1.138);
        b.add(block,center,V(.178,.118,.162),'#704339');
        slot(center.clone().setX(s*3.029),V(0,0,.034),V(0,.042,0),V(s,0,0));
        slot(center.clone().setZ(t*1.219),V(.043,0,0),V(0,.029,0),V(0,0,t));
        if(j>0)slot(center.clone().setY(2.438),V(.056,0,0),V(0,0,.032),V(0,1,0));
      }
    }
    b.box(s*2.943,.077,0,.121,.137,2.13,rim);
    b.box(s*2.943,2.37,0,.121,.113,2.13,rim);
    b.box(0,2.37,s*1.159,5.71,.113,.098,rim);
    // The openings in the lower rail are real fork pockets.
    const edges=[-2.86,-1.071,-.779,-.569,-.277,.277,.569,.779,1.071,2.86];
    for(let i=1;i<edges.length;i++){
      const x=(edges[i-1]+edges[i])/2,w=edges[i]-edges[i-1];
      if(i%2)b.box(x,.079,s*1.161,w,.138,.095,rim);
      else for(const y of [.025,.135])b.box(x,y,s*1.153,w,.026,.116,hinge);
    }
  }
  b.box(0,.146,0,5.87,.026,2.32,rim);
  for(const x of [-.925,-.423,.423,.925]){
    for(const j of [-1,1])b.box(x+j*.141,.08,0,.012,.094,2.28,seal);
    b.box(x,.029,0,.29,.015,2.28,seal);
  }
  folds((u,y,d)=>V(u,.14+y,-1.155-d),2.883,2.19,21,.044);
  folds((u,y,d)=>V(-2.941-d,.14+y,u),1.09,2.19,8,.046);
  folds((u,y,d)=>V(u,2.377+d,1.141-y),2.91,2.282,28,.026);
  for(const sign of [-1,1]){
    folds((u,y,d)=>V(sign*2.023+u,.14+y,1.155+d),.862,2.19,6,.044);
    b.box(sign*1.173,1.23,1.154,.119,2.19,.093,rim);
    b.box(sign*2.616,2.093,-1.202,.213,.134,.027,rim);
    for(let i=0;i<4;i++)b.box(sign*2.616,2.05+i*.027,-1.22,.159,.012,.016,hinge);
  }
  function doors(end,half){
    const at=(u,y,d)=>end?V(2.906+d,y,-u):V(u,y,1.089+d);
    const plate=(u,y,d,w,h,t,color)=>b.add(block,at(u,y,d),end?V(t,h,w):V(w,h,t),color);
    const pin=(u,y,d,h,r,color)=>b.rod(at(u,y-h/2,d),at(u,y+h/2,d),r,color);
    for(const s of [-1,1]){
      const center=s*half/2;
      plate(center,1.23,.005,half,2.172,.023,seal);
      plate(center,1.23,.025,half-.034,2.121,.023,red);
      for(const y of [.205,.887,1.575,2.255]){
        const lo=center-half/2+.027,hi=center+half/2-.027;
        for(const [h,d,k,e] of [[-.062,.036,-.031,.061],[-.031,.061,.031,.061],[.031,.061,.062,.036]]){
          quad(at(lo,y+h,d),at(hi,y+h,d),at(hi,y+k,e),at(lo,y+k,e),red);
        }
        // Offset straps climb from the pressed door rib to a pin outboard
        // of the jamb. Two ears on the stationary leaf straddle the knuckle.
        const axis=s*(half+.014),face=end?.109:.1115;
        plate(s*(half-.121),y,.068,.106,.062,.02,hinge);
        for(const u of [.102,.149])b.rod(at(s*(half-u),y,.076),at(s*(half-u),y,.085),.01,steel);
        b.box(...at(s*(half-.048),y,.10).toArray(),.096,.059,.019,hinge,
          0,(end?PI/2:0)-s*PI/4);
        plate(s*(half-.003),y,.132,.046,.061,.019,hinge);
        plate(s*(half+.059),y,face+.008,.072,.151,.022,rim);
        pin(axis,y,.137,.174,.012,steel);
        pin(axis,y,.137,.071,.022,hinge);
        for(const j of [-1,1]){
          const h=y+j*.057;
          plate(s*(half+.044),h,.13,.064,.034,.026,hinge);
          pin(axis,h,.137,.035,.024,hinge);
          pin(axis,y+j*.08,.137,.01,.016,steel);
        }
      }
      for(const outside of [false,true]){
        // The outer keepers on the side doors sit on the webs BETWEEN
        // the fork pockets, leaving each channel clear from either end.
        const u=s*(outside?(end?half-.248:.674):.112);
        pin(u,1.223,.081,2.257,.018,steel);
        for(const y of [.205,.887,1.575,2.255]){
          plate(u,y,.072,.091,.068,.027,hinge);
          pin(u,y,.081,.056,.025,steel);
        }
        for(const y of [.103,2.351]){
          plate(u,y,.091,.123,.061,.054,rim);
          pin(u,y,.084,.074,.031,steel);
        }
        const y=outside?.52:.688,sign=outside?-s:s;
        pin(u,y,.081,.081,.03,hinge);
        plate(u+sign*.147,y,.107,.31,.031,.024,steel);
        plate(u+sign*.23,y,.078,.054,.129,.079,rim);
        plate(u+sign*.23,y,.123,.034,.082,.019,steel);
        b.rod(at(u+sign*.23,y+.034,.129),at(u+sign*.23,y+.034,.14),.011,seal);
      }
    }
  }
  doors(true,1.067);doors(false,1.115);
}

function utilityPole(b) {
  const wood='#625344', steel='#696f6c', porcelain='#afa78d', cable='#383b38';
  b.rod(V(0,0,0),V(0,7.4,0),.13,wood,taperedPost);
  for(const y of [.76,1.2])b.rod(V(0,y,0),V(0,y+.13,0),.13,'#bda05a');
  for(const y of [6.4,7.32]){
    b.box(0,y,.096,2.4,.114,.114,steel);
    b.rod(V(0,y-.096,0),V(0,y+.069,0),.12,cable);
    for(const sign of [-1,1]){
      b.rod(V(0,y-.47,.09),V(sign*.759,y-.035,.09),.025,steel);
      for(const x of [sign*.52,sign]) {
        b.rod(V(x,y+.051,.096),V(x,y+.24,.096),.035,porcelain);
        for (const h of [.096,.15,.204])b.rod(V(x,y+h,.096),V(x,y+h+.023,.096),.079,porcelain);
      }
    }
  }
  for(const y of [5.14,5.71])b.box(.325,y,0,.728,.067,.133,steel);
  b.rod(V(.423,5.12,0),V(.423,5.79,0),.252,'#797c74');
  for(const y of [5.11,5.765])b.rod(V(.423,y,0),V(.423,y+.045,0),.287,steel);
  for(const x of [.309,.545]){
    b.rod(V(x,5.797,0),V(x,5.983,0),.045,porcelain);
    b.rod(V(x,5.982,0),V(x-.087,6.122,.021),.013,cable);
    b.rod(V(x-.087,6.122,.021),V(.067,6.369,.11),.013,cable);
  }
  for(let j=0;j<14;j++){
    const angle=PI*(.105+j*.06),dx=.255*Math.cos(angle),dz=.255*Math.sin(angle);
    b.box(.423+dx,5.441,dz,.073,.477,.012,steel,0,-angle);
  }
  for(const y of [5.085,5.69,6.374,7.302]){
    b.rod(V(0,y,0),V(0,y+.04,0),.114,steel);
    b.box(0,y+.02,-.108,.078,.046,.029,cable);
  }
  for(const y of [6.4,7.32])for(const sign of [-1,1]){
    b.rod(V(sign*.727,y,.135),V(sign*.727,y,.18),.029,porcelain);
    b.rod(V(sign*.727,y,.165),V(sign*.727,y,.194),.017,steel);
  }
  b.rod(V(0,.16,.139),V(0,5.29,.139),.022,steel);
  for(const y of [.514,2.12,3.72,5.11])b.box(0,y,.128,.084,.042,.094,cable);
}

// A tapered shaft, swept arm and a cast LED head. The collar grips the
// last 120 mm of a 60.5 mm tube. The optic is recessed below the rim.
function streetLamp(b){
  const zinc='#929a9d',edge='#687176',body='#afb6b9',dark='#394146';
  const vertical=(x,z,a,h,r,c)=>b.rod(V(x,a,z),V(x,a+h,z),r,c);
  b.box(0,.031,0,.39,.062,.39,'#8a8a83');
  b.box(0,.077,0,.316,.031,.316,edge);
  for(const x of [-.122,.122])for(const z of [-.122,.122]){
    vertical(x,z,.092,.009,.029,zinc);
    vertical(x,z,.100,.030,.021,edge);
    vertical(x,z,.129,.013,.014,zinc);
  }
  const shaft=new T.CylinderGeometry(.047,.103,6.82,80);
  b.add(shaft,V(0,3.5,0),V(1,1,1),zinc);shaft.dispose();
  vertical(0,0,.09,.21,.111,edge);
  vertical(0,0,.287,.028,.114,zinc);
  // Service hatch follows the curve of the shaft.
  for(const [angle,radius,y,h,paint] of [[.66,.103,.78,.433,edge],[.58,.107,.787,.418,zinc]]){
    const cover=new T.CylinderGeometry(radius-.003,radius,h,16,1,true,-angle,angle*2);
    b.add(cover,V(0,y+h/2,0),V(1,1,1),paint);cover.dispose();
  }
  for(const y of [.82,1.162])b.rod(V(0,y,.103),V(0,y,.113),.009,dark);
  vertical(0,0,6.796,.123,.053,edge);
  const path=new T.CubicBezierCurve3(V(0,6.887,0),V(0,7.567,0),V(0,7.868,.681),V(0,7.868,1.26));
  const tube=new T.TubeGeometry(path,36,.035,32,false);
  b.add(tube,V(),V(1,1,1),zinc);tube.dispose();
  const shaftEnd=(a,d,r,c)=>b.rod(V(0,7.868,a),V(0,7.868,d),r,c);
  shaftEnd(1.25,1.481,.03025,zinc);
  shaftEnd(1.36,1.518,.046,body);
  shaftEnd(1.355,1.375,.048,edge);
  for(const z of [1.392,1.452])vertical(0,z,7.798,.033,.009,edge);
  // Cross sections are in the vertical plane, looking along the arm.
  const shape=[[1.437,.052,.07],[1.526,.099,.103],[1.655,.146,.123],
    [1.812,.155,.119],[1.931,.142,.081],[1.985,.113,.052],[2.011,.077,.038]];
  const profile=[[-.94,0],[-1,.21],[-.91,.56],[-.62,.91],[-.22,1],[.22,1],[.62,.91],[.91,.56],[1,.21],[.94,0]];
  const ring=([z,w,h])=>profile.map(([a,d])=>V(a*w,7.823+h*d,z));
  const face=(a,c,d,e,col)=>{b.tri(a,c,d,col);b.tri(a,d,e,col)};
  const shell=new T.BufferGeometry(),points=shape.flatMap(ring),indices=[];
  const stride=profile.length;
  for(let k=0;k<points.length-stride;k++){
    if(k%stride===stride-1)continue;
    indices.push(k,k+1,k+1+stride,k,k+1+stride,k+stride);
  }
  shell.setFromPoints(points);shell.setIndex(indices);shell.computeVertexNormals();
  b.add(shell,V(),V(1,1,1),body);shell.dispose();
  for(const section of [shape[0],shape.at(-1)]){
    const end=ring(section);
    for(let j=1;j<end.length-1;j++)b.tri(end[0],end[j],end[j+1],body);
  }
  for(let i=1;i<shape.length;i++){
    const [z,w]=shape[i-1],[z1,w1]=shape[i];
    for(const [scale,y,tint] of [[.95,7.822,edge],[.855,7.819,i<3?zinc:'#d6dbd3']]){
      face(V(-w*scale,y,z),V(w*scale,y,z),V(w1*scale,y,z1),V(-w1*scale,y,z1),tint);
    }
    for(const s of [-1,1]){
      const a=V(s*w*.94,7.824,z),d=V(s*w1*.94,7.824,z1);
      b.rod(a,d,.009,body);
      vertical(s*w*.89,z,7.808,.016,.006,dark);
    }
  }
  for(let j=0;j<5;j++)for(let k=-2;k<=2;k++){
    vertical(.038*k,1.693+j*.056,7.814,.005,.014,'#eee8d2');
  }
  b.box(0,7.815,1.655,.26,.015,.016,edge);
  vertical(0,1.659,7.944,.018,.022,dark);
}

// Keep the stage terrain's batching separate. Hardware retains the source
// indices, so a curved edge and its cap can have different normals without
// copying every vertex for every triangle.
const hardwareMetals=new Map([
  ['#9a9991',[48,74]], ['#878374',[51,68]], ['#73766e',[49,64]],
  ['#696f6c',[52,65]], ['#afa78d',[32,0]], ['#383b38',[84,0]],
  ['#312e2b',[82,0]], ['#d88d3b',[34,0]], ['#eee8d2',[24,0]],
  ['#d6dbd3',[32,0]], ['#8a8a83',[91,0]],
]);
const baseFinish={lamp:[56,38],pole:[82,2],rail:[58,39],obstacle:[72,16],drums:[68,13],container:[68,13]};
class Hardware extends Batch {
  constructor(type){
    super(951);
    this.cloth=type==='bags';
    this.base=baseFinish[type]??[95,0];
    this.triangles=[];this.far=[];this.finish=[];
    this.rods=new Map();this.uv=[];
  }
  make(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('normal',new T.BufferAttribute(Int16Array.from(this.n,v=>Math.round(32767*v)),3,true));
    g.setAttribute('color',new T.BufferAttribute(Uint16Array.from(this.c,v=>Math.round(65535*v)),3,true));
    const Material=this.cloth?T.MeshStandardMaterial:PropFinish;
    const mesh=new T.Mesh(g,new Material({vertexColors:true,side:T.DoubleSide}));
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  paint(count,color){
    if(this.cloth)return;
    const [r,m]=hardwareMetals.get(color)??this.base;
    const a=finishCode(r),b=finishCode(m);
    for(let i=0;i<count;i++)this.finish.push(a,b);
  }
  rod(a,b,r,color,geo){
    if(!geo){
      const sides=r>=.095?80:r>=.045?64:r>=.023?32:r>=.014?24:16;
      if(!this.rods.has(sides))this.rods.set(sides,new T.CylinderGeometry(1,1,1,sides));
      geo=this.rods.get(sides);
    }
    super.rod(a,b,r,color,geo);
  }
  project(i){
    const [x,y,z]=[0,1,2].map(j=>Math.abs(this.n[i+j]));
    this.uv.push(this.p[i+(x>y&&x>z?2:0)]/.48,this.p[i+(y>=x&&y>z?2:1)]/.48);
  }
  tri(a,b,c,color){
    const i=this.p.length/3;
    super.tri(a,b,c,color);
    this.paint(3,color);
    for(let k=i;k<i+3;k++)this.project(k*3);
    this.triangles.push(i,i+1,i+2);this.far.push(i,i+1,i+2);
  }
  add(geo,center,size,paint,rot=null){
    const start=this.p.length/3,{position,normal}=geo.attributes;
    matrix.compose(center,rot || q.identity(),size);
    normalMatrix.getNormalMatrix(matrix);
    const color=new T.Color(paint),p=geo.parameters,uv=geo.attributes.uv;
    const round=geo.type==='CylinderGeometry',bead=geo.type==='TorusGeometry';
    const width=round?p.radiusBottom*size.x*p.thetaLength:bead?p.radius*2*PI:0;
    const height=round?p.height*size.y:bead?p.tube*2*PI:0;
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(matrix);
      nrm.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
      this.p.push(v.x,v.y,v.z);this.n.push(nrm.x,nrm.y,nrm.z);
      this.c.push(color.r,color.g,color.b);
      if(width && (bead||Math.abs(normal.getY(i))<.99)){
        this.uv.push(uv.getX(i)*width/.48,uv.getY(i)*height/.48);
      }else this.project((start+i)*3);
    }
    this.paint(position.count,paint);
    // Collapse complete rings by equal intervals. The duplicate seam and
    // the centre of each cap are independent of the cylindrical wall.
    const ring=bead?p.tubularSegments:round&&p.thetaLength===2*PI?p.radialSegments:0;
    const step=ring===80?5:ring>=32?4:ring>=16?2:1;
    const distant=i=>{
      if(step===1)return i;
      let j=i;
      if(round&&j>=2*(ring+1)){
        j=(j-2*(ring+1))%(2*ring+1);
        if(j<ring)return i;
        j-=ring;
      }
      const skipBand=bead&&Math.floor(j/(ring+1))%2;
      return i-(j%(ring+1))%step-(skipBand?ring+1:0);
    };
    const src=geo.index.array;
    for(let i=0;i<src.length;i+=3){
      const a=src[i],b=src[i+1],c=src[i+2];
      this.triangles.push(start+a,start+b,start+c);
      const x=distant(a),y=distant(b),z=distant(c);
      if(x!==y&&y!==z&&z!==x)this.far.push(start+x,start+y,start+z);
    }
  }
}

const hardware={bags:sandbags,obstacle,rail:guardRail,drums:oilDrums,
  container:freightContainer,pole:utilityPole,lamp:streetLamp};
// Store relief in R and the roughness modulation in G. One tile for
// woven cloth and one for steel are shared by every placement and preview.
const finishes=new Map();
function hardwareFinish(mesh,type,batch){
  const cloth=type==='bags',key=cloth?'canvas':'steel';
  if(!finishes.has(key)){
    const n=128,pixels=new Uint8Array(n*n*4),r=rng(4631);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const at=4*(i+j*n),x=2*PI*i/n,y=2*PI*j/n;
      const grain=r()-.5;
      const weave=Math.cos(16*x)*Math.cos(16*y)+.37*(Math.cos(32*x)+Math.cos(32*y));
      const finish=.53*Math.sin(3*x+Math.cos(4*y))+.39*Math.cos(5*y+Math.sin(x*2));
      pixels[at]=128+(cloth?51*weave+22*grain:27*grain+14*finish);
      pixels[at+1]=cloth?241+12*grain:224+21*finish+12*grain;
      pixels[at+3]=255;
    }
    const map=new T.DataTexture(pixels,n,n);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.needsUpdate=true;finishes.set(key,map);
  }
  const m=mesh.material;
  const uv=batch.uv;
  if(cloth){
    for(let i=0;i<uv.length;i++)uv[i]*=.48/.094;
    m.roughnessMap=finishes.get(key);
    m.roughness=.99;
  }else finishSurface(mesh,batch.finish);
  mesh.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  m.bumpMap=finishes.get(key);
  m.bumpScale=cloth?.00078:.00112;
}
function scenery(type){
  const batch=new Hardware(type);
  hardware[type](batch);
  const mesh=batch.make();
  hardwareFinish(mesh,type,batch);
  indexLevels(mesh.geometry,batch.triangles,batch.far);
  return mesh;
}

// Tail ends on the floor, tiers high enough to stagger the deployed fins.
// The individual meshes share both detail levels with the ordinary exhibit.
function kadomatsu(){
  const group=new T.Group(),round=templates.get('javelinRound');
  if(!round)throw Error('展示用の小物を読み込んでください。');
  const stems=[[0,-.19,1.52,0],[-.148,.169,1.16,6],[.148,.169,.87,0]];
  for(const [x,z,scale,roll] of stems){
    const missile=round.clone();
    missile.rotation.x=-PI/2;
    missile.scale.setScalar(scale);
    // Stagger the vanes around the actual shaft, offset in the exhibit.
    missile.rotateZ(toRad(roll));
    const offset=V(0,.16706*scale,0).applyQuaternion(missile.quaternion);
    missile.position.set(x,.541*scale,z).sub(offset);
    group.add(missile);
  }

  // The wrapping follows the outer tangents of the three tubes. At this
  // height all three have a plain cylindrical section between the fin sets.
  const cords=new Hardware('javelinKadomatsu');
  const red='#dc2029',white='#fff8eb';
  cords.base=[53,0];
  const wrap=[];
  for(let i=0;i<96;i++){
    const angle=i*PI/48,dx=Math.cos(angle),dz=Math.sin(angle);
    let edge=-Infinity,point;
    for(const [x,z,s] of stems){
      const radius=.062*s+.004;
      const projection=x*dx+z*dz+radius;
      if(projection>edge){
        edge=projection;
        point=V(x+radius*dx,0,z+radius*dz);
      }
    }
    const prev=wrap.at(-1);
    if(prev&&prev.distanceTo(point)>.08){
      for(let k=1;k<10;k++)wrap.push(prev.clone().lerp(point,k/10));
    }
    wrap.push(point);
  }
  // Round paper cords, with each bight returning across the centre
  // before the free ends fall away. The crossing makes the knot.
  const radius=.005,level=.219;
  const front=wrap.findIndex(p=>p.z>0&&Math.abs(p.x)<.015);
  const around=wrap.slice(front+1).concat(wrap.slice(0,front));
  for(const side of [-1,1]){
    const color=side>0?red:white;
    const belt=around.map(p=>V(p.x,level+side*.0055,p.z));
    if(side>0)belt.reverse();
    const line=[
      [-.016,side*.0055,.243],
      [-.009,.001,.26],[.008,.009,.281],
      [.081,.060,.28],[.142,.083,.272],[.167,.064,.268],
      [.158,.036,.264],[.114,.021,.261],[.036,.014,.262],
      [.011,.013,.265],[-.008,.004,.278],
      [-.01,-.009,.292],[.002,-.014,.296],[.031,-.026,.295],
      [.075,-.087,.283],[.134,-.13,.267]
    ];
    const strand=line.map(([x,y,z],i)=>V(x*side,level+y,z+(i>=1&&i<=12?side*.006:0)));
    // Run the second cord along the inside of the loop.
    const parallel=strand.map((p,i)=>{
      const d=strand[Math.min(i+1,strand.length-1)].clone().sub(strand[Math.max(0,i-1)]);
      return p.clone().addScaledVector(V(d.y,-d.x,0).normalize(),side*.011);
    });
    // Each colour is one continuous cord from tail to tail. Join the
    // bights through the wrap, leaving no cut ends at the crossing.
    parallel[0].set(.016*side,level+side*.0055,.243);
    const path=new T.CatmullRomCurve3([...parallel.reverse(),...belt,...strand]);
    const tube=new T.TubeGeometry(path,280,radius,8,false);
    cords.add(tube,V(),V(1,1,1),color);
    tube.dispose();
  }
  const tie=cords.make();
  finishSurface(tie,cords.finish);
  tie.geometry.setIndex(cords.triangles);
  group.add(tie);
  return group;
}

const templates=new Map(), sharedGeometry=new WeakSet(), pending=new Set();
let requestDraw;
function prepare(type) {
  const job=prepareProp(type);
  if(job && !pending.has(job)) {
    pending.add(job);
    job.then(()=>requestDraw?.(),error=>console.warn('Scenery:',type,error))
      .finally(()=>pending.delete(job));
  }
  return job;
}
function registerProp(type,template){
  template.traverse(node=>{if(node.isMesh)sharedGeometry.add(node.geometry)});
  template.userData.propType=type;
  templates.set(type,template);
}
export function prop(type) {
  if (!templates.has(type)) {
    if(Object.hasOwn(exhibits,type))throw Error('展示用の小物を読み込んでください。');
    registerProp(type,type==='javelinKadomatsu'?kadomatsu():type==='sheep'?sheep(PropFinish,indexLevels):detailedProp(type) || scenery(type));
  }
  prepare(type);
  return templates.get(type).clone();
}

// A leaf card can be in front of a selectable part without covering it.
// Keep only its alpha channel, shared by every instance of the texture.
const cutouts=new WeakMap();
function propSurface({object,uv}){
  const {map,alphaTest,opacity}=object.material;
  if(!alphaTest||!map?.image||!uv)return true;
  const image=map.image,{width:w,height:h}=image;
  if(!w||!h)return true;
  let alpha=cutouts.get(image);
  if(!alpha){
    let pixels=image.data;
    if(!pixels){
      const canvas=document.createElement('canvas');
      canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(image,0,0);
      pixels=ctx.getImageData(0,0,w,h).data;
    }
    if(pixels.length!==4*w*h)return true;
    alpha=new Uint8Array(w*h);
    for(let i=0;i<alpha.length;i++)alpha[i]=pixels[i*4+3];
    cutouts.set(image,alpha);
  }
  map.transformUv(uv);
  const x=T.MathUtils.clamp(Math.floor(w*uv.x),0,w-1),y=T.MathUtils.clamp(Math.floor(h*uv.y),0,h-1);
  return alpha[y*w+x]*opacity>=255*alphaTest;
}

// Only the part close to the ground casts a contact shadow. Canopies,
// crossarms and lamp heads already cast a separate directional shadow.
const footprints=new Map();
function groundBounds(type,object,box) {
  if(!footprints.has(type)){
    const base=new T.Box3(),v=V();
    object.traverse(node=>{
      if(!node.isMesh)return;
      const vertices=node.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        v.fromBufferAttribute(vertices,i).applyMatrix4(node.matrixWorld);
        if(v.y<=box.min.y+.15)base.expandByPoint(v);
      }
    });
    footprints.set(type,base.isEmpty()?box:base);
  }
  return footprints.get(type);
}

// The sheep keep a common material and a lazy full/preview pair per stance.
// Switch only the geometry so placement previews retain their own opacity.
const sheepVariants=[];
function sheepVariant(pose){
  const standing=templates.get('sheep');
  if(!pose)return standing;
  if(!sheepVariants[pose]){
    const mesh=sheep(PropFinish,indexLevels,pose,standing.material);
    sharedGeometry.add(mesh.geometry);
    sheepVariants[pose]=mesh;
  }
  return sheepVariants[pose];
}

export class Item {
  constructor(type) {
    this.type=type;
    this.object=prop(type);
    this.box=new T.Box3().setFromObject(this.object);
    this.footprint=groundBounds(type,this.object,this.box);
  }
  move(unit) {
    if(this.type==='sheep'&&sheepPose(unit)!==(this.sheepPose??0)){
      this.sheepPose=sheepPose(unit);
      const template=sheepVariant(this.sheepPose);
      this.object.geometry=template.geometry;
      this.box.setFromObject(template);
      this.footprint=groundBounds(this.sheepPose ? template : this.type,template,this.box);
    }
    this.object.position.set(unit.x,unit.height,unit.z);
    this.object.rotation.set(-toRad(unit.pitch),toRad(unit.yaw),toRad(unit.roll),'YXZ');
    this.object.scale.setScalar(unit.scale);
    this.object.updateMatrixWorld(true);
  }
  pose(unit) {this.move(unit)}
  detail(moving,camera,height) {
    // Shared attributes and separate indices. Never reduce a still or PNG.
    const bundle=this.type==='javelinKadomatsu';
    const template=this.sheepPose ? sheepVariants[this.sheepPose] : templates.get(bundle?'javelinRound':this.type);
    const full=template.geometry;
    const far=distantShapes.get(full);
    if(!far)return;
    let useFar=false;
    if(moving&&camera?.isPerspectiveCamera&&height){
      const p=this.box.getCenter(v).applyMatrix4(this.object.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const px=height*camera.projectionMatrix.elements[5]*this.object.scale.x/(2*Math.max(.01,-p.z));
      const maxPx=this.type==='hydraEmpty'?280:85;
      const current=bundle?this.object.children[0].geometry:this.object.geometry;
      useFar=px<(current===far?maxPx*1.17:maxPx);
    }
    if(bundle){
      for(const child of this.object.children)if(child.geometry===full||child.geometry===far)child.geometry=useFar?far:full;
    }else this.object.geometry=useFar?far:full;
  }
  bounds(ray) {
    const box=this.box;
    const transform=this.object.matrixWorld;
    const hit=ray?.clone().applyMatrix4(transform.clone().invert()).intersectBox(box,V());
    const surface=hit&&new T.Raycaster(ray.origin,ray.direction).intersectObject(this.object,true).find(propSurface);
    return { bounds:box.clone().applyMatrix4(transform), distance:surface?.distance??Infinity };
  }
  dispose() {this.object.removeFromParent()}
}

function countryRoad(root){
  const b=new Batch(219),r=b.r;
  // Leaves and seed heads follow patches of meadow, with a mown verge.
  const blades=['#617f3f','#728d43','#90a74c','#879a4b','#b3b460','#c5b76a','#526d39'];
  for(let i=0;i<4800;i++){
    const x=r()*23.72-11.86,z=r()*17.72-8.86;
    const edge=Math.max(lane.left-x,x-lane.right);
    if(edge<.28+r()*.37)continue;
    const patch=Math.sin(x*.77+z*.32)+.72*Math.cos(2.5*z-x*.46)+.35*Math.sin(5*x+z*.68);
    const h=(.045+.073*r()+.065*Math.max(0,patch))*Math.min(1,edge*.65);
    const pigment=patch>.85?3:0;
    for(let j=0;j<5;j++){
      const a=j*2.4+r(),dx=Math.sin(a),dz=Math.cos(a),y=h*(.58+r()*.73);
      const foot=V(x+.06*dx,-.005,z+.06*dz);
      const tip=V(foot.x+y*(.28+.29*dx),y,foot.z+.39*y*dz);
      b.tri(foot,V(foot.x+.028*dz,0,foot.z-.028*dx),tip,blades[pigment+Math.floor(r()*4)]);
      if(j===0&&patch>.48&&r()<.35){
        b.add(rock,tip,V(.025,.018,.024),r()>.5?'#eece54':'#e0dbb4');
      }
    }
  }
  // A pair of Leitpfosten. The rectangular reflector is on the driver's right.
  for(const side of [-1,1]){
    const x=side<0?lane.left-.72:lane.right+.72,z=4.55;
    b.box(x,.49,z,.125,.98,.084,'#eeeae1');
    b.box(x,.754,z,.13,.256,.09,'#282d2b');
    b.box(x,.984,z,.125,.033,.085,'#eeeae1',0,0,-side*.18);
    b.box(x,.75,z+side*.047,.047,.135,.009,'#fffffa');
    for(const y of [.697,.802])b.rod(V(x,y,z-side*.044),V(x,y,z-side*.052),.026,'#fffffa');
  }
  // A pasture fence behind the shoulder, with two taut strands.
  let last;
  for(let j=0;j<=7;j++){
    const x=-11.4+j*1.03,z=6.47-j*2.12;
    const tip=V(x+r()*.06,1.02+r()*.12,z);
    b.rod(V(x,0,z),tip,.065,'#826849');
    for(const h of [.44,.86]){
      const end=V(x+.07,h,z);
      if(last)b.rod(V(last.x+.07,h,last.z),end,.009,'#575248');
      b.box(end.x,h,z,.052,.048,.065,'#dbd5bd');
    }
    last=tip;
  }
  // German priority-road sign, with an enamel face and pressed metal back.
  const x=lane.right+1.1,z=-4.15;
  b.rod(V(x,0,z),V(x,2.36,z),.036,'#9da3a0');
  for(const [size,d,color] of [[.694,0,'#7e8583'],[.68,.022,'#303436'],[.638,.029,'#f5f4ea'],[.443,.037,'#edb62a']])
    b.box(x,2.12,z+d,size,size,d?.009:.044,color,0,0,PI/4);
  for(const y of [1.95,2.3])b.box(x,y,z-.044,.21,.052,.057,'#9ca4a6');
  root.add(b.make());
  for(const [x,z,a,k] of [[-10.2,-6.4,62,1.2],[-8,-7.5,22,.84],[9.8,-6.9,91,1.15],[10.6,5.25,43,.64]])
    drop(root,'bush',x,z,a,k);
}

// One flat lens per aspect. Only the housing, gasket and visor have
// depth. A single atlas carries both LED silhouettes on both heads.
function pedestrianLenses(root){
  const c=canvas(256,512),pos=[],uv=[],index=[];
  for(const stop of [true,false]){
    c.save();c.translate(0,stop?0:256);
    const bg=c.createLinearGradient(0,0,0,256);
    for(const [t,color] of [[0,'#101318'],[.46,'#31383d'],[.68,'#242a2c'],[1,'#181c20']])bg.addColorStop(t,color);
    c.fillStyle=bg;c.fillRect(0,0,256,256);
    c.fillStyle=stop?'#ff3821':'#22413f';
    c.beginPath();
    if(stop){
      // Standing figure with the cap, arms and feet in one plane.
      c.moveTo(106,40);c.quadraticCurveTo(128,9,150,40);
      c.lineTo(155,44);c.lineTo(148,48);c.quadraticCurveTo(148,61,138,66);
      c.lineTo(138,70);c.lineTo(169,79);c.lineTo(185,151);c.lineTo(173,155);
      c.lineTo(154,100);c.lineTo(157,160);c.lineTo(153,160);
      c.lineTo(154,219);c.lineTo(165,225);c.lineTo(164,231);c.lineTo(136,231);
      c.lineTo(128,155);c.lineTo(120,231);c.lineTo(92,231);c.lineTo(91,225);
      c.lineTo(102,219);c.lineTo(103,160);c.lineTo(99,160);c.lineTo(102,100);
      c.lineTo(83,155);c.lineTo(71,151);c.lineTo(87,79);c.lineTo(118,70);
      c.lineTo(118,66);c.quadraticCurveTo(108,61,108,48);c.lineTo(101,44);
      c.closePath();c.fill();
    }else{
      c.arc(118,53,21,0,PI*2);c.fill();
      c.beginPath();
      for(const [x,y] of [[109,68],[131,71],[161,84],[176,128],[161,133],[145,101],
        [141,142],[151,165],[188,211],[168,230],[161,225],[165,213],[124,174],
        [115,157],[90,224],[62,224],[62,217],[74,213],[98,131],[103,104],
        [82,129],[56,135],[53,122],[77,112],[96,82]])c.lineTo(x,y);
      c.closePath();c.fill();
    }
    // Slight lens sheen and fine LED pitch disappear in the mip levels.
    c.fillStyle='#09111542';
    for(let i=0;i<256;i+=4){c.fillRect(i,0,1,256);c.fillRect(0,i,256,1)}
    c.fillStyle='#cedfe60e';c.beginPath();c.moveTo(27,60);c.lineTo(218,40);
    c.lineTo(249,139);c.lineTo(13,158);c.closePath();c.fill();c.restore();
  }
  return {
    add(point,y,stop){
      const n=pos.length/3,v=stop?.5:0;
      for(const [a,h] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        pos.push(...point(a*.139,y+h*.146,.144));
        uv.push(.5+a*.486,v+.25+h*.243);
      }
      index.push(n,n+1,n+2,n,n+2,n+3);
    },
    finish(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(index);
      root.add(new T.Mesh(g,new T.MeshBasicMaterial({map:tex(c)})));
    },
  };
}

// Web adaptation of Noba W1 (utilities5.py and wire12.py). Dimensions
// are in metres. Street direction is X and the shop fronts face +Z.
function cityStreet(root){
  shopFronts(root);
  const b=new Batch(420),k=crossing.kerb;
  const iron='#808187',band='#b8b9bc',wire='#323138',shell='#e9e7da';
  // Fine mottling on the tapered concrete is independent of the
  // painted fittings. The same short cylinder wrap serves all three.
  const concrete=canvas(128,1024),grain=rng(420);
  concrete.fillStyle='#8a8882';concrete.fillRect(0,0,128,1024);
  strokes(concrete,grain,.44);
  for(let n=0;n<400;n++){
    concrete.fillStyle=n%2?'#3c383326':'#d6d6c521';
    concrete.fillRect(128*grain(),1024*grain(),1+grain()*2,.6+grain()*3);
  }
  const surface=tex(concrete);
  const concretePost=new T.MeshStandardMaterial({map:surface,bumpMap:surface,bumpScale:.006,roughness:.89});
  const strap=(x,y,z,r,h=.037)=>b.rod(V(x,y-h/2,z),V(x,y+h/2,z),r,iron);
  const pole=(x,z,top,baseR,topR)=>{
    const shape=new T.CylinderGeometry(topR,baseR,top,24);
    const shaft=new T.Mesh(shape,concretePost);
    shaft.position.set(x,top/2,z);shaft.castShadow=shaft.receiveShadow=true;
    root.add(shaft);
    const at=h=>baseR+(topR-baseR)*h/top;
    for(const h of z>0?[2.8,3.4,4.8,6.3,9.18]:[2.8,3.4,4.8,5.1,6.3,7,8.45,9.53]){
      strap(x,h,z,at(h)+.006);
      b.box(x,h,z+at(h),.062,.053,.035,'#636363');
    }
    for(let j=0;j<11;j++){
      const h=4.06+j*.45,side=j%2?1:-1;
      if(z<0 && h>6.8)continue;
      const end=x+side*(at(h)+.163);
      b.rod(V(x,h,z),V(end,h,z),.011,iron);
      b.rod(V(end,h-.012,z),V(end,h+.037,z),.013,iron);
    }
  };
  const lenses=pedestrianLenses(root);
  const rim=new T.CylinderGeometry(1,1,1,40);
  const quad=(a,d,e,f,color)=>{b.tri(a,d,e,color);b.tri(a,e,f,color)};
  // Join rounded sections expressed in the local frame of the head.
  function casework(point,sections,paint){
    let last;
    for(const [depth,w,h,r,offset=0] of sections){
      const ring=[];
      for(let i=0;i<4;i++)for(let j=0;j<=6;j++){
        const a=(i+j/6)*PI/2;
        ring.push(point((i===0||i===3?1:-1)*(w/2-r)+r*Math.cos(a),
          (i<2?1:-1)*(h/2-r)+r*Math.sin(a)+offset,depth));
      }
      const cap=point(0,offset,depth);
      for(let i=0;i<ring.length;i++){
        const k=(i+1)%ring.length;
        if(!last)b.tri(cap,ring[k],ring[i],paint);
        else quad(last[i],last[k],ring[k],ring[i],paint);
        if(depth===sections[sections.length-1][0])b.tri(cap,ring[i],ring[k],paint);
      }
      last=ring;
    }
  }
  const tube=(points,r,color)=>{
    const curve=new T.CatmullRomCurve3(points);
    const g=new T.TubeGeometry(curve,points.length*5,r,8,false);
    b.add(g,V(0,0,0),V(1,1,1),color);g.dispose();
  };
  // The near and far signal heads have different arms, hoods and brackets.
  const signal=(x,side)=>{
    const east=side===1,z=side*(k+.33),height=east?5.777:5.543,reach=east?4.131:3.039;
    const F=(u,v,d=0)=>V(x+side*d,height+v,z-side*(reach+u));
    const blockAt=(u,v,d,w,h,depth,col)=>b.box(...F(u,v,d),depth,h,w,col);
    pole(x,z,east?10.36:10.83,east?.145:.18,east?.092:.101);
    // Meet the diagonal and both parallel rails at one clamped joint.
    const rootU=-reach+(east?.145:.166),joint=-1.81,upper=.023,lower=-.066;
    for(const y of [upper,-.447]){
      b.rod(F(-reach,y-.026),F(-reach,y+.026),east?.139:.157,band,rim);
      blockAt(rootU,y,-.036,.105,.097,.156,iron);
      b.rod(F(rootU,y,.038),F(rootU,y,.057),.018,band);
    }
    const rail=(u,y)=>F(u,y,-.059);
    b.rod(rail(rootU,upper),rail(-.564,upper),.034,iron);
    b.rod(rail(rootU,-.447),rail(joint,lower),.025,iron);
    b.rod(rail(joint,lower),rail(-.564,lower),.028,iron);
    for(const y of [upper,lower])b.rod(rail(-.742,y),rail(-.608,y),.038,band);
    for(const u of [joint,-.958,-.706]){
      blockAt(u,-.021,-.059,.055,.168,.089,band);
      for(const y of [upper,lower])b.rod(F(u,y,-.114),F(u,y,-.005),.013,iron);
    }
    // Rear saddle, retaining shoes and braces. The saddle is set back
    // from the pair of rails, so each end needs an actual connection.
    const saddle=u=>F(u,.067,-.212);
    b.rod(saddle(-.706),saddle(.592),.034,iron);
    b.rod(F(-.634,.107,-.199),F(.585,.107,-.199),.015,band);
    for(const u of [-.521,.448,.573]){
      blockAt(u,.075,-.164,.048,.119,.166,iron);
      b.rod(F(u,.067,-.24),F(u,.067,-.259),.014,band);
    }
    b.rod(rail(-1.033,upper),saddle(-.603),.023,iron);
    b.rod(rail(-1.013,lower),saddle(-.607),.017,band);
    blockAt(-.61,.054,-.196,.097,.099,.066,iron);
    if(east){
      blockAt(-.736,-.015,-.037,.305,.26,.028,iron);
      for(const u of [-.84,-.681])b.rod(F(u,.085,-.04),F(u,.085,-.012),.014,band);
    }
    casework(F,[[-.177,1.067,.303,.086,-.031],[-.158,1.161,.373,.116,-.033],
      [-.095,1.239,.402,.134,-.022],[-.028,1.301,.449,.19,-.016]],'#b2b4b7');
    casework(F,[[-.035,1.318,.467,.21],[.018,1.333,.483,.218],[.024,1.317,.467,.21]],shell);
    blockAt(-.021,-.054,-.171,1.091,.248,.024,'#a6a9ac');
    for(const u of [-.484,-.137,.399])for(const y of [-.127,.016])
      b.rod(F(u,y,-.181),F(u,y,-.192),.009,iron);
    blockAt(-.161,-.063,-.191,.117,.084,.029,iron);
    tube([F(-.858,-.058,-.073),F(-.634,-.026,-.19),F(-.385,-.002,-.211),
      F(-.318,-.159,-.213),F(-.238,-.147,-.209),F(-.174,-.063,-.198)],.009,wire);
    for(const [i,u] of [-.394,0,.394].entries()){
      for(const [a,end,r,col] of [[.012,.075,.186,shell],[.075,.101,.171,'#171820'],[.101,.116,.159,['#006455','#794c26','#85242d'][i]]])
        b.rod(F(u,0,a),F(u,0,end),r,col,rim);
      if(!i){
        b.rod(F(u,0,.116),F(u,0,.124),.137,'#10e9ab',rim);
        // Fall off across the lens instead of putting a pale disc on it.
        const core=.008,glow=.058,centre=F(u-.036,.028,.125);
        const tint=new T.Color('#10e9ab'),peak=new T.Color('#b6ffe0');
        const rotation=q.setFromUnitVectors(V(0,0,1),V(side,0,0));
        const spot=new T.CircleGeometry(core,24),halo=new T.RingGeometry(core,glow,24,6);
        b.add(spot,centre,V(1,1,1),peak,rotation);
        const start=b.c.length;
        b.add(halo,centre,V(1,1,1),tint,rotation);
        for(let j=start;j<b.c.length;j+=3){
          const r=Math.hypot(b.p[j+1]-centre.y,b.p[j+2]-centre.z);
          tint.clone().lerp(peak,Math.pow(Math.max(0,(glow-r)/(glow-core)),4)).toArray(b.c,j);
        }
        spot.dispose();halo.dispose();
      }
      // The returned edge closes the visor when seen in profile.
      const lip=(a,t,r)=>F(u+r*Math.cos(a),r*Math.sin(a)-t*(east?.012:.028),
        .068+t*((east?.334:.239)+(east?.134:.261)*Math.sin(a)));
      for(let j=0;j<30;j++){
        const a=-.53+j*(PI+1.06)/30,c=a+(PI+1.06)/30;
        for(const r of [.173,.178])
          quad(lip(a,0,r),lip(c,0,r),lip(c,1,r),lip(a,1,r),shell);
        quad(lip(a,1,.173),lip(a,1,.178),lip(c,1,.178),lip(c,1,.173),shell);
      }
      for(const a of [-.53,PI+.53])
        quad(lip(a,0,.173),lip(a,1,.173),lip(a,1,.178),lip(a,0,.178),shell);
    }
    const px=x+(east?.338:-1.26),py=east?3.447:3.71,pz=z-side*.062;
    const P=(u,v,d)=>V(px-side*u,py+v,pz-side*d);
    // Both elbows are anchored in the casing bosses. Keep the short
    // pole-side elbow and the longer span on the far side distinct.
    const mountX=px,armZ=pz-side*.036;
    for(const m of [-1,1]){
      const y=py+m*(east?.596:.467),end=py+m*.382;
      const rootX=x+side*(east?.157:.173),elbow=mountX-side*.063;
      b.rod(V(x,y-.024,z),V(x,y+.024,z),east?.145:.168,band,rim);
      b.box(rootX,y,z-side*.045,.088,.087,.155,iron);
      b.rod(V(rootX,y,armZ),V(elbow,y,armZ),.022,iron);
      const bend=new T.QuadraticBezierCurve3(V(elbow,y,armZ),V(mountX,y,armZ),V(mountX,y-m*.063,armZ));
      const g=new T.TubeGeometry(bend,8,.022,12,false);
      b.add(g,V(0,0,0),V(1,1,1),iron);g.dispose();
      b.rod(V(mountX,y-m*.063,armZ),V(mountX,end,armZ),.022,iron);
      b.rod(V(mountX,py+m*.353,armZ),V(mountX,py+m*.41,armZ),.05,iron);
      for(const dx of [-.03,.03])
        b.rod(V(rootX,y,z+dx-side*.047),V(rootX+side*.054,y,z+dx-side*.047),.011,band);
      if(!east)for(const t of [.21,.94])
        b.rod(V(x-t,y,armZ),V(x-t-.045,y,armZ),.028,band);
    }
    casework(P,[[-.13,.251,.597,.034,-.029],[-.114,.295,.639,.039,-.029],
      [.028,.329,.728,.048,-.005],[.049,.346,.748,.045]],'#b2b4b7');
    casework(P,[[.042,.347,.755,.042],[.053,.351,.756,.041]],iron);
    casework(P,[[.052,.354,.763,.04],[.11,.354,.763,.04],[.118,.34,.749,.035]],shell);
    for(const m of [-1,1]){
      const y=.178*m;
      casework(P,[[.112,.304,.326,.026,y],[.143,.304,.326,.026,y]],'#191e21');
      // The single lens surface lies inside the seal, with no separate
      // red or green geometry that could project past its front plane.
      lenses.add(P,y,m>0);
      for(const s of [-1,1]){
        b.box(...P(s*.145,y,.146),.015,.294,.011,'#242628');
        b.box(...P(0,y+s*.151,.146),.28,.013,.011,'#242628');
        // Tapered white cheeks over the dark inner return.
        const cheek=(edge,outline,color)=>{
          const p=(j,t)=>P(s*(edge+t),y+outline[j][1],outline[j][0]);
          for(let j=0;j<outline.length;j++){
            const next=(j+1)%outline.length;
            quad(p(j,0),p(next,0),p(next,.01),p(j,.01),color);
            if(j>0 && next)for(const t of [0,.01])b.tri(p(0,t),p(j,t),p(next,t),color);
          }
        };
        cheek(.142,[[.13,.144],[.305,.137],[.3,.071],[.28,-.019],[.252,-.087],[.197,-.116],[.132,-.124]],'#26282a');
        cheek(.152,[[.108,.152],[.296,.149],[.288,.099],[.27,.047],[.247,-.006],[.215,-.043],
          [.181,-.062],[.108,-.059]],shell);
      }
      b.box(...P(0,y+.146,.204),.32,.017,.185,shell);
      b.box(...P(0,y+.134,.221),.3,.009,.168,'#26282a');
    }
    // Looking out from the crossing, both boxes face the waiting area.
    // side=+1 is the post to the left of the near crossing entrance.
    const radius=east?.15:.184;
    const toward=V(side,0,side*.3).normalize();
    const right=V(toward.z,0,-toward.x),yaw=Math.atan2(toward.x,toward.z);
    const mount=(a,y,d)=>V(x,y,z).addScaledVector(right,a).addScaledVector(toward,radius+d);
    const face=(a,y,d,w,h,t,color)=>b.box(...mount(a,y,d),w,h,t,color,0,yaw);
    const sleeve=new T.CylinderGeometry(1,1,1,32);
    b.rod(V(x,.75,z),V(x,1.96,z),radius,'#262729',sleeve);
    // The warning sleeve is wound around the column. The box and its
    // mounting straps sit on it, clear of the road side of the post.
    const stripe=(a,h)=>V(x+(radius+.002)*Math.cos(a),T.MathUtils.clamp(h,.752,1.957),z+(radius+.002)*Math.sin(a));
    for(let j=0;j<8;j++)for(let n=0;n<32;n++){
      const a=n*PI/16,h=.71+j*.25-n*.015625;
      if(h+.094<=.752||h-.015625>=1.957)continue;
      const point=(i,d)=>stripe(a+i*PI/16,h-i*.015625+d);
      if(h<1.957&&h+.094>.752)b.tri(point(0,0),point(1,.094),point(0,.094),'#efb231');
      if(h-.015625+.094>.752&&h-.015625<1.957)b.tri(point(0,0),point(1,0),point(1,.094),'#efb231');
    }
    for(const y of [.75,.974,1.096,1.91])b.rod(V(x,y,z),V(x,y+.018,z),radius+.005,iron,sleeve);
    sleeve.dispose();
    face(0,1.039,.009,.092,.149,.033,iron);
    face(0,1.039,.06,.144,.173,.078,'#e79618');
    face(0,1.038,.101,.134,.163,.01,'#ffba38');
    face(0,1.124,.069,.147,.01,.121,'#ffbe35');
    face(0,1.091,.107,.095,.022,.004,'#272524');
    face(0,.988,.107,.089,.019,.004,'#542b21');
    for(const t of [-.047,.047])b.rod(mount(t,1.034,.104),mount(t,1.034,.111),.0045,band);
    for(const [d,l,r,col] of [[.105,.112,.023,'#392f28'],[.112,.116,.02,band],[.116,.122,.016,'#b2241c']])
      b.rod(mount(0,1.03,d),mount(0,1.03,l),r,col);
    face(0,2.32,.075,.265,.42,.17,'#999a99');
    face(0,2.32,.161,.221,.35,.012,'#888887');
    b.rod(mount(.024,1.13,.021),mount(.024,2.125,.021),.011,iron);
    return [x,z];
  };
  const far=signal(crossing.x+1.96,-1);
  const near=signal(crossing.x-1.96,1);
  lenses.finish();rim.dispose();
  const west=[-10.91,far[1]];
  pole(...west,10.36,.178,.096);
  // Endpoints are also used for the fittings and service drops.
  // Keep curves continuous at the clips, including the sloping span
  // between the two unequal poles. Dimensions are in tabletop metres.
  const strands=new Batch();
  const rubber='#3d3d40',steel='#747b7b',porcelain='#cbc8bb';
  const cable=(points,r=.011,color=wire,segments=points.length*7)=>{
    const curve=new T.CatmullRomCurve3(points);
    const g=new T.TubeGeometry(curve,segments,r,6,false);
    strands.add(g,V(0,0,0),V(1,1,1),color);g.dispose();
  };
  function span(a,d,r,sag,color=wire){
    const at=t=>{
      const p=a.clone().lerp(d,t);
      p.y-=4*sag*t*(1-t);
      return p;
    };
    cable([0,.125,.25,.375,.50,.625,.75,.875,1].map(at),r,color,28);
    return at;
  }
  function insulator(p,h=.21){
    const rise=t=>V(p.x,p.y+t*h,p.z);
    b.rod(rise(0),rise(1),.034,steel);
    for(let i=1;i<=3;i++)b.rod(rise(i*.195),rise(i*.195+.112),.064,porcelain);
    b.rod(rise(.77),rise(1.06),.042,rubber);
    return rise(.93);
  }
  const lineEnds=[[west,0,1],[far,.263,-1]].map(([[x,z],rise,dir])=>{
    // Mount the crossarm on the side of the shaft, with a single
    // outboard brace. No pin is centred inside the concrete.
    const ax=x+dir*.145,ay=9.57+rise;
    b.box(ax,ay,z+.137,.081,.092,1.98,steel);
    b.box(ax,ay+.037,z+.137,.106,.017,1.99,band);
    strap(x,ay,z,.122,.096);strap(x,ay-.57,z,.126,.054);
    b.rod(V(ax,ay-.018,z+.86),V(ax,ay-.57,z),.019,iron);
    b.box(ax,ay-.57,z,.077,.063,.12,steel);
    const ends=[-.71,.226,.981].map(dz=>insulator(V(ax,ay+.046,z+dz)));
    for(const [dz,h] of [[-.312,8.48],[-.312,8.245],[-.312,8.014],[-.212,6.92],[.225,6.38]]){
      const y=h+.68*rise,tip=V(ax,y,z+dz);
      b.box(ax,y,z+dz/2,.068,.045,Math.abs(dz)+.095,steel);
      strap(x,y,z,.14,.045);
      b.rod(V(ax,y-.066,z+dz),V(ax,y+.064,z+dz),.037,h>8?porcelain:steel);
      b.rod(V(ax,y-.025,z+dz),V(ax,y+.025,z+dz),.047,rubber);
      ends.push(tip);
    }
    return ends;
  });
  const runs=lineEnds[0].map((p,i)=>{
    const line=span(p,lineEnds[1][i],i<3?.009:i<6?.012:.017,
      [.365,.374,.369,.31,.305,.31,.53,.426][i],i<6?wire:rubber);
    for(const t of [0,.992])b.rod(line(t),line(t+.008),i<3?.017:.023,rubber);
    return line;
  });
  // Diagonal crossing feed and the downlead on the signal pole.
  const feedEnds=[near,far].map(([x,z],i)=>{
    const y=i?9.18:9.39;
    strap(x,y,z,.127,.076);
    b.rod(V(x,y,z),V(x+.415,y,z),.029,iron);
    b.rod(V(x+.376,y,z),V(x+.107,y-.344,z),.015,iron);
    strap(x,y-.344,z,.123);
    return insulator(V(x+.387,y,z),.155);
  });
  span(...feedEnds,.014,.306,rubber);
  const [nx,nz]=near;
  cable([feedEnds[0],V(nx+.426,9.281,nz+.109),V(nx+.198,9.03,nz+.155),
    V(nx,9.085,nz+.115),V(nx,8.822,nz+.114)]);
  b.rod(V(nx,8.829,nz+.114),V(nx,5.77,nz+.14),.019,steel);
  for(const h of [5.77,6.34,7.67,8.78])strap(nx,h,nz,.15);
  // A bracketed can, two bushings and separate slack jumper leads.
  const [fx,fz]=far,tx=fx-.394,tz=fz+.258;
  const tank=new T.CylinderGeometry(1,1,1,32);
  const ring=(y,h,r,c)=>b.rod(V(tx,y,tz),V(tx,y+h,tz),r,c,tank);
  for(const h of [7.33,7.965]){
    strap(fx,h,fz,.137,.076);
    b.rod(V(fx,h,fz),V(tx,h,tz),.051,steel);
    b.box(tx,h,tz,.252,.076,.524,steel);
  }
  b.rod(V(tx,7.313,tz+.177),V(fx,7.034,fz),.023,steel);
  ring(7.355,.743,.23,'#8a8f8d');
  for(const h of [7.352,7.397,8.046,8.105])ring(h,.023,.247,band);
  ring(8.13,.009,.247,'#6e7473');
  for(let j=0;j<9;j++){
    const angle=(j-4)*.263;
    b.box(tx+Math.sin(angle)*.238,7.674,tz+Math.cos(angle)*.238,.015,.449,.047,steel,0,angle);
  }
  tank.dispose();
  for(const side of [-1,1]){
    const dz=side*.135,base=V(tx,8.139,tz+dz);
    const terminal=insulator(base,.173);
    const from=runs[side>0?2:0](.965);
    const a=V(tx-.128,9.034,tz+dz*1.75);
    b.rod(V(fx,9.035,fz),a,.017,iron);
    const end=y=>a.clone().add(V(0,y,0));
    b.rod(end(-.124),end(.134),.043,porcelain);
    for(const y of [-.107,-.061,-.015,.031,.077])b.rod(end(y),end(y+.02),.065,porcelain);
    for(const y of [-.139,.108])b.rod(end(y),end(y+.037),.054,steel);
    cable([terminal,V(tx-.121,8.554,tz+dz*1.6),V(tx-.299,8.622,tz+dz*2.25),a,
      V(tx-.225,9.478,tz+dz*2.76),from],.011);
  }
  for(let j=0;j<3;j++){
    const dx=j*.07;
    const terminal=V(tx-.126,8.185,tz+dx-.062);
    b.rod(V(terminal.x,8.13,terminal.z),terminal,.028,rubber);
    cable([terminal,V(tx-.318-dx,8.191,tz-.114),
      V(tx-.321-dx,7.974-dx,tz-.298),runs[j+3](.953-j*.005)],.01);
  }
  cable([feedEnds[1],V(fx+.378,9.033,fz-.176),V(fx+.236,8.647,fz-.283),
    V(fx+.072,8.347,fz-.422),runs[4](.997)],.011);
  // Suspended closure: collars, support straps and the reserve loop.
  const trunk=runs[7];
  for(const [t,length] of [[.056,.031],[.846,.025]]){
    const along=u=>trunk(t+length*u).add(V(0,-.097,0));
    b.rod(along(0),along(1),.055,'#444546');
    for(const u of [.035,.12,.88,.965])b.rod(along(u-.012),along(u+.012),.062,rubber);
    for(const u of [.12,.88])b.rod(trunk(t+length*u),along(u),.013,steel);
    const a=along(0),d=along(1);
    cable([a,a.clone().add(V(-.1,-.017,0)),a.clone().add(V(-.106,-.113,0)),
      a.clone().add(V(.112,-.184,.02)),d.clone().add(V(.067,-.149,.04)),
      d.clone().add(V(.131,-.042,.01)),d],.01);
  }
  // Service anchors follow the solid piers and spandrels of the
  // corresponding plot. Use a drip loop before the entry fitting.
  for(const [t,x,y,z,dx,sag] of [[.093,-8.955,6.287,-7.94,.183,.176],
    [.49,-2.784,6.134,-8.06,-.131,.219],[.893,8.064,6.064,-7.98,.106,.129]]){
    const start=runs[6](t),tip=V(x,y,z+.227);
    b.rod(runs[6](t-.004),runs[6](t+.004),.033,rubber);
    b.box(x,y,z+.044,.086,.126,.085,steel);
    b.rod(V(x,y,z+.055),tip,.019,iron);
    b.rod(V(x,y,z+.159),tip,.032,rubber);
    span(start,tip,.012,sag);
    const exit=x+dx;
    if(t<.2){
      b.box(exit,y-.15,z+.063,.147,.206,.125,'#84837a');
      b.box(exit,y-.146,z+.13,.139,.19,.018,'#939189');
      b.box(exit,y-.052,z+.073,.161,.016,.15,iron);
    }else{
      b.rod(V(exit,y-.179,z),V(exit,y-.179,z+.11),.042,steel);
      b.rod(V(exit,y-.179,z+.08),V(exit,y-.218,z+.08),.028,rubber);
    }
    cable([tip,V(x,y-.186,z+.23),V(x+dx*.28,y-.33,z+.211),
      V(exit,y-.354,z+.112),V(exit,y-.207,z+.08)],.01);
  }
  // Narrow lines rasterise as a row of isolated dots in the shadow
  // map. Keep their silhouettes, and shadow the poles and fittings.
  const lines=strands.make();
  lines.castShadow=false;
  root.add(b.make(),lines);
}

function edgeScatter(kind, field) {
  const b=new Batch(4321), r=b.r;
  const snow=kind==='snow';
  const colors=snow?['#aaac93','#c2b193','#877859']:['#8c853e','#b7ab60','#666931','#948047','#595a29'];
  const extent=field?3:1;
  for(let i=0;i<(snow?400:2500)*extent*extent;i++){
    const x=(r()-.5)*(width*extent-.22), z=(r()-.5)*(depth*extent-.24);
    const outside=Math.max(Math.abs(x)/(width/2),Math.abs(z)/(depth/2));
    const cluster=Math.sin(x*1.63-z*3.04)*Math.cos(z*1.7)+Math.cos(x*2.8);
    if(field) {
      const far=Math.hypot(x,z);
      const patch=.47*Math.cos(z*.6+x*.32)+Math.sin(.34*x-.19*z);
      if(far>35 || cluster+patch<1.55 && r()>.06 || far>19 && r()<.58)continue;
    } else if (outside<.9 && cluster<1.08 && r()>.085) continue;
    if (r()<.32) {
      const size=.019+r()**3*.15;
      b.add(rock,V(x,0,z),V(1.35,.71,1.04).multiplyScalar(size),
        snow?'#eeeae2':['#a6957d','#6f6455','#9b896c'][i%3], q.setFromEuler(new T.Euler(r(),r(),r())));
    } else {
      const h=(.04+.32*r())*(field?.9:outside>.87?1.33:.72);
      for(let j=0;j<9;j++){
        const a=j*2.39, d=.14*h;
        const start=V(x+(r()-.5)*.13,-.012,z+(r()-.5)*.13);
        const end=start.clone().add(V(Math.cos(a)*h*.72,h*(.33+.84*r()),Math.sin(a)*h*.72));
        b.tri(start,start.clone().add(V(d*Math.sin(a),0,-d*Math.cos(a))),end,colors[Math.floor(r()*colors.length)]);
      }
    }
  }
  return b.make();
}

function studioBoard(root, ground, plain, channels) {
  const mat=(color,roughness=.85)=>new T.MeshStandardMaterial({color,roughness});
  const board=(w,h,d,y,material)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
    mesh.position.y=y;mesh.receiveShadow=true;mesh.castShadow=true;
    root.add(mesh);
    return mesh;
  };
  const band=canvas(1024,64);
  const r=rng(48);
  band.fillStyle=plain?'#93918b':'#705038';band.fillRect(0,0,1024,64);
  for(let i=0;i<2100;i++){
    band.fillStyle=i%2?'rgba(6,6,3,.08)':'rgba(215,177,124,.055)';
    band.fillRect(r()*1240-220,r()*64,20+r()*220,.3+r()*1.1);
  }
  const rim=board(width+.04,.36,depth+.04,-.19,new T.MeshStandardMaterial({map:tex(band)}));
  if(channels){
    // Leave the wooden rim in place without exposing wood through the gutter.
    const g=rim.geometry,top=g.groups[2],ii=Array.from(g.index.array);
    ii.splice(top.start,top.count);g.clearGroups();g.setIndex(ii);
  }
  board(width+.13,.067,depth+.13,-.39,mat('#201d1a'));
  board(width+.26,.082,depth+.26,-.46,mat('#685340',.51));
  board(width+.37,.23,depth+.37,-.6,mat('#35312c',.54));
  board(width+.22,.102,depth+.22,-.753,mat('#1c1915'));
  const c=canvas(256,256);
  const pixels=c.createImageData(256,256);
  for(let i=0;i<256*256;i++){
    const x=(Math.abs(i%256-128)/128)*17,y=(Math.abs(Math.floor(i/256)-128)/128)*14;
    const d=Math.hypot(Math.max(0,x-width*.48),Math.max(0,y-depth*.48));
    pixels.data[4*i+3]=Math.floor(80*Math.exp(-d*1.1)+125*Math.exp(-d*2.7));
  }
  c.putImageData(pixels,0,0);
  const shade=new T.Mesh(new T.PlaneGeometry(34,28),new T.MeshBasicMaterial({map:tex(c),transparent:true,depthWrite:false}));
  shade.rotation.x=-PI/2;shade.position.y=-.795;root.add(shade);
  const table=new T.Mesh(new T.PlaneGeometry(550,550),new T.MeshStandardMaterial({color:ground,roughness:.85}));
  table.rotation.x=-PI/2;table.position.y=-.805;table.receiveShadow=true;root.add(table);
  return {table,shade};
}

// A small, seeded atlas keeps the far tree line varied without loading any
// photographs. Each pair of crossed planes can be viewed from either side.
function treeAtlas(snow) {
  const c=canvas(1024,384), rand=rng(52381);
  const foliage=snow?['#4f605e','#879592','#728687','#adbcba']:['#273728','#34442f','#3c5038','#596447'];
  const stroke=(x,y,dx,dy,w,color)=>{
    c.strokeStyle=color;c.lineWidth=w;c.beginPath();
    c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.stroke();
  };
  c.lineCap='round';
  for(let tree=0;tree<4;tree++) {
    const x=tree*256+128;
    c.save();c.beginPath();c.rect(x-124,2,248,382);c.clip();
    stroke(x,384,0,-345,6,'#433c33');
    if(tree<3) {
      const fall=.2+.2*rand();
      for(let j=0;j<120;j++){
        const height=322*(1-j/120);
        const sign=j%2?1:-1;
        const y=height+13+rand()*6;
        const length=(height/326)**.76*(62+rand()*55)+3;
        const tilt=fall+rand()*.37;
        stroke(x,y,sign*length,length*tilt,2,foliage[0]);
        const tone=rand()*2;
        for(let k=0;k<40;k++) {
          const f=k/40;
          const span=(1-.64*f)*(.3+rand()*.6)*(length*.19+4);
          const color=foliage[Math.min(3,Math.floor(tone+rand()*2.18))];
          stroke(x+sign*length*f,y+length*tilt*f+rand()*5,sign*span,span*(1.5*rand()-.4),1.5+rand()*3.7,color);
        }
      }
    } else {
      for(let j=0;j<80;j++) {
        const a=rand()*PI*2,l=Math.sqrt(rand()), dx=94*l*Math.cos(a), dy=142*l*Math.sin(a)-209;
        stroke(x,329,dx,dy+55,3,'#394332');
        for(let k=0;k<70;k++) {
          const t=k*2.4;
          c.fillStyle=foliage[Math.floor(rand()*2+1+Math.cos(t)*.91)];
          c.beginPath();
          c.ellipse(x+dx+rand()*28*Math.sin(t),384+dy+rand()*34*Math.cos(t),3+rand()*9,5+rand()*11,t,0,2*PI);
          c.fill();
        }
      }
    }
    c.restore();
  }
  return tex(c);
}

function woodland(kind,horizon) {
  const r=rng(94304), snow=kind==='snow', forest=horizon==='forest';
  const positions=[],colors=[],uv=[],indices=[];
  const clusters=forest?78:45;
  for(let group=0;group<clusters;group++) {
    const a=group*2.4, radius=forest?40+49*r():64+51*r();
    const cx=Math.cos(a)*radius,cz=Math.sin(a)*radius;
    const h=(forest?6:3)+r()*(forest?7:4);
    for(let j=0;j<14;j++) {
      const x=cx+r()*19-9.5,z=cz+r()*22-11;
      if(Math.hypot(x,z)<35 || (['road','city','runway'].includes(kind)&&Math.abs(x-3)<(kind==='runway'?15:7)))continue;
      const tree=r()<(forest||snow?.075:.49)?3:Math.floor(r()*3);
      const angle=Math.atan2(-x,z)+.12*r();
      const height=h*(.48+r()*.7), width=height*(tree===3?.47:.285)*(.67+r()*.51);
      const tone=.59+.55*r();
      for(const yaw of [angle,angle+PI*.5]) {
        const i=positions.length/3,dx=Math.cos(yaw)*width,dz=Math.sin(yaw)*width;
        positions.push(x-dx,-.18,z-dz, x+dx,-.18,z+dz, x+dx,height,z+dz, x-dx,height,z-dz);
        const u=tree*.25+.001, v=u+.248;
        uv.push(u,0,v,0,v,1,u,1);
        indices.push(i,i+1,i+2,i,i+2,i+3);
        for(let k=0;k<4;k++){
          const shade=tone*(k<2?.54:1.24);
          colors.push(shade,shade,shade);
        }
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  return new T.Mesh(geo,new T.MeshBasicMaterial({
    map:treeAtlas(snow),vertexColors:true,side:T.DoubleSide,alphaTest:.39,
  }));
}

function distanceLandscape(kind,horizon) {
  const b=new Batch(714), r=b.r;
  const snow=kind==='snow';
  function polar(angle,radius,y){return V(Math.cos(angle)*radius,y,Math.sin(angle)*radius)}
  // Several broken ridges at different depths catch light independently.
  // Adjacent sectors share their vertices, including the wrap at 2*pi.
  const steps=512, rows=7;
  for(let layer=0;layer<3;layer++) {
    const rad=118+layer*54;
    const h=horizon==='hills'?14+layer*16:5+layer*5;
    const slope=(i,j)=>{
      const f=j/rows;
      const angle=2*PI*(i+.76*Math.sin(j*.54+layer))/steps;
      const edge=angle*9+2*layer;
      const ridge=.72+Math.cos(edge)*.16+Math.sin(angle*5-layer)*.24+
        Math.cos(angle*21+layer)*.081+Math.cos(angle*53)*.041+Math.sin(angle*131+layer)*.016;
      const fold=Math.sin(angle*34+.9*f+layer)*.08+Math.cos(angle*52-1.4*f)*.054+
        Math.cos(83*angle+f*3.6)*.039+Math.cos(angle*143+f*5)*.016;
      const distance=rad-45*(1-f)+fold*25;
      return polar(angle,distance,h*f*ridge+h*Math.sin(f*PI)*fold-2*(1-f));
    };
    let previous=Array.from({length:steps},(_,i)=>slope(i,0));
    const tone=new T.Color(snow?'#a9b8c1':['#545b45','#4a5d5b','#596370'][layer]);
    for(let j=1;j<=rows;j++){
      const next=Array.from({length:steps},(_,i)=>slope(i,j));
      for(let i=0;i<steps;i++){
        const k=(i+1)%steps;
        const col=tone.clone().multiplyScalar(.73+.29*j/rows);
        b.tri(previous[i],next[i],next[k],col);
        b.tri(previous[i],next[k],previous[k],col);
      }
      previous=next;
    }
  }
  if(horizon==='town') for(let i=0;i<260;i++) {
    const a=i*2.4, radius=42+r()*64;
    if(kind==='road' && Math.abs(Math.cos(a)*radius-3)<6) continue;
    const p=polar(a,radius,0);
    {
      const h=3+13*r()**2;
      const w=3.2+r()*5;
      b.box(p.x,h/2,p.z,w,h,6,['#837e70','#817566','#af9c82'][i%3]);
      b.box(p.x,h,p.z,w+.21,.39,6.2,'#666158');
      for(let j=1;j<h-1;j+=2.95){
        b.box(p.x,j,p.z,w*.76,.98,6.03,'#414443');
        b.box(p.x,j,p.z,w+.04,.98,3.3,'#555857');
      }
    }
  }
  const mesh=b.make();mesh.castShadow=false;return mesh;
}

function skyDome() {
  const shader=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{
      horizonColor:{value:new T.Color()},zenithColor:{value:new T.Color()},sunColor:{value:new T.Color()},
      sunDir:{value:V()},cloud:{value:.5},haze:{value:0},
    },
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 horizonColor, zenithColor, sunColor, sunDir;
      uniform float cloud, haze;
      float hash(vec2 p) {
        vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 st) {
        vec2 i=floor(st),f=fract(st); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main() {
        vec3 dir=normalize(direction);
        float altitude=max(dir.y,0.);
        float sun=max(dot(dir,sunDir),0.);
        vec3 col=mix(horizonColor,zenithColor,pow(altitude,.52));
        vec2 p=dir.xz/(.17+altitude)*2.95;
        float clouds=noise(p)*.52+noise(p*2.13)*.25+noise(p*4.6)*.12+noise(p*9.4)*.065+noise(p*19.8)*.03+noise(p*39.)*.015;
        float mask=smoothstep(.57-cloud*.28,.8-cloud*.34,clouds);
        col+=sunColor*(.47*pow(sun,16.)+.95*pow(sun,180.)+3.*smoothstep(.99965,.99987,sun))*(1.-cloud);
        vec3 cloudLight=mix(vec3(.42,.46,.53),vec3(1.),smoothstep(.44,.83,clouds));
        cloudLight=mix(cloudLight,horizonColor,.17)+sunColor*pow(sun,9.)*.42;
        col=mix(col,cloudLight,mask*smoothstep(0.,.12,altitude)*.87);
        col=mix(col,horizonColor,haze);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky=new T.Mesh(new T.SphereGeometry(410,32,20),shader);
  sky.frustumCulled=false; sky.renderOrder=1000;
  return sky;
}

function disposeScenery(group) {
  group.traverse(node=>{
    if (!node.isMesh || sharedGeometry.has(node.geometry)) return;
    node.geometry.dispose();
    node.material.map?.dispose();
    node.material.dispose();
  });
  group.clear();
}

function drop(group,type,x,z,angle=0,scale=1) {
  const node=prop(type);node.position.set(x,0,z);
  node.rotation.y=toRad(angle);node.scale.setScalar(scale);group.add(node);
}

export class Stage {
  constructor(scene,small,onReady) {
    requestDraw=onReady;
    this.scene=scene;
    this.set=new T.Group();
    this.sky=skyDome();
    this.sun=new T.DirectionalLight();
    this.hemi=new T.HemisphereLight();
    this.rim=new T.DirectionalLight();
    this.fill=new T.DirectionalLight();
    scene.add(this.sun,this.sun.target,this.hemi,this.rim,this.fill,this.set,this.sky);
    this.sun.castShadow=true;
    const shadow=this.sun.shadow;
    shadow.mapSize.setScalar(small?1536:2048);
    Object.assign(shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:2,far:95});
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias=.018;
    shadow.bias=-.00014;
    scene.background=new T.Color();
    this.scene.fog=new T.FogExp2();
  }

  // Load the mountain only when first requested. A failed module fetch
  // can stay in the browser's module map, so retry with a fresh URL.
  prepareBackdrop(key,signal) {
    if(key!=='fuji'||this.fuji)return null;
    const retry=this.fujiAttempts??0;
    this.fujiAttempts=retry+1;
    return import('/diorama/fuji.js?v=18.55'+(retry?'&retry='+retry:'')).then(({createFuji,fujiLight})=>{
      signal.throwIfAborted();
      const view=createFuji();
      view.visible=false;
      this.scene.add(view);
      this.fuji=view;
      this.fujiLight=fujiLight;
    });
  }

  async ready() {
    const types=new Set();
    this.scene.traverseVisible(node=>{
      if(node.userData.propType)types.add(node.userData.propType);
    });
    await Promise.all(Array.from(types,prepare));
  }

  build(s) {
    const kind=s.terrain, model=s.style==='model';
    const root=this.set;
    disposeScenery(root);
    if(kind==='none'){this.sky.visible=false;this.table=null;return}
    this.table=model ? studioBoard(root, backdrop(s),kind==='plain',kind==='city') : null;
    const repeat=model?1:31;
    const strip=!model&&['road','city','runway'].includes(kind);
    const ground=strip?surface('steppe'):null;
    const map=surface(kind,ground);
    map.repeat.set(strip?1:repeat,repeat);
    const plane=new T.Mesh(model&&kind==='city'?streetBed():new T.PlaneGeometry(strip?width:width*repeat,depth*repeat),
      new T.MeshStandardMaterial({map,roughness:.96,bumpMap:map,bumpScale:kind==='plain'?.01:.095}));
    plane.rotation.x=-PI/2;plane.receiveShadow=true;
    if(model&&kind==='snow')plane.material.color.setScalar(.61);
    root.add(plane);
    if(strip) {
      ground.repeat.set(15,repeat);
      ground.offset.x=1;
      const verge=new T.Mesh(new T.PlaneGeometry(width*15,depth*repeat),
        new T.MeshStandardMaterial({map:ground,roughness:.98,bumpMap:ground,bumpScale:.075}));
      verge.rotation.x=-PI/2;verge.receiveShadow=true;
      for(const sign of [-1,1]){
        const side=verge.clone();side.position.x=sign*width*8;root.add(side);
      }
    }
    if(kind==='road')countryRoad(root);
    if(kind==='city')cityStreet(root);
    if(kind==='snow'||kind==='steppe')root.add(edgeScatter(kind,!model));
    if(kind==='snow'){
      // Plant between the Tiger's leg pairs, in the gap between the
      // machines and outside the Panther's shoulder, at staggered depths.
      for(const [x,z,yaw,size] of [[-10.29,-3.65,261,.83],[.21,-6.65,229,1.01],[.75,-2.04,65,.88],
        [10.18,-3.18,112,.90],[9.85,2.61,64,1.01]])drop(root,'pine',x,z,yaw,size);
    }else if(kind==='steppe'){
      for(let j=0;j<5;j++)drop(root,'bush',-10+j*2.75,-7.38+.41*Math.sin(j),47*j,.78+.16*Math.sin(j*7));
    }
    if(!model) {
      root.add(distanceLandscape(kind,s.horizon));
      if(s.horizon!=='town')root.add(woodland(kind,s.horizon));
      if(kind==='road'||kind==='city') for(const sign of [-1,1]) {
        for(let i=1;i<7;i++){
          drop(root,'rail',8.63,sign*(6.88+i*4.5),-90);
          if(i%3===1) drop(root,'pole',-3.3,sign*(32+i*7),0);
        }
      }
      if(s.horizon==='town') {
        for(let i=0;i<5;i++)drop(root,'house',-31,9-i*8.8,90,.83+(i%2)*.12);
      } else if(kind!=='plain') {
        const r=rng(3470);
        for(let i=0;i<36;i++){
          const x=(r()-.5)*73,z=(r()-.5)*68;
          if((Math.abs(x)<13&&Math.abs(z)<12)||Math.abs(x-3)<7)continue;
          drop(root,kind==='snow'?'pine':'bush',x,z,360*r(),.43+1.25*r());
        }
      }
    }
    this.sky.visible=!model;
  }

  update(s) {
    const model=s.style==='model', key=[s.style,s.terrain,model?'':s.horizon].join('/');
    if(this.key!==key) {this.build(s);this.key=key}
    const sunrise=model&&s.backdrop==='fuji'&&!!this.fuji;
    if(this.fuji)this.fuji.visible=sunrise;
    // Keep the user's regular lights in the saved scene even in this mode.
    // Contact shadows, dust and the controls use the same lighting as the renderer.
    if(sunrise)s={...s,...this.fujiLight};
    this.lighting=s;
    const evening=!model&&s.time!=='day', gray=!model&&s.sky!=='clear', mist=!model&&s.sky==='fog';
    const warmth=new T.Color(s.warmth>0?'#ffb879':'#b4d3ff');
    const y=toRad(evening ? Math.max(5,s.elevation*.32) : s.elevation), az=toRad(s.direction);
    this.sun.position.set(Math.cos(y)*Math.sin(az),Math.sin(y),Math.cos(y)*Math.cos(az)).multiplyScalar(48);
    const factor=s.brightness/100;
    this.sun.color.set(evening ? (s.time==='dawn'?'#ffd5a8':'#ffae71'):'#fff1dd').lerp(warmth,Math.abs(s.warmth)/100);
    this.sun.shadow.radius=s.softness;
    this.sun.shadow.intensity=s.shadow/100*(gray?.38:1);
    if(sunrise) {
      // At 6° the direct light grazes the ground. Keep the shadows tied to
      // the sun, with softer light from the warm horizon and cool sky.
      this.sun.intensity=10*factor;
      this.hemi.color.set('#ccdfff');
      this.hemi.groundColor.set('#f3c3a2');
      this.hemi.intensity=1.37*factor;
      this.rim.position.set(10,1,-5);
      this.rim.color.set('#ffb66d');
      this.rim.intensity=1.85*factor;
      this.fill.position.set(-6,1,4);
      this.fill.color.set('#e9efff');
      this.fill.intensity=1.04*factor;
    } else {
      this.sun.intensity=factor*(gray?1.42:evening?3.5:model?3.9:3.3);
      this.hemi.color.set(model?'#f0f5ff':evening?'#b2c4f0':'#ddeeff');
      this.hemi.groundColor.set(model?'#c5b4a1':s.terrain==='snow'?'#c4d3e1':'#968674');
      this.hemi.intensity=factor*(gray?2.2:evening?1:model?1.45:1.62);
      this.rim.position.set(4,8,-9);
      this.rim.color.set(evening?'#ffdcac':'#e1efff');
      this.rim.intensity=factor*(model?1.52:.55);
      this.fill.position.set(-3,5,7);
      this.fill.color.set(0xe5eeff);
      this.fill.intensity=factor*(model?.64:evening?.18:.43);
    }
    const sky=this.sky.material.uniforms;
    sky.zenithColor.value.set(gray?'#778391':evening?'#546a91':'#397bb3');
    sky.horizonColor.value.set(mist?'#c0c7cb':evening?'#ffbd88':gray?'#c4c8c7':'#c8dbeb');
    sky.sunColor.value.copy(this.sun.color);
    sky.cloud.value=gray?.95:.13;
    sky.haze.value=mist?.84:gray?.23:0;
    sky.sunDir.value.copy(this.sun.position).normalize();
    const fog=this.scene.fog;
    if(model) {
      fog.color.set(backdrop(s));
      if(this.table){
        const {table,shade}=this.table;
        table.visible=shade.visible=!sunrise;
        table.material.color.copy(fog.color).multiplyScalar(.54);
      }
    } else fog.color.copy(sky.horizonColor.value);
    this.scene.background.copy(fog.color);
    fog.density=s.terrain==='none'?0:model?.002:mist?.04:gray?.013:.0065;
  }
}

// Props and vehicles keep contact shading. Walkers use the moving shadow map.
let contactMap;
export function contactShadows(type) {
  const obj=new T.Group();
  if(legsOf(type).length)return {object:obj,update(){},dispose(){obj.removeFromParent()}};
  if(!contactMap) {
    const c=canvas(96,96), g=c.createRadialGradient(48,48,0,48,48,48);
    g.addColorStop(0,'rgba(14,10,7,1)');g.addColorStop(.42,'rgba(21,17,10,.68)');g.addColorStop(1,'rgba(20,15,10,0)');
    c.fillStyle=g;c.fillRect(0,0,96,96);
    contactMap=tex(c);
  }
  if(type==='sheep')return sheepContact(contactMap);
  const plane=new T.PlaneGeometry(1,1);
  const mat=new T.MeshBasicMaterial({map:contactMap,depthWrite:false,transparent:true,toneMapped:false});
  const m=new T.Mesh(plane,mat);m.rotation.x=-PI/2;obj.add(m);
  return {
    object:obj,
    update(instance,unit,s) {
      obj.visible=s.terrain!=='none';
      if(!obj.visible)return;
      const base=instance.footprint;
      const box=base||instance.bounds().bounds;
      const center=box.getCenter(V()), size=box.getSize(V());
      if(base){
        // Orient this local box only once, when the shadow is drawn below.
        center.setY(box.min.y).applyMatrix4(instance.object.matrixWorld);
        size.multiplyScalar(unit.scale);
      }
      const strength=s.shadow/100*(s.terrain==='snow'?.57:1);
      let w=size.x*1.55, d=size.z*1.55, p=center;
      if(type==='m2a3'||type==='leopard3'){
        w=6.4;d=type==='m2a3'?9.3:11;p=instance.object.position;
      }
      m.position.set(p.x,.014,p.z);
      m.rotation.z=toRad(unit.yaw);
      m.scale.set(w,d,1);
      m.material.opacity=.63*Math.exp(-Math.max(0,unit.height)*1.4)*strength;
    },
    dispose(){
      plane.dispose();
      obj.children.forEach(m=>m.material.dispose());
      obj.removeFromParent();
    }
  };
}

// A soft, uneven density field for billows, shared by all four wheels of a unit.
function dustMask(){
  const n=64, pixels=new Uint8Array(n*n), density=new Float32Array(n*n);
  const random=rng(831);
  for(const step of [16,8,4,2]){
    const row=n/step+1, field=Float32Array.from({length:row*row},random);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=Math.floor(x/step)+Math.floor(y/step)*row;
      const u=(x%step)/step,v=(y%step)/step;
      const a=field[i]*(1-u)+field[i+1]*u, b=field[i+row]*(1-u)+field[i+row+1]*u;
      density[y*n+x]+=(a*(1-v)+b*v-.5)*Math.sqrt(step)/4;
    }
  }
  for(let i=0;i<pixels.length;i++){
    const radius=Math.hypot(i%n-31.5,Math.floor(i/n)-31.5)/31;
    const edge=1-T.MathUtils.smoothstep(radius,.08,1);
    pixels[i]=255*edge*T.MathUtils.clamp(.83+density[i]*1.22,0,1);
  }
  const mask=new T.DataTexture(pixels,n,n,T.RedFormat);
  mask.minFilter=mask.magFilter=T.LinearFilter;
  mask.needsUpdate=true;
  return mask;
}

function dustCloud(count){
  // Expand in camera space, in metres, so PNG and preview use the same plume.
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
  geometry.setIndex([0,1,2,0,2,3]);
  for(const key of ['originSize','tintAlpha','turn']){
    const size=key==='turn'?2:4;
    geometry.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage));
  }
  const material=new T.ShaderMaterial({
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),mask:{value:dustMask()}},
    transparent:true,depthWrite:false,fog:true,
    vertexShader:`
      attribute vec4 originSize,tintAlpha;
      attribute vec2 turn;
      varying vec4 tint;
      varying vec2 coords;
      varying float height;
      #include <fog_pars_vertex>
      void main(){
        vec4 mvPosition=modelViewMatrix*vec4(originSize.xyz,1.);
        vec2 offset=position.xy*originSize.w;
        mvPosition.xy+=offset;
        height=originSize.y+dot(viewMatrix[1].xy,offset);
        coords=mat2(turn.x,turn.y,-turn.y,turn.x)*position.xy+.5;
        tint=tintAlpha;
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D mask;
      varying vec4 tint;
      varying vec2 coords;
      varying float height;
      #include <fog_pars_fragment>
      void main(){
        float coverage=texture2D(mask,coords).r*smoothstep(0.,.048,height);
        gl_FragColor=vec4(tint.rgb,tint.a*coverage);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const cloud=new T.Mesh(geometry,material);
  cloud.frustumCulled=false;
  return cloud;
}

export function rollerDust(type){
  const object=new T.Group(), hm=type==='highmacs'||type==='vw1';
  object.visible=false;
  const wheels=hm?['RearWheel.R','RearWheel.L','FrontWheel.R','FrontWheel.L']:
    type==='sturmtiger'?['Wheel_LB','Wheel_RB','Wheel_LF','Wheel_RF']:[];
  const perWheel=20, random=rng(hm?143:734);
  const seeds=Array.from({length:wheels.length*perWheel},(_,i)=>({
    delay:(i+random()*.72)/perWheel,side:random()-.5,lift:.64+random()*.8,
    angle:random()*2*PI,size:.8+random()*.41,
  }));
  const hub=V(),color=new T.Color();
  let cloud;
  return {
    object,
    update(model,unit,stage){
      object.visible=false;
      const glide=hm&&!unit.gait&&unit.pose==='glide';
      if(stage.terrain==='none'||!wheels.length||unit.dust===false||(!glide&&unit.gait!=='roll'))return;
      if(!cloud){cloud=dustCloud(seeds.length);object.add(cloud)}
      const geo=cloud.geometry,{originSize,tintAlpha,turn}=geo.attributes;
      const phase=(unit.rollPhase??0)%1, drift=.28*Math.sin(phase*2*PI);
      const yaw=toRad(unit.yaw),dx=-Math.sin(yaw),dz=-Math.cos(yaw);
      const snow=stage.terrain==='snow',table=stage.style==='model';
      const light=stage.brightness/100*(table||stage.time==='day'?1:.62);
      let count=0;
      for(let i=0;i<wheels.length;i++){
        // The legacy VW-1 pivots sit below the axle. Measure from each
        // pivot to its own tread in glide, in metres at the display scale.
        const rear=i<2;
        const toTread=type==='vw1'?(rear?.082845:.089103):hm?(rear?.242:.244):.36;
        model.bones[wheels[i]].getWorldPosition(hub).applyMatrix4(model.rig.matrixWorld);
        if(table&&(Math.abs(hub.x)>width/2||Math.abs(hub.z)>depth/2))continue;
        const contact=1-T.MathUtils.smoothstep(Math.abs(hub.y-toTread),.005,.045);
        if(!contact)continue;
        const paved=['runway','city','plain'].includes(stage.terrain)||
          (stage.terrain==='road'&&hub.x>lane.left&&hub.x<lane.right);
        color.set(snow?0xe6eff5:paved?0xe1cdab:0xd5a46e).multiplyScalar(light);
        const strength=contact*(paved?.41:snow?.5:.53)*(hm&&!rear?.5:1);
        // ~9.1 m of travel per cycle. The short front trails end at the heels.
        const cycles=hm&&!rear?6:2;
        // Age comes only from the saved phase. Fade at both ends of the loop.
        for(let j=0;j<perWheel;j++){
          const seed=seeds[i*perWheel+j],age=(cycles*phase+seed.delay)%1;
          const back=.04+age*9.1/cycles;
          const side=seed.side*(.24+age*1.63)+drift*age*age;
          const x=hub.x+dx*back-dz*side,z=hub.z+dz*back+dx*side;
          const edge=table?T.MathUtils.smoothstep(Math.min(width/2-Math.abs(x),depth/2-Math.abs(z)),0,.72):1;
          if(!edge)continue;
          const rise=hm&&!rear?.55:1;
          const y=.075+age*(1.05+.82*age)*seed.lift*rise;
          const size=(.37+age*2.56)*seed.size*rise;
          const alpha=strength*edge*T.MathUtils.smoothstep(age,0,.05)*(1-T.MathUtils.smoothstep(age,.28,1));
          originSize.setXYZW(count,x,y,z,size);
          tintAlpha.setXYZW(count,color.r,color.g,color.b,alpha);
          const angle=seed.angle+age*seed.side*3;
          turn.setXY(count,Math.cos(angle),Math.sin(angle));
          count++;
        }
      }
      geo.instanceCount=count;
      object.visible=count>0;
      originSize.needsUpdate=tintAlpha.needsUpdate=turn.needsUpdate=true;
    },
    dispose(){
      object.visible=false;
      object.removeFromParent();
      if(!cloud)return;
      cloud.material.uniforms.mask.value.dispose();
      cloud.material.dispose();
      cloud.geometry.dispose();
      object.clear();
      cloud=null;
    }
  };
}

// A shallow shopping street. Printed surfaces share one atlas and the
// recesses, frames, awnings and rooftop plant share one solid mesh.
const shopBands=['#ae5453','#496e8d','#50836b'];
// Each shop has a continuous interior behind the whole row of mullions.
// The atlas contains shelf fronts and far walls. Side walls, the floor,
// ceiling and counters intersect the same sight ray in local metres.
function facadeMaterial(map,stockUV,rackUV,squaresUV){
  const material=new T.MeshStandardMaterial({map,roughness:.52,bumpMap:map,bumpScale:.012});
  material.onBeforeCompile=shader=>{
    const vary='varying vec4 room; varying vec4 roomWall; varying vec3 rayFromEye;\n';
    shader.vertexShader=vary+'attribute vec4 frontage, wallRect;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`
      #include <begin_vertex>
      room=frontage; roomWall=wallRect;
      rayFromEye=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;`);
    shader.uniforms.stockUV={value:new T.Vector4(...stockUV)};
    shader.uniforms.rackUV={value:new T.Vector4(...rackUV)};
    shader.uniforms.squaresUV={value:new T.Vector4(...squaresUV)};
    shader.uniforms.shopBands={value:shopBands.map(hex=>new T.Color(hex))};
    const interiorCode=`
      uniform vec4 stockUV, rackUV, squaresUV;
      uniform vec3 shopBands[3];
      // Upper glazing. room.xy is measured on the glass. Trace to
      // the shade plane behind the opening, across adjoining panes.
      vec3 upperGlass(){
        vec3 dir=normalize(rayFromEye);
        float depth=max(.16,abs(dir.z));
        vec2 q=room.xy+vec2(roomWall.y,0.);
        vec2 back=q+dir.xy*(.155/depth);
        float h=roomWall.x,coverage=roomWall.z,width=room.z;
        float fade=clamp(fwidth(back.x)*10.,0.,1.);
        float light=roomWall.w;
        bool isFlat=room.w> -2.5;
        bool marked=room.w< -4.5;
        bool office=marked || (room.w> -3.5 && !isFlat);
        vec3 tint=office?vec3(.55,.78,1.):vec3(.84,.94,1.);
        vec3 behind=vec3(.015,.023,.028);
        if(isFlat){
          // Sheer folds gather at one or both jambs. The hems sit
          // behind both tracks and the centre stile.
          float u=coverage>0.?back.x:width-back.x;
          float fold=u*45.+1.55*sin(12.*u+.32*back.y)+.25*back.y+coverage*7.;
          float edge=abs(coverage)*width+.024*sin(3.5*back.y+coverage*4.);
          float farHem=width-.07-.037*cos(9.*coverage)+.019*back.y;
          float cloth=1.-smoothstep(edge-.012,edge+.012,u)+smoothstep(farHem-.02,farHem,u);
          cloth=min(cloth,1.);
          float wave=.77+(.16*sin(fold)+.09*sin(2.*fold-.4)+.061*sin(u*16.))*(1.-fade);
          float gather=1.-.25*smoothstep(h-.32,h+.04,back.y);
          behind=mix(behind,vec3(.45,.455,.418)*gather*wave*light,cloth);
        }else{
          // Slats disappear into their average before they become subpixel.
          float pitch=office?.034:.044;
          float z=back.y-h*(1.-coverage);
          float edge=max(.005,fwidth(z)*.65);
          float folds=cos(z*6.283185/pitch)*(1.-smoothstep(.2,.8,edge/pitch));
          float slat=.89+.11*folds;
          slat*=.74+.26*smoothstep(.0,.024+edge,z);
          float cords=abs(fract(back.x*1.61+.25)-.5);
          slat*=1.-.16*(1.-smoothstep(.002,.012,cords))*(1.-fade);
          vec3 fabric=office?vec3(.23,.26,.266):vec3(.33,.31,.267);
          behind=mix(behind,fabric*slat*light,smoothstep(-edge,edge,z));
        }
        vec2 clear=min(back,vec2(width,h)-back);
        float reveal=smoothstep(-.18,.065,min(clear.x,clear.y));
        behind*=.26+.74*reveal;
        // Broad sky and pavement only. No city image painted on glass.
        float sky=smoothstep(-.22,.49,dir.y);
        float glint=.09+.40*pow(1.-depth,4.);
        vec3 outside=mix(vec3(.29,.265,.23),vec3(1.33,1.74,2.10),sky);
        // Grazing light is cool at the head and subdued along the seal.
        float head=smoothstep(0.,.115,h-q.y);
        float shade=.77+.23*head;
        vec3 glass=mix(behind*tint*shade,outside*tint,glint*(office?1.25:1.01));
        if(marked){
          // A 20 cm triangle on the glass, independent of the recessed blind.
          vec2 m=room.xy-vec2(.09*width,h*.45);
          float edge=max(m.y,.8660254*abs(m.x)-.5*m.y)-.057735;
          float aa=max(fwidth(edge)*.65,.0005);
          glass=mix(glass,vec3(.47,.098,.085),1.-smoothstep(-aa,aa,edge));
        }
        return glass;
      }
      // Returns the distance to a fixture, or the previous nearer hit.
      void fixture(vec3 p,vec3 inv,vec3 lo,vec3 hi,vec3 paint,bool stocked,
                   inout float nearest,inout vec3 rgb){
        vec3 a=(lo-p)*inv, b=(hi-p)*inv;
        vec3 entry=min(a,b),leave=max(a,b);
        float t=max(max(entry.x,entry.y),entry.z);
        if(t>=nearest || t<0. || t>min(min(leave.x,leave.y),leave.z))return;
        nearest=t;
        vec3 pos=(p+t/inv-lo)/(hi-lo);
        if(t==entry.y)rgb=paint*1.35;
        else if(t==entry.x)rgb=paint*.59;
        else if(stocked) {
          if(lo.x>4.)pos.x=1.-pos.x;
          vec2 uv=mix(stockUV.xy,stockUV.zw,clamp(pos.xy,.0,1.));
          float lod=clamp(log2(max(1.,(length(rayFromEye)+t)*.085)),0.,2.);
          rgb=textureLod(map,uv,lod).rgb;
          if(lo.z>2.)rgb=mix(rgb,rgb.brg,.52);
        }else rgb=paint;
      }
      vec3 insideShop(vec4 bounds,float lod){
        int kind=int(room.w+.5);
        bool store=kind==1,office=kind==2;
        float w=room.z, h=store?2.84:2.74, depth=store?5.8:office?4.3:4.9;
        vec3 p=vec3(room.xy,0.);
        vec3 dir=normalize(vec3(rayFromEye.xy,max(-rayFromEye.z,.0001)));
        vec3 inv=(step(vec3(0.),dir)*2.-1.)/max(abs(dir),vec3(.00001));
        vec3 edge=(mix(vec3(0.),vec3(w,h,depth),step(vec3(0.),dir))-p)*inv;
        float hit=min(min(edge.x,edge.y),edge.z);
        vec3 pt=p+hit*dir;
        vec3 wall=store?vec3(.77,.663,.49):office?vec3(.26,.295,.31):vec3(.33,.184,.092);
        vec3 col;
        if(hit==edge.z){
          col=textureLod(map,mix(bounds.xy,bounds.zw,clamp(pt.xy/vec2(w,h),0.,1.)),lod).rgb;
        }else if(hit==edge.x){
          col=wall*.67;
          if(pt.y<.12)col*=.32;
          if(store && pt.y<1.92 && pt.z>1.5)
            col=.7*textureLod(map,mix(stockUV.xy,stockUV.zw,vec2(fract(pt.z/2.5),pt.y/1.92)),lod).rgb;
          if(!store&&!office&&pt.y<1.05)col*=.42;
        }else if(dir.y<0.){
          vec2 joints=abs(fract(pt.xz/.62)-.5);
          col=wall*(office?.52:.72)*(1.-.14*smoothstep(.476,.5,max(joints.x,joints.y)));
          col*=.66+.34*smoothstep(0.,.65,min(min(pt.x,w-pt.x),depth-pt.z));
          // Soft contact under each bank of shelving and the cafe booths.
          if(!office){
            float side=min(pt.x,w-pt.x);
            float a=store?min(pt.x-3.49,5.29-pt.x):abs(side-1.25)-1.03;
            float z=store?abs(mod(pt.z+.36,2.17)-1.)-.35:abs(pt.z-1.13)-.49;
            if(!store||pt.z<4.2)col*=.53+.47*smoothstep(.0,.38,max(a,z));
          }
        }else{
          col=wall*.63;
          vec2 lamp=abs(fract(pt.xz/vec2(1.9,1.38))-.5);
          if(lamp.x<.29 && lamp.y<.056)col=store?vec3(1.75,1.69,1.5):vec3(.98,.86,.67);
        }
        if(store){
          // The window display backs onto the selling aisle. From outside we
          // see hardware and the rear slotted panels, never rows of labels.
          vec3 steel=vec3(.545,.614,.599);
          fixture(p,inv,vec3(.065,.13,.365),vec3(3.52,1.345,.93),steel,false,hit,col);
          for(int j=0;j<=4;j++){
            float x=.096+.846*float(j);
            fixture(p,inv,vec3(x-.025,.0,.323),vec3(x+.025,1.36,.62),vec3(.31,.325,.28),false,hit,col);
          }
          // Each rack leans back under the rail. Only a hit on the printed
          // face reads the leaflet texture, leaving the clerestory clear.
          for(int i=0;i<2;i++){
            float bottom=.245+float(i)*.373;
            float t=(.081+(p.y-bottom)*.36)/max(.0001,dir.z-.36*dir.y);
            vec2 d=p.xy+t*dir.xy;
            if(t>0. && t<hit && d.x>.12 && d.x<3.47 && d.y>=bottom && d.y<bottom+.327){
              vec2 uv=vec2((d.x-.12)/3.35,(d.y-bottom)/.327*.5+float(i)*.5);
              col=textureLod(map,mix(rackUV.xy,rackUV.zw,uv),lod).rgb;
              hit=t;
            }
            fixture(p,inv,vec3(.112,bottom-.025,.062),vec3(3.47,bottom+.024,.368),steel,false,hit,col);
          }
          fixture(p,inv,vec3(.071,1.112,.325),vec3(3.52,1.144,.396),steel,false,hit,col);
          fixture(p,inv,vec3(.071,1.299,.326),vec3(3.52,1.333,.401),steel,false,hit,col);
          // The counter and the backs of the terminals are on the right.
          fixture(p,inv,vec3(5.29,.0,.40),vec3(w-.07,.93,1.12),vec3(.32,.285,.201),false,hit,col);
          fixture(p,inv,vec3(5.25,.89,.34),vec3(w-.05,.962,1.15),vec3(.145,.119,.08),false,hit,col);
          fixture(p,inv,vec3(5.59,.96,.52),vec3(6.46,1.28,1.04),steel,false,hit,col);
          fixture(p,inv,vec3(5.71,1.28,.58),vec3(6.02,1.47,.77),vec3(.041),false,hit,col);
          // Rear cable and grommets stay with the counter in parallax.
          float back=(.345-p.z)*inv.z;
          vec2 loc=p.xy+dir.xy*back;
          if(back<hit && loc.y>.08 && loc.y<.93){
            float cord=6.25-.185*sin(loc.y*2.71);
            float port=length(vec2(mod(loc.x-5.51,.66)-.33,loc.y-.175));
            if(abs(loc.x-cord)<.008 || (loc.x>5.6 && port<.034))col=vec3(.034,.028,.027);
          }
          for(int i=0;i<2;i++){
            float a=5.42+float(i)*.79;
            fixture(p,inv,vec3(a,.03,.35),vec3(a+.018,.93,.402),vec3(.083),false,hit,col);
          }
          fixture(p,inv,vec3(.08,0.,2.44),vec3(3.29,1.53,3.25),steel,true,hit,col);
          fixture(p,inv,vec3(5.47,0.,2.4),vec3(w-.07,1.53,3.28),steel,true,hit,col);
          // Aisle-end header, amber ceiling wash and long fluorescent strips.
          fixture(p,inv,vec3(.18,1.53,2.57),vec3(3.28,1.61,3.12),vec3(.83,.67,.37),false,hit,col);
          for(int j=0;j<3;j++){
            float x=.57+float(j)*1.97;
            fixture(p,inv,vec3(x,2.62,.41),vec3(x+.115,2.69,5.32),vec3(3.2,2.96,2.51),false,hit,col);
          }
          for(int j=0;j<3;j++){
            float z=.88+float(j)*1.66;
            fixture(p,inv,vec3(.18,2.50,z),vec3(3.52,2.55,z+.108),vec3(2.6,2.21,1.73),false,hit,col);
            fixture(p,inv,vec3(.18,2.55,z),vec3(3.52,2.60,z+.108),vec3(.36,.33,.25),false,hit,col);
          }
          float ceilingBand=1.-smoothstep(.0,.07,abs(pt.y-2.53));
          if(hit==edge.x && pt.z>1.5 && pt.y>1.97){
            vec2 cut=abs(vec2(mod(pt.z-1.57,1.76)-.88,pt.y-2.24));
            if(cut.x<.66 && cut.y<.24)col=vec3(.25,.233,.165);
            if(cut.x<.61 && cut.y<.215)col=vec3(.51,.512,.414);
            col*=1.-.13*ceilingBand;
          }
          col*=vec3(1.33,1.14,.91);
          if(hit>1.5 && col.r<1.0)col*=vec3(.91,.85,.79);
          col*=.78+.22*smoothstep(0.,.43,p.y);
        }else if(office){
          fixture(p,inv,vec3(.37,0.,1.72),vec3(2.8,.98,2.49),vec3(.155,.135,.11),false,hit,col);
          fixture(p,inv,vec3(.32,.98,1.68),vec3(2.86,1.06,2.53),vec3(.34,.32,.29),false,hit,col);
          fixture(p,inv,vec3(1.68,1.06,2.06),vec3(2.25,1.42,2.15),vec3(.027,.034,.038),false,hit,col);
        }else{
          // Service counter at the back, two window booths and an open centre aisle.
          fixture(p,inv,vec3(.44,0.,3.34),vec3(w-.52,1.03,4.07),vec3(.13,.058,.024),false,hit,col);
          fixture(p,inv,vec3(.35,1.03,3.27),vec3(w-.43,1.10,4.15),vec3(.34,.213,.107),false,hit,col);
          fixture(p,inv,vec3(2.67,1.1,3.49),vec3(3.57,1.56,4.02),vec3(.175,.158,.135),false,hit,col);
          for(int i=0;i<2;i++){
            float x=i==0?1.25:w-1.25;
            fixture(p,inv,vec3(x-.55,.69,.67),vec3(x+.55,.77,1.61),vec3(.285,.14,.05),false,hit,col);
            fixture(p,inv,vec3(x-.08,0.,1.),vec3(x+.08,.69,1.22),vec3(.054,.036,.024),false,hit,col);
            for(int j=0;j<2;j++){
              float side=j==0?-1.:1.;
              float seat=x+.78*side,back=x+.97*side;
              fixture(p,inv,vec3(seat-.19,0.,.72),vec3(seat+.19,.36,1.55),vec3(.072,.029,.016),false,hit,col);
              fixture(p,inv,vec3(seat-.24,.36,.65),vec3(seat+.24,.45,1.62),vec3(.215,.067,.034),false,hit,col);
              fixture(p,inv,vec3(back-.065,.44,.65),vec3(back+.065,.99,1.62),vec3(.145,.041,.018),false,hit,col);
            }
            vec3 bulb=vec3(x,1.92,1.09)-p;
            float t=dot(dir,bulb);
            if(t>0. && t<hit && length(bulb-dir*t)<.115)col=vec3(2.1,1.43,.66);
            fixture(p,inv,vec3(x-.157,1.94,.938),vec3(x+.157,2.04,1.242),vec3(.12,.062,.036),false,hit,col);
            fixture(p,inv,vec3(x-.012,2.04,1.078),vec3(x+.012,h,1.102),vec3(.025),false,hit,col);
          }
        }
        // Glass tint and safety bands stay on the pane as the interior recedes.
        col*=1.-(store?.17:.4)*smoothstep(0.,depth,hit);
        col=mix(col,vec3(.21,.278,.32),.115+.53*pow(1.-dir.z,4.));
        if(office&&abs(p.y-1.04)<.145)col=mix(col,vec3(.52,.58,.58),.47);
        if(store){
          // A pale translucent safety strip is attached to the outside glass.
          if(abs(p.y-.99)<.045){
            float stripe=fract((p.x-p.y*.55)*5.5);
            col=mix(col,vec3(.88,.90,.84),.76);
            if(stripe<.35)col=stripe<.11?shopBands[0]:stripe<.24?shopBands[1]:shopBands[2];
          }
          if(abs(p.y-.99)<.055 && abs(p.y-.99)>.045)col=vec3(.44,.458,.42);
          // Broad sky light and darker glazing edges, without a skyline.
          float rim=min(abs(p.y-2.),p.y);
          col*=.87+.13*smoothstep(.0,.11,rim);
          col=mix(col,vec3(.31,.39,.41),.055+.07*smoothstep(-.19,.17,dir.y));
        }else if(!office){
          // Both leaves share the same unbroken squares, centred on each pane.
          vec2 offset=vec2(abs(p.x-w*.5)-w/12.,p.y-1.52);
          vec2 st=offset/vec2(.56,.133333)+.5;
          if(all(greaterThan(st,vec2(0.))) && all(lessThan(st,vec2(1.)))){
            float ink=textureLod(map,mix(squaresUV.xy,squaresUV.zw,st),lod).r;
            col=mix(col,vec3(.79,.74,.62),ink*.21);
          }
        }
        return col;
      }
    `;
    shader.fragmentShader=vary+shader.fragmentShader.replace('void main() {',interiorCode+'\nvoid main() {')
      .replace('#include <map_fragment>',`
      #include <map_fragment>
      if(room.w>.5){
        float lod=clamp(log2(max(1.,length(rayFromEye)*.145)),0.,3.);
        vec3 interior=insideShop(roomWall,lod);
        diffuseColor.rgb=interior*(room.w<1.5?.35:.44);
        totalEmissiveRadiance+=interior*(room.w<1.5?.61:.39);
      }else if(room.w< -1.5){
        diffuseColor.rgb=upperGlass();
      }`).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      if(room.w< -1.5)roughnessFactor=.235;
      else if(room.w< -.5)roughnessFactor=.79;
      `).replace('#include <normal_fragment_maps>',`
      if(room.w<-.5 && room.w> -1.5){
        #include <normal_fragment_maps>
      }`);
  };
  return material;
}

function shopFronts(root){
  const b=new Batch(631),c=canvas(2048,1536);
  const box=(...args)=>b.box(...args),ink='#273538',alum='#a1a5a1';
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const fade=(w,h,a,d)=>{
    const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,a);g.addColorStop(1,d);
    rect(0,0,w,h,g);
  };
  const pos=[],uv=[],indices=[],frontage=[],wallRect=[];
  function print(x,y,w,h,draw){
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
    draw(w,h);c.restore();
    return [(x+1)/2048,1-(y+h-1)/c.canvas.height,(x+w-1)/2048,1-(y+1)/c.canvas.height];
  }
  // Horizontal tangent points right as seen from outside the building.
  function panel(image,x,y,z,w,h,angle=0,kind=0,tilt=0,pane=null){
    const [u,v,U,W]=image,i=pos.length/3,dx=w*.5*Math.cos(angle),dz=-w*.5*Math.sin(angle);
    const dy=h*.5*Math.cos(tilt),rise=h*.5*Math.sin(tilt);
    pos.push(x-dx,y-dy,z-dz-rise,x+dx,y-dy,z+dz-rise,x+dx,y+dy,z+dz+rise,x-dx,y+dy,z-dz+rise);
    for(const [px,py] of [[0,0],[w,0],[w,h],[0,h]]){
      frontage.push(px,py,pane?pane.span:w,kind);
      if(pane)wallRect.push(h,pane.start,pane.cover,pane.light);
      else wallRect.push(...image);
    }
    uv.push(u,v,U,v,U,W,u,W);indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  // Shelf backs, door notices and the fabric drop are separate atlas
  // islands. Art is generated at print scale, with no store names or type.
  const random=rng(2558);
  const ellipse=(x,y,rx,ry,fill)=>{
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,2*PI);c.fillStyle=fill;c.fill();
  };
  const labels=['#b74430','#f3e6b5','#38799a','#5f7851','#bf792e','#689d95','#503634','#e0c05c','#385086'];
  function packageArt(x,y,w,h,tint,bottle){
    const t=bottle?h*.21:0;
    if(bottle){
      rect(x+w*.32,y,w*.36,t,'#b9bcb2');rect(x+w*.28,y,w*.44,t*.38,'#eee7ce');
      ellipse(x+w*.5,y+t,w*.48,t*.48,'#bfc8b9');
    }
    rect(x,y+t,w,h-t,tint);
    rect(x,y+h*.41,w,h*.19,'#fff9e3ca');
    rect(x+w*.21,y+h*.64,w*.55,h*.063,'#f2d475');
    const g=c.createLinearGradient(x,0,x+w,0);
    for(const [k,col] of [[0,'#241f2186'],[.27,'#ffffff45'],[.42,'#ffffff04'],[1,'#1c151973']])g.addColorStop(k,col);
    rect(x,y+t,w,h-t,g);
  }
  function shelf(x,y,w,count,rows,pitch){
    rect(x,y,w,rows*pitch+4,'#342e23');
    const step=w/count;
    for(let j=1;j<=rows;j++){
      const base=y+j*pitch;
      let n=0;
      while(n<count){
        const h=pitch*(.51+random()*.32),tint=labels[Math.floor(random()*labels.length)],bottle=random()>.39;
        for(let batch=1+Math.floor(random()*4);batch>0&&n<count;batch--,n++)
          packageArt(x+n*step,base-h-2,step-.7,h-1,tint,bottle);
      }
      rect(x,base-4,w,4,'#d6d2bc');
      for(let k=0;k<count;k+=3)rect(x+k*step,base-4,7,3,random()<.7?'#edd694':'#db7345');
    }
  }
  const stockUV=print(1872,594,168,210,(w,h)=>{
    rect(0,0,w,h,'#554f43');
    for(let j=0;j<2;j++)shelf(3+82*j,8,79,10,5,38);
    rect(0,h-10,w,10,'#565755');
  });
  const market=print(4,4,864,252,(w,h)=>{
    fade(w,h,'#f1d293','#9b8569');
    rect(0,31,w,12,'#96613c');
    for(let j=0;j<8;j++){
      const x=6+j*107;
      rect(x,49,104,203,'#45372a');
      rect(x+4,53,96,13,'#ffebb5');rect(x+6,54,88,4,'#ffffef');
      if(j===3||j===4){
        // Bread and snack bags in sloping trays between cold cases.
        rect(x+3,64,98,181,'#513a2b');
        for(let level=0;level<5;level++){
          const y=100+level*31;
          for(let column=0;column<6;column++){
            const a=x+6+15*column,height=11+random()*16;
            const tone=level<3?labels[(level+Math.floor(column/2))%labels.length]:'#d69b5b';
            rect(a,y-height,14,height,tone);
            rect(a-1,y-height,16,3,'#ece3c496');
            ellipse(a+7,y-height*.54,5,height*.22,'#fdf2ce');
            rect(a+2,y-5,10,2,'#8e402b');
          }
          rect(x+3,y-2,99,4,'#b4935e');rect(x+34,y-1,29,4,'#ffedba');
        }
      }else{
        shelf(x+5,66,93,11,6,28);
        rect(x+4,61,95,170,'#9fbfcb1e');rect(x+92,128,3,34,'#c6c5b7');
      }
    }
  });
  const rackUV=print(4,1024,970,192,(w,h)=>{
    rect(0,0,w,h,'#acaea1');
    for(let j=0;j<2;j++){
      const y=j*96;
      rect(0,y,w,11,'#62645b');rect(0,y+11,w,6,'#e7e6d8');
      for(let i=0;i<15;i++){
        const a=i*w/15,b=a+3+random()*5,k=y+8+random()*18;
        rect(a,y+10,1,85,'#737669');
        if((i+5*j)%7===1)continue;
        const tint=labels[Math.floor(random()*labels.length)];
        rect(b-3,k-2,55,92+y-k,'#918f84');
        rect(b-1,k-1,54,92+y-k,'#f6f3df');
        rect(b,k,52,92+y-k,i%3?'#f2eee3':tint);
        rect(b,k,52,12,i%3?tint:'#fffcee');
        rect(b+6,k+4,33,3,i%3?'#f4ede0':tint);
        // Vary cover crops: travel, food, product, editorial panels.
        if((i+2*j)%4===0)plate(b+25,k+32,21);
        else if((i+2*j)%4===1){
          rect(b+3,k+14,46,32,'#9abccb');
          for(let u=0;u<45;u++){
            const rise=10+Math.cos(u/7)*8+random()*4;
            rect(b+3+u,k+46-rise,1,rise,'#436659');
          }
          rect(b+3,k+37,46,9,'#4989a2');
        }else if((i+2*j)%4===2){
          for(let q=0;q<3;q++)packageArt(b+4+q*15,k+15,13,32,labels[(i+q)%labels.length],q===1);
        }else{
          for(let q=0;q<5;q++)rect(b+3,k+14+6*q,15+random()*30,5,labels[(i+3*q)%labels.length]);
        }
        rect(b+4,k+47,44,4,'#ffffffb2');
        for(let t=0;t<3;t++)rect(b+6,k+54+t*4,26+random()*14,1.5,'#373b3f86');
      }
      rect(0,y+77,w,3,'#9eacaa');rect(0,y+80,w,2,'#f0f4eb');
      rect(0,y+86,w,10,'#616962');
    }
  });
  // Food illustrations and price fields. Kept distinct in size and colour
  // so the silhouette of each sheet reads even at shooting distance.
  function plate(x,y,r){
    ellipse(x+3,y+5,r,r*.76,'#39211960');ellipse(x,y,r,r*.77,'#fffceb');
    ellipse(x,y,r*.88,r*.66,'#b57929');
    for(let i=0;i<56;i++){
      const a=random()*2*PI,s=Math.sqrt(random())*r*.79;
      ellipse(x+s*Math.cos(a),y+s*.71*Math.sin(a),r*(.05+random()*.137),r*.096,
        ['#7e411e','#bc601c','#f2c75f','#da7c20','#659042','#eee1a8'][Math.floor(random()*6)]);
    }
  }
  const circulars=['#ce4a28','#1a7972','#c73927','#1e6e96','#dc7c20','#4f872f'].map((tint,i)=>
    print(4+i*144,1232,134,185,(w,h)=>{
      rect(0,0,w,h,'#ffffee');rect(3,4,w-6,22,tint);rect(3,29,w-6,87,i%2?'#ffe8ae':'#f2eee1');
      rect(8,10,70,6,'#fff5d9');rect(9,20,49,2,'#ffe0b8');
      if(i%2)for(let j=0;j<3;j++)packageArt(15+j*36,34+j*5,28,79-j*5,labels[j+i],true);
      else plate(57,73,52);
      ellipse(103,99,24,19,'#f4c641');ellipse(103,99,20,16,tint);
      rect(4,120,w-8,7,tint);
      for(let j=0;j<4;j++)rect(9,133+j*6,50+random()*65,2,'#4d5050a0');
      rect(4,161,w-8,19,tint);rect(12,166,83,5,'#fff3d6');
    }));
  const strips=['#288ba9','#bf3e65','#408447','#1b658b'].map((hue,i)=>
    print(545+(i%2)*381,266+Math.floor(i/2)*84,353,78,(w,h)=>{
      rect(0,0,w,h,'#f3eee2');rect(1,5,w-2,42,hue);
      for(let j=0;j<=2;j++)rect(22,13+10*j,116-j*24,4,'#fff9db');
      if(i===2)plate(199,35,40);
      else for(let k=0;k<3;k++)packageArt(215+k*37,5,26,45,labels[(i+k*2)%labels.length],i!==1);
      rect(6,52,w*.76,4,'#6b6a62');
    }));
  const service=print(598,1429,230,96,(w,h)=>{
    rect(0,0,w,h,'#fffdf2');
    for(let i=0;i<3;i++){
      const color=['#c13724','#24824c','#2864ab'][i],a=43+70*i;
      ellipse(a,47,32,32,color);
      rect(a-15,31,30,20,'#fff7df');rect(a-9,58,18,5,'#fff7df');
      rect(a-10,39,20,4,color);
    }
  });
  const dropPrint=print(992,1024,1044,131,(w,h)=>{
    fade(w,h,'#ccc6b5','#fffdef');
    for(let j=0;j<4;j++){
      const x=67+j*48,y=68-j*5;
      ellipse(x+8,y+32,60,10,'#46351956');
      c.fillStyle='#b7753f';c.beginPath();c.moveTo(x-53,y+25);c.lineTo(x-4,y-46);
      c.lineTo(x+49,y+25);c.fill();
      c.fillStyle='#fcdda6';c.beginPath();c.moveTo(x-46,y+24);c.lineTo(x-5,y-36);
      c.lineTo(x+42,y+24);c.fill();
      rect(x-40,y+13,78,7,j%2?'#54903d':'#b34d29');
    }
    rect(292,19,286,9,'#35554a');rect(292,36,507,3,'#cca152');
    for(let j=0;j<3;j++){
      const x=306+j*170;
      ellipse(x+28,77,29,29,['#b4452f','#db892c','#418466'][j]);
      rect(x+70,62,82,12,'#3f3d36');rect(x+70,83,64,6,'#666057');
    }
    rect(290,110,538,3,'#807361');
    for(let i=0;i<3;i++)packageArt(856+i*52,20-i*4,45,97,labels[i+2],true);
    for(let i=0;i<20;i++)rect(random()*w,0,1+random()*10,h,'#8b76600a');
  });
  const matFace=print(5,1429,544,98,(w,h)=>{
    rect(0,0,w,h,'#282724');rect(5,4,w-10,h-8,'#41423e');
    for(let j=5;j<h-5;j+=2)rect(5,j,w-10,1,'#292924');
    for(let i=6;i<w-5;i+=6)rect(i,4,2,h-8,'#6363618a');
  });
  const lobby=print(876,4,484,252,(w,h)=>{
    fade(w,h,'#a1a8a3','#7d817d');
    for(const x of [82,276]){
      rect(x,45,119,207,'#354149');
      for(const d of [5,60])rect(x+d,50,54,202,'#78858c');
      rect(x+44,30,31,9,'#303b40');
    }
    rect(230,135,14,37,'#525a5a');rect(235,141,4,5,'#f0dfba');
  });
  const cafe=print(1368,4,672,252,(w,h)=>{
    fade(w,h,'#684433','#bf8650');
    rect(0,119,w,133,'#623d2d');
    for(let x=0;x<w;x+=23)rect(x,126,2,126,'#48291b');
    for(let x=54;x<w;x+=170){
      rect(x,35,76,56,'#312820');rect(x+5,40,66,46,'#b7915a');
      rect(x+12,47,52,32,'#715e3d');
    }
  });
  // Three banks of ten, a separate door rail on the right and a recessed
  // retrieval pocket, following the FR30M6 cabinet photos (1.027 x .731 m).
  const productRows=[0,1,2].map(j=>print(996,1162+j*122,1038,114,(w,h)=>{
    fade(w,h,'#777d77','#edf0eb');
    rect(0,12,w,4,'#fffef2');
    for(let i=0;i<10;i++){
      const x=6+i*103,pet=j===0?i<4:j===1?i<2:false;
      const height=pet?88:j===2?[48,48,51,59,53,61,41,41,43,56][i]:i%3?62:55;
      const code=([0,0,3,3,5,6,1,2,8,1][i]+3*j)%labels.length;
      const tint=labels[code],bw=pet?82:(i%4===0&&j!==2?68:86),y=101-height,t=pet?16:0;
      c.save();c.translate(x+(94-bw)/2,y);
      ellipse(bw/2,height,bw*.58,4,'#1e272960');
      if(pet){
        rect(bw*.301,0,bw*.398,15,'#676b68');
        rect(bw*.335,1,bw*.33,14,'#c4cfce');
        rect(bw*.27,0,bw*.46,7,'#f9f7eb');
        ellipse(bw/2,17,bw/2,7,code===3?'#8f6922':'#b8c9cc');
      }
      const metal=c.createLinearGradient(0,0,bw,0);
      for(const [a,col] of [[0,'#383c3a'],[.1,'#a3a7a1'],[.31,'#fffdf1'],[.55,'#c1c4bd'],[.8,'#858381'],[1,'#46473e']])metal.addColorStop(a,col);
      rect(0,t,bw,height-t,metal);
      rect(1,t+1,bw-2,2,'#eef2ea');
      const top=t+(pet?9:3),labelHeight=height-top-(pet?13:4);
      rect(1,top,bw-2,labelHeight,tint);
      c.save();c.beginPath();c.rect(1,top,bw-2,labelHeight);c.clip();
      c.translate(bw/2,top+labelHeight/2);
      if(code%3===0){
        c.rotate(-.24);
        rect(-bw,-5,bw*2,10,'#f7ebd4');rect(-bw,6,bw*2,2,'#d5af58');
        ellipse(-8,-1,8,7,'#a43c26');
      }else if(code%3===1){
        rect(-12,-labelHeight/2,23,labelHeight,'#f2e5b3');
        for(let q=-1;q<=1;q++)rect(-7,q*5,12,3,'#484535');
        ellipse(15,5,6,4,'#a34125');
      }else{
        ellipse(0,0,18,12,'#ede1ad');ellipse(0,1,15,10,'#3f6044');
        rect(-11,0,22,2,'#ffefcf');
      }
      c.restore();
      c.globalAlpha=.38;rect(0,top,bw,labelHeight,metal);
      c.globalAlpha=1;rect(6,t+3,3,height-t-6,'#ffffff60');rect(1,height-2,bw-2,2,'#4e5051');
      c.restore();
    }
    const shade=c.createLinearGradient(0,0,w,0);
    for(const [k,col] of [[0,'#121b2280'],[.035,'#17202800'],[.945,'#17202800'],[1,'#121b2280']])shade.addColorStop(k,col);
    rect(0,0,w,h,shade);rect(0,105,w,9,'#4e5146');
  }));
  function dispenser(x,z){
    const W=1.027,D=.731,front=z+D,edge='#dbddd8',body='#e8e9e4',deep='#292c2c',rubber='#484945';
    const part=(a,y,d,w,h,t,col)=>box(x+a,y,front+d,w,h,t,col);
    const dial=(a,y,d,r,t,col)=>b.rod(V(x+a,y,front+d),V(x+a,y,front+d+t),r,col);
    for(const a of [-.386,.386]){
      part(a,.024,-D/2,.155,.048,D+.046,'#8e8c82');
      for(const q of [-.64,-.091]){
        part(a,.057,q,.096,.018,.091,rubber);
        b.rod(V(x+a,.06,front+q),V(x+a,.111,front+q),.02,alum);
      }
    }
    part(0,.964,-D/2-.055,W-.014,1.725,D-.11,'#cccfc8');
    part(0,.964,-.107,W-.02,1.708,.009,rubber);
    part(0,1.812,-.049,W,.059,.123,body);
    part(0,1.309,-.054,W,.968,.096,edge);
    part(-.079,1.323,-.005,.795,.916,.021,'#969a94');
    part(-.489,1.315,-.03,.049,.967,.126,body);
    part(.409,1.315,-.036,.209,.967,.128,body);
    part(.304,1.317,.023,.018,.94,.022,alum);
    part(-.08,1.78,.007,.785,.025,.059,edge);
    part(-.08,1.77,.019,.779,.011,.029,alum);
    for(let j=0;j<3;j++){
      const base=1.494-j*.305;
      panel(productRows[j],x-.079,base+.156,front+.008,.765,.253);
      part(-.079,base+.014,.018,.767,.014,.032,alum);
      part(-.079,base+.044,.013,.765,.004,.007,'#d6dada');
      part(-.079,base-.019,.024,.767,.056,.051,body);
      for(let i=0;i<10;i++){
        const a=-.423+i*.0764;
        part(a,base+.018,.038,.062,.021,.004,j===2&&i<4?'#ac3730':'#305b86');
        part(a,base+.018,.041,.032,.006,.003,'#bdc5c8');
        dial(a,base-.017,.048,.022,.008,alum);dial(a,base-.017,.056,.017,.006,'#283740');
        part(a,base-.009,.063,.017,.003,.002,'#84c4b0');
      }
    }
    dial(.444,1.091,.028,.013,.01,alum);
    part(.443,.956,.03,.051,.064,.024,alum);
    for(const y of [.925,.986])dial(.443,y,.028,.025,.015,alum);
    dial(.443,.982,.044,.013,.003,deep);
    part(.443,.94,.043,.012,.034,.007,rubber);
    part(-.476,1.316,.018,.009,.906,.01,'#bebfba');
    part(0,.65,-.05,W,.39,.143,body);
    part(-.214,.655,.024,.405,.253,.009,alum);
    part(-.214,.653,.03,.388,.232,.008,'#c9cdc5');
    part(.093,.797,.026,.112,.038,.023,deep);
    part(.093,.798,.039,.086,.019,.004,'#373e36');
    part(.123,.798,.042,.01,.008,.004,'#a04639');
    part(.093,.71,.026,.096,.085,.021,rubber);
    part(.237,.746,.045,.101,.091,.053,deep);
    part(.237,.743,.074,.083,.026,.015,'#956236');
    part(.237,.742,.084,.074,.009,.008,ink);
    part(.364,.789,.039,.123,.09,.039,deep);
    dial(.432,.792,.024,.054,.052,deep);dial(.432,.792,.076,.031,.006,alum);
    part(.432,.793,.082,.033,.006,.005,ink);
    box(x+.361,.781,front+.067,.064,.014,.023,'#c48828',0,0,.35);
    // The cabinet front wraps the opening. Leave the shutter behind the lip.
    part(-.412,.374,-.048,.203,.165,.14,body);
    part(.358,.374,-.048,.311,.165,.14,body);
    part(-.054,.375,-.067,.521,.177,.077,deep);
    part(-.054,.392,-.024,.492,.107,.016,'#777971');
    part(-.054,.432,-.014,.49,.009,.004,'#a29f98');
    for(const a of [-.307,.198])part(a,.38,-.014,.008,.145,.06,alum);
    part(-.054,.322,-.015,.492,.036,.02,'#171b19');
    part(-.054,.463,.022,.53,.017,.056,alum);
    part(0,.204,-.05,W,.182,.144,body);
    part(.406,.274,.029,.089,.092,.028,'#bc7b1c');
    part(.406,.283,.045,.076,.051,.013,deep);
    for(let j=-14;j<=14;j++){
      const h=.024-.016*(j/14)**2;
      part(j*.017,.125+h/2,.024,.009,h,.004,rubber);
    }
    for(const s of [-1,1]){
      part(s*.507,.96,-.157,.007,1.692,.013,'#999a96');
      for(let j=0;j<9;j++)part(s*.507,.202+j*.021,-.414,.007,.007,.322,'#9a9a93');
    }
  }
  const fan=print(1728,264,304,220,(w,h)=>{
    rect(0,0,w,h,'#c9cabe');rect(230,4,2,212,'#777e7c');rect(248,32,40,14,'#667b83');
    c.translate(113,110);
    for(let a=98;a>0;a-=6){
      c.fillStyle=a%4?'#5c6462':'#858c8a';c.beginPath();c.arc(0,0,a,0,PI*2);c.fill();
    }
    for(let i=0;i<12;i++){c.rotate(PI/6);rect(0,0,2,97,'#b1b5aa')}
    rect(-13,-13,26,26,'#b0b1a9');
  });
  // Plain frosting and unlettered stone. Keep both free of glyphs at any zoom.
  const squaresUV=print(4,266,296,72,(w,h)=>{
    rect(0,0,w,h,'#000');
    for(let j=0;j<4;j++)rect(21+68*j,11,50,50,'#fff');
  });
  const plaque=print(4,354,238,122,(w,h)=>{
    fade(w,h,'#444747','#363939');
    const grain=rng(419);
    for(let i=0;i<2100;i++)rect(grain()*w,grain()*h,1.5,1.3,grain()<.5?'#ffffff1d':'#10151554');
  });
  const awningPrint=print(322,268,164,158,(w,h)=>{
    rect(0,0,w,h,'#6c3631');
    for(let j=0;j<3;j++)rect(18+j*52,7,24,144,'#955e56');
  });
  const fascia=print(4,494,892,88,(w,h)=>{
    fade(w,h,'#d0d0c5','#fffdee');
    for(let j=0;j<3;j++)rect(0,10+26*j,w,16,shopBands[j]);
    rect(w*.424,0,w*.152,h,'#f4f2e8');
    for(let i=0;i<3;i++)rect(w*.481+10*i,21+8*i,9,29,shopBands[i]);
  });
  // Perpendicular box, seen along the pavement. It shares the fascia
  // colours, but no store or advertising text is embedded.
  const blade=print(1288,266,104,162,(w,h)=>{
    fade(w,h,'#eceee5','#c6ccc2');
    rect(4,4,96,108,shopBands[1]);rect(10,10,84,96,'#f6f6ee');
    for(let j=0;j<3;j++){
      rect(26+19*j,18+10*j,15,57,shopBands[j]);
      rect(5+32*j,119,30,38,shopBands[j]);
      rect(11+32*j,128,17,9,'#efece1');rect(15+32*j,142,10,3,'#efece1');
    }
  });
  // UVs span the entire elevation, including the strips between
  // windows, so courses stay aligned at lintels and jambs.
  const tile=['#ada59e','#898e90','#946e5d'].map((tone,i)=>print(4+i*620,592,612,404,(w,h)=>{
    rect(0,0,w,h,tone);
    const noise=rng(341+i),dx=[7,50,15][i],dy=[4,23,5][i];
    for(let y=0;y<h;y+=dy)for(let x=0;x<w;x+=dx){
      const a=noise()-.45;
      rect(x,y,dx,dy,(a<0?'rgba(48,39,36,':'rgba(255,244,219,')+Math.abs(a)*(i===1?.065:.117)+')');
      rect(x,y,dx,1,i===1?'#33343557':'#302e2d27');
      rect(x,y,1,dy,i===1?'#34363643':'#3a343421');
    }
    strokes(c,noise,.09);
  }));

  function entrance(cx,z,pitch,top,trim,automatic){
    // Sliding door frames clear the outside of the fixed mullions.
    const track=automatic?.147:.057;
    // Flush threshold. Only the fixed panes have a stone base.
    box(cx,.009,z+.096,2*pitch,.018,.203,alum);
    box(cx,.018,z+track,2*pitch,.004,.013,'#484841');
    for(const side of [-1,1]){
      const a=cx+side*pitch*.5;
      for(const y of [.055,top-.052])box(a,y,z+track,pitch-.01,.076,.049,trim);
      for(const off of [.018,pitch-.021])box(cx+side*off,top/2,z+track,.032,top,.05,trim);
      if(!automatic){
        box(cx+side*.115,1.066,z+.17,.025,.49,.03,alum);
        for(const y of [.837,1.29])box(cx+side*.115,y,z+.11,.023,.024,.114,alum);
      }
    }
    if(automatic){
      box(cx,top+.069,z+.108,pitch*4+.045,.141,.212,trim);
      box(cx,top+.013,z+.217,pitch*4+.045,.011,.01,'#211e1b');
      box(cx,top+.085,z+.241,.263,.064,.055,'#262724');
      box(cx,top+.08,z+.273,.147,.022,.012,'#131c20');
    }
  }
  function shopEntrance(left,shop,span){
    const bronze='#473d33',stone='#464643',reveal='#242522';
    const z=shop-.18,pitch=.77,door=left+4.37,w=6.68,center=left+w/2;
    const top=2.59;
    panel(market,center,top/2,z,w,top,0,1);
    // Shopfront bays follow the photograph: four fixed lights, two
    // sliding leaves offset right, then the back of the counter.
    for(const u of [0,.9,1.8,2.7,3.6,5.14,5.91,w]){
      box(left+u,top/2,z+.048,.059,top,.113,bronze);
      box(left+u-.023,top/2,z+.106,.006,top,.008,'#817969');
    }
    for(const [a,b] of [[0,3.6],[5.14,w]]){
      box(left+(a+b)/2,.074,z+.078,b-a,.148,.18,bronze);
      box(left+(a+b)/2,.157,z+.094,b-a,.024,.114,'#827564');
      box(left+(a+b)/2,2.008,z+.048,b-a,.058,.113,bronze);
    }
    entrance(door,z,pitch,2.0,bronze,true);
    // A rubber-backed mat sits just beyond the door track.
    box(door,.006,z+.626,1.70,.012,.825,'#252422');
    panel(matFace,door,.013,z+.626,1.669,.792,0,0,-PI/2);
    // Use safety stickers, a horizontal sales strip and notices with
    // different sizes. None span a moving edge or cover the sight line.
    function notice(u,y,width,height,index){
      const glass=u>3.6&&u<5.14?.127:.009;
      panel(index===6?service:circulars[index],left+u,y,z+glass,width,height);
    }
    for(let j=0;j<4;j++){
      const extent=j===3?.320:.748;
      panel(strips[j],left+.059+extent/2+.9*j,1.491,z+.009,extent,.131);
    }
    for(const row of [[3.32,1.247,.409,.51,2],[3.33,.683,.397,.47,3],
      [3.884,.64,.344,.467,4],[4.757,.546,.322,.405,3],[5.525,1.32,.486,.227,6],
      [5.41,.947,.326,.317,5],[5.799,1.087,.137,.193,3],[6.33,1.53,.42,.235,6]])
      notice(...row);
    // Dark polished stone piers, light box with seams, and the short
    // cloth banner hung in front of the right-hand transom.
    box(left+span/2,2.912,z+.036,span,.728,.157,bronze);
    for(const [a,b] of [[-.323,0],[w,span+.32]]){
      const cx=left+(a+b)/2,d=b-a;
      box(cx,1.31,z+.012,d,2.62,.154,reveal);
      for(let j=0;j<5;j++)box(cx,.259+j*.52,z+.093,d-.008,.515,.115,stone);
    }
    box(center,2.925,shop+.177,w+.55,.676,.489,'#c7c4b7');
    panel(fascia,center,2.92,shop+.424,w+.531,.622);
    for(const side of [-1,1]){
      box(center+side*(w/2+.26),2.91,shop+.422,.022,.67,.032,alum);
      box(center,2.925+side*.333,shop+.189,w+.61,.042,.561,alum);
    }
    for(let j=1;j<6;j++)box(center+(j-3)*(w+.53)/6,2.918,shop+.43,.011,.634,.014,'#bdc5bd');
    box(center,2.558,shop+.13,w+.48,.028,.52,'#767771');
    const bx=left-.122,bz=shop+.844;
    box(bx,3.824,bz,.155,1.026,.627,alum);
    for(const s of [-1,1]){
      panel(blade,bx+s*.079,3.824,bz,.598,.99,s*PI/2);
      box(bx,3.824+s*.34,shop+.473,.085,.052,.23,'#505654');
    }
    box(bx,3.824,shop+.542,.172,.864,.073,'#525759');
    const cx=left+4.875,bw=3.94;
    for(const y of [2.541,2.121])box(cx,y,shop+.341,bw+.04,.015,.019,alum);
    // Slight bow between the tied ends, not a rigid second sign.
    for(let j=0;j<12;j++){
      const frac=j/12,[u,v,U,V]=dropPrint;
      const film=[u+(U-u)*frac,v,u+(U-u)*(frac+1/12),V];
      const a=.026*Math.sin(PI*frac),d=.026*Math.sin(PI*(frac+1/12));
      panel(film,cx+bw*(frac+.5/12-.5),2.332,shop+.341+(a+d)/2,
        Math.hypot(bw/12,a-d),.416,Math.atan2(a-d,bw/12));
    }
    for(let j=0;j<=4;j++)box(cx+bw*(j/4-.5),2.557,shop+.344,.013,.051,.016,bronze);
    dispenser(left+(span+w)/2,z+.188);
  }
  function condenser(x,y,z){
    box(x,y+.33,z,.85,.59,.36,'#b5b7ae');
    panel(fan,x,y+.33,z+.184,.84,.58);
    for(const dx of [-.29,.29])box(x+dx,y+.028,z,.12,.056,.42,'#777976');
    for(let j=0;j<6;j++)box(x+.425,y+.14+j*.062,z,.013,.026,.25,'#616869');
  }
  // The rear face is the edge of the plinth. Vary the building line,
  // spandrel height and the spacing of the window reveals on each plot.
  const fronts=[
    [-12,-3.24,-7.94,9.68,2,3,'#c9c6b9','#646b69'],
    [-3.16,4.18,-8.06,11.82,3,1,'#868c8e','#333f48'],
    [4.26,12,-7.98,8.97,2,2,'#a57f6d','#493e3a'],
  ];
  fronts.forEach(([l,right,f,h,rows,bays,wall,trim],i)=>{
    const x=(right+l)/2,w=right-l,d=9+f,ground=3.28,step=(h-ground)/rows;
    const upperWall=['#a69e98',wall,'#926b59'][i];
    const opening=[1.516,1.48,1.396][i],frame=i===1?.28:.39;
    // Set the shop and lobby back under the first floor. The initial
    // Tiger's rear feet overhang the pavement beside these entrances.
    const shop=[-8.46,-8.765,f][i],floorDepth=9+shop;
    box(x,(h+ground)/2,-9+(d-.186)/2,w-.024,h-ground,d-.214,upperWall);
    box(x,ground/2,-9+(floorDepth-.186)/2,w-.024,ground,floorDepth-.214,wall);
    box(x,ground-.03,-9+d/2,w-.024,.06,d,wall);
    const [u,v,U,W]=tile[i];
    function cladding(cx,y,z,width,height,angle=0){
      const a=angle?0:(cx-l-width/2)/w,edge=a+width/w;
      const low=(y-ground-height/2)/(h-ground),high=low+height/(h-ground);
      panel([u+(U-u)*a,v+(W-v)*low,u+(U-u)*edge,v+(W-v)*high],cx,y,z,width,height,angle,-1);
    }
    function masonry(cx,y,width,height,face=.006){
      const back=-.21;
      box(cx,y,f+(face+back)/2,width,height,face-back,upperWall);
      cladding(cx,y,f+face+.002,width,height);
    }
    for(const side of [-1,1]){
      const a=x+side*(w-frame)/2;
      masonry(a-side*.006,(h+ground)/2,frame-.012,h-ground);
      box(a,ground/2,shop-.098,frame,ground,.238,wall);
      // End walls have less than a metre of depth before the cut.
      // Continue the cladding around the corner instead of a false pane.
      const end=x+side*(w/2-.006);
      cladding(end,(h+ground)/2,f-d/2,d-.024,h-ground,side*PI/2);
    }
    // Shops and office lobby are recessed behind the stone piers.
    const span=w-frame*2;
    if(i===0){
      shopEntrance(x-span/2,shop,span);
    }else{
      const pitch=span/6,z=shop-.18;
      panel(i===1?lobby:cafe,x,1.245,z,span,2.49,0,i+1);
      box(x,2.87,shop-.09,span,.82,.22,trim);
      for(let j=-3;j<=3;j++){
        if(!j)continue;
        box(x+j*pitch,1.245,z+.067,.059,2.49,.138,trim);
      }
      for(const side of [-1,1]){
        box(x+side*pitch*2,.093,shop-.07,pitch*2,.186,.32,trim);
        box(x+side*pitch*2,.204,z+.08,pitch*2,.03,.143,alum);
        box(x+side*pitch*2,2.21,z+.067,pitch*2,.064,.133,trim);
      }
      box(x,2.45,z+.066,span,.069,.133,trim);
      entrance(x,z,pitch,2.21,trim,i===1);
    }
    if(i===1){
      for(const s of [-1,1]){
        const a=x+s*(span/2-.671);
        box(a,1.32,shop-.039,1.34,2.29,.294,'#565854');
        if(s===-1){
          box(a-.246,.52,shop+.114,.46,.24,.016,'#424343');
          panel(plaque,a-.246,.52,shop+.123,.45,.23);
        }else for(let j=0;j<5;j++){
          box(a,1.055+j*.17,shop+.13,.88,.158,.073,alum);
          box(a-.07,1.08+j*.17,shop+.172,.51,.025,.014,ink);
        }
      }
      box(x,2.567,shop+.205,span,.119,.77,'#444d53');
      box(x,2.63,shop+.207,span,.028,.79,alum);
    }else if(i===2){
      // A plain canvas awning with a folded valance.
      box(x,2.898,shop+.299,w-.43,.059,.729,'#823e36',.42);
      box(x,2.591,shop+.609,w-.43,.347,.083,'#6c3631');
      for(const s of [-1,1]){
        panel(awningPrint,x+s*(w/2-.425),2.591,shop+.653,.36,.344);
        b.rod(V(x+s*2.8,2.18,shop-.06),V(x+s*2.8,2.57,shop+.58),.018,trim);
      }
    }
    const bay=span/bays;
    const curtains=[[.52,-.81,.33],[-1.12,.28,-.57]];
    const blindDrop=[[.93,.93,.68,.68,.5,.49],[.34,.34,.34,1.02,1.02,1.02],[.74,.75,.75,.75,.75,.75]];
    const bronze='#52473f',sash=['#aca99d','#424e55',bronze][i];
    for(let floor=0;floor<rows;floor++){
      const base=ground+floor*step,mid=base+step*[.517,.541,.54][i];
      const bottom=mid-opening/2,top=mid+opening/2;
      masonry(x,(base+bottom)/2,span,bottom-base);
      masonry(x,(top+base+step)/2,span,base+step-top);
      if(i===1)box(x,base+.055,f+.009,span,.013,.014,'#494e50');
      for(let j=0;j<bays;j++){
        const cx=l+frame+(j+.5)*bay,pier=[.61,.24,.57][i];
        const glass=bay-pier,half=glass/2;
        for(const side of [-1,1])masonry(cx+side*(bay/2-pier/4),mid,pier/2,opening);
        // Returns shade the reveal. The pale metal frame of the
        // apartments sits behind a projecting tiled surround.
        if(i===0){
          const border=.137;
          for(const side of [-1,1]){
            masonry(cx+side*(half+border/2),mid,border,opening,.162);
            masonry(cx,mid+side*(opening+border)/2,glass+2*border,border,.162);
          }
          box(cx,bottom-.168,f+.057,glass+.211,.064,.233,'#8d8883');
          box(cx,bottom-.226,f+.044,glass+.147,.053,.162,'#837f7c');
          box(cx,bottom-.272,f+.032,glass+.093,.04,.123,'#a09992');
        }
        const plane=[.018,-.133,-.074][i],z=f+plane;
        const surround=i===0?'#5a5b56':'#292d2d';
        box(cx,mid,z-.048,glass,opening,.042,'#1c2326');
        for(const side of [-1,1]){
          box(cx+side*(half-.021),mid,z+.025,.042,opening,.13,surround);
          box(cx,mid+side*(opening/2-.021),z+.025,glass,.042,.13,surround);
        }
        const sill=i===0?.181:.054;
        box(cx,bottom+.011,f+(plane+sill)/2-.033,glass+.014,.03,sill-plane+.066,alum);
        box(cx,bottom-.011,f+sill,glass+.014,.038,.012,'#878b88');
        const cuts=i===0?[0,.5,1]:i===1?[0,.143,.32,.5,.68,.857,1]:[0,.235,.765,1];
        for(let k=0;k<cuts.length-1;k++){
          const start=glass*cuts[k],width=glass*(cuts[k+1]-cuts[k]);
          const c=cx-half+start+width/2,depth=z+(i===0?k*.041:i===2&&k!==1?.023:0);
          const cover=i===0?curtains[floor][j]:i===1?blindDrop[floor][k]:[[1.1,.65],[.42,1.07]][floor][j];
          const light=i===0?[.94,.62,.74][(j+floor)%3]:i===1?[.69,.52,.82][floor]:[.77,.6][floor];
          // Pane kinds -2/-3/-4 follow the three buildings. -5 is office glass with a decal.
          const marked=i===1 && floor>=1 && k===3;
          panel(tile[i],c,mid,depth,width,opening,0,marked?-5:-2-i,0,{span:glass,start,cover,light});
          const rail=i===0?.031:.027;
          for(const side of [-1,1]){
            const a=c+side*(width/2-rail/2);
            box(a,mid,depth+.014,rail+.017,opening,.017,'#232926');
            box(a,mid,depth+.032,rail,opening,.035,sash);
            box(c,mid+side*(opening/2-.047),depth+.029,width,.046,.034,sash);
          }
          if(i===0){
            box(c,bottom+.09,depth+.021,width-.035,.046,.049,'#bcb9ac');
            box(c,bottom+.119,depth+.021,width-.062,.009,.039,'#292e2e');
          }
          if(i===1 && (k===0||k===5)){
            box(c,mid,depth+.033,width-.029,.039,.033,sash);
            box(c,mid+.016,depth+.051,width-.029,.008,.008,'#879599');
          }
        }
        if(i===0){
          const y=bottom+.414;
          b.rod(V(cx-half,y,f+.141),V(cx+half,y,f+.141),.018,'#c2c1b8');
          for(const side of [-1,1])box(cx+side*(half-.018),y,f+.14,.04,.062,.047,alum);
        }
      }
    }

    // The rear edge is a clean cut through the scenery, with no rear parapet.
    box(x,h/2,-8.994,w-.024,h,.012,wall);
    box(x,h-.036,-9+d/2,w,.10,d,'#757875');
    box(x,h+.108,f-.044,w,.231,.124,upperWall);
    box(x,h+.243,f-.028,w,.049,.179,alum);
    for(const a of [l+.135,right-.135]){
      b.rod(V(a,0,shop+.074),V(a,ground-.22,shop+.074),.046,alum);
      b.rod(V(a,0,shop+.074),V(a,.125,shop+.074),.061,trim);
      b.rod(V(a,.12,shop+.074),V(a,.163,shop+.074),.057,alum);
      b.rod(V(a,ground-.22,shop+.074),V(a,ground,f+.074),.046,alum);
      // Compact rainhead at the roof outlet. A recessed lid, lip and
      // lower socket join the leader to the return of the parapet.
      b.rod(V(a,ground,f+.074),V(a,h-.097,f+.074),.046,alum);
      b.rod(V(a,h-.166,f+.074),V(a,h-.082,f+.074),.054,trim);
      box(a,h+.038,f+.012,.134,.112,.168,trim);
      box(a,h-.006,f+.097,.169,.216,.158,'#757873');
      box(a,h+.096,f+.097,.184,.027,.171,'#8f938d');
      box(a,h+.11,f+.097,.16,.004,.151,'#484e4c');
      box(a,h+.039,f-.121,.138,.072,.042,'#50544f');
      for(let y=1.34;y<h;y+=2.92)box(a,y,(y<ground?shop:f)+.055,.128,.061,.126,trim);
    }
    condenser(l+1.33,h+.016,-8.51);
    if(i!==1)condenser(l+2.28,h+.016,-8.51);
    const duct=right-1.31;
    box(duct,h+.24,-8.54,1.23,.46,.53,'#a3a69e');
    box(duct,h+.496,-8.54,1.31,.055,.59,'#696d6c');
    for(let j=0;j<5;j++)box(duct,h+.12+j*.061,-8.264,1.07,.033,.028,ink);
  });
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  geometry.setAttribute('frontage',new T.Float32BufferAttribute(frontage,4));
  geometry.setAttribute('wallRect',new T.Float32BufferAttribute(wallRect,4));
  const faces=new T.Mesh(geometry,facadeMaterial(tex(c),stockUV,rackUV,squaresUV));
  faces.receiveShadow=true;
  root.add(b.make(),faces);
}
