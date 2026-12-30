import * as T from '/diorama/assets/vendor/three.module.min.js';

// A small fixed pool shared by the stage, editor, ghosts and preview renderer.
// Stage scenery can render before the full-size images have decoded.
const files={
  barrier:['barrier','concrete','concrete-normal'],
  ruin:['concrete','concrete-normal'],
  gravel:['concrete','concrete-normal'],
  house:['plaster','plaster-normal','concrete','concrete-normal'],
  bush:['leaves'],
  tree:['leaves','bark','bark-normal'],
  pine:['bark','bark-normal'],
};
// At 1 the original photos, relief and leaf variation are used unchanged.
// Reduce small-scale contrast in the shared maps, not in the scene lighting.
const surfaceDetail=.31;
function finish(name,img) {
  if(surfaceDetail===1 || name.endsWith('-normal'))return img;
  const c=document.createElement('canvas');
  const scale=name==='leaves'||name==='barrier'?1:.5+.5*surfaceDetail;
  c.width=Math.round(img.width*scale);
  c.height=Math.round(img.height*scale);
  const ctx=c.getContext('2d');
  ctx.drawImage(img,0,0,c.width,c.height);
  ctx.globalAlpha=1-surfaceDetail;
  ctx.globalCompositeOperation='source-atop';
  if(name==='barrier'){
    // Use the paint layout in metres as a clean undercoat. Composite once,
    // keeping the chipped paint and the concrete at the same wear level.
    const base=document.createElement('canvas');
    base.width=c.width;base.height=c.height;
    const b=base.getContext('2d');
    b.setTransform(c.width/3.2,0,0,-c.height/1.2,0,c.height);
    const fade=b.createLinearGradient(0,0,0,.46);
    fade.addColorStop(0,'#827e73');fade.addColorStop(1,'#aaa79c');
    b.fillStyle=fade;b.fillRect(0,0,3.2,1.2);
    b.beginPath();b.rect(.1,.61,3,.23);b.clip();
    b.fillStyle='#30302c';b.fillRect(0,0,3.2,1.2);
    b.transform(1,0,.59,1,-1.08,0);
    b.fillStyle='#d8a43c';
    for(let i=1;i<=10;i++)b.fillRect(i*.374,.61,.19,.23);
    ctx.drawImage(base,0,0);
  }else{
    ctx.fillStyle={bark:'#776753',leaves:'#60713b',plaster:'#b9b3a5',concrete:'#9f9c90'}[name];
    ctx.fillRect(0,0,c.width,c.height);
  }
  return c;
}

const pool=new Map();
function texture(name,material,slot) {
  if(!pool.has(name)) {
    const normal=name.endsWith('-normal');
    const pixel=document.createElement('canvas');
    pixel.width=pixel.height=name==='leaves'?32:1;
    const brush=pixel.getContext('2d');
    brush.fillStyle=normal?'#8080ff':name==='leaves'?'#67783a':name==='bark'?'#685341':'#a49d90';
    if(name==='leaves'){
      // The road can appear before the shared leaf image finishes decoding.
      for(const x of [8,24])for(const y of [0,16]){
        brush.fillRect(x,y+2,1,14);
        for(let j=0;j<6;j++)brush.fillRect(x+(j%2?-4:0),y+2+j*2,5,2);
      }
    }else brush.fillRect(0,0,1,1);
    const map=new T.CanvasTexture(pixel);
    if(!normal)map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    pool.set(name,{map,bindings:[]});
  }
  const entry=pool.get(name);
  if(!entry.ready && material)entry.bindings.push({material,slot});
  return entry.map;
}

function load(name) {
  const map=texture(name), entry=pool.get(name);
  if(!entry.promise) {
    const img=new Image();
    img.src='/diorama/assets/scenery/'+name+'.webp?v=8';
    entry.promise=img.decode().then(()=>{
      // An uploaded placeholder has immutable storage. Replace it on all shared
      // materials, even if the city was switched out while loading.
      const full=new T.Texture(finish(name,img));
      full.colorSpace=map.colorSpace;
      full.wrapS=full.wrapT=T.RepeatWrapping;
      full.anisotropy=map.anisotropy;
      full.needsUpdate=true;
      entry.map=full;
      for(const {material,slot} of entry.bindings)material[slot]=full;
      entry.bindings.length=0;
      map.dispose();
      entry.ready=true;
    }).catch(error=>{entry.promise=null;throw error});
  }
  return entry.promise;
}

const waiting=new Map();
export function prepareProp(type) {
  const list=files[type];
  if(!list || list.every(name=>pool.get(name)?.ready))return null;
  if(!waiting.has(type))waiting.set(type,Promise.all(list.map(load)).finally(()=>waiting.delete(type)));
  return waiting.get(type);
}

