import * as T from '/diorama/assets/vendor/three.module.min.js';
import { followMechanisms, manualRange } from '/diorama/limits.js?v=18.50';
import { optics, opticalFinish } from '/diorama/optics.js?v=18.47';
import { carriesGun, carryYaw, gunPitch, gunYaw, gunRig, holdGun, gunSight } from '/diorama/smoothbore.js?v=18.52.1';
import rig from '/diorama/assets/models/highmacs-rig.js?v=18.46';
import { autruche, highmacs, highMacsChannels, createBipedSolver } from '/diorama/assets/models/awgs-motion.js?v=18.52.1';
import catalogue from '/diorama/assets/models/catalog.js?v=18.17';

export const RAD = Math.PI / 180;
export const toRad = degrees => degrees * RAD;
const V = (x, y, z) => new T.Vector3(x, y, z);
const Q = () => new T.Quaternion();
const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1);
const along = (a, theta) => Q().setFromAxisAngle(a, theta);
const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;
const world = bone => bone.getWorldPosition(V());
const orientation = bone => bone.getWorldQuaternion(Q());

export const {machines,mounts,retired}=catalogue;
// The pose definitions also validate old saves. Only machines can request geometry.
export const poseSpecs={...retired,...machines};
export const isType12=type=>type==='highmacs'||type==='vw1';
export const isTiger=type=>type==='tiger'||type==='sturmtiger';
export const isAir=type=>machines[type]?.group==='航空機';
export const canAim=(type,stores)=>type==='highmacs' ? ['xm813','smoothbore120'].includes(stores?.armR) : ['panther','m2a3','leopard3','marder2','tiger','sturmtiger'].includes(type);
export function legsOf(type){
  const count=poseSpecs[type]?.legs;
  return count===2?['R','L']:count===4?['LF','RF','LB','RB']:count===6?['LF','RF','LM','RM','LB','RB']:[];
}
// The Tiger and Autruche originals name legs from the front elevation. Controls use the pilot's left.
export const limb=(type,s)=>isTiger(type)||type==='autruche'?(s[0]==='L'?'R':'L')+s.slice(1):s;
export const boot=(type,s)=>(isType12(type)||type==='autruche'?'Ankle.':'Ankle_')+limb(type,s);
export const stationKeys=Object.keys(mounts.stations);
const weaponIds=Object.keys(mounts.weapons);
export function storesCode(u) {
  return u.stores?stationKeys.map(i=>weaponIds.indexOf(u.stores[i])).join(''):'';
}
const standardStores=()=>({armR:'smoothbore120',innerL:'hydra',innerR:'hydra',outerL:'none',outerR:'none'});
export function storesFrom(code) {
  return code?Object.fromEntries(stationKeys.map((key,i)=>[key,weaponIds[Number(code[i])]])):standardStores();
}
export function readStores(from,version,check) {
  if(version===1){
    check(typeof from.loadout==='string'&&Object.hasOwn(mounts.sets,from.loadout));
    return {...mounts.sets[from.loadout],armR:'xm813'};
  }
  // Scenes made before the arm became removable recorded only the four wing stations.
  check(from.stores && typeof from.stores==='object' && !Array.isArray(from.stores));
  const spec={armR:'xm813',...from.stores};
  check(Object.keys(spec).length===stationKeys.length);
  for(const key of stationKeys)check(mounts.stations[key].slice(1).includes(spec[key]));
  return {...spec};
}

const standardPaints = {
  original: ['標準', '#69727c'],
  field: ['野戦緑', '#62694b'],
  woodland: ['森林迷彩', '#495440'],
  sand: ['砂漠迷彩', '#bc9c6c'],
  winter: ['冬季迷彩', '#dadfdf'],
  urban: ['市街地迷彩', '#505961'],
  blue: ['洋上迷彩', '#536e8b'],
  custom: ['単色', '#944739'],
};
const highPaints = {
  graphite: ['ダークグレー', '#484e50'],
  skySplit: ['青灰色・ライトグレー', '#72878a'],
  helicopter: ['森林迷彩', '#535941'],
  custom: standardPaints.custom,
};
const germanPaints = {
  forestDE: ['3色森林迷彩', '#515d40'],
  sandDE: ['砂漠迷彩', '#cfb281'],
  snowDE: ['冬季迷彩', '#e1e3de'],
  custom: standardPaints.custom,
};

const frenchPaints = {
  tricolorFR: ['三色迷彩', '#526449'],
  winterFR: ['冬季迷彩', '#d1d5d4'],
  desertFR: ['砂漠迷彩', '#ceb792'],
  custom: standardPaints.custom,
};

export const paints = { ...standardPaints, ...highPaints, ...germanPaints, ...frenchPaints };
const schemes = Object.keys(paints);
export function paintOptions(type) {
  if (type === 'autruche') return frenchPaints;
  if (isType12(type)) return highPaints;
  if (type === 'panther' || isTiger(type)) return germanPaints;
  return standardPaints;
}

// Every preset is editable. Distances are metres, displayed angles are degrees.
const ready = highmacs.poses.fire[1];
export const poses = {
  highmacs: highmacs.poses, autruche: autruche.poses,
  panther: {
    stand: ['直立', {}],
    watch: ['警戒', { head: -28, turn: -4, forwardL: .22, lower: .04, podR: 4 }],
    fire: ['射撃', { forwardR: -.31, forwardL: .32, lower: .08, podR: 2, podL: -5, turn: 4 }],
    step: ['歩行', { liftR: .19, forwardR: .52, forwardL: -.35, lower: .07, cover: 12 }],
  },
  m2a3: {
    stand: ['移動', {}],
    watch: ['周辺警戒', { turret: -28, gun: 9, sight: 70, hatch: 90 }],
    fire: ['発射機展開', { turret: 12, tow: 100 }],
  },
  leopard3: {
    stand: ['移動', {}],
    watch: ['周辺警戒', { turret: 35, gun: 7, sight: -60, hatch: 85 }],
    fire: ['射撃', { turret: -24, gun: 3, recoil: .24, mgTurn: 35 }],
  },
  rah66: {
    stand: ['滞空', { altitude: 8 }],
    bank: ['旋回', { altitude: 12, bank: 24, flight: -5, rotor: 56 }],
    fly: ['低空飛行', { altitude: 4.5, flight: -8, rotor: 128, tail: 53 }],
  },
};

// Descriptions also define the file format's editable ranges. Each entry is
// [key, label, min, max, step, unit]. Only show controls supported by this rig.
const angle = (key, label, min, max) => [key, label, min, max, 1, '°'];
const length = (key, label, min, max) => [key, label, min, max, .01, 'm'];
// In the creator, the nozzle can point straight aft relative to the chest.
const thruster = rig.joints.Thruster;
const editorRig = {...rig,joints:{...rig.joints,
  Thruster:{...thruster,normal:{...thruster.normal,X:[thruster.normal.X[0],90]}}}};
const channels = highMacsChannels(editorRig);
// The creator allows the current HIGH-MACS to turn farther than the shared VW-1 rig.
const highMacsTurn = [-100,100];
const chest = rig.joints.Chest;
const highMacsEditor = highMacsChannels({...editorRig,joints:{...editorRig.joints,
  Chest:{...chest,normal:{...chest.normal,Z:highMacsTurn}}}});
const { sides, legJoints, fieldsFor } = channels;
const { hierarchy, reset, stance, poseWalker, poseAutruche, setLegMode:setBipedMode, manualLeg:bipedManual } = createBipedSolver(T,rig,channels);
// Local rotations in the Tiger rig. The editable stops do not truncate a
// previously solved pose, which may be outside them when the hull tilts.
const tigerAxes=[
  ['legYaw','付け根の旋回','Hip','Y',-55,55],
  ['legArm','もも上げ','Arm','X',-50,45],
  ['legShin','膝の曲げ','Shin','X',-35,50],
  ['legTwist','すねのひねり','Shin','Z',-35,35],
  ['legAnkleX','足首 X','Ankle','X',-30,30],
  ['legAnkleY','足首 Y','Ankle','Y',-45,45],
  ['legAnkleZ','足首 Z','Ankle','Z',-60,60],
];
function jointAngle(key,label,bone,axis,lo,hi){
  return [...angle(key,label,-180,180),{direct:true,bone,axis,normal:[lo,hi]}];
}
export const manualLeg=(unit,s)=>unit.type==='tiger'?unit.values['legYaw'+s]!==undefined:bipedManual(unit,s);
export function setLegMode(unit,bones,s,manual){
  if(unit.type!=='tiger')return setBipedMode(unit,bones,s,manual);
  if(!legsOf(unit.type).includes(s)||manualLeg(unit,s)===manual)return;
  const suffix='_'+limb(unit.type,s);
  for(const [key,,name,axis] of tigerAxes){
    if(!manual){delete unit.values[key+s];continue}
    const bone=bones[name+suffix],local=bone.rest.clone().invert();
    // The foot solver keeps the radial hip level as the hull pitches.
    if(name==='Hip')local.multiply(bones.Body.quaternion);
    local.multiply(bone.quaternion).normalize();
    const order=name==='Ankle'?'ZXY':name==='Shin'?'ZYX':'XYZ';
    const a=new T.Euler().setFromQuaternion(local,order)[axis.toLowerCase()]/RAD;
    unit.values[key+s]=Math.abs(a)<1e-5?0:a;
  }
}

function pantherControlsBase(turnLimit=12) {
  const shoulder=s=>angle('shoulder'+s,'肩の傾き',-30,30);
  const leg = s=>[length('forward'+s,'前後',-2.8,1.5), length('out'+s,'開き',-.55,.6),
    length('lift'+s,'足上げ',0,2), angle('foot'+s,'つま先の向き',-30,30)];
  return {
    '胴体':[angle('turn','左右に向ける',-turnLimit,turnLimit),angle('lean','前傾',-12,22),
      length('lower','腰を下げる',0,.3),length('hipX','腰の左右',-.35,.35),length('hipZ','腰の前後',-.45,.45)],
    '照準器':[angle('head','左右に向ける',-180,180),angle('hatch','ハッチ',0,83)],
    '右腕':[shoulder('R'),angle('podR','機関砲の仰角',-32,10),angle('podYawR','左右に向ける',-6,6),angle('barrel','砲身の回転',0,360)],
    '左腕':[shoulder('L'),angle('podL','発射機の仰角',-50,10),angle('podYawL','左右に向ける',-16,16)],
    '右脚':leg('R'),'左脚':leg('L'),'腰の装甲':[angle('cover','跳ね上げ',0,20)],
  };
}
const turret = angle('turret', '砲塔の向き', -180, 180);
const vehicleTop = [angle('sight', '照準器', -180, 180), angle('hatch', '車長ハッチ', 0, 110)];
function poseLaunchers(bones, tracks, stow){
  const step=clamp(stow,0,100),lo=Math.floor(step),u=step-lo;
  for(let i=0;i<tracks.length;i++){
    const a=tracks[i][lo],part=bones['Launcher.'+i];
    part.position.fromArray(a);
    part.quaternion.fromArray(a,3).normalize();
    if(u>0){
      const next=tracks[i][lo+1];
      part.position.lerp(new T.Vector3().fromArray(next),u);
      part.quaternion.slerp(new T.Quaternion().fromArray(next,3).normalize(),u);
    }
  }
}
function autrucheControls(run=false){
  const r=autruche.rig;
  const foot=s=>[length('forward'+s,'前後',-3,2.2),length('lift'+s,'足上げ',0,1.65),
    angle('toePitch'+s,'足先の傾き',-45,80),...bipedAngles('autruche',s),
    [...angle('toe'+s,'前足の反り',-25,0),{shared:true}],
    [...angle('claw'+s,'横爪を上げる',0,50),{shared:true}]];
  return {
    '胴体':[angle('lean','前傾',-20,25),length('lower','腰を下げる',run?-.8:-.24,1.1)],
    '砲塔':[angle('turret','砲塔の向き',-110,110),
      angle('sight','照準器の向き',-160,160),['launcher','発射筒',0,100,1,'%'],
      angle('gun','機関砲の仰角',-r.gunLimit,r.gunLimit)],
    '右脚':foot('R'),'左脚':foot('L')
  };
}
export const controls = {
  autruche: autrucheControls(),
  highmacs: highMacsEditor.controls(), panther: pantherControlsBase(100),
  m2a3: { '砲塔': [turret, angle('gun', '機関砲の仰角', -9, 55), ['tow', 'TOWの展開', 0, 100, 1, '%']],
    '上面': [...vehicleTop, angle('gunnerHatch', '砲手ハッチ', 0, 110)] },
  leopard3: { '砲塔': [turret, angle('gun', '主砲の仰角', -9, 20), length('recoil', '砲身の後退', 0, .3)],
    '上面': [...vehicleTop, angle('mgTurn', '機銃の向き', -180, 180), angle('mgPitch', '機銃の仰角', -10, 45)] },
  rah66: { '機体': [angle('flight', '機首の上げ下げ', -25, 25), angle('bank', '機体の傾き', -45, 45)],
    'ローター': [angle('rotor', '主ローター', 0, 360), angle('tail', '尾部ファン', 0, 360)] },
};

