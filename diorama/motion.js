import { machines, poseSpecs, controlsFor, isType12, isTiger, legsOf, stepSize, rollerTurns } from '/diorama/models.js?v=18.52.1';

import { carriesGun, carryYaw } from '/diorama/smoothbore.js?v=18.52.1';
import { autruche, autrucheBalance, sampleAutruche, highmacs, sampleBiped, cycle, wave, footAt, ease, rollingFrame, strideFrame, runningFoot, ramp, pantherFlex, runYaw, runChest } from '/diorama/assets/models/awgs-motion.js?v=18.52.1';
export const canRoll=type=>Object.hasOwn(rollerTurns,type);

// One period is a complete left/right stride. Long heavy walkers need more
// time for the return stroke. The six-legged machines alternate tripods.
export function period(type,gait){
  if(type==='autruche')return autruche.motions[gait].period;
  if(isType12(type)&&(gait!=='roll'||canRoll(type)))return highmacs.motions[gait==='run'||gait==='roll'?gait:'walk'].period;
  if(gait==='roll'&&canRoll(type))return 1.5;
  if(gait==='run'&&type==='panther')return 1.2;
  if(gait==='run'&&poseSpecs[type].legs===2)return 4/3;
  const seconds=type==='elephant'?2.48:type==='pitviper'?1.08:isTiger(type)?2.06:
    poseSpecs[type].legs===6?1.64:['panther','sturmpanther','jagdpanther'].includes(type)?1.94:
    ['valiant','type13','superautruche'].includes(type)?1.34:1.67;
  return seconds*(gait==='run'?.59:1);
}
const diagonal={RF:0,LB:0,LF:.5,RB:.5,LM:0,RM:.5};
const crawl={RF:0,LB:.25,LF:.5,RB:.75};
// SSF 03:34.883 = right sole flat. One stride spans 24 source poses.
// Four poses earlier, the opposite heel has already turned up. Hold it
// through extension, then retract it as the front knee takes the load.
const pantherSwing=[
  [0.175, -0.738, 0.034, 45],
  [0.205, -1.17, 0.23, 50],
  [0.229, -1.55, 0.545, 54],
  [0.25, -1.86, 0.84, 58],
  [0.268, -2.023, 1.019, 62.5],
  [0.292, -2.17, 1.161, 69],
  [0.333, -2.313, 1.274, 84],
  [0.38, -2.34, 1.322, 90],
  [0.425, -2.29, 1.36, 90],
  [0.463, -2.19, 1.43, 86],
  [0.5, -2.095, 1.49, 75],
  [0.521, -2.05, 1.465, 64],
  [0.539, -2.01, 1.398, 53],
  [0.575, -1.767, 1.096, 32],
  [0.61, -1.439, 0.75, 16],
  [0.622, -1.3, 0.634, 12],
  [0.638, -1.091, 0.539, 8],
  [0.665, -0.696, 0.456, 3],
  [0.705, -0.02, 0.37, 0],
  [0.719, 0.234, 0.364, -1.26],
  [0.766, 0.926, 0.426, -8],
  [0.815, 1.31, 0.488, -18],
  [0.855, 1.49, 0.496, -23],
  [0.89, 1.45, 0.46, -22],
  [0.94, 1.2, 0.286, -14],
  [0.975, 0.88, 0.089, -4]
];

// Times are fractions of one full stride. Brake on landing, then push
// off over the rest of stance. Join both arcs to free flight with the
// same height and vertical speed at each contact, including the seam.
function pantherRunLower(t,stance){
  const step=.5, p=cycle(2*t)*step, low=stance*3/8;
  const apex=(step*step+(step-stance)*low)/(2*step-stance);
  const gravity=.5*9.81*period('panther','run')**2/machines.panther.scale;
  if(p>=stance)return gravity*(p-apex)**2;
  const depth=gravity*(apex-stance)*(apex-low);
  const rate=p<low?(step-apex)/low:(apex-stance)/(stance-low);
  return depth-gravity*rate*(p-low)**2;
}