// Assemble indexed surfaces by material so each finish costs just one draw.
const V=(x,y,z)=>new T.Vector3(x,y,z);
const up=V(0,1,0), tau=Math.PI*2;
function random(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
class Surface {
  constructor(map,normal,strength=1,options={}) {
    this.p=[];this.n=[];this.c=[];this.uv=[];this.faces=[];
    strength*=surfaceDetail;
    this.material=new T.MeshStandardMaterial({
      side:T.DoubleSide,vertexColors:true,roughness:.9,
      normalScale:new T.Vector2(strength,strength),...options,
    });
    if(map)this.material.map=texture(map,this.material,'map');
    if(normal)this.material.normalMap=texture(normal,this.material,'normalMap');
  }
  vertex(p,n,u,v,c) {
    this.p.push(p.x,p.y,p.z);
    this.n.push(n.x,n.y,n.z);
    this.c.push(c.r,c.g,c.b);
    this.uv.push(u,v);
    return this.p.length/3-1;
  }
  quad(a,b,c,d,color,uv,shading) {
    const n=b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    const col=new T.Color(color);
    const points=[a,b,c,d];
    const i=this.p.length/3;
    for(let k=0;k<4;k++){
      const p=points[k];
      const s=uv?uv[k*2]:(Math.abs(n.x)>.6?p.z:p.x)/2.5;
      const t=uv?uv[k*2+1]:(Math.abs(n.y)>.6?p.z:p.y)/2.5;
      this.vertex(p,n,s,t,shading?col.clone().multiplyScalar(shading[k]):col);
    }
    this.faces.push(i,i+1,i+2,i,i+2,i+3);
  }
  box(x,y,z,w,h,d,color) {
    const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,k=z-d/2;
    const a=V(l,b,f),c=V(r,b,f),e=V(r,t,f),g=V(l,t,f);
    const j=V(l,b,k),m=V(r,b,k),o=V(r,t,k),s=V(l,t,k);
    this.quad(a,c,e,g,color);
    this.quad(m,j,s,o,color);
    this.quad(c,m,o,e,color);
    this.quad(j,a,g,s,color);
    this.quad(g,e,o,s,color);
    this.quad(j,m,c,a,color);
  }
  // Transport the cross section around bends. Radius and UV distance are
  // independent so a taper does not twist the grain or stretch the bark.
  pipe(path,radii,color,sides=8,flute=0,axis=null,solid=false) {
    const col=new T.Color(color);
    const loop=path[0].distanceToSquared(path.at(-1))<1e-12;
    let dist=0,prev;
    for(let j=0;j<path.length;j++) {
      const p=path[j],tangent=(path[j+1]||(loop?path[1]:p)).clone().sub(path[j-1]||(loop?path.at(-2):p)).normalize();
      if(!axis)axis=Math.abs(tangent.x)>.85?V(0,0,1):V(1,0,0);
      axis.addScaledVector(tangent,-axis.dot(tangent)).normalize();
      const other=tangent.clone().cross(axis);
      if(j)dist+=p.distanceTo(path[j-1]);
      const base=this.p.length/3;
      const r=Array.isArray(radii)?radii[j]:radii;
      for(let i=0;i<=sides;i++) {
        const a=tau*i/sides;
        const n=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a));
        const k=1+flute*(Math.sin(5*a+.5)+.55*Math.cos(3*a+dist));
        const shade=flute?Math.min(1,.46+p.y*2.4)*k:1;
        this.vertex(p.clone().addScaledVector(n,r*k),n,i/sides,dist/1.72,col.clone().multiplyScalar(shade));
        if(i&&j)this.faces.push(prev+i-1,prev+i,base+i,prev+i-1,base+i,base+i-1);
      }
      if(solid&&(j===0||j===path.length-1)){
        // Separate the cut face from the curved side, including its normals.
        const normal=tangent.clone().multiplyScalar(j?1:-1),start=this.p.length/3;
        for(let k=0;k<sides;k++){
          this.vertex(V().fromArray(this.p,3*(base+k)),normal,0,0,col);
          if(k>1)this.faces.push(start,start+k-(j?1:0),start+k-(j?0:1));
        }
      }
      prev=base;
    }
  }
  addTo(group) {
    const geo=new T.BufferGeometry();
    for(const [name,data,n] of [['position',this.p,3],['normal',this.n,3],['color',this.c,3],['uv',this.uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,n));
    geo.setIndex(this.faces);
    const part=new T.Mesh(geo,this.material);
    part.castShadow=part.receiveShadow=true;
    group.add(part);
  }
}
function assemble(...surfaces){
  const group=new T.Group();
  for(const surface of surfaces)surface.addTo(group);
  return group;
}

