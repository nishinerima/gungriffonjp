// UI limits are deliberately separate from authoring and file validation.
// Joint fields use the detailed UI's signs. Saved values use the solver's signs.
const sides=['R','L'];
const type12=t=>t==='highmacs'||t==='vw1';
const tiger=t=>t==='tiger'||t==='sturmtiger';
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const rad=Math.PI/180;

const highmacs={
  lower:[0,.62],hipX:[-.16,.16],forward:[-1.8,1.32],out:[-.21,.8],liftR:[0,.81],liftL:[0,.62],
  hipZLeg:[-12,12],toePitch:[-25,20],thrusterR:[-14,Infinity],
  twistL:[-13,0],swingL:[-4,0],swingR:[-15,0],twistR:[-5,0]
};
const panther={
  lower:[0,.09],hipX:[-.15,.15],out:[-.15,.45],
  foot:[-25,25],forefoot:[-20,0],cover:[0,4]
};
const autruche={
  turret:[-85,85],lower:[-.22,.25],toePitch:[-12,12],claw:[0,40]
};
function candidateRange(unit,key){
  const {type,stores}=unit;
  const side=key.slice(-1);
  const stem=key.replace(/[LR][FB]?$/,'');
  if(type12(type)){
    if(stem==='hipX'&&key!==stem)return;
    if(stem==='hipZ'&&key!==stem)return highmacs.hipZLeg;
    if(type==='vw1'){
      if(key==='lean')return [-8,2];
      if(key==='hipX')return [-.03,.01];
      if(key==='hipZ')return [-.39,.44];
      if(stem==='forward')return side==='R'?[-.32,.27]:[-.44,.39];
      if(stem==='out')return [side==='R'?-.03:-.01,.04];
      if(stem==='knee')return [0,42];
      if(stem==='toePitch')return [-25,40];
      if(key==='twistR')return [-1,0];
      if(key==='swingR')return [-18,0];
      if(stem==='wristY')return side==='R'?[-9,20]:[-20,9];
    }
    if(stores?.armR==='xm813'){
      if(key==='twistR')return [-3,0];
      if(key==='wristR')return [-20,9];
    }
    return highmacs[key]??highmacs[stem];
  }
  if(type==='panther'){
    const gun=(stores?.['arm'+side]??(side==='R'?'gatling':'kem'))==='gatling';
    if(stem==='shoulder')return gun?[-12,29]:[side==='R'?-30:-15,30];
    if(stem==='pod')return [-10,gun?8:10];
    if(stem==='podYaw')return gun?(side==='R'?[-3,5]:[-5,3]):[-16,16];
    return panther[stem];
  }
  if(type==='autruche')return autruche[stem];
  if(tiger(type)){
    const wheels=type==='sturmtiger';
    if(key==='hipX'&&wheels)return [-.19,.19];
    if(key==='hipZ'&&wheels)return [-.27,.28];
    if(stem==='forward')return side==='F'?[-1.1,wheels ? .27:.44]:[wheels?-.28:-.44,1.1];
    if(stem==='out')return [-.55,wheels?(side==='F' ? .19:.21):.38];
    if(stem==='lift')return [0,.75];
    if(stem==='toe'&&!wheels)return [-24,13];
  }
  if(key==='turret'){
    if(type==='m2a3')return [-13,116];
    if(type==='marder2')return [-77,180];
  }
  if(type==='ah64d'&&(key==='rotor'||key==='tail')){
    const angle=unit.values[key]??0;
    return [angle,angle];
  }
}

export function manualRange(unit,field){
  const [key,,min,max,,,meta]=field;
  const [lo,hi]=meta?.normal??[min,max];
  const range=candidateRange(unit,key);
  return range?[Math.max(lo,range[0]),Math.min(hi,range[1])]:[lo,hi];
}

function pin(b){
  return b.position.clone().setFromMatrixPosition(b.matrixWorld);
}
function facePin(b,target){
  const q=b.getWorldQuaternion(b.quaternion.clone());
  const dir=pin(target).sub(pin(b)).normalize();
  const axis=dir.clone().set(0,1,0).applyQuaternion(q);
  q.premultiply(q.clone().setFromUnitVectors(axis,dir));
  b.quaternion.copy(b.parent.getWorldQuaternion(q.clone()).invert().multiply(q));
}