const legsLabel={LF:'左前脚',RF:'右前脚',LM:'左中脚',RM:'右中脚',LB:'左後脚',RB:'右後脚'};
const twinPods=s=>[angle('pod'+s,'上下に向ける',-38,45),angle('podYaw'+s,'左右に向ける',-45,45)];
const radarTypes=['tunguska','adats','type5'];
export const stepSize=type=>{
  const spec=poseSpecs[type];
  if(isType12(type))return highmacs.stepM;
  if(type==='panther')return .8;
  if(type==='autruche')return autruche.motions.walk.front;
  return spec.legs===2?spec.size*.194:isTiger(type)?1.1:Math.min(1.38,spec.size*.172);
};
function extraFeet(type,s){
  const reach=Math.round(stepSize(type)*100)/100;
  return [length('forward'+s,'前後',-reach,reach), length('out'+s,'開き',-.5*reach,.5*reach),
    length('lift'+s,'足上げ',0,reach),angle('foot'+s,'足の向き',-35,35)];
}
function crawling(type){
  const legs=legsOf(type),senior=isTiger(type),small=type==='pitviper';
  const parts={
    '胴体':[length('lower','車高を下げる',-.25,senior?.7:Math.min(.53,stepSize(type)*.7)),
      length('hipX','車体の左右',-.36,.36),length('hipZ','車体の前後',-.41,.41)],
    [small?'照準器':'砲塔']:[turret,angle('gun',small?'センサーの仰角':'主砲の仰角',-12,35),
      ...(senior?[length('recoil','砲身の後退',0,.3)]:[])],
  };
  if(senior){
    parts['胴体'].unshift(angle('lean','前後の傾き',-8,8));
    parts['上面']=[...vehicleTop];
  }
  for(const s of legs){
    const foot=parts[legsLabel[s]]=extraFeet(type,s);
    if(type==='tiger')for(const [key,label,name,axis,min,max] of tigerAxes)
      foot.push(jointAngle(key+s,label,name+'_'+limb(type,s),axis,min,max));
    if(type==='tiger')foot.push([...angle('toe'+s,'つま先',-30,30),{shared:true}]);
    else if(senior)foot.push(angle('toe'+s,'車輪の回転',-180,180));
  }
  return parts;
}
function extraWalk(type){
  const body=pantherControlsBase();
  body['右脚']=extraFeet(type,'R');body['左脚']=extraFeet(type,'L');
  delete body['照準器'];delete body['腰の装甲'];
  body['頭部']=[angle('head','左右に向ける',-70,70)];
  body['右腕']=twinPods('R');body['左腕']=twinPods('L');
  if(type==='bmx30'||type==='type13')body['機関砲']=[angle('gun','砲の仰角',-27,35)];
  return body;
}
for(const [type,d] of Object.entries(poseSpecs)){
  if(controls[type])continue;
  if(type==='vw1'){
    const {kneel,...common}=poses.highmacs;
    controls[type]=channels.controls(true);poses[type]=common;
  }else if(d.legs===2){
    controls[type]=extraWalk(type);
    poses[type]={stand:['直立',{}],watch:['警戒',{lower:.11,head:-23,turn:5,forwardL:.28}],
      fire:['射撃',{lower:.17,forwardR:-.41,forwardL:.53,turn:8,podR:9}],
      step:['歩行',{lower:.19,liftR:.38,forwardR:.7,forwardL:-.55,lean:8}]};
  }else if(d.legs){
    controls[type]=crawling(type);
    const small=type==='pitviper',base=isTiger(type)?.22:.12;
    poses[type]={stand:['直立',{}],watch:['警戒',{lower:base,turret:-24,gun:7}],
      fire:[small?'索敵':'射撃',{lower:base*1.45,turret:14,gun:small?-6:4}],
      step:['歩行',{lower:base*.76,liftRF:stepSize(type)*.48,forwardRF:stepSize(type)*.41,forwardLF:-stepSize(type)*.32}]};
  }else if(type==='truck'){
    controls[type]={'車体':[angle('steer','前輪の向き',-34,34),angle('gate','荷台の後板',0,105)]};
    poses[type]={stand:['直進',{}],watch:['右折',{steer:-28}],open:['荷下ろし',{gate:90}]};
  }else if(d.group==='車両'){
    const high=radarTypes.includes(type),rockets=type==='mlrs';
    controls[type]={[rockets?'発射機':'砲塔']:[turret,
      angle('gun',rockets||type==='adats'?'発射機の仰角':type==='marder2'||high?'機関砲の仰角':'主砲の仰角',rockets?0:-9,high?69:rockets?54:type==='marder2'?45:22),
      ...(high?[angle('radar','レーダーの向き',-180,180)]:[])]};
    poses[type]={stand:['移動',{}],watch:['警戒',{turret:30,gun:8,...(high?{radar:-33}:{})}],fire:['展開',{turret:-22,gun:high||rockets?41:14}]};
  }else{
    const blades=['ch47','ka50','ah64d','v22'].includes(type);
    const props=type==='ac130',tilt=type==='v22',plane=!blades;
    const extras=tilt?[angle('tilt','ナセルの前傾',0,90)]:type==='ah64d'?[angle('tail','尾部ローター',0,360)]:[];
    controls[type]={'機体':[...controls.rah66['機体'],...(plane?[angle('elevator',type==='eurofighter'?'カナード':'昇降舵',-25,25)]:[])]};
    if(blades||props) controls[type][props?'プロペラ':'ローター']=[angle('rotor',props?'プロペラの回転':'ローターの回転',0,360),...extras];
    const alt=plane?Math.min(28,Math.max(12,d.size*.35)):8;
    poses[type]={stand:[type==='ah64d'?'駐機':blades?'滞空':'水平飛行',{altitude:type==='ah64d'?0:alt}],
      bank:['旋回',{altitude:alt,bank:21,flight:4,...(tilt?{tilt:58}:{})}],
      fly:[blades?'低空飛行':'上昇',{altitude:blades?6:alt,flight:blades?-6:12,...(tilt?{tilt:90}:{})}]};
  }
}
for(const [type,m] of Object.entries(poseSpecs))if(m.legs===2&&!isType12(type)&&type!=='autruche'){
  for(const s of sides){
    const leg=controls[type][s==='L'?'左脚':'右脚'];
    leg.push(angle('toePitch'+s,'足先の傾き',-25,type==='panther'?90:50));
    if(type==='panther')leg.push(angle('forefoot'+s,'甲の反り',-50,0));
  }
}

// Shared foot hinges keep the same value in either mode. In particular,
// the Autruche claw and the Panther forefoot are not ankle rotations.
function bipedAngles(type,s){
  const panther=type==='panther',suffix=panther?'_'+s:'.'+limb(type,s);
  const joint=(key,label,bone,axis,lo,hi)=>jointAngle(key+s,label,bone+suffix,axis,lo,hi);
  return panther?[
    joint('legHipX','股関節 X','Thigh','X',-105,65),
    joint('legHipY','股関節 Y','Thigh','Y',-40,40),
    joint('legHipZ','股関節 Z','Thigh','Z',-40,40),
    joint('legKnee','膝','Shin','X',0,125),
    joint('legAnkleX','足首 X','Ankle','X',-85,70),
    joint('legAnkleY','足首 Y','Ankle','Y',-35,35),
    joint('legAnkleZ','足首 Z','Ankle','Z',-30,30),
    joint('legToe','つま先の反り','Toe','X',-10,0)
  ]:[
    joint('legHipX','股関節','Hip','X',-55,57),
    joint('legKnee','膝','Knee','X',-50,65),
    joint('legAnkleX','足首','Ankle','X',-12,12)
  ];
}
for(const s of sides){
  const leg=controls.panther[s==='R'?'右脚':'左脚'];
  const forefoot=leg.pop();
  leg.push(...bipedAngles('panther',s),[...forefoot,{shared:true}]);
}

const bodyFields = Object.fromEntries(Object.entries(controls).map(([type,parts])=>[type,Object.values(parts).flat()]));
const pantherGun=(unit,s)=>(unit.stores?.['arm'+s]??(s==='R'?'gatling':'kem'))==='gatling';
export function pantherPod(unit,s){
  if(s==='R')return pantherGun(unit,s)?'Pod_R':'Pod_Kem_R';
  return pantherGun(unit,s)?'Pod_Gatling_L':'Pod_L';
}
const aimSide=unit=>pantherGun(unit,'R')||!pantherGun(unit,'L')?'R':'L';
const pantherSet=unit=>Number(pantherGun(unit,'R'))+2*Number(pantherGun(unit,'L'));
const autrucheRunning=autrucheControls(true);
const highRun=new Map();
const pantherControls=new Map();
const heldControls=new WeakMap();
export function controlsFor(unit){
  const parts=baseControls(unit);
  if(!carriesGun(unit))return parts;
  // Retain the original channels for stride sampling and unequipping.
  if(!heldControls.has(parts))heldControls.set(parts,{...parts,'戦車砲':[gunYaw,gunPitch]});
  return heldControls.get(parts);
}
function baseControls(unit){
  const running=unit.gait==='run';
  if(running&&unit.type==='autruche')return autrucheRunning;
  if(running&&isType12(unit.type)){
    if(!highRun.has(unit.type))highRun.set(unit.type,unit.type==='vw1'?channels.controls(true,true):highMacsEditor.controls(false,true));
    return highRun.get(unit.type);
  }
  if(unit.type!=='panther')return controls[unit.type];
  const key=pantherSet(unit);
  if(key===1)return controls.panther;
  if(!pantherControls.has(key)){
    const parts={...controls.panther};
    for(const s of sides){
      const gun=pantherGun(unit,s);
      const source=controls.panther[gun?'右腕':'左腕'];
      const fields=source.slice(0,3).map(([k,...rest])=>[k.slice(0,-1)+s,...rest]);
      if(gun&&s===aimSide(unit))fields.push(source[3]);
      parts[s==='R'?'右腕':'左腕']=fields;
    }
    pantherControls.set(key,parts);
  }
  return pantherControls.get(key);
}
export function clampPantherArms(unit){
  if(unit.type!=='panther')return;
  if(!pantherSet(unit))delete unit.values.barrel;
  const parts=controlsFor(unit);
  for(const part of ['右腕','左腕'])for(const [k,,min,max] of parts[part]){
    if(unit.values[k]!==undefined)unit.values[k]=clamp(unit.values[k],min,max);
  }
}
const poseFields=unit=>carriesGun(unit)||unit.type==='panther'||((isType12(unit.type)||unit.type==='autruche')&&unit.gait==='run')?Object.values(controlsFor(unit)).flat():bodyFields[unit.type];
const legKeys=Object.fromEntries(Object.entries(legsLabel).map(([key,label])=>[label,key]));
export const legSide = part=>part==='右脚'?'R':part==='左脚'?'L':legKeys[part]??'';
export function bodyValue(unit,field) {
  const [key,,,,,,meta]=field;
  if(key==='gun'&&unit.values.stepGun!==undefined)return unit.values.gun??unit.values.stepGun;
  return unit.values[key] ?? meta?.initial ?? 0;
}

