import * as T from '/diorama/assets/vendor/three.module.min.js';
import { boot, limb, isType12, isTiger, controlsFor, pantherPod, bodyValue, toRad } from '/diorama/models.js?v=18.52.1';
import rig from '/diorama/assets/models/highmacs-rig.js?v=18.46';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const Q=()=>new T.Quaternion();
const direct={arm:'Shoulder',twist:'Shoulder',swing:'Shoulder',elbow:'Elbow',
  wrist:'Wrist',wristY:'Wrist',wristZ:'Wrist',thruster:'Thruster',
  hipX:'Hip',hipY:'Hip',hipZ:'Hip',knee:'Knee',ankleX:'Ankle',ankleY:'Ankle',ankleZ:'Ankle',toe:'Toe'};
function joints(m,u,k) {
  const b=m.bones, type=m.type;
  if(type==='autruche'){
    if(k==='gun')return ['Gun.L','Gun.R'];
    if(k==='sight')return ['Sensor'];
    const suffix='.'+limb(type,k.at(-1));
    if(/^toe[LR]$/.test(k))return ['Toe'+suffix];
    if(k.startsWith('claw'))return ['Claw.A'+suffix,'Claw.B'+suffix];
  }
  const linkName=k[0].toUpperCase()+k.slice(1);
  const link=rig.linked[linkName];
  if(link&&!link.sided)return ['R','L'].map(s=>link.bones[0]+'.'+s);
  const paired=rig.linked[linkName.slice(0,-1)];
  if(paired?.sided)return [paired.bones[0]+'.'+k.at(-1)];
  if(type==='panther'&&/^forefoot[LR]$/.test(k))return ['Forefoot_'+k.at(-1)];
  const leg=k.match(/^(foot|toePitch|lift|forward|out|toe)([LR][FMB]?)$/);
  if(leg && leg[1]!=='toe')return [boot(type,leg[2])];
  if(leg && isTiger(type))return [(type==='tiger'?'Toe_':'Wheel_')+limb(type,leg[2])];
  const stem=k.slice(0,-1), side=k.at(-1);
  if(isType12(type) && direct[stem])return [direct[stem]+'.'+side];
  if(type==='panther'&&stem==='shoulder')return ['Shoulder_'+side];
  if(stem==='pod'||stem==='podYaw')return [type==='panther'?pantherPod(u,side):'Pod_'+side];
  if(type==='panther'&&k==='barrel'){
    const rotors=[];
    if(pantherPod(u,'R')==='Pod_R')rotors.push('Rotor');
    if(pantherPod(u,'L')==='Pod_Gatling_L')rotors.push('Rotor_L');
    return rotors;
  }
  if(k==='rotor')return b.Prop0?['Prop0','Prop2']:b.TiltL?['RotorL','RotorR']:
    type==='ch47'||type==='ka50'?['MainRotor','TailRotor']:['MainRotor'];
  if(k==='tilt')return ['TiltL','TiltR'];
  if(k==='cover')return ['Cover_L','Cover_R'];
  if(k==='steer')return ['SteerL','SteerR'];
  return [{head:b.Head?'Head':'Scope',turn:'Chest',lean:'Body',lower:'Body',hipX:'Body',hipZ:'Body',
    hatch:b.CommanderHatch?'CommanderHatch':'Hatch',barrel:'Rotor',gun:b.Mantlet?'Mantlet':b.Cannon?'Cannon':'Gun',
    turret:'Turret',tow:'TOW',sight:b.CIV?'CIV':b.Scope?'Scope':'CommanderSight',gunnerHatch:'GunnerHatch',
    recoil:'Barrel',mgTurn:'MG_Yaw',mgPitch:'MG_Pitch',flight:'Body',bank:'Body',tail:'TailRotor',
    radar:'Radar',gate:'Gate',elevator:'Elevator'}[k]];
}

function pivot(m,b,v){
  const pin=rig.joints[b.name.split('.')[0]]?.pivot;
  if(!pin)return b.getWorldPosition(V()).applyMatrix4(m.rig.matrixWorld);
  const field=(b.name.startsWith('Shoulder')?'arm':'elbow')+b.name.at(-1);
  const travel=pin.travelM*T.MathUtils.smoothstep(v[field]??0,...pin.forwardDeg);
  return b.origin.clone().sub(V(0,travel,0)).applyMatrix4(b.parent.matrixWorld).applyMatrix4(m.rig.matrixWorld);
}
function itemGuide(m,u,k){
  const p=m.object.position.clone(), move={x:V(1,0,0),height:V(0,1,0),z:V(0,0,1)};
  if(move[k])return [{p,axis:move[k],linear:true,position:true}];
  const axes={yaw:V(0,1,0),pitch:V(-1,0,0).applyAxisAngle(V(0,1,0),toRad(u.yaw)),
    roll:V(0,0,1).applyQuaternion(m.object.quaternion)};
  return axes[k]?[{p,axis:axes[k]}]:[];
}