// A shortened rod must still end inside its sleeve. Only its longitudinal
// scale changes. Both trunnions and the outer sleeve stay on their pins.
function fitRod(rod,barrel,rodLength,sleeve,overlap,pose){
  const d=pin(rod).distanceTo(pin(barrel));
  const length=clamp(rodLength,Math.max(.001,d-sleeve+overlap),Math.max(.001,d-overlap));
  // A previous non-uniform scale affects quaternion extraction at machine
  // precision. Rebuild from the authored frame to make reloads deterministic.
  if(rod.scale.y!==1||length!==rodLength){
    rod.scale.y=1;
    rod.quaternion.copy(rod.rest);
    const delta=pose?.[rod.name];
    if(delta)rod.quaternion.multiply(rod.quaternion.clone().fromArray(delta,3).normalize());
    rod.updateMatrixWorld(true);
    facePin(rod,barrel);
  }
  rod.scale.y=length/rodLength;
  rod.updateMatrixWorld(true);
}
function heel(b,s,pose){
  const rod=b['HeelRod.'+s], barrel=b['HeelBarrel.'+s], lever=b['CalfLever.'+s];
  const max=.490+.417-.020;
  if(pin(rod).distanceTo(pin(barrel))>max){
    // Move the existing arm towards the heel first. The authored kneeling
    // seat already uses the full 28 degrees and must not be rotated twice.
    const local=pin(rod).applyMatrix4(lever.parent.matrixWorld.clone().invert()).sub(lever.position);
    const q=lever.rest.clone().invert().multiply(lever.quaternion);
    const start=clamp(-2*Math.atan2(q.x,q.w),0,28*rad);
    const x=local.clone().set(1,0,0);
    const at=angle=>barrel.position.clone().applyAxisAngle(x,-angle).applyQuaternion(lever.rest);
    let lo=start,hi=28*rad;
    if(at(hi).distanceTo(local)<at(lo).distanceTo(local)){
      for(let i=0;i<15;i++){
        const mid=(lo+hi)/2;
        if(at(mid).distanceTo(local)>max)lo=mid;
        else hi=mid;
      }
      lever.quaternion.copy(lever.rest);
      lever.rotateX(-hi);
      lever.updateMatrixWorld(true);
      facePin(rod,barrel);
      facePin(barrel,rod);
      barrel.updateMatrixWorld(true);
    }
  }
  fitRod(rod,barrel,.490,.417,.020,pose);
}
export function followMechanisms(model,unit){
  const b=model.bones;
  if(type12(unit.type))for(const s of sides){
    if(unit.type==='highmacs')heel(b,s,model.desc.poses[unit.pose]);
    else{
      fitRod(b['HeelRod.'+s],b['HeelBarrel.'+s],.847,.376,.020);
      // The early nozzles have rigid piston tips. The later ones already
      // have a second, weighted tip joint and must not be extended twice.
      for(let i=0;i<3;i++){
        const id='Jet'+i;
        fitRod(b[id+'Rod.'+s],b[id+'Barrel.'+s],[.103,.126,.098][i],[.072,.049,.077][i],.006);
      }
    }
  }
  if(unit.type==='autruche')for(const s of sides){
    fitRod(b['Rod.Heel.'+s],b['Barrel.Heel.'+s],.369,.481,.012);
  }
}