function barrier(){
  const paint=new Surface('barrier','concrete-normal',.84);
  const concrete=new Surface('concrete','concrete-normal',.8);
  const hardware=new Surface(null,null,1,{roughness:.69,metalness:.35});
  const profile=[[.145,.425],[.174,.425],[.193,.418],[.44,.214],
    [.469,.201],[.873,.149],[.9,.144],[.919,.124]];
  // Break both end arrises. The two fork pockets go all the way through.
  const ends=[[-1.6,.023],[-1.577,0],[1.577,0],[1.6,.023]];
  const section=(s,x,y,z,cut)=>V(x,y,s*(z-cut));
  for(const s of [-1,1]) {
    function skin(x1,x2,cut1,cut2,y1,y2,z1,z2) {
      const pts=[section(s,x1,y1,z1,cut1),section(s,x2,y1,z1,cut2),
        section(s,x2,y2,z2,cut2),section(s,x1,y2,z2,cut1)];
      if(s<0)pts.reverse();
      paint.quad(...pts,0xffffff,pts.flatMap(p=>[.5+p.x*s/3.2,p.y/1.2]));
    }
    for(let j=1;j<ends.length;j++) {
      const [a,ca]=ends[j-1],[b,cb]=ends[j];
      for(let i=1;i<profile.length;i++){
        const [lo,d]=profile[i-1],[hi,e]=profile[i];
        skin(a,b,ca,cb,lo,hi,d,e);
      }
      if(j!==2)skin(a,b,ca,cb,0,.145,.425,.425);
      if(s===1)concrete.quad(V(a,.919,.124-ca),V(b,.919,.124-cb),
        V(b,.919,cb-.124),V(a,.919,ca-.124),0xffffff);
    }
    for(const [a,b] of [[-1.577,-1.16],[-.8,.8],[1.16,1.577]])skin(a,b,0,0,0,.145,.425,.425);
    let y=0,z=.402;
    for(const [h,d] of profile) {
      concrete.quad(V(s*1.6,y,s*z),V(s*1.6,y,-s*z),
        V(s*1.6,h,-s*(d-.023)),V(s*1.6,h,s*(d-.023)),0xe4e0d9);
      y=h;z=d-.023;
    }
    const x=s*.98;
    concrete.quad(V(x-.18,.145,-.425),V(x+.18,.145,-.425),
      V(x+.18,.145,.425),V(x-.18,.145,.425),0x827b70);
    for(const side of [-1,1]) {
      const edge=x+side*.18;
      concrete.quad(V(edge,0,-.425),V(edge,.145,-.425),V(edge,.145,.425),V(edge,0,.425),0x9d9687);
    }
    const hook=[];
    for(let j=0;j<=20;j++) {
      const a=j*Math.PI/20;
      hook.push(V(s*1.3+.048*Math.cos(a),.915+.044*Math.sin(a),0));
    }
    hardware.pipe(hook,.011,'#694535',16);
    for(const off of [-.048,.048])hardware.box(s*1.3+off,.92,0,.039,.005,.039,'#4e382b');
    // Form ties with oxidized lips.
    for(const x of [-1.41,-.49,.49,1.41])for(const y of [.534,.86]){
      const d=.201-(y-.469)*.129;
      const circle=[];
      for(let i=0;i<=20;i++){
        const a=tau*i/20;
        circle.push(V(x+.013*Math.cos(a),y+.013*Math.sin(a),s*(d+.001-.0017*Math.sin(a))));
      }
      concrete.pipe(circle,.003,0xe1d6c3,8);
      hardware.box(x,y,s*(d+.0005),.02,.02,.003,'#493f33');
    }
  }
  for(const [a,b] of [[-1.6,-1.16],[-.8,.8],[1.16,1.6]])
    concrete.quad(V(a,0,-.425),V(b,0,-.425),V(b,0,.425),V(a,0,.425),0x827b70);
  return assemble(paint,concrete,hardware);
}

// Two bent segments per twig, branching in three dimensions. No billboards.
function shoot(leaves,r,base,d,length,shade){
  const cross=d.clone().cross(radial(tau*r()).setY(r()-.4)).normalize();
  const offset=Math.floor(4*r()),u=(offset%2)*.5,v=Math.floor(offset/2)*.5;
  const col=new T.Color().setRGB(.74+r()*.28,.78+r()*.22,.61+r()*.27).lerp(new T.Color(.86,.88,.76),1-surfaceDetail).multiplyScalar(.87+(shade-.87)*(.45+.55*surfaceDetail));
  let left,right;
  for(let i=0;i<=2;i++){
    const t=i*.5;
    const p=base.clone().addScaledVector(d,t*length).addScaledVector(up,.135*length*Math.sin(Math.PI*t));
    const width=cross.clone().multiplyScalar(length*.445);
    const a=p.clone().sub(width),b=p.clone().add(width);
    if(i){
      const y=v+t*.5;
      leaves.quad(left,right,b,a,col,[u,y-.25,u+.5,y-.25,u+.5,y,u,y],
        [.65+.16*i,.65+.16*i,.8+.16*i,.8+.16*i]);
    }
    left=a;right=b;
  }
}