// Earlier scenes used one angle for both main-wing trailing edges or both thrusters.
const legacyFields = [angle('headPitch','',-20,20),angle('thruster','',-15,60),angle('flap','',...rig.rotation.extended)];
const toeFlexFields=sides.map(s=>angle('toeFlex'+s,'',...rig.joints.Toe.normal.X));
const pantherToeFields=sides.map(s=>angle('toeFlex'+s,'',-10,0));
export function readPoseValues(unit,from,rangesInto,check) {
  const v=unit.values={};
  rangesInto(v,from,poseFields(unit),true);
  if(unit.gait==='run'&&(unit.type==='panther'||unit.type==='highmacs'))
    rangesInto(v,from,[angle('runYaw','',-5,5),angle('runChest','',-5,5)],true);
  if(unit.pose==='step'&&carriesGun(unit))rangesInto(v,from,[angle('stepGun','',-.8,.8)],true);
  if(unit.type==='autruche'&&unit.pose==='step')
    rangesInto(v,from,[length('stepShift','',-.11,.11),angle('stepTwist','',-4,4)],true);
  if(unit.type==='panther'&&unit.pose==='step'){
    rangesInto(v,from,pantherToeFields,true);
    if(unit.gait)rangesInto(v,from,sides.map(s=>length('liftBase'+s,'',0,2)),true);
  }
  if(unit.type==='panther'||unit.type==='autruche'){
    for(const s of sides){
      const key='legReach'+s;
      if(from[key]!==undefined){
        check(from[key]===1||(unit.type==='panther'&&from[key]===2));
        v[key]=from[key];
      }
    }
  }
  if(!isType12(unit.type)){
    if(['tiger','autruche','panther'].includes(unit.type)){
      for(const [part,fields] of Object.entries(controlsFor(unit))){
        const side=legSide(part);
        if(side)for(const [key,,,,,,meta] of fields)if(meta?.direct)
          check((v[key]!==undefined)===manualLeg(unit,side));
      }
    }
    return;
  }
  rangesInto(v,from,legacyFields,true);
  // Gait samples store toe motion relative to the flat foot. A legacy
  // step without these optional channels keeps its original stance.
  if(unit.pose==='step')rangesInto(v,from,toeFlexFields,true);
  for(const s of sides) {
    if(v.thruster!==undefined) v['thruster'+s] ??= v.thruster;
    if(v.flap!==undefined) v['flap'+s] ??= v.flap;
    // A single leg is one complete local pose or one foot target.
    const direct=manualLeg(unit,s);
    check(fieldsFor(legJoints,s).every(([key])=>(v[key]!==undefined)===direct));
  }
  delete v.thruster;
  delete v.flap;
}
export function resetPart(unit,part) {
  const defaults = poses[unit.type][unit.pose][1];
  if(part==='戦車砲')delete unit.values.stepGun;
  for (const [key,,,,,,meta] of controlsFor(unit)[part]) {
    if (meta?.direct)delete unit.values[key];
    else if (!isType12(unit.type) || defaults[key]!==undefined) unit.values[key]=defaults[key]??0;
    else delete unit.values[key];
  }
  clampPantherArms(unit);
  if ((unit.type==='autruche'||unit.type==='panther')&&legSide(part)) delete unit.values['legReach'+legSide(part)];
  if (unit.type==='panther'&&legSide(part)) delete unit.values['liftBase'+legSide(part)];
  if (isType12(unit.type)&&part==='頭部') delete unit.values.headPitch;
  if ((isType12(unit.type)||unit.type==='panther')&&legSide(part)) delete unit.values['toeFlex'+legSide(part)];
}

export function setPose(unit, key) {
  const { altitude = 0, ...settings } = poses[unit.type][key][1];
  if (isAir(unit.type) || key === 'jump' || key === 'flight' || unit.pose === 'jump' || unit.pose === 'flight') unit.height = altitude;
  unit.pose = key;
  unit.values = settings;
  clampPantherArms(unit);
}

export function createUnit(type, x = 0, z = 0) {
  const unit = { type, x, z, height: 0, yaw: 0, pitch: 0, roll: 0, scale: 1 };
  if (machines[type]) {
    unit.paint = Object.keys(paintOptions(type))[0];
    unit.color = '#944739';
    if (type === 'highmacs') unit.stores = standardStores();
    setPose(unit, 'stand');
  }
  return unit;
}

export function assetNames(unit) {
  if (unit.type === 'highmacs') {
    const ids=['highmacs-a'];
    if(Object.values(unit.stores??{}).some(k=>k==='hydra'||k==='javelin'))ids.push('highmacs-b');
    if(carriesGun(unit))ids.push('smoothbore120');
    return ids;
  }
  return machines[unit.type] ? [unit.type] : [];
}

function parseModel(buffer, id) {
  let offset = 0;
  const take = (Ctor, count) => {
    const start = offset;
    offset += count * Ctor.BYTES_PER_ELEMENT;
    if (offset > buffer.byteLength) throw new Error('モデルのデータが途中で切れています。');
    return start % Ctor.BYTES_PER_ELEMENT ? new Ctor(buffer.slice(start, offset)) : new Ctor(buffer, start, count);
  };
  const desc = JSON.parse(new TextDecoder().decode(take(Uint8Array, take(Uint32Array, 1)[0])));
  if (desc.model !== id) throw new Error('機種とデータが一致しません。');
  // Upper bits of surface.x identify two-tone panels or tyre wear.
  // The articulated nozzles sit under the blue intake housings.
  const zones = [];
  if (id === 'highmacs-a' || id === 'vw1') {
    for (const [name] of desc.bones) {
      let zone = 0;
      if (/^(Head$|Wing\.|Flap\.|Stub\.|Rudder\.|Upper\d|Rear\d)/.test(name)) zone = 1;
      else if (name === 'Chest') zone = 3;
      // The calf mount's painted cheeks belong to the leg armour. Its
      // pivot and ball joint already have a bare-metal paint mask.
      else if (id==='highmacs-a' && name.startsWith('CalfLever.')) zone = 0;
      else if (/^(Vane|Jet|Lift|Heel|Calf)/.test(name)) zone = 4;
      else if (name.startsWith('Ankle.')) zone = 5;
      zones.push(zone);
    }
  }
  let geometries = {};
  for (const group of desc.groups) {
    const n = group.count;
    const xyz = take(Uint16Array, 3*n);
    const position = new Float32Array(n * 3);
    for (let i = 0; i < position.length; i++) position[i] = group.min[i%3] + xyz[i] * group.step[i%3];
    const normals = take(Int8Array, 3*n);
    const material = take(Uint8Array, n);
    const stride = group.materials.some(m=>m.roughness>0 && m.metalness>=0) ? 4 : 2;
    const colors = new Uint8Array(3*n), attributes = new Uint8Array(stride*n);
    // Both variants use the same two untextured cloth materials for the
    // rigid folds and the skinned portions of the leg jackets.
    if (isTiger(id)) for (const m of group.materials) {
      if (!m.paint && m.tile < 0 && m.rgb.every(c=>c===.8)) m.rgb=[.137,.145,.152];
    }
    // RIG 026 palette. The neutral hull and its panel variants take paint.
    // The upper bits distinguish the two white placeholders for hardware
    // and bare metal, leaving glass, boots and optics untouched.
    if (id==='autruche') {
      for (const index of [1,4,5,6]) group.materials[index].paint=1;
      group.materials[7].paint=4;
      group.materials[8].paint=8;
      // Both sensor panes use the Panther scope lens tint.
      group.materials[13].rgb=[.018,.18,.226];
    }
    const palette = group.materials.map(m => m.rgb.map(x => Math.round(255 * Math.sqrt(x))));
    for (let i = 0; i < n; i++) {
      colors.set(palette[material[i]], 3*i);
      const m = group.materials[material[i]];
      attributes[stride*i] = m.paint;
      attributes[stride*i + 1] = m.tile + 1;
      if(stride===4 && m.roughness>0){
        attributes[stride*i + 2] = Math.round(m.roughness*255);
        attributes[stride*i + 3] = Math.round(m.metalness*255);
      }
    }
    const geometry = new T.BufferGeometry();
    const add = (key, data, size, normalized = false) => geometry.setAttribute(key, new T.BufferAttribute(data, size, normalized));
    add('position', position, 3);
    add('normal', normals, 3, true);
    add('color', colors, 3, true);
    add('surface', attributes, stride);
    add('uv', take(Uint16Array, n*2), 2, true);
    const joints = take(Uint8Array, n*4);
    if (zones.length && group.name === 'body') {
      for (let i = 0; i < n; i++) {
        const zone = zones[joints[4*i]];
        if (zone === 3 && group.materials[material[i]].tile < 0) {
          // Separate grab rails on both sides of the chest and intake housings.
          const x = Math.abs(position[3*i]), y = position[3*i+1], z = position[3*i+2];
          if (x>1.1 && x<1.3 && y<-.45 && z<6.7) continue;
          if (x>1.82 && x<2 && y>1.16 && y<2.45 && z>7.6 && z<7.74) continue;
        }
        if (zone === 5) {
          // The guards share a material with the bellows. Measure sideways
          // in the splayed foot's rest frame and leave the fasteners alone.
          const m = group.materials[material[i]];
          const lateral = Math.abs(position[3*i]) + .096*position[3*i+1] - 2.017;
          if (m.paint || m.rgb[0] > .04 || Math.abs(lateral) < (id==='vw1' ? .18 : .223)) continue;
          // Use the same base shade and paint response as the adjacent armour.
          attributes[stride*i]=1;
          if(stride===4){attributes[4*i+2]=184;attributes[4*i+3]=33;}
          colors.set([68,72,74],3*i);
        }
        attributes[stride*i] |= zone << 2;
      }
    }
    add('skinIndex', joints, 4);
    add('skinWeight', take(Uint8Array, n*4), 4, true);
    const levels = group.indices.map(length => {
      const planes = take(Uint8Array, length * 4);
      const indices = n < 65536 ? new Uint16Array(length) : new Uint32Array(length);
      let j = 0;
      for (let i = 0; i < length; i++) {
        j += planes[i] | (planes[i+length] << 8) | (planes[i+2*length] << 16) | (planes[i+3*length] << 24);
        indices[i] = j;
      }
      return new T.BufferAttribute(indices, 1);
    });
    const lens=optics(desc,group,geometry,levels,material);
    // Optical glass, lamps and the intake baffle have a dedicated shader.
    if(stride===4)for(let i=0;i<n;i++)if(lens[3*i])attributes[4*i+2]=attributes[4*i+3]=0;
    add('optic',lens,3);
    if(group.name==='body'){
      if(id==='highmacs-a'||id==='sturmtiger')tyreWear(desc,geometry);
      if(id==='highmacs-a')highmacsSurfaces(desc,geometry,levels,material,group.materials);
    }
    const shapes=levels.map((indices,i)=>{
      const g=i===0?geometry:new T.BufferGeometry();
      if(i)g.attributes={...geometry.attributes};
      g.setIndex(indices);
      return g;
    });
    if(id==='panther')geometries=splitPanther(desc.bones,shapes,material,group);
    else geometries[group.name]=shapes;
  }
  let atlas = null;
  if (desc.atlas) {
    const size = desc.atlas;
    atlas = new T.DataTexture(take(Uint8Array, size*size*2), size, size, T.RGFormat);
    atlas.generateMipmaps = true;
    atlas.minFilter = T.LinearMipmapLinearFilter;
    atlas.magFilter = T.LinearFilter;
    atlas.needsUpdate = true;
  }
  if (offset !== buffer.byteLength) throw new Error('モデル形式を確認してください。');
  return { ...desc, geometries, atlas };
}

