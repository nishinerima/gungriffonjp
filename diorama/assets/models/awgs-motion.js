// Generated from modeling/motion. Edit the source, then run build.mjs --write.
// Runtime 10. No DOM, filesystem, renderer or application state is required.
export const runtimeVersion = 10;
export const wave=x=>Math.sin(2*Math.PI*x);
export const cycle=x=>x-Math.floor(x);
export function footAt(t,stance){
  // Relative to a fixed travelling speed the planted foot moves aft.
  // The swing eases through lift-off and heel strike.
  if(t<stance)return {forward:1-2*t/stance,lift:0,pitch:0};
  const s=(t-stance)/(1-stance), rise=Math.sin(Math.PI*s)**2;
  const edge=(1-stance)/stance;
  return {forward:-1+2*s*s*(3-2*s)-2*edge*s*(1-s)*(1-2*s),
    lift:rise,pitch:rise*(1-1.48*s)};
}

export function ease(start,end,t){
  const x=Math.max(0,Math.min(1,(t-start)/(end-start)));
  return x*x*(3-2*x);
}
export function rollingFrame(unit,t,overrides,values){
  for(const [k,value] of Object.entries(unit.values))
    if(/^(turn|head|turret|gun|sight|hatch|recoil|arm|twist|swing|elbow|wrist|wing|rudder|flap|stub|upper|rear|direction|amount)/.test(k))values[k]=value;
  return {...unit,pose:'step',gait:'roll',rollPhase:t,height:0,values:{...values,...overrides}};
}
export function strideFrame(unit,v,range,overrides,running=false){
  // Keep the currently aimed turret, optics, wings and stores. Only pose
  // fields on this rig may enter a saved frame. Leg angles are solved afresh.
  for (const [key,value] of Object.entries(unit.values)) {
    if (key in range && !(key in v) && !/^(hip[XYZ]|knee|ankle[XYZ]|toe)[LR]$/.test(key)) v[key]=value;
  }
  if(overrides)for(const [key,value] of Object.entries(overrides))if(key in range)v[key]=value;
  for(const key of Object.keys(v)){
    const [min,max]=range[key];
    v[key]=Math.max(min,Math.min(max,v[key]));
  }
  const frame={...unit,pose:'step',height:unit.pose==='jump'||unit.pose==='flight'?0:unit.height,values:v};
  delete frame.rollPhase;
  if(running)frame.gait='run';
  else if(frame.gait==='roll'||frame.gait==='run')delete frame.gait;
  return frame;
}

// The leading hip follows the feet, including heel strike. The shoulder
// on the other side reaches forward a little later, before the next strike.
export function runYaw(v,t,panther){
  const stride=v.forwardR-v.forwardL,step=cycle(2*t)*.5;
  const swing=panther?.42+.58*ramp(.11,.34,step)*ramp(.50,.34,step):
    .17+.83*ramp(.09,.325,step)*ramp(.465,.35,step);
  return 5*swing*stride/Math.hypot(stride,2);
}

export function runChest(t,panther){
  return panther?3.5*wave(t-.13):4*wave(t-.17);
}

export function ramp(start,end,t){
  const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
  return u*u*u*(10+u*(-15+6*u));
}

// Old scenes and ordinary foot edits derive the joint angle from the
// raised ankle. The toe straightens as the whole foot points down.
export function pantherFlex(lift,pitch,run){
  const bend=6*ease(0,.12,lift)+4*ease(.12,.65,lift);
  return -bend*(run?1-ease(60,88,pitch):1);
}

// Position of the loaded edge relative to the ankle. The toe hinge is
// splayed, so flexion also changes the lateral distance to the contact.
function pushOff(sole,side,cfg,phase,stance){
  const {preload}=sole, {edge,sin,cos,gap}=sole[side];
  const s=1+(phase-stance)*cfg.period/cfg.pushSeconds;
  const rest=preload*ramp(-.6,0,s);
  if(s<=0)return {forward:0,lift:0,out:0,pitch:0,flex:rest};
  const rad=Math.PI/180;
  // Keep some roll velocity at release. The toe begins to unbend before
  // contact ends, while the ankle is still turning down.
  const pitch=cfg.pushAngle*(ramp(0,1,s)+(cfg.releaseSlope??.34)*s*s*s*(-4+7*s-3*s*s));
  const bend=cfg.toeBend ? cfg.toeBend*ramp(0,1,s) : .72*pitch;
  const flex=rest-bend+1.2*ramp(.82,1.18,s);
  const q=pitch*rad,p=preload*rad,r=flex*rad;
  const shift=(k,t)=>sin[k]*Math.sin(t)+cos[k]*(Math.cos(t)-1);
  const f=edge[0]+shift(0,r),d=edge[1]+shift(1,r);
  const forward=edge[0]+shift(0,p)-f*Math.cos(q)+d*Math.sin(q);
  const lift=f*Math.sin(q)+d*Math.cos(q)-edge[1]-shift(1,p)-gap*ramp(0,2,pitch);
  return {forward,lift,out:shift(2,r)-shift(2,p),pitch,flex};
}
// Heel strike precedes the flat part of stance. The rear wheel rolls
// onto the adjacent facet as the foot levels out.
function heelStrike(heel,strike,seconds){
  const [back,down,gap]=heel;
  const u=Math.min(1,seconds/strike.flatSeconds);
  const pitch=strike.pitch*(1-ramp(0,1,u)-strike.slope*u*(1-u)**3*(1+3*u));
  const flex=strike.flex*(1-ramp(0,strike.toeSeconds,seconds));
  const q=-pitch*Math.PI/180,s=Math.sin(q),c=Math.cos(q)-1;
  return {forward:back*c-down*s,lift:back*s+down*c-gap*ramp(0,1,-pitch),
    pitch,flex,out:0};
}
// Match the incoming ankle velocity and acceleration to the rotation
// about the stationary heel. The angular acceleration at impact is zero.
function heelTangent(heel,cfg){
  const [back,down]=heel, strike=cfg.heelStrike;
  const foot=heelStrike(heel,strike,0);
  const w=-strike.pitch*strike.slope*cfg.period/strike.flatSeconds;
  const rad=w*Math.PI/180, q=-strike.pitch*Math.PI/180;
  const x=back*Math.cos(q)-down*Math.sin(q), z=back*Math.sin(q)+down*Math.cos(q);
  foot.rate=[0,z*rad,-x*rad,w,0];
  foot.accel=[0,-x*rad*rad,-z*rad*rad,0,0];
  return foot;
}
function type12Foot(sole,side,cfg,step,phase,stance,run){
  const span=step*cfg.span, landing=run?cfg.landingM:span, velocity=-(span+landing)/stance;
  if(phase<=stance){
    const elapsed=phase*cfg.period;
    const foot=pushOff(sole,side,cfg,phase,stance);
    if(run&&elapsed<cfg.heelStrike.toeSeconds){
      // Keep the rear-wheel contact while the heel levels out.
      const heel=heelStrike(sole[side].heel,cfg.heelStrike,elapsed);
      foot.forward+=heel.forward;
      foot.lift+=heel.lift;
      foot.pitch+=heel.pitch;
      foot.flex+=heel.flex;
    }
    foot.forward+=landing+velocity*phase;
    return foot;
  }
  const end=pushOff(sole,side,cfg,stance,stance);
  // Match first and second derivatives at the actual release phase.
  const eps=1e-5, before=pushOff(sole,side,cfg,stance-eps,stance);
  const earlier=pushOff(sole,side,cfg,stance-2*eps,stance);
  const accel=k=>(end[k]-2*before[k]+earlier[k])/(eps*eps);
  const rate=k=>(3*end[k]-4*before[k]+earlier[k])/(2*eps);
  if(run){
    const foot=runningFoot(phase,stance,span,cfg.swingPath,
      [stance,-span+end.forward,end.lift,end.pitch,end.flex-sole.preload],
      [0,velocity+rate('forward'),rate('lift'),rate('pitch'),rate('flex')],
      [0,accel('forward'),accel('lift'),accel('pitch'),accel('flex')],
      cfg.landingM,heelTangent(sole[side].heel,cfg));
    foot.flex+=sole.preload*(1-ramp(stance,stance+.12,phase));
    foot.out=(end.out+(phase-stance)*rate('out'))*(1-ramp(stance,stance+.1,phase));
    return foot;
  }
  // Keep the original walk in mid-swing. Match its end tangents to
  // stance, with zero extra acceleration as the foot leaves or lands.
  const swing=footAt(phase,stance),u=(phase-stance)/(1-stance);
  const blend=1-Math.max(0,1-Math.min(u,1-u)/.24)**3;
  const tangent=u<.5?-span+velocity*(phase-stance):span+velocity*(phase-1);
  const dt=phase-stance,fade=1-ramp(0,.46,u);
  const release=k=>fade*(end[k]+dt*(rate(k)+.5*dt*accel(k))*(1-ramp(0,.24,u)));
  return {forward:tangent+(span*swing.forward-tangent)*blend+release('forward'),
    lift:step*cfg.lift*swing.lift*blend+release('lift'),
    pitch:cfg.toe*swing.pitch*Math.min(1,step/1.3)*blend+release('pitch'),
    out:release('out'),spread:swing.lift*blend,
    flex:release('flex')+3*ramp(0,.35,u)-8*ramp(.35,.7,u)+5*ramp(.7,1,u)};
}