function tree(){
  const bark=new Surface('bark','bark-normal',1.4);
  const leaves=new Surface('leaves',null,1,{alphaTest:.32,roughness:.82});
  const r=random(284),dir=(a,y)=>V(Math.cos(a),y,Math.sin(a));
  const trunk=[V(0,0,0),V(.018,.23,.01),V(.065,.86,-.012),V(.09,1.52,-.08),
    V(.04,2.08,-.05),V(.16,2.57,.05),V(.21,3.2,.08),V(.02,3.77,.19),
    V(-.16,4.37,.21),V(-.13,5.06,.04),V(-.19,5.7,.15),V(.1,6.4,.08)];
  bark.pipe(trunk,[.372,.28,.221,.208,.2,.18,.162,.145,.122,.109,.069,.021],0xeadbca,18,.081);
  for(let i=0;i<8;i++){
    const d=dir(i*2.4+.31*Math.sin(i*7),0);
    bark.pipe([V(.02,.59,0),d.clone().multiplyScalar(.23).setY(.214),
      d.clone().multiplyScalar(.32).setY(.061),d.multiplyScalar(.35+r()*.27).setY(.014)],
      [.137,.127,.091,.029],0xdcd4bf,8,.07);
  }
  for(let i=0;i<18;i++) {
    const t=i/17,a=i*2.4+r()*.45,level=4+Math.floor(6*t);
    const origin=trunk[level].clone().lerp(trunk[level+1],(i%3)*.27);
    const spread=(1.6+r()*.83)*Math.sqrt(1-t*.91);
    const end=dir(a,0).multiplyScalar(spread).setY(3.58+2.89*t+r()*.7);
    const elbow=origin.clone().lerp(end,.37).addScaledVector(dir(a+1.57,.25),r()*.48-.24);
    elbow.y+=.17;
    const fork=elbow.clone().lerp(end,.52).addScaledVector(dir(a-1.5,0),r()*.34-.17);
    bark.pipe([origin,elbow,fork,end],[.115-t*.052,.077-t*.033,.043,.016],0xe2ddd3,9,.045);
    for(let j=0;j<7;j++) {
      const angle=a+(j%2?1:-1)*(.42+r()*1.4);
      const base=j<3?elbow.clone().lerp(fork,.31+j*.29):fork.clone().lerp(end,(j-3)/3);
      const tip=base.clone().addScaledVector(dir(angle,.12+r()*1.19),.49+r()*.52);
      const bend=base.clone().lerp(tip,.48).addScaledVector(dir(angle+.92,-.46),.17);
      bark.pipe([base,bend,tip],[.036,.02,.007],0xd9caba,6);
      for(let k=0;k<5;k++) {
        const b=bend.clone().lerp(tip,k*.25);
        const az=angle+k*2.4;
        const twig=b.clone().addScaledVector(dir(az,r()*1.95-.4),.26+r()*.32);
        bark.pipe([b,twig],[.011,.003],0x9e864f,4);
        const exposure=Math.min(1,(Math.hypot(twig.x,twig.z)+twig.y*.57)/6.4);
        for(let h=0;h<4;h++){
          const anchor=b.clone().lerp(twig,.31+h*.23);
          const d=dir(az+h*2.38+r()*.7,r()*1.93-.86).normalize();
          shoot(leaves,r,anchor,d,.49+r()*.39,(.39+.9*exposure**2)*(.65+r()*.52));
        }
      }
    }
  }
  const result=assemble(bark,leaves);
  const bounds=new T.Box3().setFromObject(result),size=bounds.getSize(V());
  // Match the original crown span, height and planting point in metres.
  for(const m of result.children){
    m.geometry.translate(0,-bounds.min.y,0);
    m.geometry.scale(6.484/size.x,7.638/size.y,6.093/size.z);
  }
  return result;
}