// End faces share vertices with the wing skins. Give just those triangles
// their own finish, and add dark inward-facing surfaces inside the ducts.
// All detail levels share the same extra vertices and original skin weights.
function highmacsSurfaces(desc,g,levels,material,palette){
  const {position,skinIndex}=g.attributes;
  const count=position.count, copied=new Map();
  const kinds=desc.bones.map(([name])=>name==='Chest'?'chest':
    name.startsWith('Wing.')?'wing':name.startsWith('Thruster.')?'duct':null);
  const plane=(i,axis,value)=>Math.abs(Math.abs(position.array[3*i+axis])-value)<.001;
  const copy=(i,inside)=>{
    if(!copied.has(i))copied.set(i,{index:count+copied.size,inside});
    return copied.get(i).index;
  };
  for(const [level,indices] of levels.entries()){
    const faces=indices.array, lining=[];
    for(let j=0;j<faces.length;j+=3){
      const i=faces[j],kind=kinds[skinIndex.getX(i)];
      if(!kind)continue;
      const m=material[i],b=faces[j+1],c=faces[j+2];
      // The textured duct spans both the fixed chest and moving nozzle.
      const duct=palette[m].tile===0&&(kind==='duct'||kinds[skinIndex.getX(b)]==='duct'||kinds[skinIndex.getX(c)]==='duct');
      // Both end plates face away from the opening. Identify their flat
      // surfaces in bind space, independently of material order or tilt.
      const flat=(axis,value)=>plane(i,axis,value)&&plane(b,axis,value)&&plane(c,axis,value);
      const stop=kind==='duct'&&flat(2,5.8);
      const baffle=kind==='chest'&&position.getZ(i)>7.4&&flat(1,2.301);
      if(duct||stop||baffle){
        lining.push(copy(i,true),copy(c,true),copy(b,true));
        continue;
      }
      // Bind-space planes of the fixed wing's rim and inset, and the
      // three recessed levels at the root of the folding outer panel.
      const fixed=kind==='chest'&&position.getY(i)>1.36&&position.getZ(i)>7.24&&
        ((m===12&&flat(0,2.84))||(m===8&&flat(0,2.814)));
      const folding=kind==='wing'&&m===17&&(flat(2,7.313)||flat(2,7.284)||flat(2,7.203));
      if(fixed||folding){
        faces[j]=copy(i,false);
        faces[j+1]=copy(b,false);
        faces[j+2]=copy(c,false);
      }
    }
    const all=new Uint32Array(faces.length+lining.length);
    all.set(faces);
    all.set(lining,faces.length);
    levels[level]=new T.BufferAttribute(all,1);
  }
  for(const [key,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize,src=attr.array;
    const data=new src.constructor((count+copied.size)*size);
    data.set(src);
    for(const [i,{index,inside}] of copied){
      const offset=index*size;
      if(key==='surface'){
        if(size===4)data.set(inside?[240,0]:[184,33],offset+2);
        continue;
      }
      if(key==='color')data.set(inside?[23,26,29]:[56,61,65],offset);
      else for(let k=0;k<size;k++)data[offset+k]=src[i*size+k]*(inside&&key==='normal'?-1:1);
    }
    g.setAttribute(key,new T.BufferAttribute(data,size,attr.normalized));
  }
}

// A broad asymmetric scuff turns once per revolution. The repeating
// tread alone can appear to run backwards when sampled at display rate.
// Encode wear in unused zone numbers on bare rubber, never on a hub.
function tyreWear(desc,g){
  const {position,skinIndex,surface}=g.attributes, bones=hierarchy(desc);
  const high=desc.model==='highmacs-a';
  const axles=desc.bones.map(([name])=>/^(FrontWheel\.|RearWheel\.|Wheel_)/.test(name)?
    bones[name].matrixWorld.clone().invert():null);
  const p=V();
  for(let i=0;i<position.count;i++){
    const axle=axles[skinIndex.getX(i)];
    if(!axle||(high&&surface.getY(i)!==6))continue;
    p.fromBufferAttribute(position,i).applyMatrix4(axle);
    const a=Math.atan2(p.z,high?p.y:p.x);
    const scuff=.5+.5*Math.cos(a+.36*Math.sin(a+.7));
    surface.setX(i,4*(6+Math.round(56*scuff**3)));
  }
}

// Keep every source mesh together at every detail level. A chest-weighted
// feed outlet and its isolated rivet heads must move with the gun assembly.
function splitPanther(bones,levels,materials,source){
  const attrs=levels[0].attributes,n=attrs.position.count;
  const check=ok=>{if(!ok)throw new Error('パンターの兵装データを確認してください。')};
  check(source.parts?.length===276&&source.rivets===345&&bones.length===80);
  // On the Panther the thigh weight is constant around each pleat ring.
  // Follow the six recessed seams through the almost flat front panel;
  // the sides and back already have deep relief. Bake into cloth colour
  // once, so skinning, reduced meshes and photos share the same folds.
  const thighs=bones.map(([name])=>name.startsWith('Thigh_'));
  const shins=bones.map(([name])=>name.startsWith('Shin_'));
  const tags=bones.map(([name])=>name==='Pod_L'?1:/^(Pod_R|Rotor|Chute_)/.test(name)?2:0);
  const parts=[[],[],[]],counts=[0,0,0],part=new Uint8Array(n),local=new Uint32Array(n);
  let first=0,cleats=0,fittings=0;
  for(const [end,role] of source.parts){
    check(end>first&&end<=n);
    let group=role==='outlet'?2:0;
    for(let i=first*4;i<end*4;i++)if(attrs.skinWeight.array[i])group|=tags[attrs.skinIndex.array[i]];
    check(group<3);
    parts[group].push([first,end]);
    if(role==='cleat')cleats++;
    else if(role)fittings++;
    const metal=role||bones[attrs.skinIndex.getX(first)][0]==='Rotor';
    for(let i=first;i<end;i++){
      part[i]=group;local[i]=counts[group]++;
      // Keep the Woodland KEM outer face identifiable after exchanging pods.
      if(materials[i]===8)attrs.surface.setX(i,6); // paint 2, zone 1
      if(materials[i]===3){
        const a=attrs.skinIndex.getX(i), b=attrs.skinIndex.getY(i);
        if(thighs[a]&&shins[b]||shins[a]&&thighs[b]){
          const weight=attrs.skinWeight.array[i*4+(thighs[a]?0:1)];
          const y=attrs.position.getY(i);
          // P06 folds have centres at quantized weights 40, 75, ..., 215.
          const valley=Math.abs(weight-(40+35*Math.round((weight-40)/35)));
          if(weight>=37&&weight<=218&&valley<=3&&y<.43){
            const occlusion=1-.49*Math.min(1,(.43-y)/.30);
            for(let c=0;c<3;c++)attrs.color.array[3*i+c]=Math.round(attrs.color.array[3*i+c]*occlusion);
          }
        }
      }
      if(metal&&materials[i]!==5){
        attrs.surface.setX(i,0);
        // Two fittings use shared olive armour swatches in the source.
        // Keep the recesses darker than the links and retain the worn edges.
        if(materials[i]===2)attrs.color.setXYZ(i,.205,.214,.218);
        if(materials[i]===7)attrs.color.setXYZ(i,.258,.269,.274);
      }
    }
    first=end;
  }
  check(first===n&&fittings===5&&cleats===19&&counts.every(Boolean));
  const result=parts.map((ranges,k)=>{
    const geometries=levels.map(()=>new T.BufferGeometry());
    for(const [name,a] of Object.entries(attrs)){
      const size=a.itemSize, data=new a.array.constructor(counts[k]*size);
      for(const [first,end] of ranges)data.set(a.array.subarray(first*size,end*size),local[first]*size);
      const attr=new T.BufferAttribute(data,size,a.normalized);
      for(const g of geometries)g.setAttribute(name,attr);
    }
    return geometries;
  });
  levels.forEach(({index},lod)=>{
    const sizes=[0,0,0],a=index.array;
    for(let i=0;i<a.length;i+=3){
      const k=part[a[i]];
      check(k===part[a[i+1]]&&k===part[a[i+2]]);
      sizes[k]+=3;
    }
    const buffers=sizes.map((size,k)=>counts[k]<65536?new Uint16Array(size):new Uint32Array(size));
    const offsets=[0,0,0];
    for(let i=0;i<a.length;i++){
      const k=part[a[i]];
      buffers[k][offsets[k]++]=local[a[i]];
    }
    buffers.forEach((data,k)=>result[k][lod].setIndex(new T.BufferAttribute(data,1)));
  });
  const [body,kem,gun]=result;
  const groups={body,'armL-kem':kem,'armR-gatling':gun};
  const mirror=pantherMirrorBones(bones);
  for(const [key,source] of [['armR-kem',kem],['armL-gatling',gun]]){
    let copy;
    Object.defineProperty(groups,key,{enumerable:true,get:()=>copy??=mirrorPanther(source,mirror)});
  }
  return groups;
}

function pantherMirrorBones(bones){
  const remap=Uint8Array.from(bones,(_,i)=>i);
  const rename=name=>name==='Pod_L'?'Pod_Kem_R':name==='Pod_R'?'Pod_Gatling_L':
    name==='Shoulder_L'?'Shoulder_R':name==='Shoulder_R'?'Shoulder_L':
    /^(Rotor|Chute_|At_Chute_)/.test(name)?name+'_L':name;
  bones.slice().forEach(([name,parent,data],i)=>{
    if(rename(name)===name)return;
    if(name.startsWith('Shoulder_')){
      remap[i]=bones.findIndex(([n])=>n===rename(name));
      return;
    }
    // Reflect the local translation and conjugate the rotation about X.
    const [x,y,z,qx,qy,qz,qw]=data;
    remap[i]=bones.length;
    bones.push([rename(name),rename(parent),[-x,y,z,qx,-qy,-qz,qw],null]);
  });
  return remap;
}

function mirrorPanther(levels,mirror){
  const attrs={...levels[0].attributes};
  for(const k of ['position','normal','skinIndex'])attrs[k]=attrs[k].clone();
  for(const a of [attrs.position.array,attrs.normal.array])for(let i=0;i<a.length;i+=3)a[i]*=-1;
  const joints=attrs.skinIndex.array;
  for(let i=0;i<joints.length;i++)joints[i]=mirror[joints[i]];
  return levels.map(source=>{
    const geometry=new T.BufferGeometry(),index=source.index.clone(),a=index.array;
    geometry.attributes={...attrs};
    for(let i=0;i<a.length;i+=3){const j=a[i];a[i]=a[i+1];a[i+1]=j}
    geometry.setIndex(index);
    return geometry;
  });
}

export class Fleet {
  constructor(preview=false) {
    this.preview=preview;
    this.fast=preview?null:new Fleet(true);
  }
  cache = new Map();
  pending = new Map();

  async load(items, signal) {
    const ids = [...new Set(items.flatMap(assetNames))];
    await Promise.all(ids.map(id => this.request(id, signal)));
  }

  async request(id, signal) {
    signal.throwIfAborted();
    if (this.cache.has(id)) return;
    // If a user selects an unfinished thumbnail,
    // the editor can keep its request when the rest of the gallery closes.
    let job = this.pending.get(id);
    if (!job) {
      const controller = new AbortController();
      job = { controller, users: 0, promise: this.fetchModel(id, controller.signal) };
      this.pending.set(id, job);
    }
    job.users++;
    const release = () => {
      if (--job.users === 0) {
        this.pending.delete(id);
        if (!this.cache.has(id)) job.controller.abort();
      }
    };
    let cancel;
    const cancelled = new Promise((_, reject) => {
      cancel = () => reject(signal.reason);
      signal.addEventListener('abort', cancel, { once: true });
    });
    try {
      await Promise.race([job.promise, cancelled]);
    } finally {
      signal.removeEventListener('abort', cancel);
      release();
    }
  }

  async fetchModel(id, signal) {
    if (Object.hasOwn(retired,id)) throw new Error('この機種は表示できません。');
    const revision=['highmacs-a','tiger','sturmtiger'].includes(id)?'18.44':
      id==='panther'?'18.42':id==='autruche'?'18.48':this.preview?'18.36':'18.35';
    const suffix=(this.preview?'.fast.bin?v=':'.bin?v=')+revision;
    const response=await fetch('/diorama/assets/models/'+id+suffix,
      {signal,priority:this.preview?'high':'auto'});
    if (!response.ok) throw new Error('モデルを取得できませんでした。');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    const data = await new Response(stream).arrayBuffer();
    signal.throwIfAborted();
    const model=parseModel(data,id);
    if(!!model.preview!==this.preview)throw new Error('モデルの種類が一致しません。');
    this.cache.set(id,model);
  }
}

// Patterns use the part's bind coordinates, so the paint follows its armour.
function finish(atlas, livery, metres) {
  const material = new T.MeshStandardMaterial({ roughness: .72, metalness: .13, vertexColors: true });
  const uniforms = {
    navigating:{value:false},
    factoryA:{value:new T.Color(livery?.[0]??0)},factoryB:{value:new T.Color(livery?.[1]??0)},
    factoryScale:{value:livery?.[2]??0}, rolling:{value:false},
    metres: { value: metres }, scheme: { value: 0 }, singleTint: { value: new T.Color() }, lightPanel: { value: new T.Color() }, panelAtlas: { value: atlas },
  };
  material.userData.paint = uniforms;
  material.customProgramCacheKey = () => atlas ? 'panel' : 'solid';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const varying = 'varying vec3 hull; varying vec3 surfaceInfo; varying vec2 panelUV; varying vec2 finishData;\n';
    shader.vertexShader = varying + 'attribute vec4 surface;\n' + shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\n hull = position; surfaceInfo = vec3(mod(surface.x,4.),surface.y,floor(surface.x/4.)); panelUV = uv; finishData=surface.zw/255.;');
    shader.fragmentShader = varying + `
      uniform int scheme;
      uniform bool rolling, navigating;
      uniform float metres;
      uniform vec3 factoryA, factoryB;
      uniform float factoryScale;
      uniform vec3 singleTint;
      uniform sampler2D panelAtlas;
      #ifdef AUTRUCHE
      uniform mat3 roofUV;
      uniform vec2 paintFinish;
      // Sample either side of the same fragment. Differencing adjacent
      // fragment pairs makes a narrow diagonal groove glint in dotted lines.
      vec2 slopeAt(vec2 uv,vec2 dx,vec2 dy) {
        return vec2(textureGrad(panelAtlas,uv+.5*dx,dx,dy).g - textureGrad(panelAtlas,uv-.5*dx,dx,dy).g,
                    textureGrad(panelAtlas,uv+.5*dy,dx,dy).g - textureGrad(panelAtlas,uv-.5*dy,dx,dy).g);
      }
      #endif
      float grain(vec3 p) {
        p = fract(p * vec3(0.1031,0.1030,0.0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x+p.y)*p.z);
      }
      float pattern(vec3 p) {
        vec3 a = floor(p), b = fract(p);
        b = b*b*(3.0-2.0*b);
        return mix(
          mix(mix(grain(a),grain(a+vec3(1,0,0)),b.x),mix(grain(a+vec3(0,1,0)),grain(a+vec3(1,1,0)),b.x),b.y),
          mix(mix(grain(a+vec3(0,0,1)),grain(a+vec3(1,0,1)),b.x),mix(grain(a+vec3(0,1,1)),grain(a+vec3(1)),b.x),b.y),b.z);
      }
      // Bind-space camouflage. Keep the paint edge narrow up close
      // and filter it when a whole machine occupies a small thumbnail.
      float paintMask(float n, float level) {
        float w = clamp(fwidth(n)*.54, .004, .09);
        return smoothstep(level-w,level+w,n);
      }
      vec3 helicopterPaint(vec3 p) {
        // Wide olive / earth bands crossing the fuselage. Pinch, then flare
        // the boundary. Only short sections carry a tapering charcoal edge.
        float u = p.y + .68*p.x - .32*p.z;
        float v = p.z + .39*p.x + .11*p.y;
        float bend = .43*sin(1.82*v+.68*u)+.17*sin(3.1*v-1.4*u)+.21*sin(1.7*p.x);
        float seam = sin(2.52*(u+bend))+.34*sin(1.32*u-2.46*v)+.18*cos(3.24*p.x+.75*v);
        float tip = sin(2.37*v+1.05*u)+.58*cos(1.48*p.x-1.2*u+.35*v);
        float edge = seam+.12;
        float width = abs(edge);
        // Round the narrow hook on the upper chest in bind space.
        #ifdef HIGH_MACS
        if(surfaceInfo.z > 2.5 && surfaceInfo.z < 3.5) {
          float end = 1.-smoothstep(.10,.57,distance(p,vec3(-.68,-1.33,6.82)));
          width = length(vec2(edge,.25*end))+.1*end;
        }
        #endif
        float sweep = .20+.42*tip-width;
        vec3 olive = vec3(.077,.097,.047), earth = vec3(.266,.183,.098);
        vec3 coat = mix(olive,earth,paintMask(seam,.05));
        return mix(coat,vec3(.015,.018,.015),paintMask(sweep,0.));
      }
      #ifdef AUTRUCHE
      // Split a cell into tetrahedra. Straight segments give the white
      // patches broken corners without projecting a grid onto the armour.
      float snowField(vec3 q) {
        vec3 a=floor(q), f=fract(q);
        vec3 s=step(f.yzx,f), hi=s*(1.-s.zxy), mid=max(s,1.-s.zxy);
        float lo=min(f.x,min(f.y,f.z)), top=max(f.x,max(f.y,f.z));
        float between=f.x+f.y+f.z-top-lo;
        return dot(vec4(grain(a),grain(a+hi),grain(a+mid),grain(a+1.)),
                   vec4(1.-top,top-between,between-lo,lo))-.5;
      }
      float snowCover=0.;
      vec3 winterPaint(vec3 p) {
        // Short, slanting blocks of snow over two overlapping grey greens.
        // Use the neutral shell, so patches wrap edges and move with it.
        vec3 t=vec3(.83*p.x-.55*p.y, .55*p.x+.83*p.y, p.z+.28*p.y);
        vec3 q=vec3(t.x+.35*t.z,t.y-.54*t.x,t.z-.43*t.x-.41*t.y);
        float large=snowField(q*vec3(1.62,1.49,3.20)-2.8);
        float split=snowField(q.yzx*vec3(2.53,3.11,3.46)-.89);
        float edge=snowField(t*7.6+1.13);
        float snow=min(large+.12,.152+split)+.195*edge;
        float grey=snowField(t*2.36-2.21)-.32*split+.18*edge;
        float shin=smoothstep(1.31,1.7,p.z)*(1.-smoothstep(2.55,3.34,p.z));
        float foot=1.-smoothstep(.38,1.04,p.z);
        snow+=smoothstep(.96,1.36,abs(p.x))*(.102*shin-.12*foot);
        vec3 ground=mix(vec3(.10,.116,.122),vec3(.285,.326,.319),paintMask(grey,.02));
        snowCover=paintMask(snow,.046);
        return mix(ground,vec3(.636,.668,.664),snowCover);
      }
      // The hull is in the neutral stance (Z up, nose towards -Y). Carry
      // each broad diagonal over the folds rather than tiling every panel.
      vec3 frenchPaint(vec3 p) {
        bool sand = scheme == ${schemes.indexOf('desertFR')};
        bool winter = scheme == ${schemes.indexOf('winterFR')};
        if(winter) return winterPaint(p);
        vec3 q = p * vec3(.88,.72,.96);
        float shift = pattern(q*1.25+4.7)-.5;
        float bends = pattern(q*2.62-2.8)-.5;
        if(sand) {
          // Separate islands on the cheeks of the turret, launcher,
          // upper leg, shin guard and the roots of the toes.
          vec3 t=vec3(abs(p.x),p.y,p.z);
          t.y+=.39*shift+.16*bends+.08*p.x;
          t.z+=.29*bends+.085*p.x;
          float side=abs(t.y-.68-.27*(t.z-5.4))-.39;
          float nose=length(vec3(.85*t.x,t.y+1.55,t.z-5.35))-.61;
          float rear=abs(t.y-3.42+.32*(t.z-5.))- .43;
          float upper=abs(t.z-3.86+.26*t.y)-.24;
          float shin=abs(t.z-1.72+.18*t.y)-.43;
          float toe=abs(t.y+.54+.33*(t.x-1.8))-.36;
          float turret=max(min(min(side,nose),rear),4.54-t.z);
          float legs=min(max(shin,t.y-1.6),max(toe,t.z-.86));
          float d=min(turret,min(upper,legs));
          return mix(vec3(.615,.474,.283),vec3(.21,.184,.111),paintMask(-d,0.));
        }
        float u=.85*p.y+.67*p.x-.50*p.z + 1.24*min(0.,p.z-4.2);
        float w=.92*p.z-.21*p.y+.28*p.x;
        float bands=sin(2.63*u+1.38*shift+.46*bends)+.53*sin(2.38*w+1.7*shift)+.24*cos(3.41*p.x-.54*p.z);
        float bars=cos(3.33*w+.99*u-1.22*shift-.42*bends)+.43*sin(2.73*u+2.1*shift)+.18*bends;
        vec3 coat=mix(vec3(.085,.121,.079),vec3(.225,.145,.090),paintMask(bands,.33));
        return mix(coat,vec3(.022,.026,.023),paintMask(bars,.69));
      }
      #endif
      vec3 germanPaint(vec3 p, bool desert, bool snow) {
        vec3 q = p*vec3(.84,.71,.94);
        if (desert) q = q.yzx*vec3(1.14,1.23,1.04)+9.7;
        float fine = pattern(q*3.12-1.8);
        float field = .77*pattern(q+.83) + .23*fine;
        float accent = .84*pattern(q*1.24-3.47) + .16*fine;
        vec3 ground = desert ? vec3(.494,.371,.224) : vec3(.084,.109,.052);
        vec3 second = desert ? vec3(.267,.150,.073) : vec3(.118,.066,.040);
        vec3 dark = desert ? vec3(.176,.177,.132) : vec3(.012,.016,.014);
        float blackLevel = desert ? .598 : .556;
        if (!desert) {
          // Interlocking patches. Wrap each long diagonal across panel seams,
          // with rounded returns and smaller, isolated brown lobes.
          vec3 r = vec3(.87*p.x+.46*p.z, .79*p.y-.41*p.z, .57*p.z-.22*p.x);
          vec3 edge = vec3(pattern(r+17.),pattern(r-4.),pattern(r+5.6))-.5;
          r += .52*edge;
          field = .83*pattern(r*1.18+.45)+.17*pattern(r*2.03-2.);
          #ifdef TIGER_LIFT
          // Move the broad black patches away from the feet while keeping
          // the same brown field, fine breakup and underlying winter pattern.
          accent = .81*pattern(r-3.85)+.19*pattern(1.93*r+7.8);
          blackLevel = .606;
          #else
          accent = .81*pattern(r+2.53)+.19*pattern(1.93*r+7.8);
          #endif
        }
        vec3 coat = mix(ground, second, paintMask(field,desert ? .516 : .586));
        coat = mix(coat,dark,paintMask(accent,blackLevel));
        if (!snow) return coat;
        // Whitewash over the very same forest pattern, with worn edges.
        float wear = pattern(q*14.4);
        float wash = .71*pattern(q*.94-7.2)+.21*fine+.08*wear;
        return mix(coat,vec3(.552,.581,.572)*(.86+.20*wear),paintMask(wash,.454)*.965);
      }
      uniform vec3 lightPanel;
      // Use the original panel coordinates, even when the pose changes.
      vec3 twoTone(vec3 base, float shade) {
        float zone = surfaceInfo.z;
        if (zone > 4.5) return lightPanel*.846;
        if (zone > 3.5) return base;
        bool blue = zone > .5;
        float x = abs(hull.x);
        if (zone > 2.5) {
          // Pale leading lips on the intakes and trim around the end plates.
          bool lip = x < 1.88 && hull.z > 7.23 && hull.y > .45 && hull.y < .84;
          // Follow the two sloping edges of the pentagonal shoulder plate.
          float edge = max(.92*(hull.z-7.02), .57*(7.02-hull.z))-.36;
          bool border = surfaceInfo.y > 4.5 && (hull.y < edge+.105 || hull.y > .95);
          bool rim = border || (x > 2.84 && hull.y < 1.09 && surfaceInfo.y < .5);
          bool spine = hull.y > .73 && hull.z < 7.36 && x < .38;
          bool waist = hull.z < 5.805 && x < .55;
          blue = !(lip || rim || spine || waist);
        }
        return (blue ? singleTint : lightPanel)*shade;
      }
      vec3 repaint(vec3 base) {
        #ifdef AUTRUCHE
        bool solid = scheme == ${schemes.indexOf('custom')};
        if(!solid && scheme < ${schemes.indexOf('tricolorFR')}) return base;
        if(surfaceInfo.z > 1.5) return vec3(.124,.132,.128);
        if(surfaceInfo.z > .5) return vec3(.052,.058,.059);
        if(surfaceInfo.x <= .5) return base;
        return solid ? singleTint : frenchPaint(hull*metres);
        #else
        if(surfaceInfo.x < 0.5) return base;
        if(scheme == 0 && surfaceInfo.x < 1.5) {
          if(factoryScale <= 0.)return base;
          // Low-frequency paint patches stay fixed to each articulated part.
          vec3 q = hull * factoryScale * vec3(1.14,.84,1.08);
          float detail = pattern(q*10.2);
          float n=pattern(q)*.676+pattern(q*2.86+1.9)*.263+detail*.061;
          float level=clamp(.6+dot(base,vec3(1.3,2.4,.6)),.72,1.2);
          vec3 coat=mix(base,factoryA*level,smoothstep(.48,.507,n));
          vec3 patches=mix(coat,factoryB*level,smoothstep(.632,.648,pattern(q*1.43-4.1)));
          return patches*(.868+.264*detail);
        }
        float tone = clamp(dot(base, vec3(3.5,5.7,2.6)),0.56,1.28);
        if(scheme==1 || scheme==7) return singleTint * tone;
        float shade = .48 + .52*tone;
        if (scheme == ${schemes.indexOf('graphite')}) return singleTint*shade;
        if (scheme == ${schemes.indexOf('skySplit')}) return twoTone(base,shade);
        if (scheme == ${schemes.indexOf('helicopter')}) return helicopterPaint(hull*metres)*shade;
        if (scheme >= ${schemes.indexOf('forestDE')}) {
          return germanPaint(hull*metres,scheme == ${schemes.indexOf('sandDE')},scheme == ${schemes.indexOf('snowDE')})*shade;
        }
        vec3 a = vec3(.090,.122,.063), b = vec3(.103,.067,.041), c = vec3(.019,.024,.021);
        if(scheme==3) {a=vec3(.56,.41,.22); b=vec3(.33,.197,.105); c=vec3(.164,.115,.067);}
        if(scheme==4) {a=vec3(.8,.81,.78); b=vec3(.32,.364,.39); c=vec3(.096,.126,.125);}
        if(scheme==5) {a=vec3(.15,.166,.162); b=vec3(.051,.063,.072); c=vec3(.33,.34,.32);}
        if(scheme==6) {a=vec3(.12,.21,.32); b=vec3(.037,.068,.122); c=vec3(.29,.36,.44);}
        vec3 uvw = scheme==5 ? floor(hull*5.0)*.2 : hull;
        float n = pattern(uvw*1.16+3.21)*.74 + pattern(uvw*3.0)*.26;
        return mix(mix(a,b,smoothstep(.532,.546,n)),c,smoothstep(.636,.648,n))*tone;
        #endif
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb = repaint(diffuseColor.rgb * diffuseColor.rgb);
      #ifdef PANTHER
      // P047: measure across the sloping face of both interchangeable pods.
      if(surfaceInfo.z > .5){
        float slope = length(vec2(1.,.098/1.447));
        vec2 p = abs(hull.yz-vec2(-1.04272,4.2408))*vec2(slope,1.)*(.79/.548);
        float hi = max(p.x,p.y), lo = min(p.x,p.y);
        float sd = max(hi-.172,abs(lo-.245*hi-.038)-.011);
        float aa = clamp(.5*fwidth(sd),.5*.79/512.,24.*.79/512.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.552,.638,.565),1.-smoothstep(-aa,aa,sd));
      }
      #elif defined(TIGER_LIFT)
      if (surfaceInfo.z > .5 && surfaceInfo.z < 1.5) {
        // National cross | Leopard 3 | 089. The packed 1024 px stencil covers
        // 360 mm. Its eight mirrored strokes each have two straight edges per side.
        vec2 p = abs(hull.yz-vec2(-.47307,3.39945+TIGER_LIFT))*(1024./.36);
        float hi = max(p.x,p.y), lo = min(p.x,p.y);
        float inner = .18018*hi + 56.297 + .18518*max(0.,hi-217.);
        float outer = .38695*hi + 76.469 - .06910*max(0.,hi-206.);
        float sd = max(hi-369.,max(inner-lo,lo-outer));
        float aa = clamp(.5*fwidth(sd),.5,80.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.767,.819,.775),1.-smoothstep(-aa,aa,sd));
      }
      #endif
      bool tyre = rolling && surfaceInfo.z >= 6.;
      if(tyre){
        float wear = (surfaceInfo.z - 6.) / 56.;
        #ifdef HIGH_MACS
          wear *= .26;
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.021,.023,.025),.72)
                         + vec3(.065,.06,.052)*wear;
      }
      #ifdef AUTRUCHE
      float antiSlip = 0.;
      #endif
      ${atlas ? `
        vec2 mask = navigating ? vec2(.502,.796) : texture2D(panelAtlas, panelUV).rg;
        float hasTile = step(.5, surfaceInfo.y)*(tyre ? .28 : 1.);
        #ifdef AUTRUCHE
        // The glacis has a second layout for the seam surrounding the lids.
        vec2 slope=vec2(0.), ux=dFdx(panelUV), uy=dFdy(panelUV);
        if(!navigating && hasTile>.5){
          vec2 seamUV=panelUV;
          float joint=mask.g;
          if(abs(surfaceInfo.y-2.)<.5){
            antiSlip=mask.r;
            diffuseColor.rgb *= mix(vec3(1.),vec3(.267,.305,.309)/vec3(.38,.43,.42),antiSlip);
            slope=slopeAt(panelUV,ux,uy)*.92*.0038;
            seamUV=(roofUV*vec3(panelUV,1.)).xy;
            ux=mat2(roofUV)*ux;
            uy=mat2(roofUV)*uy;
            joint=textureGrad(panelAtlas,seamUV,ux,uy).g;
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.020,.023),1.-joint);
          slope+=slopeAt(seamUV,ux,uy)*.75*.0025;
        }
        #else
        diffuseColor.rgb *= mix(1.,clamp(mask.r*1.992, .08, 2.),hasTile);
        float groove = (mask.g-.796)*hasTile;
        diffuseColor.rgb *= 1. + clamp(groove*.56,-.42,.1);
        #endif
      ` : ''}
    `);
    if (atlas) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      if(!navigating){
        vec3 dx = -dFdx(vViewPosition), dy = -dFdy(vViewPosition);
        vec3 rx = cross(dy,normal), ry = cross(normal,dx);
        float det = dot(dx,rx);
        #ifdef AUTRUCHE
        vec3 grad = rx*slope.x + ry*slope.y;
        #else
        vec3 grad = .0063 * (rx*dFdx(groove) + ry*dFdy(groove));
        #endif
        normal = normalize(normal - sign(det)*grad/max(1.e-8,abs(det)));
      }
    `);
    opticalFinish(shader);
    // Per-material finish lives in z/w. A zero roughness reserves the optical path.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        if(finishData.x>0.) {
          roughnessFactor=finishData.x;
          metalnessFactor=finishData.y;
          #ifdef AUTRUCHE
          if(surfaceInfo.x>.5 && (scheme == ${schemes.indexOf('custom')} || scheme >= ${schemes.indexOf('tricolorFR')})) {
            roughnessFactor=mix(paintFinish.x,.64,snowCover);
            metalnessFactor=mix(paintFinish.y,.065,snowCover);
          }
          roughnessFactor=mix(roughnessFactor,.945,antiSlip);
          metalnessFactor=mix(metalnessFactor,.015,antiSlip);
          #endif
        }
      `)
      .replace('#include <opaque_fragment>', `
        #if NUM_HEMI_LIGHTS > 0
        if(!navigating && finishData.x>0. && (metalnessFactor>.2 || roughnessFactor<.6)) {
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
        #ifdef AUTRUCHE
        // Preserve differences in the sunlit snow before the display clips
        // them to white. Apply one scale to RGB to retain the light's hue.
        if(snowCover>0.) {
          float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
          float excess=max(peak-.60,0.);
          outgoingLight*=1.-snowCover*excess*excess/((.39+excess)*max(.60,peak));
        }
        #endif
        #include <opaque_fragment>
      `);
  };
  return material;
}