// Locomotion uses a normalized full left/right cycle, not elapsed seconds.
// Positive "lean" rotates the complete body. There is no waist pitch channel.
export function sampleBiped(profile, unit, gait, t, overrides, range, scale=1) {
  const { poses, stepM: step, motions } = profile;
  const cfg = motions[gait];
  if (!cfg || !Number.isFinite(t) || t < 0 || t > 1) throw new RangeError('motion or phase');
  if (gait === 'roll') {
    const values = {...poses[cfg.pose][1],footL:cfg.footL,footR:cfg.footR};
    values.lower += cfg.vibration.reduce((sum,[a,n])=>sum+a*wave(t*n),0);
    return rollingFrame(unit,t,overrides,values);
  }
  const run = gait === 'run', span = step*cfg.span;
  // Keep real ground speed and cadence independent of the export scale.
  // Phase zero is heel strike. The toe stays down until the hip
  // passes it. Preserve the body rhythm when extending the push.
  const travel = run ? cfg.speedMps*cfg.period : 0;
  const stance = run ? (cfg.landingM+span)*scale/travel : cfg.stance;
  const mid = run ? cfg.compressionM*scale/travel : stance/2;
  if(run && !(stance>0 && stance<cfg.swingPath[0][0] && cfg.swingPath.at(-1)[0]<1))throw new RangeError('run contact interval');
  const bob = wave((t-mid)*2+(run?.25:-.25));
  const weight = wave(t-mid+.25), facing = wave(t-mid);
  const peak = run ? Math.max(...cfg.swingPath.map(row=>row[2])) : 0;
  const v = {}, toes = {}, sole=profile.frontSole[unit.type];
  for (const s of ['R','L']) {
    const phase = cycle(t+(s==='R'?0:.5));
    const foot=type12Foot(sole,s,cfg,step,phase,stance,run);
    v['forward'+s]=foot.forward;
    v['lift'+s]=foot.lift;
    v['toePitch'+s]=foot.pitch;
    toes['toeFlex'+s]=foot.flex;
    // The heel can be planted while the ankle is still above the sole.
    const out=run?foot.lift/peak*(1-ramp(.93,1,phase)):(foot.spread??0);
    v['out'+s]=foot.out+cfg.out*step*out*(run?ramp(stance,stance+.1,phase):1);
  }
  v.lower = cfg.lower+cfg.bob*bob;
  v.hipX = cfg.hipX*weight*(run?1:Math.min(1,step));
  v.hipZ = cfg.hipZ*wave(t*2);
  if (run) {
    const lean = unit.values.lean??cfg.lean, aim = poses[cfg.aimPose][1];
    v.lean = lean;
    v.armR = unit.values.armR??aim.armR;
    v.elbowR = (unit.values.elbowR??aim.elbowR)+(lean-(unit.values.lean??0));
    v.armL = unit.values.armL??(cfg.arm+cfg.armSwing*facing);
    v.swingL = unit.values.swingL??cfg.swing;
    v.elbowL = unit.values.elbowL??(cfg.elbow+cfg.elbowSwing*facing);
  } else {
    v.lean = (unit.values.lean??0)+cfg.lean+bob*cfg.leanBob;
    // The shared profile is also the old VW-1 gait. Keep that animation
    // intact. On HIGH-MACS carry the arms quietly while the hips pitch.
    const quiet=unit.type==='highmacs',twist=facing*(quiet?.03:1);
    v.turn = (unit.values.turn??0)+twist*cfg.turn;
    v.head = (unit.values.head??0)+twist*cfg.head;
    for (const s of ['R','L']) {
      const swing = facing*(s==='R'?1:-1)*(quiet?.012:1);
      v['arm'+s] = cfg.arm+cfg.armSwing*swing+(quiet?bob*cfg.leanBob:0);
      v['elbow'+s] = cfg.elbow+cfg.elbowSwing*swing;
      v['swing'+s] = s==='R'?-cfg.swing:cfg.swing;
    }
  }
  const balance=run&&unit.type==='highmacs';
  if(balance){
    const p=cycle(2*t)*.5, flight=p<.12?p+.5:p;
    // Load over the planted leg. Carry the hips a little higher from
    // push-off through extension, then yield as the heel takes the load.
    const load=ramp(.06,.11,p)*(1-ramp(.11,.20,p));
    const rise=ramp(.18,.34,p)*(1-ramp(.34,.45,p));
    const reach=ramp(.19,.38,flight)*(1-ramp(.49,.60,flight));
    const strike=ramp(.47,.522,flight)*(1-ramp(.52,.62,flight));
    v.lower+=.006*load-.018*rise-.004*reach-.021*strike;
    // Let the weight trail the extending heel until impact. The leg can
    // straighten while its own hip continues to lead the opposite hip.
    v.hipZ-=.017*ramp(.28,.445,flight)*(1-ramp(.49,.544,flight));
    v.hipX=-.055*wave(t-.095+.25);
  }
  const frame=strideFrame(unit,v,range,overrides,run);
  if(balance){
    v.runYaw=runYaw(v,t,false);
    v.runChest=runChest(t,false);
  }
  Object.assign(frame.values,toes);
  return frame;
}

export function runningFoot(t,stance,span,path,startPoint,startRate,startAccel,landing=span,strike){
  const velocity=-(span+landing)/stance;
  if(t<=stance)return {forward:landing+velocity*t,lift:0,pitch:0};
  // Phase, fore/aft travel and heel height in metres, foot pitch in degrees.
  // Match ground speed at each contact and stop smoothly at local extrema.
  const finish=strike?[1,landing+strike.forward,strike.lift,strike.pitch,strike.flex]:[1,span,0,0,0];
  const knots=[startPoint??[stance,-span,0,0],...path,finish];
  let i=0;
  while(t>knots[i+1][0])i++;
  const start=knots[i],end=knots[i+1],dt=end[0]-start[0],s=(t-start[0])/dt;
  function tangent(i,k) {
    if(i===0&&startRate)return startRate[k];
    if(i===knots.length-1&&strike)return strike.rate[k]+(k===1?velocity:0);
    if(i===0||i===knots.length-1)return k===1?velocity:0;
    const a=knots[i-1], b=knots[i], c=knots[i+1];
    const l=(b[k]-a[k])/(b[0]-a[0]), r=(c[k]-b[k])/(c[0]-b[0]);
    if(startPoint&&l*r>0)return (l*(c[0]-b[0])+r*(b[0]-a[0]))/(c[0]-a[0]);
    return l*r>0?2*l*r/(l+r):0;
  }
  function curvature(j,k){
    if(j===0)return startAccel[k];
    if(j===knots.length-1)return strike?.accel[k]??0;
    const a=knots[j-1],b=knots[j],c=knots[j+1];
    return 2*((c[k]-b[k])/(c[0]-b[0])-(b[k]-a[k])/(b[0]-a[0]))/(c[0]-a[0]);
  }
  function value(k){
    if(!startPoint)return start[k]+(end[k]-start[k])*s*s*(3-2*s)+
      dt*s*(1-s)*((1-s)*tangent(i,k)-s*tangent(i+1,k));
    // Hermite quintic: the correction has zero value and slope at both
    // ends and gives adjacent spans the same acceleration.
    const v0=dt*tangent(i,k),v1=dt*tangent(i+1,k),d=end[k]-start[k];
    const base=start[k]+d*s*s*(3-2*s)+s*(1-s)*((1-s)*v0-s*v1);
    const a0=dt*dt*curvature(i,k)-6*d+4*v0+2*v1;
    const a1=dt*dt*curvature(i+1,k)+6*d-2*v0-4*v1;
    return base+.5*s*s*(1-s)*(1-s)*((1-s)*a0+s*a1);
  }
  const foot={forward:value(1),lift:value(2),pitch:value(3)};
  if(startPoint)foot.flex=value(4);
  return foot;
}