function house(){
  const wall=new Surface('plaster','plaster-normal',1.3);
  const stone=new Surface('concrete','concrete-normal',.62);
  const metal=new Surface(null,null,1,{roughness:.62,metalness:.21});
  const glass=new Surface(null,null,1,{roughness:.27,metalness:0});
  const r=random(163),trim='#c6bfae',zinc='#6d706b',dark='#343330';
  // Local X runs along each facade; positive Z points out of the window.
  for(let side=0;side<4;side++){
    const front=side%2===0,sign=side<2?1:-1;
    const width=front?7.8:5.65,depth=front?2.825:3.9;
    const at=(x,y,z)=>front?V(sign*x,y,sign*(depth+z)):V(sign*(depth+z),y,-sign*x);
    function box(mat,x,y,z,w,h,d,col){
      const p=at(x,y,z);
      mat.box(p.x,p.y,p.z,front?w:d,h,front?d:w,col);
    }
    function panel(mat,l,b,w,h,z,color,shade) {
      const u=l/5.25+side*.46,v=b/5.25;
      const u1=u+w/5.25,v1=v+h/5.25;
      mat.quad(at(l,b,z),at(l+w,b,z),at(l+w,b+h,z),at(l,b+h,z),color,
        [u,v,u1,v,u1,v1,u,v1],shade);
    }
    const windows=front?[-2.82,-.94,.94,2.82]:[-1.52,1.52];
    for(let level=0;level<3;level++){
      const y=3*level;
      const plaster='#f4e7d5';
      let last=-width/2;
      for(const x of windows) {
        const entry=front && !level && x*sign===.94;
        const w=entry?1.34:front?1.2:1.05;
        const l=x-w/2,top=y+(entry?2.48:2.64),bottom=y+(entry?.15:1.06);
        const h=top-bottom,m=(top+bottom)/2;
        panel(wall,last,y,l-last,3,0,plaster,[.65,.65,.91,.91]);
        last=x+w/2;
        panel(wall,l,y,w,bottom-y,0,plaster,[.7,.7,.6,.6]);
        panel(wall,l,top,w,y+3-top,0,plaster,[.97,.97,.66,.66]);
        // Masonry returns cast shadows into the opening. Put the frame and
        // glazing at distinct depths and shade each light under its lintel.
        for(const s of [-1,1]){
          const a=x+s*w/2;
          wall.quad(at(a,bottom,0),at(a,bottom,-.197),at(a,top,-.197),at(a,top,0),
            '#e5d7c0',null,[.94,.48,.38,.8]);
          box(metal,a-s*.032,m,-.134,.064,h,.075,entry?zinc:trim);
        }
        for(const b of [top,bottom]){
          wall.quad(at(l,b,0),at(l+w,b,0),at(l+w,b,-.197),at(l,b,-.197),'#c6b9a2');
          box(metal,x,b+(b===top?-.032:.032),-.134,w-.128,.064,.075,entry?zinc:trim);
        }
        if(entry){
          panel(stone,l,bottom,w,h,-.172,'#3c524d');
          for(const s of [-1,1]){
            const leaf=x+s*w/4;
            box(metal,leaf,m,-.136,w/2-.02,h-.145,.042,'#495850');
            panel(glass,leaf-.221,.99,.442,1.24,-.112,'#303b40',[.46,.57,1.3,.98]);
            box(metal,leaf,.59,-.108,.406,.51,.017,'#344039');
            metal.pipe([at(x+s*.095,1.02,-.1),at(x+s*.095,1.02,-.05),
              at(x+s*.095,1.35,-.05),at(x+s*.095,1.35,-.1)],.012,'#c0b896',16);
          }
          box(stone,x,.074,.18,1.68,.148,.76,'#c1bcb3');
          box(stone,x,2.587,.29,1.83,.125,.63,'#d4d1bf');
          box(metal,x,2.67,.295,1.86,.048,.62,zinc);
          for(const s of [-1,1])metal.pipe([at(x+s*.71,2.19,0),at(x+s*.71,2.54,.49)],.024,zinc,16);
          box(metal,x-.88,1.54,.045,.17,.31,.088,dark);
          for(let j=0;j<4;j++)box(metal,x-.88,1.48+j*.041,.092,.097,.015,.01,trim);
        } else {
          const sky=r()<.24?'#344148':r()<.4?'#5e767f':'#4e5d63';
          // Vary curtains, transoms and reflections between apartments.
          panel(glass,l,bottom,w,h,-.187,sky,[.48,.28,1.46,1.17]);

          const bay=windows.indexOf(x);
          const curtain=front?[[1,0,0,2],[0,2,0,0],[2,0,1,0]][level][bay]:Math.floor(r()*3);
          const slats=front?[[0,7,0,0],[0,0,16,5],[9,0,0,0]][level][bay]:r()<.3?12:0;
          if(curtain){
            const span=.23+r()*.41;
            const start=curtain===1?l:l+w-span;
            const cloth=r()>.5?'#a69884':'#878780';
            for(let i=0;i<10;i++){
              panel(glass,start+i*span/10,bottom,span/10,h,-.181,cloth,[.62,.29,.49,.92]);
            }
          }
          for(let i=0;i<slats;i++){
            box(metal,x,top-.076-i*.062,-.172,w-.13,.058,.013,level===1?'#898374':'#737979');
          }
          box(metal,x,m,-.124,.064,h-.119,.081,trim);
          box(metal,x,y+2.13,-.12,w-.12,.054,.083,trim);
          box(stone,x,bottom-.058,-.012,w+.2,.116,.397,'#f3eee0');
          box(metal,x,bottom-.001,.051,w+.22,.022,.286,'#96978d');
          for(const s of [-1,1]){
            const streak=.14+r()*.54;
            panel(wall,x+s*(w/2+.038)-.04,bottom-.11-streak,.077,streak,.001,
              plaster,[.78,.75,.76-.4*surfaceDetail,.76-.2*surfaceDetail]);
          }
        }
      }
      panel(wall,last,y,width/2-last,3,0,plaster,[.65,.65,.91,.91]);
      if(!level){
        if(front) {
          for(const s of [-1,1]){
            const end=sign*.94+s*.74;
            box(stone,(end+s*4)/2,.223,.01,4-s*end,.446,.18,'#aca393');
          }
        }else box(stone,0,.223,.01,5.85,.446,.18,'#aca393');
      }
    }
    if(front)for(const x of [-3.63,3.63]){
      const path=[[.03,.32],[.35,.135],[.54,.135],[8.46,.135],[8.65,.135],[8.95,.21],[9.2,.21]];
      metal.pipe(path.map(([h,d])=>at(x,h,d)),.059,zinc,28);
      for(const h of [.47,1.55,3.23,4.85,6.24,7.8,8.61]){
        box(metal,x,h,.05,.081,.068,.16,dark);
        metal.pipe([at(x,h-.029,.135),at(x,h+.029,.135)],.067,'#655343',28);
      }
    }
  }

  stone.box(0,.028,0,7.8,.055,5.65,'#736859');
  const bandStart=stone.uv.length;
  for(const y of [3,6,9]){
    stone.box(0,y+.098,0,7.98,.216,5.83,'#e2d6c2');
    stone.box(0,y-.023,0,8.05,.052,5.9,'#b3ac9a');
    metal.box(0,y+.217,0,8.03,.026,5.89,zinc);
  }
  // Parapet with metal coping around a recessed weathered roof.
  stone.box(0,9.21,0,7.82,.06,5.67,'#837e73');
  for(const s of [-1,1]){
    stone.box(0,9.36,s*2.854,8,.32,.205,'#d3c7b3');
    stone.box(s*3.902,9.36,0,.203,.32,5.53,'#d3c7b3');
    metal.box(0,9.539,s*2.854,8.18,.056,.299,zinc);
    metal.box(s*3.902,9.539,0,.294,.056,5.42,zinc);
  }
  // Sample a single length of concrete across each fascia, offset by storey.
  for(let i=bandStart;i<stone.uv.length;i+=2) {
    const height=stone.uv[i+1];
    stone.uv[i]=stone.uv[i]*.277+height*.37;
  }
  wall.box(-1.7,9.85,-1.2,2.56,1.25,2.07,'#dfdbcc');
  metal.box(-1.7,10.514,-1.2,2.75,.092,2.28,zinc);
  for(const x of [-2.46,-1.78]){
    metal.box(x,9.94,-.146,.514,.53,.066,dark);
    for(let j=0;j<8;j++)metal.box(x,9.74+.057*j,-.094,.506,.026,.084,zinc);
  }
  for(const x of [.75,2.56]){
    stone.box(x,9.35,-1.45,.65,.23,.63,'#c5bda9');
    metal.pipe([V(x,9.42,-1.45),V(x,9.94,-1.45)],.134,zinc,40);
    metal.box(x,9.93,-1.45,.45,.076,.45,dark);
  }
  metal.pipe([V(-2,9.23,0),V(-2,12.6,0)],[.046,.022],zinc,24,0,null,true);
  for(let i=0;i<5;i++)metal.box(-2,12.42-i*.19,0,1.1-i*.112,.024,.024,zinc,16);
  for(const x of [-3,.39])metal.pipe([V(-2,11.35,0),V(x,9.24,1.57)],.006,dark,12);
  return assemble(wall,stone,metal,glass);
}