// All offsets are relative to the user's unchanged controls. Apply them
// only while posing a new run sample, including an adopted one. The hip
// rotation is already removed in poseWalker, so this is a ground heading.
function runRotation(unit) {
  const v=unit.values,panther=unit.type==='panther';
  if(v.runChest===undefined||unit.gait!=='run'||(!panther&&unit.type!=='highmacs'))return;
  const held=carriesGun(unit),side=panther?aimSide(unit):'R';
  const yaw=panther?'podYaw'+side:held?'gunYaw':'swingR';
  const weapons=panther?[yaw,'podYaw'+(side==='R'?'L':'R')]:[yaw];
  const aimed=canAim(unit.type,unit.stores)&&(!!v.turn||weapons.some(key=>v[key]!==undefined));
  const fields=poseFields(unit);
  function travel(key){
    const [lo,hi]=manualRange(unit,fields.find(f=>f[0]===key)),at=v[key]??0;
    return [Math.min(0,lo-at),Math.max(0,hi-at)];
  }
  // Fit the complete oscillation inside the remaining traverse. Clipping
  // each frame would hold the chest at one end for up to half a cycle.
  const amplitude=panther?3.5:4;
  let [lo,hi]=travel('turn');
  lo=Math.max(-amplitude,lo);
  hi=Math.min(amplitude,hi);
  if(aimed)for(const key of weapons){
    if(key!==yaw&&v[key]===undefined)continue;
    const [min,max]=travel(key);
    lo=Math.max(lo,-max);
    hi=Math.min(hi,-min);
  }
  const chest=(lo+hi)/2+(hi-lo)/2*clamp(v.runChest/amplitude,-1,1);
  const offsets={turn:chest};
  // At neutral the M813A1 shoulder cannot swing inward. Let the arm
  // follow the chest symmetrically until a direction has been specified.
  if(panther||held||aimed)for(const key of weapons)
    offsets[key]=clamp(-chest*(aimed?1:.76),...travel(key));
  offsets.head=clamp(offsets[yaw]??0,...travel('head'));
  return offsets;
}