// RIG 026: shoe-down travel is uniform. In the first part of support the
// rear edge stays planted, in the last part the entire forefoot stays flat.
function autrucheFoot({rig,timing},g,p){
  const rad=Math.PI/180;
  function support(t){
    const pitch=g.toe*ramp(timing.toeStart,1,t)-g.heel*ramp(timing.heelEnd,0,t);
    const [distance,depth]=pitch<0?rig.heel:rig.toe;
    const arm=pitch<0?-distance:distance;
    const sin=Math.sin(pitch*rad),cos=Math.cos(pitch*rad);
    return {
      forward:g.front-(g.front+g.rear)*t+arm*(1-cos)+depth*sin,
      lift:arm*sin+depth*(cos-1),toePitch:pitch,toe:-Math.max(0,pitch),claw:0
    };
  }
  if(p<=g.stance)return support(p/g.stance);

  const start=support(1),end=support(0);
  const t=(p-g.stance)/(1-g.stance),arc=Math.sin(Math.PI*t)**2;
  const mix=(a,b)=>a+(b-a)*ramp(0,1,t);
  // Carry the support speed into both ends of swing. Let the shin fold
  // before turning the long foot up for the forward reach.
  const travel=(1-g.stance)*(g.front+g.rear)/g.stance;
  return {
    forward:mix(start.forward,end.forward+travel)-travel*t,
    lift:mix(start.lift,end.lift)+arc*g.clearance,
    toePitch:mix(g.toe,-g.heel)+arc*(g.roll*wave(t)-g.turnUp),
    toe:-g.toe*(1-ramp(0,timing.unfold,t))-timing.toeReturn*arc,
    claw:g.claw*arc
  };
}

// Running points are derivatives with respect to phase. Match both position
// and velocity at each end, including the transition through contact.
function runCurve(t,points,col=1){
  let i=1;
  while(i<points.length-1&&points[i][0]<t)i++;
  const a=points[i-1],b=points[i],dt=b[0]-a[0],x=(t-a[0])/dt;
  return a[col]+(b[col]-a[col])*x*x*(3-2*x)+dt*x*(1-x)*((1-x)*a[col+1]-x*b[col+1]);
}

function autrucheContact(rig,g,t){
  const rad=Math.PI/180;
  const p=runCurve(t,g.rocker),d=g.front-(g.front+g.rear)*t;
  // On the heel rotate about the back edge. Once the heel comes up,
  // first use the toe hinge, then the front edge of the flat toe pad.
  const [l,z]=p<0?rig.heel:rig.toe;
  const arm=p<0?-l:l,roll=Math.max(0,p-g.toe)*rad;
  const sin=Math.sin(p*rad),c=1-Math.cos(p*rad),s=Math.sin(roll),k=1-Math.cos(roll);
  return {forward:d+arm*c+z*sin+g.tip[0]*k+g.tip[1]*s,
    lift:arm*sin-z*c+g.tip[0]*s-g.tip[1]*k,toePitch:p,toe:-Math.max(0,Math.min(p,g.toe)),claw:0};
}

// The heel ram allows only a few degrees of ankle motion relative to
// the shin. Use the same two rigid links as poseAutruche to follow it.
function autrucheShin(g,x,h){
  const [a,b,y,z,rest]=g.leg;
  const dy=-y-x,dz=-z+h,r=Math.hypot(dy,dz);
  const cosine=(b*b+r*r-a*a)/(2*b*r);
  return (Math.atan2(dz,dy)-Math.acos(Math.max(-1,Math.min(1,cosine))))*180/Math.PI-rest;
}

function autrucheRun(rig,g,p,lower,body){
  if(p<=g.stance)return autrucheContact(rig,g,p/g.stance);
  function boundary(end){
    // Sample strictly inside support for the one-sided release/landing rates.
    const dt=end?-1e-6:1e-6,t=end?g.stance:1;
    const a=autrucheContact(rig,g,end),b=autrucheContact(rig,g,end+dt/g.stance);
    const h=a.lift+body(t),k=b.lift+body(t+dt);
    const trim=a.toePitch-autrucheShin(g,a.forward,h),next=b.toePitch-autrucheShin(g,b.forward,k);
    return {leg:[t,a.forward,(b.forward-a.forward)/dt,h,(k-h)/dt],ankle:[t,trim,(next-trim)/dt]};
  }
  const left=boundary(1),right=boundary(0),path=[left.leg,...g.swing,right.leg];
  const forward=runCurve(p,path),h=runCurve(p,path,3),u=(p-g.stance)/(1-g.stance);
  const trim=runCurve(p,[left.ankle,...g.ankle,right.ankle]);
  return {forward,lift:h-lower,toePitch:autrucheShin(g,forward,h)+trim,
    toe:-g.toe*(1-ramp(g.unfold[0],g.unfold[1],u)),claw:g.claw*Math.sin(u*Math.PI)**2};
}

// Only moving frames carry these offsets. The static step pose and older
// scenes keep their original centred body. Right support is rig -X.
export function autrucheBalance(profile,gait,t){
  const g=profile.motions[gait],load=g.stance*(g.load??profile.timing.load);
  return {stepShift:-g.shift*wave(t-load+.25),stepTwist:-g.twist*wave(t-g.reach+.25)};
}

export function sampleAutruche(profile,gait,t){
  const g=profile.motions[gait],k=profile.timing,run=gait==='run';
  const lean=g.lean+k.leanBob*wave(2*t);
  const body=p=>(run?g.sink:k.sink)-g.bob*(1-Math.cos(4*Math.PI*(p-g.stance*(run?g.load:k.load))));
  const lower=body(t),values={lean,lower,gun:lean};
  for(const s of ['R','L']){
    const p=cycle(t+(s==='L'?.5:0));
    const leg=run?autrucheRun(profile.rig,g,p,lower,body):autrucheFoot(profile,g,p);
    for(const [key,value] of Object.entries(leg))values[key+s]=value;
  }
  return values;
}

// A Blender clip is addressed on its original timeline. No transforms are
// interpolated here: constraints and keyframe curves belong to the source scene.
export function clipFrame(rig,clip,seconds) {
  const scene=rig.mechanisms[clip.mechanism];
  const start=clip.markers[0].frame,end=clip.markers.at(-1).frame;
  if(!Number.isFinite(seconds)||seconds<0||seconds>(end-start)/scene.fps)
    throw new RangeError('outside Blender clip');
  return {file:scene.file,scene:scene.scene,frame:start+seconds*scene.fps};
}