function partCenter(m,b){
  const {box}=m.bodyBoxes.find(({i})=>m.skeleton.bones[i]===b);
  return box.getCenter(V()).applyMatrix4(b.matrixWorld).applyMatrix4(m.rig.matrixWorld);
}
function nozzleGuide(m,u,k){
  const side=k.at(-1), frame=m.rig.matrixWorld, b=m.bones;
  if(k.startsWith('direction')){
    // The three hinge centres surround the mouth. In the thruster's own
    // frame +Y follows the exhaust, -Z is forward, and -X is starboard.
    const p=V();
    for(const stem of rig.nozzle.bones)p.add(b[stem+'.'+side].getWorldPosition(V()));
    p.divideScalar(rig.nozzle.bones.length).applyMatrix4(frame);
    const angle=toRad(u.values[k]??0), tilt=toRad((u.values['amount'+side]??0)*rig.nozzle.deflectionDeg/100);
    const world=v=>v.transformDirection(b['Thruster.'+side].matrixWorld).transformDirection(frame);
    const normal=world(V(0,1,0)), radial=world(V(-Math.sin(angle),0,-Math.cos(angle)));
    const axis=normal.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(radial,Math.sin(tilt)).normalize();
    return [{p,axis,normal,radial}];
  }
  // Compare travel from the parked position, not the local derivative
  // of the nonlinear ramp. At zero use a temporary deflection to find
  // the same representative vane without changing the displayed pose.
  let vane,travel=-1;
  const parked=!u.values[k];
  try {
    if(parked)m.pose({...u,values:{...u.values,[k]:100}});
    for(const name of rig.nozzle.bones){
      const b=m.bones[name+'.'+side],angle=b.rest.angleTo(b.quaternion);
      if(angle>travel+1e-9){travel=angle;vane=b}
    }
  } finally {if(parked)m.pose(u)}
  const p=pivot(m,vane,u.values);
  const axis=V().setComponent('XYZ'.indexOf(rig.nozzle.axis),1)
    .transformDirection(vane.matrixWorld).transformDirection(frame);
  return [{p,axis,plate:partCenter(m,vane)}];
}

// Obtain the axis from the rig itself. One small signed change also covers
// coupled controls, banked airframes and poses with several nonzero angles.
export function guideVectors(m,u,scope,k,sign=1,linked=false){
  if(scope==='item')return itemGuide(m,u,k);
  if(scope!=='body')return [];
  const field=Object.values(controlsFor(u)).flat().find(x=>x[0]===k);
  if(!field)return [];
  if(u.type==='autruche'&&k==='launcher'){
    const path=m.desc.launcher[0],i=Math.min(99,Math.floor(bodyValue(u,field)));
    const turret=m.bones.Turret.matrixWorld,rig=m.rig.matrixWorld;
    const axis=V().fromArray(path[i+1]).sub(V().fromArray(path[i])).transformDirection(turret).transformDirection(rig);
    const carriage=m.bones['Launcher.0'];
    const {box}=m.bodyBoxes.find(({i})=>m.skeleton.bones[i]===carriage);
    const p=box.getCenter(V()).applyMatrix4(carriage.matrixWorld);
    return [{p:p.applyMatrix4(rig),axis,linear:true}];
  }
  if(u.stores?.armR==='smoothbore120'&&m.smooth&&(k==='gun'||k==='gunYaw')){
    // Yaw pivots at the chest pin, elevation at the flexible coupling.
    const up=V(0,0,1).applyQuaternion(m.bones.Chest.getWorldQuaternion(Q()));
    const axis=k==='gunYaw'?up:m.sightLine().axis.cross(up).normalize();
    const pivot=k==='gunYaw'?m.smooth.contact.clone():
      m.smooth.points['Pivot.Bellows'].clone().applyMatrix4(m.smooth.brace.matrixWorld);
    return [{p:pivot.applyMatrix4(m.rig.matrixWorld),
      axis:axis.multiplyScalar(sign).transformDirection(m.rig.matrixWorld),amount:1}];
  }
  if(linked&&k==='directionR')return [...nozzleGuide(m,u,k),...nozzleGuide(m,u,'directionL')];
  if(/^(amount|direction)[LR]$/.test(k))return nozzleGuide(m,u,k);
  const bones=(field[6]?.bone?[field[6].bone]:joints(m,u,k)).map(n=>m.bones[n]).filter(Boolean);
  const before=bones.map(b=>({p:pivot(m,b,u.values),q:b.getWorldQuaternion(Q())}));
  const rigFrame=m.rig.matrixWorld;
  const move={lower:V(0,0,-sign),hipX:V(1,0,0),hipZ:V(0,-1,0),recoil:isTiger(u.type)?V(0,1,0):V(1,0,0)};
  if(k==='recoil') move[k].applyQuaternion(before[0].q);
  if(/^forward/.test(k))move[k]=V(0,-1,0);
  if(/^lift/.test(k))move[k]=V(0,0,1);
  if(/^out/.test(k))move[k]=V(k[3]==='L'?1:-1,0,0);
  if(move[k])return [{p:before[0].p,axis:move[k].transformDirection(rigFrame),linear:true}];
  const value=bodyValue(u,field);
  const values={...u.values,[k]:value+sign*.1};
  let rotations;
  try {
    m.pose({...u,values});
    rotations=bones.map((b,i)=>{
      const {p,q}=before[i],delta=b.getWorldQuaternion(Q()).multiply(q.invert());
      const axis=V(delta.x,delta.y,delta.z).multiplyScalar(delta.w<0?-1:1);
      return {p,amount:axis.lengthSq(),axis:axis.transformDirection(rigFrame)};
    });
  } finally {m.pose(u)}
  return rotations;
}