function pantherPose(b, v, unit) {
  b.Hatch.rotateX(-toRad(v.hatch));
  for (const s of ['L','R']) {
    b['Shoulder_'+s].rotateX(-toRad(v['shoulder'+s]));
    const gun=pantherGun(unit,s),pod=b[pantherPod(unit,s)];
    // Both pods pitch about their attachment to the shoulder, also when mirrored.
    const tilt=-v['pod'+s];
    pod.rotateZ(toRad(v['podYaw'+s]));
    pod.rotateX(toRad(tilt));
    if(gun)b[s==='L'?'Rotor_L':'Rotor'].rotateY(toRad(v.barrel));
    b['Cover_'+s].rotateX(-toRad(v.cover));
  }
  b.Root.updateMatrixWorld(true);
  // Keep the drum fixed on the chest. Each inlet follows its own pod.
  const invChest=b.Chest.matrixWorld.clone().invert(),goal=new T.Matrix4(),p=V(),q=Q();
  for(const s of sides){
    if(!pantherGun(unit,s))continue;
    for(let i=1;i<=24;i++){
      const n='Chute_'+String(i).padStart(2,'0')+(s==='L'?'_L':'');
      const link=b[n],blend=smooth(i/25,0,1);
      goal.multiplyMatrices(invChest,b['At_'+n].matrixWorld);
      link.position.lerp(p.setFromMatrixPosition(goal),blend);
      link.quaternion.slerp(q.setFromRotationMatrix(goal),blend);
    }
  }
}

function tankPose(b, v) {
  b.Turret.rotateZ(toRad(v.turret));
  b.Gun.rotateY(toRad(v.gun));
  if (b.TOW) {
    b.TOW.rotateX(-toRad(.9*v.tow));
    b.TOWCover.rotateZ(-toRad(170*smooth(v.tow,62,100)));
    b.CIV.rotateZ(toRad(v.sight));
    b.CommanderHatch.rotateY(toRad(v.hatch));
    b.GunnerHatch.rotateY(toRad(v.gunnerHatch));
  } else {
    b.CommanderSight.rotateZ(toRad(v.sight));
    b.Hatch.rotateY(toRad(v.hatch));
    b.Barrel.position.x += v.recoil;
    b.MG_Yaw.rotateZ(toRad(v.mgTurn));
    b.MG_Pitch.rotateY(toRad(v.mgPitch));
  }
}

function pantherUpper(b, v, unit) {
  b.Chest.rotateZ(toRad(v.turn));
  b.Scope.rotateZ(toRad(v.head));
  pantherPose(b, v, unit);
}

// Solve against resting ankle positions. Rotations are relative to the joint
// frames, including the radial hip and separate upper arm of the two Tigers.
function extraLeg(b,type,s,v,direct) {
  const tag=limb(type,s);
  const hip=b['Hip_'+tag], arm=b['Arm_'+tag], knee=b['Shin_'+tag], ankle=b['Ankle_'+tag];
  const a0=world(hip), k0=world(knee), f0=world(ankle);
  const restHip=orientation(hip);
  const upper=k0.clone().sub(a0), lower=f0.clone().sub(k0);
  const a=upper.length(), l=lower.length(), straight=a+l;
  const goal=f0.clone().add(V(Math.sign(a0.x)*v['out'+s],-v['forward'+s],v['lift'+s]));
  const flat=orientation(ankle).premultiply(along(X,toRad(v['toePitch'+s]??0)))
    .premultiply(along(Z,toRad(v['foot'+s])));
  const requiredDrop=()=>{
    const d=world(hip).sub(goal);
    return d.z-Math.sqrt(Math.max(0,straight*straight-d.x*d.x-d.y*d.y));
  };
  const solve=()=>{
    const d=goal.clone().sub(world(hip));
    if (arm) {
      // The four hip pivots follow the hull. Solve each leg in its
      // original frame so that hull pitch does not tip the feet.
      if(v.lean)hip.quaternion.copy(orientation(hip.parent).invert().multiply(restHip));
      if(direct){
        hip.rotateY(toRad(v['legYaw'+s]));
        arm.rotateX(toRad(v['legArm'+s]));
        knee.rotateZ(toRad(v['legTwist'+s])).rotateX(toRad(v['legShin'+s]));
        ankle.rotateZ(toRad(v['legAnkleZ'+s])).rotateX(toRad(v['legAnkleX'+s])).rotateY(toRad(v['legAnkleY'+s]));
        b['Toe_'+tag].rotateX(toRad(v['toe'+s]));
        return 0;
      }
      const radial=p=>Math.hypot(p.x,p.y);
      const pitch=p=>Math.atan2(p.z,radial(p));
      const bend=-Math.acos(clamp((d.lengthSq()-a*a-l*l)/(2*a*l),-1,1));
      hip.rotateY(Math.atan2(d.y,d.x)-Math.atan2(upper.y,upper.x));
      arm.rotateX(pitch(d)-Math.atan2(l*Math.sin(bend),a+l*Math.cos(bend))-pitch(upper));
      knee.rotateX(pitch(lower)-pitch(upper)-bend);
      if(b['Toe_'+tag])b['Toe_'+tag].rotateX(toRad(v['toe'+s]));
      else b['Wheel_'+tag].rotateY(toRad(v['toe'+s]));
    } else {
      // Keep the rest knee's pole as the foot crosses the hip. Several
      // walkers have reversed knees or legs pointing diagonally outwards.
      const ref=f0.clone().sub(a0).normalize(), dir=d.clone().normalize();
      const pole=upper.clone().addScaledVector(ref,-upper.dot(ref)).normalize()
        .applyQuaternion(Q().setFromUnitVectors(ref,dir));
      const r=clamp(d.length(),Math.abs(a-l)+1e-7,straight);
      const projection=(r*r+a*a-l*l)/(2*r);
      const mid=dir.clone().multiplyScalar(projection).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-projection*projection)));
      const end=dir.multiplyScalar(r).sub(mid);
      const swing=Q().setFromUnitVectors(upper.normalize(),mid.normalize());
      hip.quaternion.copy(orientation(hip.parent).invert()).multiply(swing);
      knee.quaternion.copy(swing).invert().multiply(Q().setFromUnitVectors(lower.normalize(),end.normalize()));
    }
    ankle.quaternion.copy(orientation(knee).invert().multiply(flat));
    return world(ankle).distanceTo(goal);
  };
  return {solve,requiredDrop};
}