export function highMacsChannels(rig) {
  // A scene stores positive forward arm angles. The manual editor and the rig
  // use signed local angles instead. Adapt the sign at this boundary only.
  const binding = {
    Chest: {Z:'turn'}, Head: {Z:'head'}, Thruster: {X:'thruster'},
    Shoulder: {X:'arm',Y:'twist',Z:'swing'}, Elbow: {X:'elbow'},
    Wrist: {X:'wrist',Y:'wristY',Z:'wristZ'},
    Hip: {X:'hipX',Y:'hipY',Z:'hipZ'}, Knee: {X:'knee'},
    Ankle: {X:'ankleX',Y:'ankleY',Z:'ankleZ'}, Toe: {X:'toe'},
  };
  const sides = rig.rotation.sides;
  const sided = (name,s) => s ? name+'.'+s : name;
  // Blender XYZ applies X first. Three's Euler angles use intrinsic order.
  const order = [...rig.rotation.order].reverse().join('');

  const legJoints = ['Hip','Knee','Ankle','Toe'];
  const armJoints = ['Shoulder','Elbow','Wrist'];
  function rigField(key,label,spec,extra={}) {
    const [min,max] = spec.extended ?? rig.rotation.extended;
    const meta = {normal:spec.normal, initial:spec.neutral ?? rig.rotation.neutral, sign:1, ...extra};
    return [key,label,min,max,.1,spec.unit==='percent'?'%':'°',meta];
  }
  const bindings = {};
  for (const [name,joint] of Object.entries(rig.joints)) {
    for (const s of joint.sided ? sides : ['']) {
      const bone = sided(name,s);
      bindings[bone] = Object.entries(joint.normal).map(([axis,normal])=>{
        const key = binding[name][axis];
        const side = s==='R' ? '右' : s==='L' ? '左' : '';
        const label = side+joint.label+(s?'':'旋回')+(name==='Thruster'?'':' '+axis);
        const sign = key==='arm'||key==='elbow' ? -1 : 1;
        return rigField(key+s,label,{normal},{axis,sign,direct:legJoints.includes(name)});
      });
    }
  }
  const linkKey = name=>name[0].toLowerCase()+name.slice(1);
  const linkFields = Object.entries(rig.linked).flatMap(([name,link])=>{
    const label=({Upper:'上面ルーバー',Rear:'後面ルーバー'})[name]||link.label;
    if(!link.sided)return [rigField(linkKey(name),label,link)];
    return sides.map(s=>rigField(linkKey(name)+s,(s==='R'?'右':'左')+label,link));
  });
  const fieldsFor = (names,s)=>names.flatMap(name=>bindings[sided(name,s)]);
  function propulsion(s) {
    const title = s==='R'?'右':'左';
    return [...bindings['Thruster.'+s],
      rigField('amount'+s,title+'偏向の強さ',rig.nozzle.amount),
      rigField('direction'+s,title+'噴流方位',rig.nozzle.direction)];
  }
  const angle = (key, label, min, max) => [key, label, min, max, 1, '°'];
  const length = (key, label, min, max) => [key, label, min, max, .01, 'm'];

  function controls(legacy=false,running=false) {
    const leg = s=>[length('forward'+s,'前後',running?-3.3:-1.8,running?2.4:1.8),length('out'+s,'開き',-.55,.8),
      length('lift'+s,'足上げ',0,running?2.6:1.6),angle('foot'+s,'足全体の向き',-30,30),
      ...fieldsFor(legJoints,s),angle('toePitch'+s,'足先の傾き',-25,running?90:50)];
    return {
      '胴体':[...bindings.Chest,angle('lean','前傾',-12,22),length('lower','腰を下げる',0,1.18),
        length('hipX','腰の左右',-.35,.35),length('hipZ','腰の前後',-.45,.45)],
      '頭部':bindings.Head,
      '右腕':fieldsFor(armJoints,'R'),'左腕':fieldsFor(armJoints,'L'),
      '右脚':leg('R'),'左脚':leg('L'),
      '翼・ルーバー':legacy?linkFields.filter(([k])=>k!=='stub'):linkFields,
      'スラスター':sides.flatMap(propulsion),
    };
  }
  return {controls,bindings,legJoints,armJoints,fieldsFor,sides,sided,linkKey,order};
}