// Same footprint and height above the ground as the stage placements.
// Keep the planting point at the origin by scaling each side independently.
function fit(group,left,right,back,front,height){
  const bounds=new T.Box3().setFromObject(group);
  for(const mesh of group.children){
    const geo=mesh.geometry,p=geo.attributes.position;
    const normal=geo.attributes.normal;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      const sx=x<0?-left/bounds.min.x:right/bounds.max.x;
      const sz=z<0?-back/bounds.min.z:front/bounds.max.z;
      const sy=height/(bounds.max.y-bounds.min.y);
      p.setXYZ(i,x*sx,(p.getY(i)-bounds.min.y)*sy,z*sz);
      normal.setXYZ(i,normal.getX(i)/sx,normal.getY(i)/sy,normal.getZ(i)/sz);
    }
    geo.normalizeNormals();
    geo.computeBoundingBox();
  }
  return group;
}
const radial=a=>V(Math.cos(a),0,Math.sin(a));

// Each card carries a twig with lateral shoots, not a complete bough.
// The narrow side shoots and the tip both break up the outer silhouette.
function needles(){
  const c=document.createElement('canvas'),r=random(73);
  c.width=c.height=256;
  const ctx=c.getContext('2d');
  ctx.lineCap='round';
  function stroke(x,y,u,v,w,color){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);
    ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();
  }
  function twig(x,y,u,v){
    const a=Math.atan2(v-y,u-x),len=Math.hypot(u-x,v-y);
    stroke(x,y,u,v,3.5,'#b4a67c');
    for(let i=0;i<len;i+=1.56){
      const t=i/len,s=x+(u-x)*t,h=y+(v-y)*t;
      for(const sign of [-1,1]){
        const l=(6+r()*8)*(1-.43*t),dir=a+sign*(.51+r()*.91);
        stroke(s,h,s+l*Math.cos(dir),h+l*Math.sin(dir),1.8+r()*1.4,
          r()<.4?'#b6c79c':'#e4ecce');
      }
    }
  }
  twig(128,256,128,9);
  for(let j=0;j<16;j++){
    const y=237-j*12,sign=j%2?-1:1;
    const dx=sign*(60+r()*50)*Math.sqrt(y/239);
    const dy=-Math.min(y-15,35+r()*41);
    twig(128,y,128+dx,y+dy);
    for(const f of [.38,.67])twig(128+dx*f,y+dy*f,128+dx*(f+.16),Math.max(13,y+dy*f-26-r()*22));
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}