// RIG 039. The hinge at the back of the instep sits .068 m ahead
// and .1308 m below the ankle. Roll the heel about that fixed axis:
// both the instep and the toe pad stay level in the ground frame.
function pantherPushOff(v,side,p,stance,span,run,seconds){
  const dt=(p-stance)*seconds, duration=run?.138:.29;
  const recovery=run?.173*seconds:.32;
  v['forefoot'+side]=0;
  if(dt<=-duration||dt>=recovery)return;
  const rad=Math.PI/180;
  const rise=a=>.068*Math.sin(a*rad)+.1308*(Math.cos(a*rad)-1);
  const advance=a=>.1308*Math.sin(a*rad)+.068*(1-Math.cos(a*rad));
  const x=1+dt/duration, slope=run?.52:.6;
  // Keep both the heel and the ankle moving through release.
  const roll=(run?42:24)*(x<1?ramp(0,1,x)+slope*x*x*x*(-4+7*x-3*x*x):1+slope*(x-1));
  let pitch=roll, arch=-roll, flex=0, lift=rise(roll), travel=advance(roll);
  if(dt>0){
    const u=dt/recovery, free=ramp(0,.25,u), blend=ramp(0,1,u);
    const oldPitch=v['toePitch'+side], oldLift=v['lift'+side];
    const tangent=-span-2*span*dt/(stance*seconds);
    v['forward'+side]=tangent+(v['forward'+side]-tangent)*free;
    v['out'+side]*=free;
    if(run){
      pitch=roll+(oldPitch-roll)*blend;
      // Unfold the midfoot ahead of the toe as the shin swings up.
      arch=-pitch*(1-blend)**1.45;
      flex=pantherFlex(oldLift,pitch,true)*ramp(0,.45,u);
      // The first swing point is 18 ms after lift-off. Blend out
      // the cubic's initial acceleration without moving that point.
      const release=1-Math.max(0,1-(p-stance)/(pantherSwing[0][0]-stance))**3;
      lift=oldLift*release+rise(roll)*(1-blend);
      travel*=1-ramp(0,.75,u);
    }else{
      const turn=oldPitch*free;
      arch=-roll*(1-blend);
      pitch=turn-arch;
      flex=pantherFlex(oldLift,oldPitch,false);
      lift=oldLift+rise(pitch)-rise(turn);
      travel=advance(pitch)-advance(turn);
    }
  }
  const yaw=(v['foot'+side]??0)*rad;
  v['forward'+side]+=travel*Math.cos(yaw);
  v['out'+side]+=(side==='L'?1:-1)*travel*Math.sin(yaw);
  v['lift'+side]=lift;
  v['toePitch'+side]=pitch;
  v['forefoot'+side]=arch;
  v['toeFlex'+side]=flex;
}