// Keep the lit exhaust arrows out of the scene used for photos, shadows and thumbnails.
// Render them with the preview camera so length, direction and foreshortening follow the rig.
let jets;
function jetOverlay(){
  const scene=new T.Scene(), key=new T.DirectionalLight(0xfff8df,3.4);
  scene.add(key,new T.HemisphereLight(0xffffff,0x959eb6,1.55));
  const gold=new T.MeshPhongMaterial({color:0xffbb19,emissive:0x552400,specular:0xffebb8,shininess:20});
  const ink=new T.MeshBasicMaterial({color:0x192635,side:T.BackSide});
  const ring=new T.MeshBasicMaterial({color:0x45eeff});
  const shaft=new T.CylinderGeometry(.075,.075,1.54,24);
  const tip=new T.ConeGeometry(.225,.53,32);
  const rim=new T.TorusGeometry(.39,.022,10,48);
  const dot=new T.SphereGeometry(.084,16,12);
  const outlets=Array.from({length:2},()=>{
    const arrow=new T.Group(), mouth=new T.Mesh(rim,ring), mark=new T.Mesh(dot,gold);
    for(const [geometry,y,width] of [[shaft,.77,1.52],[tip,1.79,1.22]]){
      const body=new T.Mesh(geometry,gold),edge=new T.Mesh(geometry,ink);
      edge.scale.set(width,1.05,width);
      body.position.y=edge.position.y=y;
      arrow.add(edge,body);
    }
    const group=new T.Group();
    group.add(arrow,mouth,mark);
    scene.add(group);
    return {group,arrow,mouth,mark};
  });
  return {scene,outlets,key};
}
export function renderJets(renderer,camera,vectors){
  jets??=jetOverlay();
  jets.key.position.set(-4,3,5).applyQuaternion(camera.quaternion);
  jets.outlets.forEach(({group,arrow,mouth,mark},i)=>{
    group.visible=i<vectors.length;
    if(!group.visible)return;
    const {p,axis,normal,radial}=vectors[i];
    group.position.copy(p);
    arrow.quaternion.setFromUnitVectors(V(0,1,0),axis);
    mouth.quaternion.setFromUnitVectors(V(0,0,1),normal);
    mark.position.copy(radial).multiplyScalar(.39);
  });
  const clear=renderer.autoClear;
  renderer.autoClear=false;
  try{
    renderer.clearDepth();
    renderer.render(jets.scene,camera);
  }finally{renderer.autoClear=clear}
}