function pine(){
  const bark=new Surface('bark','bark-normal',1.25);
  const p=new Surface(null,null,1,{map:needles(),alphaTest:.31});
  const r=random(143);
  const trunk=y=>V(.036*Math.sin(y*.83),y,-.032*Math.sin(y*.54));
  bark.pipe([0,.27,1.6,4,7,9,10.71].map(trunk),
    [.204,.156,.133,.102,.072,.043,.009],0xd7cbbb,12,.072);
  for(let i=0;i<6;i++){
    const d=radial(i*tau/6);
    bark.pipe([trunk(.37),d.clone().multiplyScalar(.145).setY(.105),d.multiplyScalar(.27+.12*r()).setY(.012)],
      [.068,.063,.012],0xc1b4a1,6,.06);
  }
  function spray(root,end,axis,span,tint){
    const mid=root.clone().lerp(end,.55).addScaledVector(up,.06);
    const edge=(point,sign)=>point.clone().addScaledVector(axis,sign*span);
    p.quad(edge(root,-1),edge(root,1),edge(mid,1),edge(mid,-1),tint,
      [0,0,1,0,1,.55,0,.55],[.44,.44,.85,.85]);
    p.quad(edge(mid,-1),edge(mid,1),edge(end,1),edge(end,-1),tint,
      [0,.55,1,.55,1,1,0,1],[.85,.85,1.12,1.12]);
  }
  // Old branches sag under their own weight. This year's leaders turn up.
  const whorls=[1.85,2.47,3.36,3.78,4.57,5.33,5.84,6.61,7.04,7.72,8.28,8.94,9.38,9.88,10.22,10.49];
  for(const [k,y] of whorls.entries()){
    const t=(y-1.85)/8.86,span=(1-t)**.68*(k===0?1.53:1.98);
    const count=k>12?5:6+(k%3),angle=k*2.4+r()*.6;
    for(let j=0;j<count;j++){
      const a=angle+(j+r()*.42)*tau/count,d=radial(a),side=radial(a+tau/4);
      const origin=trunk(y+r()*.16);
      const reach=span*(.74+r()*.44);
      const sag=(.21+r()*.29)*(1-t);
      const elbow=origin.clone().addScaledVector(d,reach*.49).addScaledVector(up,-sag);
      const outer=origin.clone().addScaledVector(d,reach*.84).addScaledVector(up,-sag*1.21+.23*t);
      const tip=outer.clone().addScaledVector(d,reach*.16).addScaledVector(up,.08+.19*t);
      bark.pipe([origin,elbow,outer,tip],[.031-.023*t,.015-.009*t,.007,.003],0xaf9981,5);
      const green=new T.Color('#315044').lerp(new T.Color('#718456'),r()*.34+t*.21);
      const steps=4+Math.round(reach*2);
      for(let i=0;i<steps;i++){
        const f=(i+.3)/steps;
        const root=f<.56?origin.clone().lerp(elbow,f/.56):elbow.clone().lerp(outer,(f-.56)/.44);
        const len=(.35+.25*r())*(1-.45*t)*(1-.25*f);
        for(const s of [-1,1]){
          const end=root.clone().addScaledVector(d,len*(.31+.4*f)).addScaledVector(side,s*len*(.78-.35*f));
          end.y+=len*(.56*t+.21*f-.85+r()*.66);
          const axis=side.clone().addScaledVector(d,-s*(1.32-.83*f)).addScaledVector(up,s*(r()-.42)).normalize();
          spray(root,end,axis,len*.39,green);
        }
        if(i%2===0)spray(root,root.clone().addScaledVector(d,len*.64).addScaledVector(up,len*.5),
          side.clone().addScaledVector(up,r()-.5).normalize(),len*.34,green);
      }
      spray(outer,tip.clone().addScaledVector(d,.16),side,.126,green);
      spray(origin,origin.clone().addScaledVector(d,.19*(1-t)+.05).addScaledVector(up,.36),
        side,.112,green);
    }
  }
  // Flatten the root flare where it meets the snow.
  for(let i=1;i<bark.p.length;i+=3)bark.p[i]=Math.max(0,bark.p[i]);
  return assemble(bark,p);
}
function bush(){
  const bark=new Surface(),leaves=new Surface('leaves',null,1,{alphaTest:.32,roughness:.82});
  const r=random(578);
  const crowns=[[-.81,.49,.23],[-.38,.83,-.43],[.08,.59,.51],[.62,.73,-.15],[.85,.38,.38],[.05,.46,-.79]];
  for(const [x,y,z] of crowns){
    const foot=V(.6*x,0,.59*z),fork=V(x*.86,y*.49,z*.77),top=V(x,y,z);
    bark.pipe([foot,fork,top],[.033,.018,.009],'#66523c',6);
    for(let k=0;k<13;k++){
      const base=fork.clone().lerp(top,k/13),a=k*2.4+r()*.4;
      const twig=base.clone().addScaledVector(radial(a),.16+r()*.22).addScaledVector(up,.08+r()*.23);
      bark.pipe([base,twig],[.011,.003],'#675638',4);
      for(let m=0;m<7;m++){
        const origin=base.clone().lerp(twig,.24+.126*m);
        const d=radial(a+2.4*m+r()*.61).setY(r()*1.67-.63).normalize();
        shoot(leaves,r,origin,d,.29+r()*.18,.61+.41*twig.y+r()*.29);
      }
    }
  }
  return fit(assemble(bark,leaves),1.311,1.418,1.364,1.177,1.471);
}
// A broken piece has a flat bearing face, a bevel of varying width and an
// inclined fracture face. The rings share a footprint so stones cannot hover.
function fragment(surface,r,x,y,z,w,h,d,angle,color,broken=true,tilt=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  const sin=Math.sin(tilt),cos=Math.cos(tilt);
  const corner=broken?.14+r()*.47:.06;
  const rim=[[-1+corner,-1],[.84,-1],[1,-.72],[1,.87],[.72,1],[-.81,1],[-1,.76],[-1,-.72]];
  const point=(u,v,t)=>{
    const a=u*w*.5*cos-t*h*sin,b=v*d*.5;
    return V(x+a*c-b*s,y+t*h*cos+w*.5*(Math.abs(sin)+u*sin),z+a*s+b*c);
  };
  const slope=broken?(r()-.5)*.45:0;
  const lower=[],upper=[],cap=[];
  for(const [u,v] of rim){
    const cut=broken?.79+.095*r():.944;
    const height=1+slope*u;
    lower.push(point(u,v,0));
    upper.push(point(u,v,height*(broken?.58+r()*.31:.94)));
    cap.push(point(u*cut,v*cut,1+slope*u*cut));
  }
  for(let i=0;i<8;i++){
    const n=(i+1)%8;
    surface.quad(lower[n],lower[i],upper[i],upper[n],color,null,[.59,.59,.95,.95]);
    surface.quad(upper[n],upper[i],cap[i],cap[n],color,null,[.95,.95,1.11,1.11]);
  }
  for(let i=1;i<7;i+=2){
    surface.quad(cap[0],cap[i+2],cap[i+1],cap[i],color);
    surface.quad(lower[0],lower[i],lower[i+1],lower[i+2],color);
  }
}