// Integer turns close the loop. Radii are about 0.243 m and 0.360 m.
export const rollerTurns={highmacs:highmacs.motions.roll.turns,sturmtiger:4};
// The High-Macs tyres have raised tread. Cache just those vertices in
// axle coordinates so turning the wheel never pushes a lug below the sole.
function treadPoints(desc,skeleton){
  if(desc.treads)return desc.treads;
  const treads=desc.treads={};
  const byIndex=skeleton.bones.map(b=>/^(Front|Rear)Wheel\./.test(b.name)?(treads[b.name]=[]):null);
  const {position,skinIndex}=desc.geometries.body[0].attributes;
  for(let i=0;i<position.count;i++){
    const j=skinIndex.getX(i);
    if(byIndex[j])byIndex[j].push(V().fromBufferAttribute(position,i).applyMatrix4(skeleton.boneInverses[j]));
  }
  return treads;
}
function rollWheels(machine,phase){
  const {bones:b,type}=machine;
  const angle=phase*rollerTurns[type]*2*Math.PI;
  if(type==='highmacs'){
    for(const [name,points] of Object.entries(treadPoints(machine.desc,machine.skeleton))){
      const wheel=b[name],up=Z.clone().applyQuaternion(orientation(wheel.parent).invert());
      const rest=up.clone().applyQuaternion(wheel.quaternion.clone().invert());
      wheel.rotateX(angle);
      const turned=up.clone().applyQuaternion(wheel.quaternion.clone().invert());
      let before=Infinity,after=Infinity;
      for(const p of points){
        before=Math.min(before,p.dot(rest));
        after=Math.min(after,p.dot(turned));
      }
      wheel.position.addScaledVector(up,before-after);
    }
  }else if(type==='sturmtiger'){
    for(const s of legsOf(type))b['Wheel_'+limb(type,s)].rotateY(angle);
  }
}

function turretPose(b,type,v) {
  b.Turret.rotateZ(toRad(v.turret));
  if (type==='marder2') b.Gun.rotateY(toRad(v.gun));
  else (b.Mantlet||b.Gun).rotateX(-toRad(v.gun));
  if (b.Radar) b.Radar.rotateZ(toRad(v.radar));
  if (isTiger(type)) {
    b.Barrel.position.y+=v.recoil;
    b.Scope.rotateZ(toRad(v.sight));
    b.Hatch.rotateX(-toRad(v.hatch));
  }
}

function extraPose(b,unit,v) {
  const {type}=unit;
  const legs=legsOf(type).map(s=>extraLeg(b,type,s,v,type==='tiger'&&manualLeg(unit,s)));
  if(legs.length===2||v.lean)b.Body.rotateX(toRad(v.lean));
  b.Body.position.add(V(v.hipX,-v.hipZ,-v.lower));
  const drop=Math.max(0,...legs.map(l=>l.requiredDrop()));
  b.Body.position.z-=drop;
  const error=Math.max(...legs.map(l=>l.solve()));
  if (b.Turret) turretPose(b,type,v);
  else {
    b.Chest.rotateZ(toRad(v.turn));
    b.Head.rotateZ(toRad(v.head));
    for(const s of sides)b['Pod_'+s].rotateZ(toRad(v['podYaw'+s])).rotateX(-toRad(v['pod'+s]));
    if(b.Cannon)b.Cannon.rotateX(-toRad(v.gun));
  }
  return {drop,error};
}

const originalX=type=>['m2a3','marder2','leopard3','rah66','ah64d'].includes(type);
const mast=V(-.065,0,1).normalize();
function aircraftPose(b,type,v) {
  if (originalX(type)) {
    b.Body.rotateY(toRad(v.flight)).rotateX(toRad(v.bank));
    b.MainRotor.rotateOnAxis(type==='ah64d'?mast:Z,toRad(v.rotor));
    b.TailRotor.rotateY(toRad(v.tail));
    return;
  }
  b.Body.rotateX(-toRad(v.flight)).rotateY(toRad(v.bank));
  if(b.MainRotor){
    b.MainRotor.rotateZ(toRad(v.rotor));
    b.TailRotor.rotateZ(-toRad(v.rotor));
  }
  if (b.TiltL) for (const s of sides){
    b['Tilt'+s].rotateX(toRad(v.tilt));
    b['Rotor'+s].rotateZ(toRad(v.rotor)*(s==='L'?1:-1));
  }
  if (b.Prop0) for(let i=0;i<4;i++)b['Prop'+i].rotateY(toRad(v.rotor));
  if (b.Elevator) b.Elevator.rotateX(toRad(v.elevator));
}

function partName(name, type) {
  const parts=controls[type];
  if (isAir(type)) {
    if (/Rotor|Tilt|Prop/.test(name))return parts['プロペラ']?'プロペラ':'ローター';
    return '機体';
  }
  if(parts['上面'] && /Hatch|Scope|Sight|CIV|MG/.test(name)) return '上面';
  if(!machines[type].legs) return Object.keys(parts)[0];
  if(machines[type].legs>2){
    const suffix=limb(type,name.slice(-2));
    if(name.includes('_') && legsLabel[suffix])return legsLabel[suffix];
    if(/Turret|Barrel|Mantlet|Gun/.test(name))return parts['砲塔']?'砲塔':'照準器';
    return '胴体';
  }
  if(type==='autruche'){
    if(/^(Hip|Knee|Ankle|Toe|Claw|Barrel|Rod)\./.test(name))return limb(type,name.at(-1))==='L'?'左脚':'右脚';
    return name==='Body'?'全身':'砲塔';
  }
  if (name==='Cannon')return '機関砲';
  if (/Thigh|Hip|Knee|Shin|Ankle|Forefoot|Toe|Wheel|Calf|Heel/.test(name)) return name.endsWith('R') ? '右脚' : '左脚';
  if (/Shoulder|Elbow|Wrist|Finger|Thumb|Pod|Rotor|Chute/.test(name)) return name.endsWith('L') ? '左腕' : '右腕';
  if (name === 'Head') return '頭部';
  if (/Hatch|Scope/.test(name)) return '照準器';
  if (isType12(type) && /Thruster|Vane|Jet/.test(name)) return 'スラスター';
  if (isType12(type) && /Wing|Flap|Lift|Stub|Rudder|Upper\d|Rear\d/.test(name)) return '翼・ルーバー';
  return '胴体';
}

// Bone boxes also provide framing and shadow bounds.
function hitVolumes(desc, skel, group='body') {
  desc.volumes ||= {};
  if (desc.volumes[group]) return desc.volumes[group];
  const boxes = skel.bones.map(()=>new T.Box3());
  const { position, skinIndex } = desc.geometries[group][0].attributes;
  const point = V();
  for (let i=0; i<position.count; i++) {
    const bone = skinIndex.getX(i);
    boxes[bone].expandByPoint(point.fromBufferAttribute(position,i).applyMatrix4(skel.boneInverses[bone]));
  }
  desc.volumes[group] = boxes.map((box,i)=>({box,i})).filter(v=>!v.box.isEmpty());
  return desc.volumes[group];
}

// The boxes only reject distant rays. On the first pick after a pose change,
// cache the drawn triangles in rig space, in small batches for pointer moves.
function pickSurface(mesh,ray,near) {
  const g=mesh.geometry,index=g.index.array;
  const a=V(),b=V(),c=V(),p=V();
  if(mesh.pickData?.geometry!==g){
    const points=new Float32Array(3*g.attributes.position.count),blocks=[];
    // These meshes use an identity bind matrix. Apply up to four weights
    // directly, without allocating vectors for each influence.
    mesh.skeleton.update();
    const matrices=mesh.skeleton.boneMatrices;
    const {position,skinIndex,skinWeight}=g.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      let px=0,py=0,pz=0;
      for(let j=4*i;j<4*i+4;j++){
        const weight=skinWeight.array[j]/255;
        if(!weight)continue;
        const k=skinIndex.array[j]*16;
        px+=weight*(x*matrices[k]+y*matrices[k+4]+z*matrices[k+8]+matrices[k+12]);
        py+=weight*(x*matrices[k+1]+y*matrices[k+5]+z*matrices[k+9]+matrices[k+13]);
        pz+=weight*(x*matrices[k+2]+y*matrices[k+6]+z*matrices[k+10]+matrices[k+14]);
      }
      points[3*i]=px;points[3*i+1]=py;points[3*i+2]=pz;
    }
    for(let start=0;start<index.length;start+=288){
      const box=new T.Box3(),end=Math.min(start+288,index.length);
      for(let j=start;j<end;j++)box.expandByPoint(a.fromArray(points,3*index[j]));
      blocks.push({box,start,end});
    }
    mesh.pickData={geometry:g,points,blocks};
  }
  const {points,blocks}=mesh.pickData;
  for(const {box,start,end} of blocks){
    if(!ray.intersectsBox(box))continue;
    for(let j=start;j<end;j+=3){
      a.fromArray(points,3*index[j]);b.fromArray(points,3*index[j+1]);c.fromArray(points,3*index[j+2]);
      if(!ray.intersectTriangle(a,b,c,true,p))continue;
      const d=ray.origin.distanceToSquared(p);
      if(d>=near.d)continue;
      const da=p.distanceToSquared(a),db=p.distanceToSquared(b),dc=p.distanceToSquared(c);
      const vertex=index[j+(da<=db&&da<=dc?0:db<=dc?1:2)];
      near.d=d;near.point.copy(p);
      near.bone=mesh.skeleton.bones[g.attributes.skinIndex.getX(vertex)];
      near.mount=mesh.userData.mount;
    }
  }
}

export class Machine {
  constructor(type, fleet) {
    this.type = type;
    this.fleet = fleet;
    const desc = this.desc = fleet.cache.get(type === 'highmacs' ? 'highmacs-a' : type);
    const b = this.bones = hierarchy(desc);
    const bones=desc.bones.map(([name])=>b[name]);
    if(type==='highmacs'){
      this.smooth=gunRig();
      bones.push(...this.smooth.bones);
    }
    this.skeleton = new T.Skeleton(bones);
    if(this.smooth)b.Chest.add(this.smooth.root);
    this.base = stance(b, desc, type === 'highmacs');
    this.bodyBoxes = hitVolumes(desc, this.skeleton);
    this.boxes = this.bodyBoxes;
    if (type === 'highmacs') {
      const elbow = b['Elbow.R'];
      this.muzzle = elbow.worldToLocal(V().fromArray(desc.groups.find(g=>g.name==='armR-xm813').muzzle));
      reset(b, desc.poses.ready);
      this.bore = V(0,-1,0).applyQuaternion(orientation(elbow).invert());
      reset(b);
    }
    this.material = finish(desc.atlas,desc.livery,machines[type].scale);
    if(type==='highmacs')this.material.defines.HIGH_MACS=1;
    if(type==='panther')this.material.defines.PANTHER=1;
    if(isTiger(type))this.material.defines.TIGER_LIFT=type==='tiger'?'0.0':'0.5';
    if(type==='autruche'){
      this.material.defines.AUTRUCHE=1;
      if(desc.roofUV){
        const top=desc.groups[0].materials[5], uniforms=this.material.userData.paint;
        uniforms.roofUV={value:new T.Matrix3().fromArray(desc.roofUV)};
        uniforms.paintFinish={value:new T.Vector2(top.roughness,top.metalness)};
      }
    }
    this.object = new T.Group();
    this.rig = new T.Group();
    this.object.add(this.rig);
    this.rig.rotation.x = -Math.PI/2;
    if (originalX(type)) this.rig.rotation.z = Math.PI/2;
    this.object.scale.setScalar(machines[type].scale);
    this.meshes = {};
    this.attach('body',desc.geometries.body);
  }

  // The gun's baked panel UVs address its own atlas, also in the picker.
  weaponMaterial(id) {
    if(id!=='smoothbore120')return this.material;
    return this.gunMaterial??=finish(this.fleet.cache.get(id).atlas,null,machines[this.type].scale);
  }