export function createBipedSolver(T,rig,channels=highMacsChannels(rig)) {
  const {bindings,legJoints,armJoints,sides,sided,linkKey,order}=channels;
  const isType12=type=>type==='highmacs'||type==='vw1';
  const manualLeg=(unit,s)=>isType12(unit.type)?unit.values['knee'+s]!==undefined:
    (unit.type==='panther'||unit.type==='autruche')&&unit.values['legKnee'+s]!==undefined;
  const RAD = Math.PI / 180;
  const toRad = degrees => degrees * RAD;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const Q = () => new T.Quaternion();
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
  const along = (a, theta) => Q().setFromAxisAngle(a, theta);
  const clamp = T.MathUtils.clamp;
  const smooth = T.MathUtils.smoothstep;
  const world = bone => bone.getWorldPosition(V());
  const orientation = bone => bone.getWorldQuaternion(Q());

  const axisVector={X,Y,Z};
  function hierarchy(desc) {
    const bones = {};
    for (const [name, , data] of desc.bones) {
      const b = bones[name] = new T.Bone();
      b.name = name;
      b.position.fromArray(data);
      b.quaternion.fromArray(data, 3).normalize();
      b.origin = b.position.clone();
      b.rest = b.quaternion.clone();
    }
    for (const [name, parent] of desc.bones) if (parent) bones[parent].add(bones[name]);
    bones.Root.updateMatrixWorld(true);
    return bones;
  }

  function reset(bones, pose = {}) {
    for (const b of Object.values(bones)) {
      b.position.copy(b.origin);
      b.quaternion.copy(b.rest);
      const delta = pose[b.name];
      if (delta) {
        b.position.add(V().fromArray(delta).applyQuaternion(b.rest));
        b.quaternion.multiply(Q().fromArray(delta, 3)).normalize();
      }
    }
    bones.Root.updateMatrixWorld(true);
  }

  function pointAlongY(b, target) {
    const q = orientation(b);
    const dir = world(target).sub(world(b)).normalize();
    q.premultiply(Q().setFromUnitVectors(Y.clone().applyQuaternion(q), dir));
    b.quaternion.copy(orientation(b.parent).invert().multiply(q));
  }

  function getLeg(bones, side) {
    const hm = !!bones['Hip.R'];
    const names = hm ? ['Hip.', 'Knee.', 'Ankle.', 'Toe.'] : ['Thigh_', 'Shin_', 'Ankle_', 'Toe_'];
    const [hip, knee, ankle, toe] = names.map(n => bones[n + side]);
    return { hip, knee, ankle, toe };
  }

  // Keep the hinge on the physical X pin. The two segments have offsets along
  // this pin, so using their full lengths in a planar solve would stretch them.
  function legTarget(bones, side, v, manual, fromStand, running, toeFlex, reachEdit, followShin, liftBase) {
    const { hip, knee, ankle, toe } = getLeg(bones, side);
    const panther = !bones['Hip.R'];
    if (panther) {
      // RIG 039 leaves the old toe pin in place when the midfoot is neutral.
      bones['Forefoot_'+side].rotateX(toRad(v['forefoot'+side]??0));
      const flex = toeFlex ?? pantherFlex(v['lift'+side],v['toePitch'+side],running);
      toe.rotateX(toRad(flex));
    }
    const u = knee.origin, w = ankle.origin;
    const sumX = u.x + w.x;
    const a = Math.hypot(u.y, u.z), b = Math.hypot(w.y, w.z);
    const maxD2 = sumX*sumX + (a+b)**2;
    const offset = Math.atan2(u.z*w.y - u.y*w.z, u.y*w.y + u.z*w.z);
    const lift=v['lift'+side], forward=v['forward'+side];
    const goal = world(ankle).add(V((side === 'L' ? 1 : -1)*v['out'+side], -forward, lift));
    // From stand the Panther's knee pin is aft of the hip-to-ankle line.
    // To cross that line without snapping, the heel must first travel aft.
    // Solve the ankle's fore/aft travel at the requested lift.
    let curl=0;
    if(reachEdit&&lift>0){
      // Keep a forward target in front of the hip. On the return side,
      // curl the heel farther back, fading out before full extension.
      const kick=smooth(-forward,0,.85)*smooth(lift,0,1.45);
      goal.y+=kick*clamp(1.9+forward,0,1.26);
      curl=Math.min(Math.PI,toRad(500*lift));
    }else if(manual&&lift>0){
      // Transfer the initial trim to knee flexion. At full extension
      // the two solutions meet and the trim must vanish continuously.
      const y=u.y+w.y-forward, z=u.z+w.z;
      const flex=toRad(44)*smooth(lift,0,.5);
      const trim=forward*(forward>0?.24*Math.min(1,flex/offset):.9);
      curl=clamp(offset+(flex-offset)*(1+trim),0,toRad(49));
      const r2=a*a+b*b+2*a*b*Math.cos(curl-offset);
      const back=Math.sqrt(Math.max(0,r2-(z+lift)**2));
      const release=1-smooth(lift,0,fromStand?.12:.035);
      const reach=fromStand?y*release+back*(1-release):
        forward===0?back:y>0?Math.hypot(back,y*release):back+y*release;
      goal.y+=reach-y;
    }
    const kickPitch=58*smooth(-forward,0,1)*smooth(lift,.22,1.42);
    const pitch=v['toePitch'+side]+(reachEdit?kickPitch:manual?28*lift:0);
    const foot = orientation(ankle).premultiply(along(X, toRad(pitch))).premultiply(along(Z, toRad(v['foot'+side])));
    function requiredDrop() {
      const d = world(hip).sub(goal);
      return d.z - Math.sqrt(Math.max(0, maxD2 - d.x*d.x - d.y*d.y));
    }
    // A straight link is offset radians from the authored zero. Drive
    // through that angle, then recover the requested depth at full flex.
    let travel=Math.PI;
    if(fromStand){
      const y=u.y+w.y-forward, z=u.z+w.z;
      const initial=Math.acos(clamp((y*y+z*z-a*a-b*b)/(2*a*b),-1,1));
      const initialBend=Math.max(0,offset-initial);
      const mix=smooth(lift,0,.12);
      travel=reachEdit?initialBend+curl+toRad(5)*(v.lower/.01):
        initialBend*(1-mix)+curl*mix+toRad(5)*(v.lower/.01);
    }
    function supportHeight(){
      if(travel>=Math.PI)return -Infinity;
      const d=world(hip).sub(goal);
      const r2=sumX*sumX+a*a+b*b+2*a*b*Math.cos(travel-offset);
      return Math.sqrt(Math.max(0,r2-d.x*d.x-d.y*d.y))-d.z;
    }
    function solve() {
      const d = goal.clone().sub(world(hip));
      const cosine = (d.lengthSq() - sumX*sumX - a*a - b*b) / (2*a*b);
      const arc=Math.acos(clamp(cosine,-1,1));
      const before=fromStand && travel<offset;
      const bend=offset+(before?-arc:arc);
      knee.quaternion.copy(along(X, bend));
      const end = w.clone().applyQuaternion(knee.quaternion).add(u);
      const reference = orientation(hip);
      const local = d.clone().applyQuaternion(reference.clone().invert());
      const pitch = Math.atan2(local.z, local.y) - Math.atan2(end.z, end.y);
      const tilt = along(X, pitch);
      const align = Q().setFromUnitVectors(end.applyQuaternion(tilt).normalize(), local.normalize());
      hip.quaternion.copy(orientation(hip.parent).invert().multiply(reference).multiply(align).multiply(tilt));
      ankle.quaternion.copy(orientation(knee).invert().multiply(foot));
      const rise=lift-(liftBase??0);
      if(followShin&&rise>0){
        // Work in the hinge frame. Leave yaw/roll and the user's pitch trim
        // alone. Limit the dip by the available clearance under the toe.
        const q=ankle.rest.clone().invert().multiply(ankle.quaternion);
        const local=new T.Euler().setFromQuaternion(q,'XYZ').x;
        // An adopted step already has an absolute tilt. Ease its bend
        // only over the added lift, retaining control of the pitch.
        const trim=liftBase===undefined?toRad(v['toePitch'+side]):local*.4;
        const limit=.36*rise;
        const follow=clamp((trim-local)*smooth(rise,0,1),-limit,limit);
        ankle.quaternion.premultiply(along(X,follow));
      }
      return world(ankle).distanceTo(goal);
    }
    return { side, solve, requiredDrop, toe, supportHeight };
  }

  // The adopted kneeling pose intentionally touches the ground at the right
  // knee and toe. It must never be lifted onto the retracted front wheel.
  function stance(bones, desc, hm) {
    if (!hm) return { lift: 0 };
    reset(bones, desc.poses.kneel);
    const { ankle, toe } = getLeg(bones, 'L');
    const q = orientation(ankle);
    const heading = X.clone().applyQuaternion(q);
    const flat = along(Z, -Math.atan2(heading.y, heading.x)).multiply(q);
    const height = world(ankle).z;
    const angle = toe.quaternion.clone();
    reset(bones);
    return { lift: height - world(ankle).z, flat, angle };
  }

  function rotateJoint(bones,name,s,v) {
    const key=sided(name,s), bone=bones[key];
    const angles = [0,0,0];
    for(const [field,,,,,,meta] of bindings[key])
      angles['XYZ'.indexOf(meta.axis)]=meta.sign*v[field];
    const [x,y,z]=angles.map(toRad);
    bone.quaternion.copy(bone.rest).multiply(Q().setFromEuler(new T.Euler(x,y,z,order)));
    const {pivot}=rig.joints[name];
    if (pivot) {
      const travel=pivot.travelM*smooth(-angles[0],...pivot.forwardDeg);
      bone.position.copy(bone.origin).add(V(0,travel*(Math.cos(x)-1),travel*Math.sin(x)));
    }
  }

  // The legs of both rigs use local rest rotations. Autruche names its
  // left and right parts as seen from the front, opposite the controls.
  const directAxes={
    panther:[['Thigh_','Hip','XYZ'],['Shin_','Knee','X'],['Ankle_','Ankle','XYZ'],['Toe_','Toe','X']],
    autruche:[['Hip.','Hip','X'],['Knee.','Knee','X'],['Ankle.','Ankle','X']]
  };
  function directLeg(unit,bones,s,action){
    const suffix=unit.type==='autruche'?(s==='R'?'L':'R'):s;
    const v=unit.values;
    for(const [stem,part,axes] of directAxes[unit.type]){
      const bone=bones[stem+suffix];
      const e=new T.Euler(0,0,0,'XYZ');
      if(action==='capture'){
        const local=bone.rest.clone().invert().multiply(bone.quaternion).normalize();
        e.setFromQuaternion(local,'XYZ');
      }
      for(const axis of axes){
        const key='leg'+part+(part==='Knee'||part==='Toe'?'':axis)+s;
        const index=axis.toLowerCase();
        if(action==='release')delete v[key];
        else if(action==='capture'){
          // In X(a) Y(bank) X(b), 2 atan2(x,w) recovers a+b, independent
          // of bank. Retain only the sagittal angle on the original hinge.
          const q=unit.type==='autruche'&&v.stepShift?bone.rest.clone().invert().multiply(bone.quaternion):null;
          const value=(q?2*Math.atan2(q.x,q.w):e[index])/RAD;
          v[key]=Math.abs(value)<1e-8?0:clamp(value,-180,180);
        }else e[index]=toRad(v[key]??0);
      }
      if(action==='apply')bone.quaternion.copy(bone.rest).multiply(Q().setFromEuler(e));
    }
  }

  // Convert the active solution once. Editing a knee must not re-solve the ankle.
  function setLegMode(unit,bones,s,manual) {
    if(!sides.includes(s)||manualLeg(unit,s)===manual)return;
    if(!isType12(unit.type)){
      if(directAxes[unit.type])directLeg(unit,bones,s,manual?'capture':'release');
      return;
    }
    for(const name of legJoints) {
      const key=sided(name,s), bone=bones[key];
      const local=bone.rest.clone().invert().multiply(bone.quaternion).normalize();
      const angles=new T.Euler().setFromQuaternion(local,order);
      for(const [field,,,,,,meta] of bindings[key]) {
        if(manual) unit.values[field]=clamp(angles[meta.axis.toLowerCase()]/RAD,-180,180);
        else delete unit.values[field];
      }
    }
  }

  function nozzlePose(b,s,direction,amount) {
    if(!amount) return;
    const {weights,parkedDeg,deflectionDeg,ramp,bones,axis}=rig.nozzle;
    const sin=Math.sin(toRad(direction))*(s==='R'?1:-1), cos=Math.cos(toRad(direction));
    const side=x=>Math.max(0,weights.lateral*x,weights.diagonal*cos+weights.cross*x);
    const factors=[Math.max(0,-cos+weights.front*Math.abs(sin)),side(sin),side(-sin)];
    const scale=Math.abs(amount)/100/Math.max(...factors);
    bones.forEach((stem,i)=>{
      const g=factors[i]*scale;
      const angle=Math.sign(amount)*(deflectionDeg*g+parkedDeg*(1-Math.max(0,1-ramp*g)**2));
      b[sided(stem,s)].rotateOnAxis(axisVector[axis],toRad(angle));
    });
  }
  function highmacsPose(b,unit,v) {
    rotateJoint(b,'Chest','',v);
    // rotateJoint rebuilds the local orientation from rest on this rig.
    if(unit.type==='highmacs'&&unit.gait==='run'&&unit.values.runYaw)
      b.Chest.rotateZ(-toRad(unit.values.runYaw));
    rotateJoint(b,'Head','',v);
    if(unit.values.headPitch) b.Head.rotateX(-toRad(unit.values.headPitch));
    for(const s of sides) {
      for(const name of armJoints) rotateJoint(b,name,s,v);
      if(manualLeg(unit,s)) for(const name of legJoints) rotateJoint(b,name,s,v);
      else if(unit.pose==='step'&&unit.values['toeFlex'+s])
        b[sided('Toe',s)].rotateX(toRad(unit.values['toeFlex'+s]));
      rotateJoint(b,'Thruster',s,v);
      nozzlePose(b,s,v['direction'+s],v['amount'+s]);
      for(const [name,link] of Object.entries(rig.linked)) {
        const value=v[linkKey(name)+(link.sided?s:'')];
        if(value===undefined)continue;
        const delta=toRad((value-link.neutral)*link.sign);
        for(const bone of link.bones) b[sided(bone,s)].rotateOnAxis(axisVector[link.axis],delta);
      }
    }
  }

  function poseWalker(b, desc, base, unit, v, otherUpperBody) {
    const hm = isType12(unit.type);
    const kneel = unit.pose === 'kneel';
    if (base.flat && !kneel) {
      for (const s of ['L','R']) {
        const { ankle, toe } = getLeg(b, s);
        ankle.quaternion.multiply(base.flat);
        toe.quaternion.copy(base.angle);
      }
    }
    // Step and gait samples already carry a complete fore/aft trajectory.
    const manual = !hm && !unit.gait && unit.pose !== 'step';
    // Authored crouches and gait samples already start on the forward branch.
    const fromStand = manual && unit.pose==='stand';
    const legs = ['L','R'].map(side => legTarget(b, side, v, manual, fromStand, unit.gait==='run',
      unit.pose==='step' ? unit.values['toeFlex'+side] : undefined,manual&&!!unit.values['legReach'+side],
      !hm&&unit.values['legReach'+side]===2,unit.values['liftBase'+side]));
    // Capture both foot targets first. The pelvis and chest pitch together.
    b.Body.rotateX(toRad(v.lean));
    // Both chest pivots lie directly under their Body. Counter-rotate
    // before posing the arms, the sight and the feed in the chest frame.
    if(unit.gait==='run'&&(unit.type==='panther'||unit.type==='highmacs')&&unit.values.runYaw){
      const yaw=toRad(unit.values.runYaw);
      b.Body.rotateZ(yaw);
      if(!hm)b.Chest.rotateZ(-yaw);
    }
    b.Body.position.add(V(v.hipX, -v.hipZ, -v.lower));
    // A foot moved beyond the old stance lowers the pelvis instead of sliding
    // either planted foot. Preserve the authored kneeling knee at rest.
    const drop = Math.max(0, ...legs.map(leg => leg.requiredDrop()));
    b.Body.position.z -= drop;
    if(fromStand){
      // At the old hinge position a straight leg is slightly taller than
      // the rest pose. Raise the pelvis just enough to reach the requested
      // angle. With unlike targets the whole body banks about its forward
      // axis: neither leg is stretched, and both ankle goals stay fixed.
      const body=b.Body, start=body.position.z, rest=body.quaternion.clone();
      const width=b.Thigh_L.origin.x-b.Thigh_R.origin.x;
      let roll=0;
      for(let i=0;i<8;i++){
        const floor=start-body.position.z;
        const hL=Math.max(floor+Math.sin(roll)*b.Thigh_L.origin.x,legs[0].supportHeight());
        const hR=Math.max(floor+Math.sin(roll)*b.Thigh_R.origin.x,legs[1].supportHeight());
        if(Math.abs(hL)+Math.abs(hR)<1e-10)break;
        body.position.z+=(hL+hR)/2;
        roll+=(hR-hL)/width;
        body.quaternion.copy(rest).premultiply(along(Y,roll));
      }
    }
    // Retain the pelvis correction from the last foot placement, including
    // when the leg that caused the correction switches to direct angles.
    const error = Math.max(...legs.map(leg=>{
      if(!manualLeg(unit,leg.side))return leg.solve();
      if(!hm)directLeg(unit,b,leg.side,'apply');
      return 0;
    }));
    if (hm) {
      highmacsPose(b,unit,v);
      b.Root.updateMatrixWorld(true);
      for (const [name,,,target] of desc.bones) if (target) pointAlongY(b[name], b[target]);
    } else {
      otherUpperBody(b,v,unit);
    }
    return { drop, error };
  }

  // Foot envelope in the Autruche ankle's rest YZ plane, in metres.
  // The last two edges are on the moving toe, not the fixed heel.
  function autrucheSupport(pitch,toe,flex){
    const c=Math.cos(pitch),s=Math.sin(pitch);
    const f=pitch+flex,ct=Math.cos(f),st=Math.sin(f);
    const tip=(y,z)=>-toe.y*s-toe.z*c-(y-toe.y)*st-(z-toe.z)*ct;
    return Math.max(1.455*c-1.157*s,1.4263*c-1.171*s,1.205*c-1.2786*s,
      1.455*c-.062*s,tip(-1.287,-1.455),tip(-1.629,-1.098));
  }

  // The Autruche knee lies behind the hip-to-ankle line. Both links
  // rotate about X only. Their Blender rest directions are not parallel.
  function poseAutruche(b,desc,v,limb,unit){
    const legs=sides.map(s=>{
      const suffix='.'+limb(s);
      const hip=b['Hip'+suffix],knee=b['Knee'+suffix],ankle=b['Ankle'+suffix];
      const goal=world(ankle).add(V(0,-v['forward'+s],v['lift'+s]));
      return {s,suffix,hip,knee,ankle,goal};
    });
    const shift=unit?.values.stepShift??0;
    const twist=unit?.values.turret===undefined&&unit?.values.sight===undefined?(unit?.values.stepTwist??0):0;
    const lean=toRad(v.lean);
    const trimGun=twist?Math.atan(Math.tan(lean)*Math.cos(toRad(twist)))-lean:0;
    b.Body.position.x+=shift;
    b.Body.position.z-=v.lower;
    b.Body.rotateX(lean);
    b.Turret.rotateZ(toRad(v.turret+twist));
    b.Sensor.rotateZ(toRad(v.sight));
    let error=0;
    for(const {s,suffix,hip,knee,ankle,goal} of legs){
      const target=b['FootIK'+suffix];
      const origin=world(hip),d=goal.sub(origin);
      // Both links fold in a single plane. Bank that plane through the
      // hip, then take the bank out at the ankle to keep the sole level.
      const bank=shift?Math.atan2(-d.x,-d.z):0;
      const dz=bank?-Math.hypot(d.z,d.x):d.z;
      const incline=shin=>{
        hip.quaternion.premultiply(along(X,-lean).multiply(along(Y,bank)).multiply(along(X,lean)));
        ankle.quaternion.premultiply(along(X,-shin).multiply(along(Y,-bank)).multiply(along(X,shin)));
      };
      if(unit&&manualLeg(unit,s)){
        directLeg(unit,b,s,'apply');
        if(bank)incline(lean+hip.rotation.x+knee.rotation.x);
        target.position.copy(world(ankle));
        target.quaternion.copy(orientation(ankle));
      }else{
        const a=knee.origin.length(),c=ankle.origin.length();
        const trim=toRad(v['toePitch'+s]);
        const follow=unit?.values['legReach'+s]===1&&!unit.gait&&unit.pose!=='step';
        const lowerAngle=()=>{
          const r=d.length();
          return Math.atan2(bank?dz:d.z,d.y)-Math.acos(clamp((c*c+r*r-a*a)/(2*c*r),-1,1));
        };
        // Follow the shin rather than forcing a level foot as the leg
        // folds. Only the edited leg rolls onto its heel or toe. Solve
        // the requested clearance above the rolling point of contact.
        const rest=2*Math.atan2(ankle.rest.x,ankle.rest.w);
        if(follow){
          const toe=b['Toe'+suffix].origin,flex=toRad(v['toe'+s]);
          const lift=v['lift'+s];
          // The reverse knee reaches the turret first when the foot is
          // far behind. Curl the heel under it, keeping the rear branch
          // monotone so moving the slider back always unfolds the leg.
          const rear=Math.max(0,-v['forward'+s]-.38);
          d.y-=rear*(1-Math.exp(-1.55*lift));
          const gap=()=>origin.z+d.z-autrucheSupport(lowerAngle()+rest+trim,toe,flex)-lift;
          if(gap()<0){
            let lo=d.z,hi=2+lift-origin.z;
            for(let i=0;i<17;i++){
              d.z=(lo+hi)/2;
              if(gap()<0)lo=d.z;else hi=d.z;
            }
            d.z=hi;
          }
        }
        const r=d.length();
        const upper=Math.atan2(bank?dz:d.z,d.y)+Math.acos(clamp((a*a+r*r-c*c)/(2*a*r),-1,1));
        const shin=lowerAngle(),pitch=follow?shin+rest+trim:trim;
        hip.quaternion.copy(along(X,upper-toRad(v.lean)));
        knee.quaternion.copy(along(X,shin-upper));
        ankle.quaternion.copy(along(X,pitch-shin));
        if(bank)incline(shin);
        target.position.copy(origin.add(d));
        target.quaternion.copy(along(X,pitch));
        error=Math.max(error,world(ankle).distanceTo(target.position));
      }
      b['Toe'+suffix].rotateX(toRad(v['toe'+s]));
      b['Claw.A'+suffix].rotateY(toRad(v['claw'+s]));
      b['Claw.B'+suffix].rotateY(-toRad(v['claw'+s]));
      b['Gun'+suffix].rotateX(-toRad(v.gun)-trimGun);
    }
    b.Root.updateMatrixWorld(true);
    for(const [name,,,anchor] of desc.bones)if(anchor)pointAlongY(b[name],b[anchor]);
    return {drop:0,error};
  }

  return {hierarchy, reset, stance, poseWalker, poseAutruche, setLegMode, manualLeg};
}
export const highmacs = {
  "poses": {
    "stand": [
      "直立",
      {}
    ],
    "watch": [
      "警戒",
      {
        "lower": 0.18,
        "forwardL": 0.46,
        "armR": 14,
        "elbowR": 20,
        "armL": 9,
        "elbowL": 12,
        "head": -18,
        "turn": -6
      }
    ],
    "fire": [
      "射撃",
      {
        "armR": 20,
        "elbowR": 26.118,
        "armL": 20,
        "elbowL": 26.118,
        "lower": 0.35,
        "forwardL": 0.82,
        "forwardR": -0.46,
        "outL": 0.2,
        "turn": 7,
        "head": 5
      }
    ],
    "kneel": [
      "片膝立ち",
      {
        "armR": 20,
        "elbowR": 26.118,
        "armL": 20,
        "elbowL": 26.118
      }
    ],
    "step": [
      "歩行",
      {
        "lower": 0.2,
        "hipX": -0.35,
        "hipZ": 0.08,
        "forwardL": 1.53,
        "forwardR": -0.22,
        "liftL": 1.48,
        "outR": -0.53,
        "footL": 6,
        "toePitchL": -7,
        "armR": 28,
        "elbowR": 21,
        "armL": -9,
        "elbowL": 12,
        "swingL": 14,
        "turn": 9,
        "lean": 6,
        "head": -6
      }
    ],
    "glide": [
      "滑走",
      {
        "armR": 20,
        "elbowR": 26.118,
        "armL": 20,
        "elbowL": 26.118,
        "lower": 0.48,
        "lean": 13,
        "forwardL": 0.9,
        "forwardR": -0.65,
        "thrusterR": 53,
        "thrusterL": 53
      }
    ],
    "jump": [
      "跳躍",
      {
        "armR": 20,
        "elbowR": 26.118,
        "armL": 20,
        "elbowL": 26.118,
        "forwardL": -0.52,
        "forwardR": -0.52,
        "toePitchL": 34,
        "toePitchR": 34,
        "thrusterR": 18,
        "thrusterL": 18,
        "wing": 22,
        "lean": 7,
        "altitude": 3
      }
    ],
    "flight": [
      "飛行中",
      {
        "altitude": 2.8,
        "hipZ": 0.4,
        "liftL": 1.15,
        "liftR": 0.81,
        "forwardL": -1.5,
        "forwardR": -1.8,
        "outL": -0.25,
        "outR": -0.25,
        "toePitchL": 36,
        "toePitchR": 39,
        "armR": 26,
        "elbowR": 28,
        "armL": 14,
        "elbowL": 20,
        "turn": 5,
        "head": -5,
        "lean": 22,
        "wing": 90,
        "flapR": 6,
        "flapL": 6,
        "thrusterR": 47,
        "thrusterL": 47
      }
    ],
    "land": [
      "着地",
      {
        "lower": 1.12,
        "hipZ": -0.28,
        "forwardL": 1.32,
        "forwardR": -1.25,
        "outL": 0.42,
        "outR": 0.5,
        "lean": 19,
        "armR": 17,
        "elbowR": 21,
        "armL": 5,
        "elbowL": 15,
        "swingR": -17,
        "swingL": 17,
        "turn": 8,
        "head": -8,
        "wing": 62,
        "flapR": 18,
        "flapL": 18,
        "thrusterL": -10,
        "thrusterR": -10
      }
    ]
  },
  "stepM": 1.8,
  "frontSole": {
    "highmacs": {
      "preload": 0,
      "R": {
        "edge": [
          1.648025,
          0.968562
        ],
        "heel": [
          0.703392,
          0.968315,
          0.001715
        ],
        "gap": 0.001468,
        "sin": [
          -0.300941,
          1.081616,
          0.048163
        ],
        "cos": [
          1.069655,
          0.304757,
          -0.160433
        ]
      },
      "L": {
        "edge": [
          1.648332,
          0.969764
        ],
        "heel": [
          0.704131,
          0.967059,
          0.002971
        ],
        "gap": 0.000266,
        "sin": [
          -0.301543,
          1.08275,
          0.042643
        ],
        "cos": [
          1.070544,
          0.30453,
          -0.162146
        ]
      }
    },
    "vw1": {
      "preload": 4.625,
      "R": {
        "edge": [
          1.394717,
          0.749942
        ],
        "heel": [
          0.572754,
          0.815854,
          0
        ],
        "gap": 0,
        "sin": [
          -0.093683,
          0.821619,
          0.01412
        ],
        "cos": [
          0.812442,
          0.094741,
          -0.122454
        ]
      },
      "L": {
        "edge": [
          1.395648,
          0.7498
        ],
        "heel": [
          0.572754,
          0.815854,
          0
        ],
        "gap": 0,
        "sin": [
          -0.093543,
          0.822609,
          0.014099
        ],
        "cos": [
          0.813422,
          0.094599,
          -0.122602
        ]
      }
    }
  },
  "motions": {
    "walk": {
      "period": 1.67,
      "stance": 0.61,
      "pushSeconds": 0.22,
      "pushAngle": 9,
      "span": 0.573,
      "lift": 0.32,
      "out": 0.038,
      "toe": 15,
      "lower": 0.17,
      "bob": 0.075,
      "hipX": -0.164,
      "hipZ": 0.042,
      "lean": 5,
      "leanBob": 0.8,
      "turn": 4,
      "head": -3,
      "arm": 11,
      "armSwing": 10,
      "elbow": 17,
      "elbowSwing": -4,
      "swing": 4
    },
    "run": {
      "period": 1.3333333333333333,
      "speedMps": 15.75,
      "pushSeconds": 0.101,
      "pushAngle": 23.7,
      "releaseSlope": 1.13,
      "toeBend": 9.95,
      "compressionM": 1.44,
      "span": 1.4,
      "landingM": 1.68,
      "heelStrike": {
        "pitch": -4.17,
        "slope": 1.84,
        "flex": -5.2,
        "flatSeconds": 0.042,
        "toeSeconds": 0.071
      },
      "out": 0.038,
      "swingPath": [
        [
          0.241,
          -2.796,
          1.106,
          47.5,
          -7.81
        ],
        [
          0.277,
          -3.133,
          1.631,
          62.7,
          -5.95
        ],
        [
          0.307,
          -3.268,
          1.939,
          71,
          -2.8
        ],
        [
          0.327,
          -3.295,
          1.995,
          73,
          -0.4
        ],
        [
          0.369,
          -3.199,
          2.07,
          76,
          2.1
        ],
        [
          0.419,
          -3.063,
          2.094,
          79.2,
          3.7
        ],
        [
          0.468,
          -2.982,
          2.247,
          84.7,
          4.6
        ],
        [
          0.493,
          -2.94,
          2.311,
          86.4,
          4.3
        ],
        [
          0.515,
          -2.87,
          2.209,
          81,
          3.2
        ],
        [
          0.54,
          -2.69,
          1.862,
          66.3,
          1.1
        ],
        [
          0.565,
          -2.4,
          1.484,
          48.7,
          -2.3
        ],
        [
          0.59,
          -1.962,
          1.079,
          31.42,
          -5.7
        ],
        [
          0.615,
          -1.429,
          0.744,
          18.75,
          -7.5
        ],
        [
          0.642,
          -0.81,
          0.54,
          9.9,
          -8.2
        ],
        [
          0.67,
          -0.175,
          0.458,
          4.45,
          -8.1
        ],
        [
          0.7,
          0.435,
          0.46,
          1.1,
          -7.5
        ],
        [
          0.73,
          0.923,
          0.52,
          -1.7,
          -6.95
        ],
        [
          0.77,
          1.354,
          0.62,
          -4,
          -6.9
        ],
        [
          0.81,
          1.596,
          0.694,
          -6.4,
          -7.2
        ],
        [
          0.85,
          1.748,
          0.64,
          -7.9,
          -7.75
        ],
        [
          0.89,
          1.858,
          0.516,
          -9.28,
          -8.32
        ],
        [
          0.925,
          1.955,
          0.393,
          -10.78,
          -8.91
        ],
        [
          0.9452,
          2.03,
          0.346,
          -11.62,
          -9.35
        ],
        [
          0.9562,
          2.065,
          0.319,
          -12,
          -9.5
        ],
        [
          0.9652,
          2.09,
          0.293,
          -11.1,
          -9.42
        ],
        [
          0.9772,
          2.003,
          0.2224,
          -7.75,
          -8.15
        ],
        [
          0.9882,
          1.823,
          0.123,
          -6.32,
          -6.2
        ]
      ],
      "lower": 0.294,
      "bob": 0.093,
      "hipX": -0.042,
      "hipZ": 0.014,
      "lean": 12,
      "arm": 12,
      "armSwing": -3,
      "swing": 5,
      "elbow": 18,
      "elbowSwing": 2,
      "aimPose": "fire"
    },
    "roll": {
      "period": 1.5,
      "turns": 6,
      "pose": "glide",
      "footL": -8.57,
      "footR": 8.57,
      "vibration": [
        [
          0.018,
          3
        ],
        [
          0.008,
          5
        ]
      ]
    }
  }
};
export const autruche = {
  "rig": {
    "armature": "Autruche.026",
    "restFrame": 1,
    "heel": [
      1.157,
      1.455
    ],
    "toe": [
      0.315326,
      1.242
    ],
    "ankleLimit": 4,
    "bodyLean": 8,
    "gunLimit": 5,
    "turretLimit": 45,
    "sensorLimit": 90,
    "clawLimit": 20,
    "toeLimit": 7
  },
  "timing": {
    "heelEnd": 0.46,
    "toeStart": 0.54,
    "unfold": 0.6,
    "sink": 0.055,
    "load": 0.48,
    "leanBob": 0.34,
    "toeReturn": 1.45
  },
  "motions": {
    "walk": {
      "period": 1.3333333333333333,
      "stance": 0.606,
      "shift": 0.103,
      "twist": 0.14,
      "reach": 0.05,
      "front": 0.385,
      "rear": 0.414,
      "heel": 5,
      "toe": 4.9,
      "clearance": 0.262,
      "turnUp": 4.9,
      "roll": 1.3,
      "claw": 10,
      "lean": 2,
      "bob": 0.03
    },
    "run": {
      "period": 1.4,
      "stance": 0.21,
      "shift": 0.071,
      "twist": 0.14,
      "reach": 0.87,
      "front": 1.444,
      "rear": 2.2,
      "toe": 6.8,
      "claw": 16,
      "lean": 4.5,
      "bob": 0.375,
      "rocker": [
        [
          0,
          -11.72,
          3
        ],
        [
          0.13,
          -10,
          20
        ],
        [
          0.3,
          -5.8,
          52
        ],
        [
          0.405,
          0,
          0
        ],
        [
          0.436,
          0,
          0
        ],
        [
          0.548,
          6.8,
          0
        ],
        [
          0.68,
          13.2,
          56
        ],
        [
          1,
          31.95,
          58
        ]
      ],
      "leg": [
        1.40229642,
        2.06277823,
        0.584,
        2.363,
        -139.0060937
      ],
      "tip": [
        0.971674,
        0.213
      ],
      "swing": [
        [
          0.26,
          -1.948,
          -14,
          0.177,
          -0.34
        ],
        [
          0.307,
          -2.5,
          -10,
          0.18,
          1.1
        ],
        [
          0.371,
          -2.935,
          0,
          0.374,
          0
        ],
        [
          0.423,
          -2.613,
          14,
          0.194,
          -2.4
        ],
        [
          0.46,
          -1.961,
          18.3,
          0.177,
          1
        ],
        [
          0.5,
          -1.293,
          15,
          0.358,
          6.25
        ],
        [
          0.542,
          -0.926,
          5.4,
          0.475,
          -0.18
        ],
        [
          0.595,
          -0.64,
          5,
          0.435,
          0
        ],
        [
          0.65,
          -0.198,
          12,
          0.43,
          0
        ],
        [
          0.735,
          1.01,
          13,
          0.63,
          2.5
        ],
        [
          0.85,
          1.486,
          0,
          0.59,
          -0.8
        ],
        [
          0.921,
          1.427,
          -1.6,
          0.42,
          -3.15
        ],
        [
          0.976,
          1.25,
          -5.3,
          0.105,
          -7.35
        ]
      ],
      "sink": 0.015,
      "load": 0.58,
      "ankle": [
        [
          0.25,
          0,
          0
        ],
        [
          0.42,
          0.25,
          0
        ],
        [
          0.555,
          -3,
          0
        ],
        [
          0.612,
          -3,
          0
        ],
        [
          0.75,
          0,
          0
        ],
        [
          0.95,
          0,
          0
        ]
      ],
      "unfold": [
        0.44,
        0.82
      ]
    }
  },
  "poses": {
    "stand": [
      "直立",
      {}
    ],
    "watch": [
      "警戒",
      {
        "lower": 0.075,
        "turret": 18,
        "sight": -30,
        "lean": 2,
        "gun": 2
      }
    ],
    "step": [
      "歩行",
      {
        "lean": 1.6660223347522458,
        "lower": 0.034585451645366076,
        "gun": 1.6660223347522458,
        "forwardR": 0.25122289120435437,
        "liftR": 0.24022897059668785,
        "toePitchR": -7.299520247771355,
        "toeR": -0.8572154889576643,
        "clawR": 5.91183095832872,
        "forwardL": -0.12080425549268428,
        "liftL": 0.0021033585429828124,
        "toePitchL": 0.38734730684538266,
        "toeL": -0.38734730684538266,
        "clawL": 0
      }
    ]
  }
};