// Rigid contact surfaces only. Cache each unique vertex in its joint's frame,
// not a bounding box that moves through solid ground when a foot is inclined.
const soles=new WeakMap();
function surfaces(model){
  const mesh=model.meshes.body.mesh,geometry=mesh.geometry;
  let groups=soles.get(geometry);
  if(groups)return groups;
  const air=model.type==='ah64d'||model.type==='rah66';
  const {skinIndex,skinWeight,position}=geometry.attributes;
  const {bones,boneInverses}=model.skeleton;
  const targets=bones.map((bone,i)=>{
    if(!air&&!(tiger(model.type)&&bone.name==='Body')&&!/^(?:Knee\.R$|Ankle[._]|Toe[._]|Forefoot_|Foot_|Wheel_|WheelHousing_|RearWheel|FrontWheel|Claw\.|Flap\w+_)/.test(bone.name))return;
    return {name:bone.name,side:bone.name.split(/[._]/).pop(),pts:[],local:boneInverses[i].clone().multiply(mesh.bindMatrix)};
  });
  const p=mesh.position.clone(),seen=new Uint8Array(position.count);
  for(const i of geometry.index.array){
    if(seen[i])continue;
    seen[i]=1;
    const part=targets[skinIndex.getX(i)];
    if(!part||skinWeight.getX(i)<.99999)continue;
    p.fromBufferAttribute(position,i).applyMatrix4(part.local);
    part.pts.push(p.x,p.y,p.z);
  }
  groups=targets.filter(part=>part?.pts.length);
  for(const part of groups)part.pts=new Float32Array(part.pts);
  soles.set(geometry,groups);
  return groups;
}
function lowPoints(model,unit){
  const result={},matrix=model.rig.matrixWorld.clone();
  const feet=type12(model.type)?{
    R:[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity],
    L:[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
  }:null;
  for(const {name,side,pts} of surfaces(model)){
    const e=matrix.multiplyMatrices(model.rig.matrixWorld,model.bones[name].matrixWorld).elements;
    let y=Infinity;
    const kneel=unit.type==='highmacs'&&unit.pose==='kneel';
    if(name==='Knee.R'&&!kneel)continue;
    const bounds=name==='Knee.R'?null:feet?.[side],r=model.bones[name].matrixWorld.elements;
    for(let i=0;i<pts.length;i+=3){
      const x0=pts[i],y0=pts[i+1],z0=pts[i+2];
      y=Math.min(y,e[1]*x0+e[5]*y0+e[9]*z0);
      if(bounds)for(let a=0;a<3;a++){
        const p=r[a]*x0+r[a+4]*y0+r[a+8]*z0+r[a+12];
        bounds[a]=Math.min(bounds[a],p);
        bounds[a+3]=Math.max(bounds[a+3],p);
      }
    }
    // Only the folded front wheel on the kneeling right leg has an
    // authored 184 mm exception. Never extend that clearance to the toe.
    const relief=kneel&&name==='FrontWheel.R' ? .1841 : 0;
    result[side]=Math.min(result[side]??Infinity,y+e[13]+relief);
  }
  return {levels:result,feet};
}
// First outer shin/turret contact changes with knee flexion. Interpolate
// between measured stops in the rig's local X angles (degrees).
const thighStops=[[-50,54],[-40,50],[-30,46],[-20,43],[-10,40],[0,39],
  [10,38],[20,37],[30,36],[40,39],[50,46],[60,57]];
function autrucheHipLimit(knee){
  for(let i=1;i<thighStops.length;i++){
    const [x,y]=thighStops[i];
    if(knee<=x){
      const [a,b]=thighStops[i-1];
      return b+(y-b)*Math.max(0,(knee-a)/(x-a));
    }
  }
  return 57;
}
function checkPose(model,unit){
  model.pose(unit);
  const b=model.bones,{type}=unit,{levels,feet}=lowPoints(model,unit);
  const check={error:(model.leg?.error??0)-.001};
  for(const [side,y] of Object.entries(levels))check['floor'+side]=-y-.001;
  if(type12(type)){
    // A raised foot can pass in front of its partner. Stop the inward
    // swing only while their projections overlap on all three axes.
    check.cross=Math.min(...[0,1,2].map(i=>Math.min(feet.R[i+3]-feet.L[i],feet.L[i+3]-feet.R[i])));
    for(const s of sides){
      const foot=pin(b['Ankle.'+s]);
      check['side'+s]=.08-(foot.x-pin(b.Body).x)*(s==='L'?1:-1);
      check['rise'+s]=foot.z-pin(b['Hip.'+s]).z+.1;
      const rod=b['HeelRod.'+s];
      if(type==='highmacs')check['rod'+s]=rod.scale.y-1.001;
    }
    if(model.meshes['armR-smoothbore120']?.mesh.visible){
      const muzzle=model.sightLine().origin.applyMatrix4(model.rig.matrixWorld);
      check.bore=.1-muzzle.y;
    }
  }
  // The position solver may fold farther than the independent joint
  // stops. Reject only a new increase in overtravel. Unedited authored
  // positions and angles captured from a running step remain valid.
  if(type==='panther'||type==='autruche'){
    const panther=type==='panther';
    const localX=bone=>{
      const q=bone.rest.clone().invert().multiply(bone.quaternion);
      return Math.atan2(2*(q.x*q.w-q.y*q.z),1-2*(q.x*q.x+q.y*q.y))/rad;
    };
    if(panther)check.drop=model.leg.drop-.44;
    for(const s of sides){
      const suffix=panther?'_'+s:s==='R'?'.L':'.R';
      const hip=localX(b[(panther?'Thigh':'Hip')+suffix]);
      const knee=localX(b[(panther?'Shin':'Knee')+suffix]);
      const ankle=localX(b['Ankle'+suffix]);
      // A straight shin reaches the upper hull sooner than a bent one.
      check['thigh'+s]=panther?Math.max(-105-hip,-55-1.1*knee-hip,hip-65):
        Math.max(-55-hip,hip-autrucheHipLimit(knee));
      check['bend'+s]=panther?Math.max(-knee,knee-125):Math.max(-50-knee,knee-65);
      // Keep the manual joint editor independent. The position solver
      // needs the -52° return stroke, but the heel hits the shin at +50°.
      const direct=unit.values['legKnee'+s]!==undefined;
      check['ankle'+s]=!panther?Math.abs(ankle)-12:direct?
        Math.max(-85-ankle,ankle-70):Math.max(-55-ankle,ankle-35);
    }
  }
  if(type==='autruche'){
    for(const s of sides){
      const d=pin(b['Rod.Heel.'+s]).distanceTo(pin(b['Barrel.Heel.'+s]));
      check['heel'+s]=Math.max(.585-d,d-.790);
    }
  }
  return check;
}

// Old lifts and baked steps have their own foot paths. Mark only the
// edited leg before committing values, just as in the dry run below.
export function applyLegEdit(unit,changes){
  if(unit.type!=='panther'&&unit.type!=='autruche')return;
  for(const s of sides){
    const lift=('lift'+s) in changes;
    if(unit.type==='panther'&&(lift||('toePitch'+s) in changes))delete unit.values['toeFlex'+s];
    if(!lift&&!('toePitch'+s in changes)&&!('forward'+s in changes))continue;
    if(unit.type==='panther'){
      if(unit.gait)unit.values['liftBase'+s]??=unit.values['lift'+s]??0;
      unit.values['legReach'+s]=2;
    }else if(unit.pose!=='step')unit.values['legReach'+s]=1;
  }
}

export function constrainPose(model,unit,changes,controls,onFloorStop){
  const fields=Object.values(controls).flat();
  const start={},delta={},steps={};
  for(const field of fields){
    const [k,,,,,,meta]=field;
    if(!Object.hasOwn(changes,k)||!Number.isFinite(changes[k]))continue;
    const [min,max]=manualRange(unit,field);
    const [lo,hi]=meta?.sign===-1?[-max,-min]:[min,max];
    const current=unit.values[k]??meta?.initial??0;
    // A copied run frame can legitimately be outside the static range.
    // Permit travel towards it without snapping on the first mouse event.
    const next=clamp(changes[k],Math.min(lo,current),Math.max(hi,current));
    if(next!==current){start[k]=current;delta[k]=next;steps[k]=field[4]}
  }
  if(!Object.keys(delta).length)return {};
  // Keep yaw independent of the suspension and ground checks. The Tigers
  // also preserve their full elevation range through the whole traverse.
  const free={};
  for(const k of tiger(unit.type)?['turret','gun']:['turn']){
    if(k in delta){free[k]=delta[k];delete start[k]}
  }
  if(!model||!Object.keys(start).some(k=>/^(lean|lower|hip|knee|ankle|toe|forefoot|lift|foot|out|forward|claw|gun|flight|bank|rotor|tail|leg)/.test(k)))return delta;
  const before=checkPose(model,{...unit,values:{...unit.values,...free}});
  let blockedBy;
  const safe=values=>{
    const proposed={...unit.values};
    applyLegEdit({...unit,values:proposed},values);
    Object.assign(proposed,values);
    const result=checkPose(model,{...unit,values:proposed});
    for(const k in result){
      if(result[k]<=Math.max(0,before[k]??0)+1e-7)continue;
      blockedBy=k;
      return false;
    }
    return true;
  };
  try{
    if(safe(delta))return delta;
    // Find the last reachable value, leaving all unrelated axes alone.
    let lo=0,hi=1,accepted=free;
    for(let i=0;i<12;i++){
      const t=(lo+hi)/2,next={...free};
      for(const k in start){
        const step=steps[k],distance=delta[k]-start[k];
        const amount=Math.trunc(distance*t/step)*step;
        if(amount)next[k]=start[k]+amount;
      }
      if(safe(next)){lo=t;accepted=next}
      else hi=t;
    }
    if(onFloorStop&&!Object.keys(accepted).length&&blockedBy?.startsWith('floor'))onFloorStop();
    return accepted;
  }finally{model.pose(unit)}
}