  attach(key, levels) {
    const material=key==='armR-smoothbore120'?this.weaponMaterial('smoothbore120'):this.material;
    const mesh = new T.SkinnedMesh(levels[this.level??0], material);
    if(this.type==='panther'&&key!=='body')mesh.userData.mount=key.startsWith('armL-')?'左腕':'右腕';
    if(key==='armR-smoothbore120')mesh.userData.mount='戦車砲';
    mesh.bindMode = T.DetachedBindMode;
    mesh.bind(this.skeleton, new T.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    const source=this.desc.geometries[key]?this.desc.model:
      key==='armR-smoothbore120'?'smoothbore120':'highmacs-b';
    this.meshes[key] = { mesh, levels, source };
    this.rig.add(mesh);
  }

  detail(low,camera,height,navigating=false) {
    let level=low?1:0;
    if(low&&camera?.isPerspectiveCamera&&height){
      // Estimate projected pixels per source metre at the middle of the body.
      // Hysteresis keeps small camera movements from switching back and forth.
      const depth=this.object.position.clone();
      depth.y+=this.desc.groups[0].step[2]*32767.5*this.object.scale.x;
      depth.applyMatrix4(camera.matrixWorldInverse);
      const px=height*camera.projectionMatrix.elements[5]*this.object.scale.x/(2*Math.max(.01,-depth.z));
      if(px<(this.level===2?100:85))level=2;
    }
    // Keep the ordinary pose, skeleton and hit volumes during navigation.
    // At close range use the existing close LOD so apertures stay sharp.
    this.level=this.desc.preview?0:level;
    for(const [key,{mesh,levels,source}] of Object.entries(this.meshes)){
      const fast=navigating && level===2 && this.fleet.fast?.cache.get(source);
      mesh.geometry=fast?.geometries?.[key]?.[0]??levels[this.level];
      mesh.material.userData.paint.navigating.value=navigating && level===2;
    }
  }

  pose(unit) {
    const b = this.bones;
    const v = Object.fromEntries(bodyFields[unit.type].map(field=>[field[0],bodyValue(unit,field)]));
    const panther=unit.type==='panther';
    const offsets=runRotation(unit);
    if(offsets)for(const [key,delta] of Object.entries(offsets))v[key]=(unit.values[key]??v[key]??0)+delta;
    const code=panther?pantherSet(unit):unit.type==='highmacs'?storesCode(unit):null;
    if(code!==null&&this.store!==code){
      let stores=unit.stores;
      if(panther){
        stores={armR:'gatling',armL:'kem',...stores};
        const side=aimSide(unit);
        this.aimPod=b[pantherPod(unit,side)];
        this.aimRotor=pantherGun(unit,side)?b[side==='R'?'Rotor':'Rotor_L']:null;
      }
      const boxes=[...this.bodyBoxes];
      for(const [name,{mesh}] of Object.entries(this.meshes))mesh.visible=name==='body';
      for(const [key,weapon] of Object.entries(stores)){
        if(weapon==='none')continue;
        const group=key+'-'+weapon;
        const data=this.desc.geometries[group]?this.desc:
          this.fleet.cache.get(weapon==='smoothbore120'?weapon:'highmacs-b');
        if(weapon==='smoothbore120'&&data.first!==this.desc.bones.length)
          throw new Error('滑腔砲と機体のリグが一致しません。');
        if(!this.meshes[group]) this.attach(group,data.geometries[group]);
        this.meshes[group].mesh.visible=true;
        boxes.push(...hitVolumes(data,this.skeleton,group));
      }
      // Reunite the chest and shoulder bounds before rotating them, as in
      // the original single mesh. Never mutate the fleet's shared boxes.
      if(panther){
        const merged=new Map();
        for(const {box,i} of boxes){
          if(merged.has(i))merged.get(i).box.union(box);
          else merged.set(i,{box:box.clone(),i});
        }
        this.boxes=[...merged.values()];
      }else this.boxes=boxes;
      this.store=code;
    }
    for(const {mesh} of Object.values(this.meshes))mesh.pickData=null;
    const { scheme, singleTint, lightPanel } = this.material.userData.paint;
    scheme.value = schemes.indexOf(unit.paint);
    this.material.userData.paint.rolling.value=unit.gait==='roll';
    const split=isType12(unit.type)&&unit.paint==='skySplit';
    singleTint.value.set(unit.paint==='custom'?unit.color:split&&unit.upperColor||paints[unit.paint][1]);
    if(split&&unit.lowerColor)lightPanel.value.set(unit.lowerColor);
    else lightPanel.value.setRGB(.483,.478,.451);
    reset(b, this.desc.poses[unit.pose]);
    const type=unit.type;
    const stand=type==='highmacs'?this.base.lift:-this.desc.groups[0].min[2];
    this.rig.position.y=unit.pose==='kneel'?0:stand;
    if (isType12(type)||type==='panther') this.leg=poseWalker(b,this.desc,this.base,unit,v,pantherUpper);
    else if(type==='autruche'){
      this.leg=poseAutruche(b,this.desc,v,s=>limb(type,s),unit);
      poseLaunchers(b,this.desc.launcher,v.launcher);
    }
    else if (machines[type].legs) this.leg=extraPose(b,unit,v);
    else if (isAir(type)) aircraftPose(b,type,v);
    else if (type==='leopard3'||type==='m2a3') tankPose(b,v);
    else if (type==='truck') {
      b.SteerL.rotateZ(toRad(v.steer));b.SteerR.rotateZ(toRad(v.steer));
      b.Gate.rotateX(-toRad(v.gate));
    } else turretPose(b,type,v);
    if(carriesGun(unit))holdGun(this.smooth,b,this.fleet.cache.get('smoothbore120'),unit,offsets?.gunYaw);
    if(unit.gait==='roll')rollWheels(this,unit.rollPhase??0);
    b.Root.updateMatrixWorld(true);
    followMechanisms(this,unit);
    this.move(unit);
  }

  // Compute in the rig's own coordinates so turning or banking the whole
  // model does not change how the user aims a particular articulation.
  sightLine() {
    if(this.meshes['armR-smoothbore120']?.mesh.visible)return gunSight(this.smooth);
    const b=this.bones;
    if (b.Mantlet) return {origin:world(b.Mantlet),axis:V(0,-1,0).applyQuaternion(orientation(b.Mantlet))};
    if (b.Turret) return {origin:world(b.Gun), axis:V(-1,0,0).applyQuaternion(orientation(b.Gun))};
    if(this.type==='panther'){
      // With two launchers the sight uses the centre of the right four-cell face.
      const pod=this.aimPod;
      const origin=this.aimRotor?world(this.aimRotor):pod.localToWorld(V(-.014,-1.977,-.4893));
      return {origin,axis:V(0,-1,0).applyQuaternion(orientation(pod))};
    }
    const right=b['Elbow.R'];
    // The stored reference frame has the barrel parallel to -Y. Its muzzle
    // is offset from the elbow pivot, so turning only the chest is insufficient.
    const aim=orientation(right);
    return {origin:right.localToWorld(this.muzzle.clone()), axis:this.bore.clone().applyQuaternion(aim)};
  }

  aimAt(unit, point) {
    if(!canAim(unit.type,unit.stores))return;
    const b=this.bones, v=unit.values;
    const target=this.rig.worldToLocal(point.clone());
    const fields=poseFields(unit);
    const side=unit.type==='panther'?aimSide(unit):'R';
    // Share the normal chest range with the editor. Keep the sight and arm limits independent.
    const held=carriesGun(unit);
    // Solve with the same stops as the sliders. A later clamp would leave
    // the sensor pointing along the discarded bore direction.
    const aimLimits=new Map();
    const range=key=>{
      if(!aimLimits.has(key)){
        const field=fields.find(f=>f[0]===key);
        const [lo,hi]=manualRange(unit,field);
        aimLimits.set(key,field[6]?.sign===-1?[-hi,-lo]:[lo,hi]);
      }
      return aimLimits.get(key);
    };
    const put=(key,value)=>{
      const [min,max]=range(key);
      unit.values[key]=clamp(Math.round(value*1000)/1000,min,max);
    };
    const yaw=d=>Math.atan2(d.x,-d.y)/RAD;
    const pitch=d=>Math.atan2(d.z,Math.hypot(d.x,d.y))/RAD;
    const wrap=a=>T.MathUtils.euclideanModulo(a+180,360)-180;
    const hm=unit.type==='highmacs';
    if(b.Turret) {
      const d=target.clone().sub(world(b.Turret));
      if(isTiger(unit.type))d.applyQuaternion(orientation(b.Body).invert());
      put('turret',b.Mantlet?yaw(d):Math.atan2(-d.y,-d.x)/RAD);
    } else {
      const pivot=hm?b['Shoulder.R']:b[pantherPod(unit,side)];
      const d=target.clone().sub(world(b.Chest)).applyQuaternion(orientation(b.Body).invert());
      const offset=Math.asin(clamp(pivot.origin.x/Math.max(.01,Math.hypot(d.x,d.y)),-1,1))/RAD;
      // The requested heading excludes the transient rotation of the hips.
      const hip=v.runChest===undefined?0:(v.runYaw??0);
      put('turn',wrap(yaw(d)+hip-offset-(held?carryYaw:0)));
      if(held)Object.assign(v,{gun:0,gunYaw:0});
      else if(hm)Object.assign(v,{armR:ready.armR,elbowR:ready.elbowR,twistR:0,swingR:0});
      else {v['pod'+side]=0;v['podYaw'+side]=0}
    }
    let best={...v}, error=Infinity;
    for(let n=0;n<9;n++) {
      this.pose(unit);
      const {origin,axis}=this.sightLine();
      const d=target.clone().sub(origin);
      const miss=axis.angleTo(d)/RAD;
      if(miss<error){error=miss;best={...v}}
      if(miss<.01)break;
      // Correct from the rear of the long tube for targets near its tip.
      if(held)d.addScaledVector(axis,-this.smooth.muzzle.y);
      if(b.Chest){
        const back=orientation(b.Chest).invert();
        d.applyQuaternion(back);axis.applyQuaternion(back);
      }else if(isTiger(unit.type)){
        const back=orientation(b.Body).invert();
        d.applyQuaternion(back);axis.applyQuaternion(back);
      }
      const dx=wrap(yaw(d)-yaw(axis)), dy=pitch(d)-pitch(axis);
      if(b.Turret) {
        put('turret',wrap(v.turret+dx));
        put('gun',(v.gun||0)+dy);
      } else {
        const field=held?'gunYaw':hm?'swingR':'podYaw'+side, desired=v[field]+dx;
        put(field,desired);
        put('turn',v.turn+desired-v[field]);
        if(held)put('gun',v.gun+dy);
        else if(hm) {
          const total=v.armR+v.elbowR+dy;
          put('armR',clamp(20+(total-46.118)*.44,total-range('elbowR')[1],total));
          put('elbowR',total-v.armR);
        } else put('pod'+side,v['pod'+side]+dy);
      }
    }
    unit.values=best;
    this.pose(unit);
    // The sensors swivel in yaw. Project the final bore direction into
    // the mount's plane, including when the gun reached its travel limit.
    const eye=b.Head||b.Scope||b.CommanderSight||b.CIV;
    if(eye){
      const d=this.sightLine().axis.applyQuaternion(orientation(eye.parent).invert());
      put(b.Chest?'head':'sight',b.Turret&&!b.Mantlet?Math.atan2(-d.y,-d.x)/RAD:yaw(d)-(runRotation(unit)?.head??0));
      this.pose(unit);
    }
    return error;
  }

  move(unit) {
    this.object.position.set(unit.x,unit.height,unit.z);
    this.object.rotation.set(-toRad(unit.pitch),toRad(unit.yaw),toRad(unit.roll),'YXZ');
    this.object.updateMatrixWorld(true);
  }

  bounds(ray = null) {
    const bounds = new T.Box3();
    const transform = new T.Matrix4();
    let distance = Infinity, part = '';
    for (const {box,i} of this.boxes) {
      const bone = this.skeleton.bones[i];
      transform.multiplyMatrices(this.rig.matrixWorld, bone.matrixWorld);
      bounds.union(box.clone().applyMatrix4(transform));
    }
    if(ray?.intersectsBox(bounds)){
      const local=ray.clone().applyMatrix4(this.rig.matrixWorld.clone().invert());
      const near={d:Infinity,point:V()};
      for(const {mesh} of Object.values(this.meshes))if(mesh.visible)pickSurface(mesh,local,near);
      if(near.bone){
        distance=ray.origin.distanceTo(near.point.applyMatrix4(this.rig.matrixWorld));
        part=near.mount??partName(near.bone.name,this.type);
      }
    }
    return { bounds, distance, part };
  }

  dispose() {
    this.material.dispose();
    this.gunMaterial?.dispose();
    this.skeleton.dispose();
    this.object.removeFromParent();
  }
}
