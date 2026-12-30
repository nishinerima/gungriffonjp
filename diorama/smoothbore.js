import * as T from '/diorama/assets/vendor/three.module.min.js';

import rig from '/diorama/assets/models/highmacs-rig.js?v=18.46';
const rad = Math.PI/180;
const V = (...args)=>new T.Vector3(...args);
const X=V(1,0,0), Z=V(0,0,1);
const around=(axis,degrees)=>new T.Quaternion().setFromAxisAngle(axis,degrees*rad);

export const carriesGun=u=>u.type==='highmacs'&&u.stores?.armR==='smoothbore120';
export const carryYaw=0;
export const gunPitch=['gun','上下',-17,18,.1,'°'];
export const gunYaw=['gunYaw','左右',-5,5,.1,'°'];

// The GLB has its own rest frame (right grip at the origin). Bind the four
// bones there, then parent the assembly under Chest, outside the pose reset.
export function gunRig(){
  const [root,brace,support,bellows]=['Smoothbore','Brace','Foregrip','Bellows'].map(name=>{
    const bone=new T.Bone();
    bone.name=name;
    return bone;
  });
  root.add(brace,support);
  brace.add(bellows);
  return {root,brace,support,bellows,contact:V(),bones:[root,brace,support,bellows]};
}

// The grip runs from the little finger to the index finger. The centre is
// between the two middle knuckles and the opposing thumb, in wrist space.
function hand(b,side){
  const bone=name=>b[name+'.'+side];
  const wrist=bone('Wrist'), inv=wrist.matrixWorld.clone().invert();
  const at=name=>V().setFromMatrixPosition(bone(name).matrixWorld).applyMatrix4(inv);
  const up=at('Finger1_1').sub(at('Finger4_1')).normalize();
  const middle=at('Finger2_2').lerp(at('Finger3_2'),.5), thumb=at('Thumb_3');
  const centre=thumb.addScaledVector(up,middle.clone().sub(thumb).dot(up)).lerp(middle,.5);
  // Leave a slot for the supports between the curved fingertips and the grip.
  // Rotate around the hand's knuckle axis, expressed in each phalanx's parent.
  const fingers=[];
  const grip=(stem,angles)=>{
    const axis=up.clone(),q=new T.Quaternion();
    for(const [i,[rest,knee=rest,run=rest]] of angles.entries()){
      const joint=bone(stem+'_'+(i+1));
      if(rest||knee||run)fingers.push({joint,axis:axis.clone(),rest,knee,run});
      axis.applyQuaternion(q.copy(joint.rest).invert());
    }
  };
  // Knuckle, middle and distal joints in degrees for standing, kneeling and running.
  // The opposing thumb closes above the index without crossing the grip.
  if(side==='R'){
    grip('Thumb',[[8],[-23.29,-23.68,-24.54],[-10]]);
    grip('Finger1',[[3],[-4],[4.51,4.75,5.19]]);
    grip('Finger2',[[9],[3],[9.79,10.11,10.20]]);
    grip('Finger3',[[10],[1],[7,7.12,6.59]]);
    grip('Finger4',[[7],[-11],[-2.64,-2.70,-3.05]]);
  }else{
    grip('Thumb',[[0],[7.71,8.32,10.76],[10]]);
    grip('Finger1',[[0],[4],[-7.32,-5.77,-8.38]]);
    grip('Finger2',[[-9],[-3],[-11.72,-13.13,-11.75]]);
    grip('Finger3',[[-10],[-6],[-4.69,-2.70,-3.93]]);
    grip('Finger4',[[-11],[16],[-3.02,-1,-2.17]]);
  }
  return {shoulder:bone('Shoulder'),elbow:bone('Elbow'),wrist,centre,
    up,fingers,right:side==='R',align:new T.Quaternion().setFromUnitVectors(up,Z)};
}