function line(points,color,tip=false){
  const pairs=points.map(p=>p.map(x=>x.toFixed(1)).join(' '));
  const path='M'+pairs.join(' L');
  let arrow='';
  if(tip){
    const [x,y]=points.at(-1),[x0,y0]=points.at(-2);
    const a=Math.atan2(y-y0,x-x0);
    const l=b=>[x-12*Math.cos(a+b),y-12*Math.sin(a+b)].join(' ');
    arrow='<path d="M'+l(.51)+' L'+x+' '+y+' '+l(-.51)+'Z" fill="'+color+'" stroke="#162330" stroke-width="1.2"/>';
  }
  return '<path d="'+path+'" stroke="#12202e" stroke-width="5.5"/><path d="'+path+
    '" stroke="'+color+'" stroke-width="2.7"/>'+arrow;
}

// Work along the projected axis in CSS pixels. In perspective the two
// projected half lengths differ, especially when looking along the axis.
function screenArrow(x,y,dx,dy,w,h){
  const len=Math.hypot(dx,dy);
  dx/=len; dy/=len;
  const room=(v,d,size)=>Math.abs(d)<1e-6?Infinity:((d>0?size-10:10)-v)/d;
  const distance=sign=>Math.max(0,Math.min(room(x,sign*dx,w),room(y,sign*dy,h)));
  const reach=Math.min(156,Math.max(70,Math.min(w,h)*.22));
  const to=Math.min(reach,distance(1));
  const from=Math.min(2*reach-to,distance(-1));
  return [[x-dx*from,y-dy*from],[x+dx*to,y+dy*to]];
}

export function showAxes(svg,camera,vectors,direction=1,label='') {
  const w=svg.parentElement.clientWidth,h=svg.parentElement.clientHeight;
  const screen=p=>{const v=p.clone().project(camera);return [(v.x+1)*w*.5,(1-v.y)*h*.5]};
  const project=V().setFromMatrixColumn(camera.matrixWorld,1);
  const pixels=Math.max(37,Math.min(75,w*.105,h*.145));
  let paths='';
  for(const {p,axis,linear,plate,position} of vectors){
    const depth=-p.clone().applyMatrix4(camera.matrixWorldInverse).z;
    if(depth<camera.near)continue;
    const [x,y]=screen(p);
    const r=Math.min(depth*.32,2*depth*Math.tan(toRad(camera.fov)/2)*pixels/h);
    const a=axis.clone().multiplyScalar(direction);
    const endpoints=[-1,1].map(s=>screen(p.clone().addScaledVector(a,s*r)));
    const [dx,dy]=endpoints[1].map((v,i)=>v-endpoints[0][i]);
    const apparent=Math.hypot(dx,dy);
    if(position&&apparent>.5){
      paths+=line(screenArrow(x,y,dx,dy,w,h),'#ffd55e',true);
    }else if(apparent>14) paths+=line(endpoints,linear?'#ffd55e':'#4decff',linear);
    else {
      const toward=a.dot(camera.position.clone().sub(p))>0;
      paths+='<circle cx="'+x+'" cy="'+y+'" r="11" stroke="#51f3ff" stroke-width="4"/>';
      if(!toward)for(const s of [-1,1])paths+=line([[x+8,y+s*8],[x-8,y-s*8]],'#ffd55e');
    }
    if(!linear){
      const rel=camera.position.clone().sub(p).normalize();
      let v=plate?plate.clone().sub(p):rel.clone();
      v.addScaledVector(a,-v.dot(a));
      if(v.lengthSq()<.005)v=project.clone().addScaledVector(a,-project.dot(a));
      v.normalize();
      const arc=[];
      for(let i=0;i<=24;i++){
        const d=v.clone().applyAxisAngle(a,(i/24-.5)*2.35);
        arc.push(screen(p.clone().addScaledVector(d,r*.69)));
      }
      if(plate){
        // Tie the arrow to the selected vane, including at a shallow view angle.
        const [px,py]=screen(plate);
        paths+=line([[px,py],arc[12]],'#ffd55e')+
          '<circle cx="'+px+'" cy="'+py+'" r="6" stroke="#172330" stroke-width="2" fill="#ffd55e"/>';
      }
      paths+=line(arc,'#ffd55e',true);
    }
    paths+='<circle cx="'+x+'" cy="'+y+'" r="4.7" fill="#fff" stroke="#162330" stroke-width="2.3"/>';
    if(label){
      const u=x+14,t=y-15;
      paths+='<circle cx="'+u+'" cy="'+t+'" r="10" fill="#152738"/><text x="'+u+'" y="'+(t+4)+
        '" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">'+label+'</text>';
    }
  }
  svg.setAttribute('viewBox','0 0 '+w+' '+h);
  svg.innerHTML=paths;
  svg.style.display=paths?'block':'none';
}
export function clearAxes(svg){
  svg.replaceChildren();
  svg.style.display='none';
}