function debris(stone,r,wall){
  const tones=['#c6bcad','#ecd9bf','#b1a79b','#d1ccbc','#9e9283','#e1dacb'];
  const tint=()=>tones[Math.floor(r()*tones.length)];
  if(!wall){
    for(let j=0;j<45;j++){
      const a=j*2.4,rad=Math.sqrt(r()),x=Math.cos(a)*rad*1.86,z=Math.sin(a)*rad*.92;
      const size=.47+r()*.55;
      fragment(stone,r,x,0,z,size,(.31+.34*r())*(1-.49*rad),size*(.52+r()*.45),a,tint(),true,(r()-.5)*.41);
    }
    // Broken floor slabs lean in different directions, with their lower
    // edge buried in the heap. No horizontal plinth shows at the perimeter.
    for(const [x,z,w,d,a,tilt] of [[-.86,.17,1.39,.72,.38,.46],[.63,-.27,1.56,.72,-.65,-.39],
      [.08,.51,1.15,.56,.12,.63],[-1.24,-.49,1.19,.67,-.31,.31],[1.41,.26,1.2,.63,.15,-.31],
      [-.22,-.69,.93,.54,-1,.61],[-.85,.72,.87,.51,-.49,-.53],[.87,.68,.72,.55,-.45,-.54]]){
      fragment(stone,r,x,0,z,w,.13+.09*r(),d,a,tint(),true,tilt);
    }
  }else{
    for(const [x,z,tilt] of [[-1.42,.47,.67],[-.25,.65,-.41],[1.5,-.45,-.63],[.91,.57,.51]]){
      fragment(stone,r,x,0,z,.92,.144,.44,r()-.5,tint(),true,tilt);
    }
  }
  for(let i=0;i<124;i++){
    const a=i*2.4,dist=wall?r()**1.6:.48+r()*.52;
    const x=wall?(r()-.47)*4.98:Math.cos(a)*dist*2.49;
    const z=wall?(i%2?-1:1)*(.31+dist*1.12):Math.sin(a)*dist*1.46;
    const size=(.09+r()**1.67*.69)*(1-.57*dist);
    fragment(stone,r,x,0,z,size,size*(.22+.49*r()),size*(.4+.54*r()),a,tint(),true,(r()-.5)*.99);
  }
}
function gravel(){
  const stone=new Surface('concrete','concrete-normal',.64);
  debris(stone,random(639),false);
  return fit(assemble(stone),2.612,2.764,1.558,1.562,.908);
}

function ruin(){
  const stone=new Surface('concrete','concrete-normal',.75);
  const bars=new Surface(null,null,1,{roughness:.8,metalness:.24});
  const r=random(951),rust='#674c39';
  // Staggered masonry on either side of a sheared opening. Leave an
  // exposed course at the sill and retain the reinforced end columns.
  const rows=[[-2.38,2.56],[-2.38,2.56],[-2.38,2.56],[-2.38,2.56],
    [-2.38,-.83,-.52,2.56],[-2.38,-.98,-.17,2.56],[-2.38,-1.59,.28,2.56],[-2.38,-1.51,.94,2.56],
    [-2.38,-1.97,.88,2.56],[-2.38,-1.86,1.18,2.56],[-2.38,-2.1,1.98,2.56],
    [-2.38,-2.21,2.11,2.53]];
  for(let j=0;j<rows.length;j++){
    const line=rows[j],y=j*.264;
    for(let k=0;k<line.length;k+=2){
      const lo=line[k],hi=line[k+1];
      const l=lo+(lo> -2.38?.107:0),h=hi-(hi<2.55?.107:0);
      const height=j===11?.138:.264;
      stone.box((l+h)/2,y+height/2,0,h-l,height,.318,'#958e81');
      for(let x=lo;x<hi-.02;){
        let width=Math.min(hi-x,x===lo&&j%2?.252:.52);
        if(hi-x-width<.16)width=hi-x;
        const edge=(x===lo&&lo> -2.38)||(x+width>=hi-.01&&hi<2.55)||j===11;
        const color=new T.Color('#c0b7a6').lerp(new T.Color('#e0d7c5'),r());
        const tilt=edge?(x===lo?1:-1)*(.14+.37*r()):0;
        fragment(stone,r,x+width/2,y,edge?.13*(r()-.5):0,width-.013,edge?.183:.251,
          .405+r()*.023,edge?.41*(r()-.5):0,color,edge,tilt);
        x+=width;
      }
    }
  }
  for(const [x,y,w,a] of [[-.66,1.02,.29,-.62],[-1.29,1.54,.37,-.44],[.59,1.815,.34,.65],[1.5,2.59,.39,.34]]){
    fragment(stone,r,x,y,.06,w,.139,.33,r()-.5,'#eadbc7',true,a);
  }
  for(const [x,h] of [[-2.6,2.82],[2.79,2.65]]){
    stone.box(x,h/2,0,.45,h,.51,'#ece5d8');
    fragment(stone,r,x,h,0,.446,.227,.498,0,'#d9d1be');
    for(const s of [-1,1])for(const z of [-.135,.135]){
      const start=V(x+s*.126,h-.03,z);
      const bend=V(x+s*.126,h+.39,z);
      const end=V(x+s*(.09+r()*.14),h+.52+r()*.39,z+.24*(r()-.5));
      bars.pipe([start,bend,end],.017,rust,16,0,null,true);
    }
    for(const y of [.26,.35]){
      bars.pipe([[-1,-1],[-1,1],[1,1],[1,-1],[-1,-1]].map(([a,b])=>V(x+a*.14,h+y,b*.15)),.011,rust,16,0,up.clone());
    }
  }
  debris(stone,r,true);
  return fit(assemble(stone,bars),2.825,3.047,1.542,1.553,3.72);
}

export function detailedProp(type) {
  if(type==='pine')return pine();
  if(type==='bush')return bush();
  if(type==='ruin')return ruin();
  if(type==='gravel')return gravel();
  if(type==='barrier')return barrier();
  if(type==='tree')return tree();
  if(type==='house')return house();
  return null;
}