// Solve the forward chain, retaining the right palm's own bind rotation.
// The shoulder and elbow pins each travel in their own YZ plane.
function reach(arm,target,tilt,handle,step,run,aim){
  const axis=Z.clone().applyQuaternion(handle);
  const {shoulder,elbow,wrist,centre,up:palm}=arm;
  const {Shoulder,Elbow}=rig.joints;
  const slide=(joint,a)=>joint.pivot.travelM*T.MathUtils.smoothstep(a/rad,...joint.pivot.forwardDeg);
  const place=(bone,a,d)=>bone.position.copy(bone.origin).add(V(0,d*(Math.cos(a)-1),-d*Math.sin(a)));
  const end=V(), goal=V(), euler=new T.Euler(0,0,0,'ZYX');
  let a=20*rad,b=35*rad,z=0;
  const q=new T.Quaternion(),up=V();
  for(let i=0;i<60;i++){
    q.setFromEuler(euler.set(-a,tilt,z)).multiply(around(X,-b/rad)).multiply(wrist.rest).invert();
    up.copy(axis).applyQuaternion(q);
    const wx=T.MathUtils.clamp(Math.atan2(palm.y*up.z-palm.z*up.y,palm.y*up.y+palm.z*up.z),-20*rad,20*rad);
    const wz=T.MathUtils.clamp(Math.asin(up.x)-Math.asin(palm.x),-17*rad,17*rad);
    wrist.quaternion.copy(wrist.rest).multiply(q.setFromEuler(euler.set(wx,0,wz)));
    place(shoulder,a,slide(Shoulder,a));
    goal.copy(target).sub(shoulder.position);
    end.copy(centre).applyQuaternion(wrist.quaternion).add(wrist.origin);
    const d=slide(Elbow,b);
    const x=(elbow.origin.x+end.x+goal.z*Math.sin(tilt))/Math.cos(tilt);
    const height=goal.z*Math.cos(tilt)+x*Math.sin(tilt);
    const y=-Math.sqrt(Math.max(0,goal.x**2+goal.y**2-x*x));
    z=Math.atan2(goal.y,goal.x)-Math.atan2(y,x);
    // The sliding elbow contributes a fixed offset and a rotating offset.
    // The cosine rule then gives the forward-bending solution in this plane.
    const ay=elbow.origin.y-d,az=elbow.origin.z,by=end.y+d,bz=end.z;
    const aa=ay*ay+az*az,bb=by*by+bz*bz;
    const cos=(y*y+height**2-aa-bb)/(2*Math.sqrt(aa*bb));
    const nextB=Math.max(0,Math.acos(T.MathUtils.clamp(cos,-1,1))+Math.atan2(bz,by)-Math.atan2(az,ay));
    const u=ay+by*Math.cos(nextB)+bz*Math.sin(nextB);
    const v=az+bz*Math.cos(nextB)-by*Math.sin(nextB);
    const nextA=Math.atan2(v,u)-Math.atan2(height,y);
    const error=Math.abs(nextB-b)+Math.abs(nextA-a);
    a=nextA;b=nextB;
    if(error<1e-7)break;
  }
  place(shoulder,a,slide(Shoulder,a));
  place(elbow,b,slide(Elbow,b));
  elbow.quaternion.setFromAxisAngle(X,-b);
  shoulder.quaternion.setFromEuler(euler.set(-a,tilt,z));
  // Express the grip frame in the palm. The beam turns past the little
  // finger even when the two axes are nearly parallel.
  const frame=shoulder.quaternion.clone().multiply(elbow.quaternion).multiply(wrist.quaternion)
    .invert().multiply(handle).premultiply(arm.align);
  const edge=X.clone().applyQuaternion(frame), rod=Z.clone().applyQuaternion(frame);
  const right=arm.right;
  const blend=(rest,knee,moving)=>rest+(knee-rest)*step+(moving-rest)*run;
  // Zero-aim frames of the standard, raised-knee and running holds.
  const twist=Math.atan2(edge.y,edge.x)/rad;
  const turn=twist-(right?blend(-28.36,-30.09,-29.95):blend(4.89,-4.92,5.93));
  const lean=rod.y-(right?blend(.0019,.0024,.0033):blend(0,-.002,-.005));
  // Local change in finger closure per degree of twist and per unit
  // fore-aft tilt, measured at the two edges of the horizontal sight range.
  const thumb=right?-.13*turn+35*lean:-.18*turn+54*lean;
  const middle=right ? .024*turn-16*lean-.07*turn*run : .08*turn-21*lean+run*Math.min(0,turn)*.115;
  // The lowered beam now needs only a small release at the little fingertip.
  const clearance=right ? Math.max(0,lean-.01)*7.5+Math.max(0,-turn)*.15 : Math.max(0,twist-6)*.085;
  const weight=aim*T.MathUtils.smoothstep(Math.abs(turn)+Math.abs(lean)*30,.035,.32);
  for(const {joint,axis,rest,knee,run:moving} of arm.fingers){
    const offset=joint.name.startsWith('Thumb_2') ? .26-thumb :
      joint.name.startsWith('Finger2_1') ? middle-.16 :
      joint.name.startsWith('Finger4_3') ? -clearance : 0;
    const angle=blend(rest,knee,moving)+(right?1:-1)*weight*T.MathUtils.clamp(offset,-16,12);
    joint.quaternion.setFromAxisAngle(axis,angle*rad).multiply(joint.rest);
  }
}