// Panther arms have different limits for each installed weapon pair.
const limits=new WeakMap();
function limitsFor(unit){
  const parts=controlsFor(unit);
  if(!limits.has(parts))limits.set(parts,Object.fromEntries(
    Object.values(parts).flat().filter(field=>!field[6]?.direct).map(([key,,a,b])=>[key,[a,b]])));
  return limits.get(parts);
}
function rolling(unit,t,overrides){
  const values={lower:.31,footLF:-12,footRF:12};
  values.lower+=.018*wave(t*3)+.008*wave(t*5);
  return rollingFrame(unit,t,overrides,values);
}
export function stride(unit,gait,t,overrides){
  if(unit.type==='autruche'){
    const v=sampleAutruche(autruche,gait,t);
    // Keep the twin barrels level with the tilted body, including when
    // the turret has been turned. Preserve a manually chosen elevation.
    const rad=Math.PI/180;
    const yaw=(overrides?.turret??unit.values.turret??0)*rad;
    const pitch=lean=>Math.atan(Math.tan(lean*rad)*Math.cos(yaw))/rad;
    v.gun=(unit.values.gun??0)+pitch(v.lean)-pitch(unit.values.lean??0);
    const frame=strideFrame(unit,v,limitsFor({...unit,gait}),overrides,gait==='run');
    const {stepShift,stepTwist}=autrucheBalance(autruche,gait,t);
    frame.values.stepShift=stepShift;
    if(v.turret===undefined&&v.sight===undefined&&overrides?.gun===undefined)frame.values.stepTwist=stepTwist;
    return frame;
  }
  if(isType12(unit.type)&&(gait!=='roll'||canRoll(unit.type))){
    const range=limitsFor(gait==='run'?{...unit,gait}:unit);
    const frame=sampleBiped(highmacs,unit,gait,t,overrides,range,machines[unit.type].scale);
    if(gait==='walk'&&carriesGun(unit)&&unit.values.gun===undefined&&overrides?.gun===undefined){
      // Only take out the rhythmic pitch, retaining the usual walking angle.
      const v=frame.values,walk=highmacs.motions.walk;
      v.stepGun=wave((t-walk.stance/2)*2-.25)*walk.leanBob;
    }
    if(gait==='run'&&carriesGun(unit)&&overrides?.gun===undefined){
      // Only the forward component of the lean along the bore affects elevation.
      const v=frame.values,rad=Math.PI/180;
      const yaw=(carryYaw+(v.turn??0)+(v.gunYaw??0))*rad;
      const pitch=lean=>Math.atan(Math.tan(lean*rad)*Math.cos(yaw))/rad;
      const [lo,hi]=range.gun;
      v.gun=Math.max(lo,Math.min(hi,(v.gun??0)+pitch(v.lean)-pitch(unit.values.lean??0)));
    }
    return frame;
  }
  if(gait==='roll'&&canRoll(unit.type))return rolling(unit,t,overrides);
  const {type}=unit, count=poseSpecs[type].legs, run=gait==='run', two=count===2;
  const pantherRun=run&&type==='panther';
  const step=stepSize(type), span=step*(pantherRun?.75:run?.855:.573);
  const heavy=count===4&&!run, tigerWalk=heavy&&isTiger(type);
  let loadX=0,loadZ=0,compression=0;
  const stance=pantherRun?.16:two?(run?.41:.61):heavy?.76:run?.49:.65;
  const offset=heavy?crawl:diagonal;
  const v={}, range=limitsFor(pantherRun?{...unit,gait:'run'}:unit);
  const bob=wave((t-stance/2)*2+(run?.25:-.25));
  const weight=wave(t-stance/2+.25);
  const facing=wave(t-stance/2);
  const running=pantherRun;
  const arc=step*(two?(run?.637:.32):run?.48:.316);
  // The Type 13's long toes sweep a larger arc for the same ankle angle.
  const pitchScale=Math.min(1,step/(type==='type13'?1.7:1.3));
  for(const s of legsOf(type)){
    const p=cycle(t+(two?(s==='R'?0:.5):offset[s]));
    if(running){
      const foot=runningFoot(p,stance,span,pantherSwing);
      v['forward'+s]=foot.forward;
      v['lift'+s]=foot.lift;
      v['out'+s]=.038*step*foot.lift/1.81;
      v['toePitch'+s]=foot.pitch;
      continue;
    }
    if(tigerWalk&&p<stance){
      // The planted leg takes weight after contact and sheds it before
      // lift-off. Only the newly loaded foot makes the hull settle.
      const recovery=1-stance, transfer=recovery*.55;
      const support=ease(0,transfer,p)*ease(stance,stance-transfer,p);
      loadX+=s[0]==='L'?support:-support;
      loadZ+=s[1]==='F'?support:-support;
      compression+=support*ease(recovery,0,p);
    }
    const foot=footAt(p,stance);
    v['forward'+s]=span*foot.forward;
    // Keep the foot moving down through contact on a four-legged walk.
    // The cubic peaks at two thirds of the swing; lateral motion still eases.
    const swing=heavy&&p>stance?(p-stance)/(1-stance):0;
    v['lift'+s]=arc*(heavy?6.75*swing*swing*(1-swing):foot.lift);
    v['out'+s]=foot.lift*step*(two?.038:.084);
    if(two) v['toePitch'+s]=(run?31:15)*foot.pitch*pitchScale;
    else v['foot'+s]=foot.lift*(s[0]==='L'?1:-1)*6;
  }
  if(running){
    v.lower=pantherRunLower(t,stance);
    v.hipX=-.045*wave(t-stance*3/8+.25);
    v.hipZ=.018*wave(2*t);
  }else if(tigerWalk){
    v.lower=.158+arc*.08*compression;
    v.hipX=.023*loadX;
    v.hipZ=.022*loadZ;
  }else if(heavy){
    // Each quarter cycle starts at touchdown. Compress quickly under the
    // new load, then release more slowly towards the next supporting leg.
    const phase=cycle(t*4);
    const load=phase<.18?phase/.18:(1-phase)/.82;
    v.lower=Math.min(step,1)*(.09+.155*load*load*(3-2*load));
    v.hipX=-.096*wave(t+.125);
    v.hipZ=.065*wave(t*2+.2);
  }else{
    v.lower=two?(run?.183:.109)+.051*bob:
      Math.min(step,1)*((run?.185:.113)+(run?.066:.041)*bob);
    v.hipX=-weight*Math.min(1,step)*(two?(run?.094:.164):.068);
    v.hipZ=(run?.089:.042)*wave(t*2);
  }
  if(running){
    // Carry the sight line through the stride. Any extra pitch at the
    // pelvis is compensated at the weapon, never at the waist.
    const lean=unit.values.lean??10;
    const tilt=lean-(unit.values.lean??0);
    v.lean=lean;
    for(const s of ['R','L'])v['pod'+s]=(unit.values['pod'+s]??0)+tilt;
  }else if(type==='panther'){
    // Keep the same full-body pitch as the original step. The pods lift
    // together with that pitch, with only a trace of alternating swing.
    const tilt=.8*bob;
    v.lean=(unit.values.lean??0)+5+tilt;
    v.turn=(unit.values.turn??0)+.12*facing;
    v.head=(unit.values.head??0)-.09*facing;
    for(const s of ['R','L'])
      v['pod'+s]=(unit.values['pod'+s]??0)+tilt+(s==='R'?.06:-.06)*facing;
  }else if(two){
    const lean=(unit.values.lean??0)+(run?12:5);
    v.lean=lean+bob*(run?1.8:.8);
    v.turn=(unit.values.turn??0)+facing*(run?6:4);
    v.head=(unit.values.head??0)-facing*(run?5:3);
    for(const s of ['R','L']){
      const swing=facing*(s==='R'?1:-1);
      v['pod'+s]=(unit.values['pod'+s]??0)+(run?5:2.5)*swing;
    }
  }
  const frame=strideFrame(unit,v,range,overrides,pantherRun);
  if(type==='panther'){
    if(run){
      frame.values.runYaw=runYaw(frame.values,t,true);
      frame.values.runChest=runChest(t,true);
    }
    for(const side of ['R','L']){
      const phase=cycle(t+(side==='L'?.5:0));
      pantherPushOff(frame.values,side,phase,stance,span,run,period(type,gait));
    }
  }
  return frame;
}