function swing(bone,pivot,socket,degrees){
  bone.quaternion.setFromAxisAngle(Z,degrees*rad);
  bone.position.copy(pivot).sub(pivot.clone().applyQuaternion(bone.quaternion));
  return socket.clone().applyQuaternion(bone.quaternion).add(bone.position);
}

export function holdGun(gun,b,data,unit,yawOffset=0){
  const v=unit.values;
  const {root,brace,support,bellows}=gun;
  if(!gun.points){
    gun.points=Object.fromEntries(Object.entries(data.contacts).map(([k,p])=>[k,V(...p)]));
    gun.right=hand(b,'R');
    gun.left=hand(b,'L');
    gun.muzzle=V(...data.groups[0].muzzle);
  }
  const p=gun.points, yaw=(v.gunYaw??0)+yawOffset, pitch=v.gun??v.stepGun??0;
  const run=unit.gait==='run'?1:0;
  const high=unit.pose==='kneel'||unit.pose==='land'?1:T.MathUtils.smoothstep(v.forwardL??0,1.05,1.5);
  const step=high*(1-run);
  const up=T.MathUtils.smoothstep(pitch,0,17),down=T.MathUtils.smoothstep(-pitch,0,17);
  const room=1-T.MathUtils.smoothstep(Math.abs(yaw),0,5);
  // On the raised-knee poses turn both attachment pivots to keep
  // the beam in front of the knee at horizontal traverse.
  const clear=1-T.MathUtils.smoothstep(Math.abs(pitch),0,2);
  const lift=step*(1-up)*(1-down);
  // At high elevation, traverse both pivots together so the wrists
  // need less extension. The level and running holds stay unchanged.
  const raised=T.MathUtils.smoothstep(pitch,12,17);
  const traverse=yaw*raised;
  const swingR=lift*T.MathUtils.lerp(7*room,7-yaw*(yaw<0 ? 2.25 : 1.1),clear)+(7-yaw*.6)*down-traverse-3*raised;
  const swingL=lift*T.MathUtils.lerp(-2.25*room,-2.25-yaw*(yaw<0 ? 1.24 : .75),clear)+(-1.5-.62*yaw)*down-traverse;
  const left=swing(support,p['Pivot.Hand.L'],p['Socket.Hand.L'],swingL);
  const q=root.quaternion.setFromEuler(new T.Euler(-pitch*rad,0,(carryYaw+yaw)*rad,'ZXY'));
  // The jaw itself bears on the sloping chest skin. Only the jaw yaws
  // about its normal. The boot flexes without canting the gun.
  const flex=p['Pivot.Bellows'];
  const chest=swing(brace,p['Pivot.Chest'],flex??p['Socket.Chest'],swingR);
  if(flex){
    const level=around(V(0,.1627,1).normalize(),carryYaw+yaw+swingR);
    bellows.quaternion.copy(q).multiply(brace.quaternion).invert().multiply(level);
    bellows.position.copy(flex).sub(flex.clone().applyQuaternion(bellows.quaternion));
    chest.add(p['Socket.Chest'].clone().sub(flex)
      .applyQuaternion(bellows.quaternion).applyQuaternion(brace.quaternion));
  }
  // The exported chest skin sits up to 1.13 mm above the source plane.
  const seat=V(0,-2.400,.6688);
  root.position.copy(seat).sub(chest.applyQuaternion(q));
  gun.contact.copy(seat).applyMatrix4(b.Chest.matrixWorld);
  // Use the horizontal calibration near the carried elevation only. At
  // steep depression, extrapolating it would close the thumb over the index.
  const aim=T.MathUtils.smoothstep(Math.abs(yaw),0,.1)*
    (1-T.MathUtils.smoothstep(Math.abs(pitch-12*run),0,6));
  const handle=around(X,9);
  reach(gun.right,root.position,7*run*(1-down)*rad,q.clone().multiply(handle),step,run,aim);
  reach(gun.left,left.applyQuaternion(q).add(root.position),-(5*step+7*run)*rad,
    q.clone().multiply(support.quaternion).multiply(handle),step,run,aim);
}

export function gunSight({root,muzzle}){
  return {origin:muzzle.clone().applyMatrix4(root.matrixWorld),
    axis:V(0,-1,0).transformDirection(root.matrixWorld)};
}
