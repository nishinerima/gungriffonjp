import * as T from '/diorama/assets/vendor/three.module.min.js';
import { Fleet, Machine, createUnit, machines, retired, poseSpecs, poses, setPose, paints, paintOptions, controlsFor, clampPantherArms, toRad, assetNames,
  legSide, manualLeg, setLegMode, bodyValue, resetPart, readPoseValues, readStores,
  isType12, isAir, canAim, mounts, stationKeys, storesCode, storesFrom } from '/diorama/models.js?v=18.52.1';
import { applyLegEdit, constrainPose, manualRange } from '/diorama/limits.js?v=18.50';
import { Stage, Item, prepareProp, rollerDust, contactShadows, width, depth, stages, backgrounds, legacyBackgrounds, props, initialStage } from '/diorama/stage.js?v=18.56.1&r=2';
import { newYearScene, sunriseCamera } from '/diorama/newyear.js?v=18.56.1&r=2';
import { View, ratios, initialCamera, frameSize, photoSize } from '/diorama/camera.js?v=18.54';
import { stride, period, canRoll } from '/diorama/motion.js?v=18.52.1';
import { guideVectors, showAxes, clearAxes, renderJets } from '/diorama/axes.js?v=18.52.1';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const welcome=$('#welcome');
const panel=$('#panel'),roster=$('#roster'),el=$('#scene'),dialog=$('#dialog');
const V=(x,y,z)=>new T.Vector3(x,y,z);
const clamp=T.MathUtils.clamp;
const glyphs={
  menu:'M4 5h16M4 9h16M7 14l5 5 5-5',fold:'M4 5h16M4 9h16M7 19l5-5 5 5',
  play:'M6 4 20 12 6 20Z',pause:'M7 5v14M17 5v14',
  undo:'M9 5 3 11l6 6 M4 11h10a6 6 0 0 1 6 6v2',
  redo:'M15 5l6 6-6 6 M20 11H10a6 6 0 0 0-6 6v2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.6 2.55C12.6 12.2 12 12.6 12 14M12 17h.01',
  folder:'M3 19V5h7l2 2h8v4M3 19h16l3-8H6z',
  save:'M5 3h11l5 5v13H3V3zM8 3v6h8V3M7 21v-8h10v8',
  camera:'M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 19l-1.5-1.5M5 19l1.5-1.5M19 5l-1.5 1.5',
  sunrise:'M2 16h20M6 16a6 6 0 0 1 12 0M12 3v3M3.5 7.5l2 2M20.5 7.5l-2 2M5 20h14',
  fit:'M4 13l-2 6h20l-2-6M5 15l2-3h2l2 3M6 12V8h4v4M5 9H3m10 6 2-4h2l2 4M14 11V5h4v6m0-4h3',
  near:'M8 4H4v4m12-4h4v4m0 8v4h-4m-8 0H4v-4M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',

  low:'M2 20h20M3 16l5-9 6 4-3 5zM15 7l5-4m-5 0h5v5',
  expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  shrink:'M9 4v5H4m16 0h-5V4M9 20v-5H4m16 0h-5v5',
  pin:'M6 3h12v18l-6-4-6 4zM9 10h6m-3-3v6',
  photos:'M7 4H2v5m0 6v5h5m10 0h5v-5m0-6V4h-5M9 5h6v12l-3-2.5L9 17z',
  plus:'M4 12h16M12 4v16',close:'M5 5l14 14M19 5 5 19',
  layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  move:'M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4',
  pose:'M17 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 9l-3 6 5 1 2 5M9 15l-4 6M12 10l6 3 3-4M11 10 6 8l-3 4',
  mix:'M3 6h6m4 0h8M9 3v6h4V3zM3 17h11m4 0h3M14 14v6h4v-6z',
  missile:'M5 16 16.3 4.7Q18 3 22 2q-1 4-2.7 5.7L8 19zM6 15l-4-.4 2.5-2.5 5-.6M9 18l.4 4 2.5-2.5.6-5M13 8l-3.5-.5 2.1-2.1 4 .1M16 11l.5 3.5 2.1-2.1-.1-4M16.3 4.7l3 3',
  paint:'M12 2C6 2 2 6.3 2 12c0 5.5 4.4 10 10 10 2.3 0 3.3-2 2-3.8-1.4-2 .1-4.2 2.5-4.2H19c2.1 0 3-1.6 3-3.4C22 5.7 17.4 2 12 2Z',
  stage:'M3 19 10 7l4 6 2-3 6 9zM18 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  clone:'M8 8h13v13H8zM4 16H3V3h13v1M11 14.5h7m-3.5-3.5v7',
  delete:'M3 6h18m-15 1 1 14h10l1-14M9 6V3h6v3m-6 4v7m6-7v7',
  reset:'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v6m0 8v6M2 12h6m8 0h6',
  photo:'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h.01',
  down:'M12 3v13M7 11l5 5 5-5M3 16v5h18v-5',
  jump:'M5 6l7 7 7-7M5 12l7 7 7-7',
  clear:'M4 4h16v16H4zM8 8l8 8m0-8-8 8',
};
const paintDots='<g fill="currentColor" stroke="none"><circle cx="6.5" cy="12.5" r="1.55"/><circle cx="9" cy="7.6" r="1.55"/><circle cx="14" cy="6.4" r="1.55"/><circle cx="17.8" cy="9.7" r="1.55"/></g>';
const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[key]+'"/>'+(key==='paint'?paintDots:'')+'</svg>';
for (const node of $$('[data-icon]')) {
  const glyph=node.dataset.icon;
  node.insertAdjacentHTML('afterbegin',glyph==='paint'?'<span class="finish-icons">'+icon(glyph)+icon('missile')+'</span>':icon(glyph));
}

const siteToggle=$('#site-toggle'),siteMenu=$('#site-menu');
function positionHeader(){
  $('#header').style.setProperty('--nav-height',siteMenu.getBoundingClientRect().height+'px');
}
new ResizeObserver(positionHeader).observe(siteMenu);
function showSiteMenu(open){
  siteMenu.hidden=!open;
  siteToggle.setAttribute('aria-expanded',String(open));
  siteToggle.title='サイトメニューを'+(open?'閉じる':'開く');
  siteToggle.setAttribute('aria-label',siteToggle.title);
  siteToggle.innerHTML=icon(open?'fold':'menu');
  positionHeader();
}
siteToggle.addEventListener('click',()=>{if(prompt?.repeat)cancel();showSiteMenu(siteMenu.hidden)});
siteMenu.addEventListener('click',e=>{
  if(e.target.closest('a')){showSiteMenu(false);siteToggle.focus()}
});
for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
  if(!siteMenu.hidden&&!e.target.closest('#site-toggle,#site-menu'))showSiteMenu(false);
});

const button=(act,label,key='',cls='',glyph='')=>'<button class="'+cls+'" data-act="'+act+'" data-key="'+key+'">'+(glyph?icon(glyph):'')+label+'</button>';
const tool=(act,title,glyph,key='')=>'<button data-act="'+act+'" data-key="'+key+'" title="'+title+'" aria-label="'+title+'">'+icon(glyph)+'</button>';
const heading=(label,action='')=>'<div class="heading"><h3>'+label+'</h3>'+action+'</div>';
const section=(title,html,action='')=>'<section>'+heading(title,action)+html+'</section>';
const jumpTo=(title,action)=>'<div class="section-nav">'+button('jump',title,action,'','jump')+'</div>';
const row=html=>'<div class="row">'+html+'</div>';
const hint=text=>'<p class="hint">'+text+'</p>';
const tile=(key)=>'<span class="preview" data-preview="'+key+'"></span>';
const columns=(n,body)=>'<div class="choices" style="--cols:'+n+'">'+body+'</div>';
function choices(act,selected,entries,count=3,style='') {
  return columns(count,Object.entries(entries).map(([k,label])=>
    '<button data-act="'+act+'" data-key="'+k+'" aria-pressed="'+(k===String(selected))+'" class="'+style+'">'+label+'</button>').join(''));
}

const defaultCamera=()=>({...initialCamera(),x:-1.4,y:3.25,az:-3,el:24,distance:33,focus:28});
const newYearEdition=true;
const yearButton=$('#newyear');
let yearActive=newYearEdition,otherScene=null;
function sample(year=yearActive) {
  if(year)return newYearScene();
  const leader=createUnit('highmacs',-.45,4.55), panther=createUnit('panther',5.65,-2.75);
  leader.yaw=19;panther.yaw=-12;
  setPose(leader,'fire');setPose(panther,'watch');
  return {units:[leader,panther],stage:initialStage(),camera:defaultCamera(),views:[]};
}

const angles=(key,label,limit=180)=>[key,label,-limit,limit,1,'°'];
const dist=(key,label,min,max)=>[key,label,min,max,.1,'m'];
const position=[['x','左右',-width/2,width/2,.01,'m'],['z','手前・奥',-depth/2,depth/2,.01,'m'],['height','高さ',0,32,.01,'m']];
const turn=[angles('yaw','向き'),angles('pitch','前後の傾き'),angles('roll','左右の傾き')];
const scaling=[['scale','大きさ',.4,2,.05,'倍']];
const lights=[angles('direction','光の向き'),['elevation','光の高さ',5,88,1,'°'],['brightness','明るさ',0,165,1,'%'],
  ['warmth','色の暖かさ',-100,100,1,''],['shadow','影の濃さ',0,100,1,'%'],['softness','影の柔らかさ',1,12,1,'']];
const isLarge=u=>isAir(u.type)&&machines[u.type].size>25;
const optics=(far=125)=>[['fov','画角',12,85,1,'°'],angles('roll','傾き',45),dist('focus','ピントの距離',.2,far),['blur','ボケ量',0,100,1,'%']];
const climates={sky:{clear:'晴れ',cloud:'曇り',fog:'霧'},time:{dawn:'朝',day:'昼',dusk:'夕方'},horizon:{hills:'山並み',forest:'森林',town:'街並み'}};
const oneOf=(x,choices)=>Object.hasOwn(choices,x);
const knownType=type=>oneOf(type,poseSpecs)||oneOf(type,props);
function nameOf({type}) {
  const machine=machines[type];
  return machine?.sameAs ? machines[machine.sameAs].label+'（旧データ）' : machine?.label ?? props[type];
}
const pantherLoad=u=>u.stores||{armR:'gatling',armL:'kem'};
const gearCode=u=>u.type==='panther'?['armR','armL'].map(k=>pantherLoad(u)[k][0]).join(''):storesCode(u);
const gaitNames={walk:'歩行',run:'走行',roll:'ローラー走行'};
const smallName=u=>machines[u.type] ? gaitNames[u.gait]||poses[u.type][u.pose][0] : props[u.type];
const thumbName=u=>machines[u.type] ? [u.type,gearCode(u),u.gait||u.pose,u.paint,u.paint==='custom'?u.color:'',
  u.paint==='skySplit'?u.upperColor:'',u.paint==='skySplit'?u.lowerColor:''].join(':') : u.type;
const stateCopy=x=>structuredClone(x);

let state=sample(), selected=0,tab=yearActive?'photo':'pose',part='胴体';
let menu='', prompt=null, activeLoad=null, busy=false, started=false;
let drag=null, frame=0, fullTimer=0, statusTimer=0, capture=false;
const pointers=new Map(), instances=[];
let undo=[], redo=[];
const scene=new T.Scene(), fleet=new Fleet();
let view,stage;
const border=$('#placement-border');
const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>V(x*width/2,0,z*depth/2));
function drawBorder(){
  if(!border.classList.contains('active'))return;
  const cam=view.camera, w=el.clientWidth/2, h=el.clientHeight/2;
  // Clip each segment at the near plane before projecting it into CSS pixels.
  const pts=corners.map(p=>p.clone().applyMatrix4(cam.matrixWorldInverse));
  let path='';
  for(let i=0;i<4;i++){
    let a=pts[i],b=pts[(i+1)%4];
    const clipped=p=>p.z>-cam.near;
    if(clipped(a)&&clipped(b))continue;
    const cut=(u,v)=>u.clone().lerp(v,(-cam.near-u.z)/(v.z-u.z));
    if(clipped(a))a=cut(a,b);
    if(clipped(b))b=cut(b,a);
    const xy=p=>{
      const v=p.clone().applyMatrix4(cam.projectionMatrix);
      return (w*(1+v.x)).toFixed(1)+' '+(h*(1-v.y)).toFixed(1);
    };
    path+='M'+xy(a)+'L'+xy(b);
  }
  for(const line of border.children)line.setAttribute('d',path);
}
const current=()=>state.units[selected];
const currentModel=()=>instances[selected]?.model;
const snapshot=()=>({data:stateCopy(state),selected,tracks:state.units.map(u=>playback(u)?stateCopy(playback(u)):null)});
const tabButton=k=>$('[data-act="tab"][data-key="'+k+'"]');
function objectName(i) {
  const u=state.units[i], label=nameOf(u);
  const same=state.units.map((unit,j)=>nameOf(unit)===label?j:-1).filter(j=>j>=0);
  return same.length>1 ? label+'（'+(same.indexOf(i)+1)+'）' : label;
}
function syncOverview(){
  const b=$('#nav [data-act=all]'), sunrise=!!stage.fuji?.visible;
  const glyph=sunrise?'sunrise':'fit';
  if(b.dataset.icon===glyph)return;
  b.dataset.icon=glyph;
  b.title=sunrise?'日の出の構図に戻す':'全景に戻す';
  b.setAttribute('aria-label',b.title);
  b.innerHTML=icon(glyph)+(sunrise?'日の出':'全景');
}
function actionState() {
  syncOverview();
  yearButton.hidden=!newYearEdition||!started;
  yearButton.setAttribute('aria-pressed',String(yearActive));
  yearButton.title=yearActive?'通常版に切り替える':'年賀状に切り替える';
  $('[data-act=undo]').disabled=!undo.length;
  $('[data-act=redo]').disabled=!redo.length;
  if(view)view.largeScene=state.units.some(isLarge);
  tabButton('pose').disabled=!machines[current()?.type];
  tabButton('paint').disabled=!machines[current()?.type];
  for(const action of ['near','ground']) $('[data-act='+action+']').disabled=!current();
  $('[data-act=views]').hidden=!state.views.length;
}
function remember(before=snapshot()) {
  undo.push(before);
  if(undo.length>70) undo.shift();
  redo.length=0;
  actionState();
}

function status(message='',actions='',loading=false,timeout=0) {
  clearTimeout(statusTimer);
  const node=$('#status');
  node.hidden=!message;
  node.classList.toggle('busy',loading);
  node.classList.toggle('limit-warning',[machineMessage,totalMessage,viewsMessage].includes(message));
  node.replaceChildren();
  if(!message) return;
  const text=document.createElement('span');
  text.textContent=message;node.append(text);
  if(actions) node.insertAdjacentHTML('beforeend',actions);
  if(timeout) statusTimer=setTimeout(()=>status(),timeout);
}
const note=message=>status(message,'',false,2350);
const floorMessage='足が地面に当たります。先に「足の位置」で足を上げてください。';
function explainFloorStop(){
  if($('#status').textContent!==floorMessage||$('#status').hidden)note(floorMessage);
}
function clearFloorStop(){
  if($('#status').textContent===floorMessage)status();
}
function lock(yes) {
  if(yes){pointers.clear();drag=null}
  busy=yes;
  for(const node of $$('#header .tools,#inventory,#editor,#nav,#view-actions,#newyear')) node.inert=yes||!started;
  el.setAttribute('aria-busy',String(yes));
}
// Let the browser paint the notice before synchronous geometry and shader work.
const afterPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
// A scheduled redraw can be replaced by a camera move or resize. Attach to the
// next actual scene render, not a timer or a particular requestAnimationFrame.
let sceneDrawn=null;
function afterScenePaint(signal){
  const gl=view.renderer.getContext();
  return new Promise(resolve=>{
    let fence,check;
    function finish(){
      sceneDrawn=null;
      cancelAnimationFrame(check);
      if(fence)gl.deleteSync(fence);
      signal?.removeEventListener('abort',finish);
      el.removeEventListener('webglcontextlost',finish);
      resolve();
    }
    function poll(){
      if(fence&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)
        check=requestAnimationFrame(poll);
      else finish();
    }
    sceneDrawn=()=>{
      sceneDrawn=null;
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
      check=requestAnimationFrame(poll);
    };
    signal?.addEventListener('abort',finish,{once:true});
    el.addEventListener('webglcontextlost',finish);
    if(!frame)draw();
  });
}
// A draft belongs to one start attempt only. It cannot enter selection,
// undo, saved data or export, and never replaces a completed scene.
const opening=[];
function clearOpening(){
  if(!opening.length)return;
  for(const model of opening.splice(0))model.dispose();
  view.invalidateLight();
  draw();
}
async function loadOpening(items,job,initial){
  try{
    const signal=AbortSignal.any?AbortSignal.any([job.signal,AbortSignal.timeout(15000)]):job.signal;
    await fleet.fast.load(items,signal);
    if(!initial||activeLoad!==job||job.signal.aborted||started)return;
    for(const u of items){
      if(!machines[u.type])continue;
      const model=new Machine(u.type,fleet.fast);
      opening.push(model);
      model.pose(u);
      scene.add(model.object);
    }
    view.invalidateLight();
    draw();
  }catch(e){
    if(initial&&activeLoad===job)clearOpening();
    if(!job.signal.aborted)console.warn('Optional preview:',e);
  }
}
let retry=null;
async function withData(items,apply,sceneLoad='',backdrop='') {
  if (busy) return;
  const initial=sceneLoad==='start',placing=sceneLoad==='place';
  const ids=items.flatMap(assetNames);
  const materials=items.filter(u=>oneOf(u.type,props)).map(u=>prepareProp(u.type)).filter(Boolean);
  const job=new AbortController();
  const scenery=stage.prepareBackdrop(backdrop,job.signal);
  const cached=!scenery&&!materials.length&&ids.every(id=>fleet.cache.has(id));
  if(cached&&!sceneLoad) {
    apply();
    if(ids.some(id=>!fleet.fast.cache.has(id)))loadOpening(items,new AbortController(),false);
    return;
  }
  activeLoad=job;
  lock(true);
  const message=placing?nameOf(items[0])+'を読み込み中…':sceneLoad?'ジオラマを読み込み中…':
    scenery?'背景を読み込み中…':'モデルを読み込み中…';
  if(scenery&&!sceneLoad)status();
  else status(message,'',true);
  const timer=setTimeout(()=>status(message,button('stop','中止'),true),200);
  const limit=setTimeout(()=>job.abort('timeout'),45000);
  try {
    // Queue the small payloads first. Never wait for a preview on cache
    // hits, cancellation, a slow connection or a missing optional file.
    if(ids.length)loadOpening(items,job,initial);
    // The mountain and flock can already be shown while the machine loads.
    // Keep these props for the final scene, without creating a second flock.
    const ground=Promise.all([afterPaint(),scenery,...materials]).then(()=>{
      if(!initial||backdrop!=='fuji'||activeLoad!==job||job.signal.aborted)return;
      stage.update(state.stage);syncOverview();
      items.forEach((unit,i)=>{if(oneOf(unit.type,props))refreshInstance(i)});
      draw();
    });
    const loading=Promise.all([ground,fleet.load(items,job.signal)]);
    await Promise.race([loading,new Promise((_,reject)=>job.signal.addEventListener('abort',()=>reject(job.signal.reason),{once:true}))]);
    job.signal.throwIfAborted();
    if (activeLoad!==job) return;
    if(placing){
      await apply(job.signal);
      return;
    }
    clearTimeout(timer);
    clearTimeout(limit);
    if(initial)clearOpening();
    if(sceneLoad)status('ジオラマを表示中…','',true);
    else status();
    apply();
    if(sceneLoad){
      await afterScenePaint();
      if(sceneLoad==='open')note('ジオラマを開きました。');
      else status();
    }
  } catch(e) {
    if(activeLoad!==job) return;
    if(initial){
      clearOpening();trimInstances(0);
      stage.update(initialStage());syncOverview();view.invalidateLight();draw();
    }
    retry=()=>withData(items,apply,sceneLoad,backdrop);
    const aborted=job.signal.aborted && job.signal.reason!=='timeout';
    job.abort();
    if(aborted && !initial) {note('読み込みを中止しました。');return}
    const failure=scenery?(sceneLoad?'ジオラマを読み込めませんでした。':'背景を読み込めませんでした。'):'モデルを読み込めませんでした。';
    status(aborted?'読み込みを中止しました。':failure,button('retry','再試行')+(initial?button('empty','空の舞台'):button('dismiss','閉じる')));
    if(!aborted) console.warn('Model load:',e);
  } finally {
    clearTimeout(limit);clearTimeout(timer);
    if(activeLoad===job){activeLoad=null;lock(false);if(initial&&!started)draw()}
  }
}

function dustAvailable(u,gait=u.gait) {
  return gait==='roll'?canRoll(u.type):!gait&&isType12(u.type)&&u.pose==='glide';
}
function updateDust(entry,u) {
  if(dustAvailable(u)&&u.dust!==false&&!entry.dust){
    entry.dust=rollerDust(u.type);
    scene.add(entry.dust.object);
  }
  entry.dust?.update(entry.model,u,stage.lighting);
}
function refreshInstance(i,moveOnly=false) {
  const u=visibleUnit(state.units[i]);
  let entry=instances[i];
  if(entry && entry.model.type!==u.type) {
    entry.dust?.dispose();entry.contact.dispose();entry.model.dispose();
    entry=null;
  }
  if(!entry){
    const model=machines[u.type]?new Machine(u.type,fleet):new Item(u.type);
    const contact=contactShadows(u.type);
    scene.add(model.object,contact.object);
    entry=instances[i]={model,contact};
    moveOnly=false;
  }
  if (moveOnly) entry.model.move(u);
  else entry.model.pose(u);
  entry.contact.update(entry.model,u,stage.lighting);
  updateDust(entry,u);
  view.invalidateLight();
}
function trimInstances(count) {
  while(instances.length>count){
    const entry=instances.pop();
    if(entry){entry.dust?.dispose();entry.contact.dispose();entry.model.dispose()}
  }
}
function applyScene() {
  stage.update(state.stage);
  trimInstances(state.units.length);
  state.units.forEach((_,i)=>refreshInstance(i));
  view.invalidateLight();
  draw();
}
function restore(from,to) {
  if (!from.length || busy) return;
  const data=from.at(-1);
  withData(data.data.units,()=>{
    to.push(snapshot());from.pop();state=data.data;selected=data.selected;
    data.tracks.forEach((m,i)=>{if(m)tracks.set(state.units[i],{...m,last:0})});
    cancel();applyScene();renderUI();
  },'',data.data.stage.backdrop);
}
function updateCrop() {
  const box=$('#crop');
  box.hidden=tab!=='photo' || state.camera.ratio==='preview';
  if (!box.hidden) {
    const [w,h]=frameSize(el.clientWidth,el.clientHeight,state.camera.ratio);
    box.style.width=w+'px';box.style.height=h+'px';
  }
}
const axisGuide=$('#axis-guide');
let guide=null;
function endGuide(){
  if(guide?.jet)draw();
  guide=null;
  clearAxes(axisGuide);
}
function refreshGuide(){
  if(!guide || capture || !current() || !guide.input.isConnected)return;
  const {input,direction}=guide;
  const {scope,field}=input.dataset;
  const control=jointField(input),meta=control?.[6];
  const vectors=guideVectors(currentModel(),visibleUnit(current()),scope,field,inputSign(input,control),scope==='body'&&bothNozzles(field));
  if(guide.jet){
    clearAxes(axisGuide);
    renderJets(view.renderer,view.camera,vectors);
  }else showAxes(axisGuide,view.camera,vectors,direction,meta?.axis??'');
}
function beginGuide(input,direction=1){
  const {scope,field}=input.dataset;
  if(!field||!['item','body'].includes(scope)||field==='scale'||!current())return;
  guide={input,direction,jet:/^direction[LR]$/.test(field)};
  if(guide.jet)draw(true);
  else refreshGuide();
}

// Each live transport belongs to its unit, even while another unit is selected.
// Only an explicit pose edit or a saved snapshot bakes the sampled frame.
const tracks=new WeakMap();
const playback=(u=current())=>tracks.get(u);
function visibleUnit(u){
  const m=playback(u);
  return m?{...stride(u,m.gait,m.phase,m.overrides),gait:m.gait}:u;
}
function syncTransport(){
  const m=playback(),slider=$('#stride');
  if(!m||!slider)return;
  slider.value=Math.round(m.phase*1000);
  colorTrack(slider);
  const seconds=period(current().type,m.gait),now=(seconds*m.phase).toFixed(2);
  const time=now+' / '+seconds.toFixed(2)+' 秒';
  $('#phase').value=time;
  slider.setAttribute('aria-valuetext',time);
}
function startMotion(gait){
  const u=current();
  if(!u||!machines[u.type]?.legs||!oneOf(gait,gaitNames)||(gait==='roll'&&!canRoll(u.type)))return;
  cancel();
  const old=playback();
  if(old?.gait===gait){playMotion(!old.playing);return}
  remember();
  tracks.set(u,{gait,phase:old?.phase??0,last:0,playing:true,overrides:old?.overrides??{}});
  refreshInstance(selected);renderUI();draw();
  panel.querySelector('.strides .active')?.focus({preventScroll:true});
}
function playMotion(play){
  const m=playback();
  if(!m)return;
  m.playing=play;m.last=0;
  const active=$('.strides .active');
  if(active){
    active.querySelector('svg').outerHTML=icon(play?'pause':'play');
    active.setAttribute('aria-pressed',String(play));
    active.title=play?'一時停止':'再生';
    syncValues('body');
  }
  rebuildList();draw();
}
function pauseAll(){
  let active=false;
  for(const u of state.units){
    const m=playback(u);
    if(m?.playing){m.playing=false;m.last=0;active=true}
  }
  if(!active)return;
  if(playback())playMotion(false);
  else {rebuildList();draw()}
}
function bakeMotion(u){
  if(!playback(u))return;
  const frame=visibleUnit(u);
  tracks.delete(u);
  delete u.rollPhase;
  Object.assign(u,frame);
}
function endMotion(){
  const u=current();
  if(!playback(u))return;
  tracks.delete(u);
  refreshInstance(selected);renderUI();draw();
}
function advance(time){
  let moving=false;
  state.units.forEach((u,i)=>{
    const m=playback(u);
    if(!m?.playing)return;
    moving=true;
    if(m.last)m.phase=(m.phase+(time-m.last)/(1000*period(u.type,m.gait)))%1;
    m.last=time;
    refreshInstance(i);
  });
  if(moving)syncTransport();
  return moving;
}
let lensTimer=0,lensCheck=0;
function clearLensNotice(){
  clearTimeout(lensTimer);lensTimer=0;
  cancelAnimationFrame(lensCheck);lensCheck=0;
  $('#lens-status').hidden=true;
}
function stopLens(){
  clearLensNotice();
  view.lensBusy(true);
  view.lensReady=false;
}
function checkLens(){
  if(view.lensBusy())lensCheck=requestAnimationFrame(checkLens);
  else clearLensNotice();
}
let lastOrbit=0, lateFrames=0, draftShadow=false;
function orbiting(){
  return drag?.moved && ['orbit','pan','pinch'].includes(drag.mode);
}
function draw(interactive=false,lens='',navigation=false) {
  if(capture || !view) return;
  if(!lens)stopLens();
  else{
    cancelAnimationFrame(lensCheck);
    if(!lensTimer)lensTimer=setTimeout(()=>{$('#lens-status').hidden=false},200);
  }
  clearTimeout(fullTimer);fullTimer=0;
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(function render(time){
    frame=0;
    if(capture||!el.clientWidth||!el.clientHeight){stopLens();return}
    if(lens&&view.lensBusy()){
      frame=requestAnimationFrame(render);
      return;
    }
    const playing=advance(time);
    const navigating=!lens && (navigation||orbiting());
    const loading=!started&&!!activeLoad;
    const preview=!!(navigating||loading||(interactive||playing)&&instances.length);
    let ratio;
    if(navigating){
      // Probe the next display frame, not the time between input events.
      // A slow drag on a fast device should keep its detail.
      lastOrbit=time;
      if(lateFrames<2)requestAnimationFrame(next=>{
        if(lastOrbit===time)lateFrames=next-time>1000/30 ? lateFrames+1 : 0;
      });
      ratio=lateFrames===2 ? .50 : .60;
    }else{
      lateFrames=lastOrbit=0;
      if(loading)ratio=.60;
    }
    if(preview)view.configure(state.camera);
    if(draftShadow&&!preview)view.invalidateLight();
    draftShadow=preview&&(draftShadow||view.renderer.shadowMap.needsUpdate);
    // During startup the machine's slot may still be empty.
    const height=view.previewHeight(ratio);
    instances.forEach(({model})=>model.detail(preview,view.camera,height,!!navigating));
    const highlight=['place','pose','paint'].includes(tab) && (!border.classList.contains('active')||prompt?.lastPlaced===current()) &&
      !$('#studio').classList.contains('wide') && current();
    view.render(state.camera,preview,false,!navigating&&highlight?currentModel()?.object:null,lens,ratio);
    sceneDrawn?.();
    if(lens){
      lensCheck=requestAnimationFrame(checkLens);
      if(lens==='draft')fullTimer=setTimeout(()=>draw(false,'final'),160);
    }
    updateMarker();
    updateCrop();drawBorder();
    if(guide)refreshGuide();
    if(playing)frame=requestAnimationFrame(render);
    if(navigating&&!orbiting()&&!fullTimer)fullTimer=setTimeout(()=>draw(),160);
    else if(preview&&!navigating&&!playing&&!loading)
      fullTimer=setTimeout(()=>{view.invalidateLight();draw()},160);
  });
}
function updateMarker(){
  const m=$('#marker');
  const last=!!prompt?.repeat && prompt.lastPlaced===current();
  m.classList.toggle('planted',last);
  m.hidden=!current() || tab!=='place' || (!!prompt&&!last) || $('#studio').classList.contains('wide');
  if(m.hidden) return;
  const u=current(), point=V(u.x,u.height+.16,u.z).project(view.camera);
  m.hidden=point.z>1||point.z<-1;
  m.style.left=(point.x+1)*50+'%';m.style.top=(1-point.y)*50+'%';
}
function select(i,mode=tab) {
  if(!state.units[i]) return;
  if(selected!==i) part='胴体';
  selected=i;
  tab=mode;
  if(!machines[current().type] && ['pose','paint'].includes(tab)) tab='place';
  renderUI(true);
}
const sheepJitter=true;
// A new sheep has one set of choices from its first preview until release.
// Never randomise a copy, a thumbnail or a saved animal on reconstruction.
function nextPlacement(type) {
  const unit=createUnit(type);
  if(type==='sheep'){
    unit.sheepPose=Math.floor(Math.random()*3);
    if(sheepJitter){
      unit.yaw=Math.floor(Math.random()*360)-180;
      unit.scale=(95+Math.floor(Math.random()*3)*5)/100;
    }
  }
  return unit;
}
function addUnit(unit,repeat=false){
  const reason=placementLimit(unit.type);
  if(reason){cancel();note(reason);return}
  remember();
  state.units.push(unit);selected=state.units.length-1;part='胴体';
  if(repeat){
    prompt.lastPlaced=unit;
    if(unit.type==='sheep'){
      prompt.preview?.dispose();
      prompt.preview=null;
      prompt.unit=nextPlacement(unit.type);
    }else prompt.preview?.show(null);
  }else cancel();
  refreshInstance(selected);select(selected,'place');
  const bounds=currentModel().bounds().bounds;
  if(isAir(unit.type) && (unit.height>=8 || isLarge(unit)))view.center(state.camera,bounds);
  draw();
}
function removeUnit(i) {
  if(!state.units[i])return;
  remember();cancel();
  if(selected===i)part='胴体';
  state.units.splice(i,1);
  for(const entry of state.hidden??[])if(entry.at>i)entry.at--;
  selected=selected>i?selected-1:Math.min(selected,state.units.length-1);
  applyScene();renderUI();
}
// Only the transient model is attached to the scene. The roster and history
// receive a unit when a valid pointer release commits the placement.
function placementPreview(unit){
  const machine=!!machines[unit.type];
  const model=machine?new Machine(unit.type,fleet):new Item(unit.type);
  model.pose(unit);
  const copies=new Map(),opacity=.53;
  function translucent(source){
    if(copies.has(source))return copies.get(source);
    // Machine owns its paint shader. Prop templates share their materials.
    const material=machine?source:source.clone();
    material.transparent=true;
    material.opacity*=opacity;
    material.alphaTest*=opacity;
    copies.set(source,material);
    return material;
  }
  model.object.traverse(node=>{
    if(!node.isMesh)return;
    node.castShadow=false;
    node.material=Array.isArray(node.material)?node.material.map(translucent):translucent(node.material);
  });
  model.object.visible=false;
  scene.add(model.object);
  return {
    show(point,quick=true){
      if(point)model.move({...unit,x:point.x,z:point.z});
      if(!point&&!model.object.visible)return;
      model.object.visible=!!point;
      draw(quick);
    },
    dispose(){
      model.object.removeFromParent();
      model.dispose();
      if(!machine)for(const material of copies.values())material.dispose();
    }
  };
}
function validPlacement(point){
  return point&&Math.abs(point.x)<=width/2&&Math.abs(point.z)<=depth/2;
}
function placementPoint(x,y){
  const r=el.getBoundingClientRect();
  if(x<r.left||x>=r.right||y<r.top||y>=r.bottom)return null;
  const point=view.onGround(state.camera,x,y);
  return validPlacement(point)?point:null;
}
// No pointermove follows a stationary click or a tap. Show the selected
// machine on visible ground, preferably clear of units already on stage.
function initialPlacement(){
  const r=el.getBoundingClientRect();
  let best=null,space=-1;
  for(const y of [.72,.58,.86,.42,.96,.25,.1])for(const x of [.5,.28,.72,.12,.88]){
    const p=placementPoint(r.left+r.width*x,r.top+r.height*y);
    if(!p)continue;
    const clearance=Math.min(...state.units.map(u=>Math.hypot(p.x-u.x,p.z-u.z)));
    if(clearance>space){best=p;space=clearance}
    if(space>=5)return best;
  }
  return best;
}
function previewPlacement(e){
  if(prompt?.action!=='add'||e.pointerType==='touch')return;
  const point=placementPoint(e.clientX,e.clientY);
  if(point)prompt.preview??=placementPreview(prompt.unit);
  prompt.preview?.show(point);
  el.className=point?'aim':'invalid';
  if(point&&!prompt.repeat&&$('#prompt span').textContent!==prompt.message)$('#prompt span').textContent=prompt.message;
}
const pointVerb=()=>matchMedia('(pointer:coarse)').matches?'タップ':'クリック';
function promptFor(action,message,extra={}) {
  status();
  if(action==='add') {
    const verb=pointVerb()==='タップ'?'点線内をタップ':'点線内でクリックまたはドラッグ';
    message=nameOf(extra.unit)+'を配置　'+verb;
  }
  prompt={action,message,...extra};
  if(border.classList.toggle('active',['add','move'].includes(action)))draw();
  const bar=$('#prompt'),end=bar.querySelector('button');
  bar.classList.toggle('repeating',!!prompt.repeat);
  const label=bar.querySelector('[role=status]');
  if(prompt.repeat){
    label.innerHTML=tile(prompt.unit.type)+'<b>'+nameOf(prompt.unit)+'</b>';
    queueThumbnails();
  }else label.textContent=message;
  end.innerHTML=icon('close')+(prompt.repeat?'':'中止');
  end.title=(prompt.repeat?'配置を終了':'取り消す')+'（Esc）';
  end.setAttribute('aria-label',prompt.repeat?'配置を終了':'操作を取り消す');
  bar.hidden=false;
  el.className='aim';updateMarker();
  if(action==='add'||action==='move')el.focus({preventScroll:true});
}
function cancel() {
  if(drag?.mode==='place'){pointers.clear();drag=null}
  prompt?.preview?.dispose();
  prompt=null;$('#prompt').hidden=true;el.className='';
  $('#prompt').classList.remove('repeating');
  $('#prompt [role=status]').replaceChildren();
  if(border.classList.contains('active')){border.classList.remove('active');draw()}
  if(view)updateMarker();
}
function home() {
  const c=state.camera, a=initialCamera();
  const box=new T.Box3(V(-width/2,-.8,-depth/2),V(width/2,2,depth/2));
  for(const {model} of instances) box.union(model.bounds().bounds);
  const center=box.getCenter(V());
  const size=box.getSize(V());
  Object.assign(c,{az:a.az,el:25,roll:0,x:center.x,y:center.y*.62,z:center.z,fov:a.fov});
  const f=Math.tan(toRad(c.fov/2));
  c.distance=Math.max(size.x*1.19/(ratios[c.ratio]??ratios['3:2']),size.y+size.z*.43)/(2*f)+size.z*.36;
  c.distance=clamp(c.distance,5,108);
  c.focus=c.distance;
  if(view.largeScene)view.fitLarge(c,box);
  cameraChanged();
}
function cameraChanged(quick=false) {
  prompt?.preview?.show(null);
  if(tab==='photo') syncValues('camera');
  draw(quick,'',quick);
}
function setTab(newTab) {
  cancel();
  if(newTab==='photo')pauseAll();
  tab=newTab;
  renderUI(true);draw();
}

// Render custom combinations and rebuild the stock thumbnails. Use one small
// offscreen target so changing the selected preview never moves the main camera.
function weaponGeometry(id){
  if(id==='smoothbore120')return fleet.cache.get(id)?.geometries['armR-smoothbore120']?.[0];
  const group=id==='xm813'?'armR-xm813':'innerL-'+id;
  return fleet.cache.get('highmacs-a')?.geometries[group]?.[0]??fleet.cache.get('highmacs-b')?.geometries[group]?.[0];
}
function previewModel(key){
  const [type,code,pose,paint,color,upper,lower]=key.split(':');
  if(type==='outline'){
    const unit=createUnit(code);
    if(code==='highmacs')unit.stores=Object.fromEntries(stationKeys.map(key=>[key,'none']));
    const model=new Machine(code,fleet);
    model.detail(false);model.pose(unit);
    return {object:model.object,bounds:model.bounds().bounds,dispose:()=>model.dispose()};
  }
  if(type==='pantherWeapon'){
    const source=new Machine('panther',fleet);
    const group=code==='kem'?'armL-kem':'armR-gatling';
    const object=new T.Mesh(fleet.cache.get('panther').geometries[group][0],source.material);
    object.rotation.x=-Math.PI/2;
    return {object,bounds:new T.Box3().setFromObject(object),dispose(){object.removeFromParent();source.dispose()}};
  }
  if(type==='weapon'){
    // Bind coordinates are Z-up. Keep the mesh and its atlas in their original space.
    const source=new Machine('highmacs',fleet);
    const object=new T.Mesh(weaponGeometry(code),source.weaponMaterial(code));
    if(code!=='xm813')object.rotation.x=-Math.PI/2;
    return {object,bounds:new T.Box3().setFromObject(object),dispose(){object.removeFromParent();source.dispose()}};
  }
  let unit=createUnit(type);
  if(type==='highmacs')unit.stores=storesFrom(code);
  if(type==='panther'&&code)unit.stores={armR:code[0]==='g'?'gatling':'kem',armL:code[1]==='g'?'gatling':'kem'};
  if(oneOf(pose,gaitNames))unit=stride(unit,pose,.16);
  else if(pose)setPose(unit,pose);
  if(paint)unit.paint=paint;
  if(color)unit.color=color;
  if(upper)unit.upperColor=upper;
  if(lower)unit.lowerColor=lower;
  unit.height=0;
  const helper=machines[type]?new Machine(type,fleet):new Item(type);
  helper.detail(true);helper.pose(unit);
  return {object:helper.object,bounds:helper.bounds().bounds,dispose:()=>helper.dispose()};
}
// Presets are independent of the bounded cache for custom paint and loadouts.
const thumbnails=new Map(), waiting=new Set();
let presets;
async function loadThumbnails(){
  try{
    const r=await fetch('/diorama/assets/thumbnails.json?v=18.53',{priority:'low',signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw Error('Thumbnail pack unavailable');
    const images=Object.entries(await r.json());
    if(!images.length||images.some(([,v])=>typeof v!=='string'||!v.startsWith('data:image/webp;base64,')))
      throw Error('Invalid thumbnail pack');
    presets=new Map(images);
  }catch(e){
    console.warn('Using live thumbnails:',e);
    presets=new Map();
  }
  prepareWeapons();queueThumbnails();
}
let pending=false;
function previewScene() {
  const s=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.05,300);
  const main=new T.DirectionalLight(0xfff4e5,3.4);
  main.position.set(-3,6,5);
  const edge=new T.DirectionalLight(0xe7f4ff,2.9);
  edge.position.set(3,4,-5);
  s.add(new T.HemisphereLight(0xffffff,0xe7ddcd,2.6),main,edge);
  const profile=new T.MeshBasicMaterial({color:0x47565c,toneMapped:false});
  const targets=new Map();
  function surface(w,h){
    if(targets.has(w))return targets.get(w);
    const target=new T.WebGLRenderTarget(w,h,{samples:2});
    target.texture.colorSpace=T.SRGBColorSpace;
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d'), data=ctx.createImageData(w,h);
    const pixels=new Uint8Array(w*h*4);
    const parts={w,h,target,canvas,ctx,data,pixels};
    targets.set(w,parts);
    return parts;
  }
  return async (key,format='image/png')=>{
    const [type,,pose]=key.split(':');
    const {w,h,target,canvas,ctx,data,pixels}=type==='outline'?surface(544,400):surface(204,150);
    const helper=previewModel(key);
    const {bounds}=helper;
    const center=bounds.getCenter(V());
    s.add(helper.object);
    const side=pose?-.88:-.99;
    const angle=type==='hydraEmpty'?V(-.66,.26,1):type==='outline'?V(0,0,1):type==='pantherWeapon'?V(-1,.32,.47):type==='weapon'?(key==='weapon:xm813'?V(-1,.25,.1):V(-1,.38,.46)):V(side,isAir(type)?.71:pose?.28:.51,.7);
    camera.position.copy(center).addScaledVector(angle,140);
    camera.lookAt(center);camera.updateMatrixWorld(true);
    const ext=bounds.applyMatrix4(camera.matrixWorldInverse).getSize(V());
    const zoom=type==='outline'?Math.max(ext.y/1.88,ext.x/1.88):Math.max(ext.y/(pose?2.02:2.06),ext.x/(1.95*w/h));
    Object.assign(camera,{top:zoom,bottom:-zoom,right:zoom*w/h,left:-zoom*w/h});
    camera.updateProjectionMatrix();
    const renderer=view.renderer;
    const prev=renderer.getClearColor(new T.Color()), alpha=renderer.getClearAlpha();
    const dirty=renderer.shadowMap.needsUpdate;
    let ready;
    try {
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(target);
      if(type==='outline')s.overrideMaterial=profile;
      renderer.render(s,camera);
      // Queue readback behind the scene. Restore the shared renderer before yielding.
      ready=renderer.readRenderTargetPixelsAsync(target,0,0,w,h,pixels);
      const gl=renderer.getContext();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
    } finally {
      s.overrideMaterial=null;
      renderer.setRenderTarget(null);
      renderer.setClearColor(prev,alpha);renderer.shadowMap.needsUpdate=dirty;
      helper.dispose();
    }
    await ready;
    for(let y=0;y<h;y++) data.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-y-1)*w*4);
    ctx.putImageData(data,0,0);
    return canvas.toDataURL(format,.90);
  };
}
let renderPreview;
function fillImage(node) {
  const src=presets.get(node.dataset.preview)??thumbnails.get(node.dataset.preview);
  if(!src)return;
  const img=new Image();img.alt='';img.src=src;node.replaceChildren(img);
}
function queueThumbnails(){
  if(!presets)return;
  if(menu==='gallery'&&dialog.open&&!catalogueLoad){
    const missing=galleryUnits.filter(id=>!presets.has(id)&&!thumbnails.has(id));
    if(missing.length)preloadGallery(missing);
  }
  for(const node of $$('[data-preview]')) {
    const key=node.dataset.preview;
    if(presets.has(key)||thumbnails.has(key)) {
      if(!node.firstChild)fillImage(node);
    } else waiting.add(key);
  }
  if(!pending && waiting.size) {
    pending=true;
    requestAnimationFrame(nextThumbnail);
  }
}
async function nextThumbnail(){
  if(busy||drag||lastOrbit||capture||(frame&&!state.units.some(u=>playback(u)?.playing))) {requestAnimationFrame(nextThumbnail);return}
  for(const key of waiting) {
    waiting.delete(key);
    const nodes=$$('[data-preview="'+key+'"]');
    if(!nodes.length)continue;
    const [type,code]=key.split(':');
    if(type==='weapon'){
      if(!weaponGeometry(code))continue;
    }else if(type==='outline'||type==='pantherWeapon'){
      if(!fleet.cache.has(type==='outline'&&code==='highmacs'?'highmacs-a':'panther'))continue;
    }else{
      const wait=oneOf(type,props)&&prepareProp(type);
      if(wait){
        wait.then(queueThumbnails).catch(()=>{for(const node of nodes)node.textContent='選んで再試行'});
        continue;
      }
      if(!assetNames({type,stores:storesFrom(code)}).every(k=>fleet.cache.has(k)))continue;
    }
    try {
      renderPreview ||= previewScene();
      const png=await renderPreview(key);
      if(thumbnails.size>=96)thumbnails.delete(thumbnails.keys().next().value);
      thumbnails.set(key,png);
      // The list may have been rebuilt during readback.
      $$('[data-preview="'+key+'"]').forEach(fillImage);
    } catch(error) {
      console.warn('Thumbnail:',key,error);
    }
    waiting.delete(key);
    break;
  }
  pending=waiting.size>0;
  if(pending)requestAnimationFrame(nextThumbnail);
}

// Muted reference shape, coloured arrow. The label remains the touch and
// keyboard legend as well as the accessible name of the slider.
const basePlate='M2 21 9 13H30L23 21Z M2 21v2h21l7-8v-2';
const torsoPath='M11 8h10l3 6-4 6h-8l-4-6z M14 8V4h4v4';
const diagrams={
  eye:['M2 12Q16-3 30 12Q16 27 2 12ZM20 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0','M7 25h18M10 22l-3 3 3 2M22 22l3 3-3 2'],
  truck:['M8 14h16v10H8z M14 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 14l2-3h4l2 3','M4 6h24m-4-4 4 4-4 4M8 2 4 6l4 4'],
  pedestal:['M3 10h15v11H3z M8 15a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M6 10l2-3h5l2 3','M25 3v21M21 7l4-4 4 4M21 20l4 4 4-4'],
  lookSide:['M7 17h18v7H7zM12 17v-6h8v6','M3 12Q16-4 29 12M3 6v6h6M29 6v6h-6'],
  lookUp:['M2 9h13v10H2zM15 11l5-2v10l-5-2z','M22 3Q34 14 22 25M28 3h-6v5M28 25h-6v-5'],
  x:[basePlate,'M3 9H29M7 5 3 9l4 4M25 5l4 4-4 4'],
  z:[basePlate,'M10 19 24 3M10 13v6h6M18 3h6v6'],
  height:[basePlate,'M16 2v16M12 6l4-4 4 4m-8 8 4 4 4-4'],
  yaw:['M16 3v19 M12 9l4-6 4 6','M9 10C-4 13 4 23 16 23S36 13 23 10M9 10l-2 5M9 10l-5-2M23 10l2 5M23 10l5-2'],
  pitch:['M2 19h20M3 17l17-5 3 5-18 3z M6 17v-5l5 3','M19 4Q34 11 25 24M19 4l5-1M19 4l1 5M25 24v-5M25 24l5-1'],
  roll:['M3 18h26 M4 12l24 9-1 3-24-9z M12 15l4-4 4 1 1 6','M5 9Q16-3 27 9M5 9V4M5 9h5M27 9V4M27 9h-5'],
  scale:['M4 4h11v10H4zM9 17v6h18V8h-9','M17 12 29 2M23 2h6v6M14 15 3 25M3 19v6h6'],
  lower:[torsoPath+' M8 23h16','M4 7v12M1 16l3 3 3-3M28 19V7M25 10l3-3 3 3'],
  lean:['M9 23V6 M4 23h13 M10 22l4-14 6 2-7 13','M11 3q13 0 16 12M22 12l5 3 1-6'],
  raise:['M5 21V7l4-2 5 4-2 11-4 3zM14 9l10-3 2 4-12 4','M18 22Q28 21 28 12M24 16l4-4 2 5'],
  bend:['M10 3h6v12l-3 4H8L6 9zM16 15l6-9 4 2-6 12h-7','M17 24q11 0 12-12M25 16l4-4 2 5'],
  swivel:['M8 20V9l6-4 6 4v11l-6 3zM20 10l8 9-3 3-5-5','M19 3q12 4 10 15M26 14l3 4 2-5'],
  fov:['M2 11h6v6H2z M8 12l4-2v8l-4-2z','M14 11l13-8M14 17l13 8M28 7v14M25 10l3-3 3 3M25 18l3 3 3-3'],
  focus:['M5 9V4h6M21 4h6v5M5 19v5h6M21 24h6v-5','M10 14a6 6 0 1 0 12 0 6 6 0 1 0-12 0 M15 14h2'],
  blur:['M10 6a8 8 0 1 0 0 16 8 8 0 1 0 0-16 M22 5a9 9 0 0 1 0 18','M20 9a5 5 0 0 1 0 10M15 11v6'],
  sun:['M10 14a6 6 0 1 0 12 0 6 6 0 1 0-12 0','M16 2v3M16 23v3M4 14h3M25 14h3M7 5l3 3M22 20l3 3M7 23l3-3M22 8l3-3'],
  warmth:['M10 4a3 3 0 0 1 6 0v11a6 6 0 1 1-6 0z M21 5h5M21 10h3','M13 10v10m-2-1a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
  elevation:['M3 22h26 M7 18Q9 5 19 5','M20 10a4 4 0 1 0 8 0 4 4 0 1 0-8 0M9 21l9-7M7 13l-3 4 6 1'],
  shadow:['M4 7h10v15H4z','M16 22h13l-6-7h-7M18 16l4 5M22 16l4 5'],
  softness:['M4 6v16M9 6v16M14 6v16','M19 6v4m0 3v3m0 3v3M24 7v1m0 5v1m0 5v1 M29 9h.2M29 18h.2'],
};
const rangeIcons={
  camera:{lateral:['truck','左右移動'],altitude:['pedestal','高さ'],heading:['lookSide','左右の向き'],tilt:['lookUp','上下の向き'],
    roll:['roll','傾き'],fov:['fov','画角'],focus:['focus','ピント'],blur:['blur','ボケ量']},
  stage:{direction:['yaw','光の向き'],elevation:['elevation','光の高さ'],brightness:['sun','明るさ'],
    warmth:['warmth','暖かさ'],shadow:['shadow','影の濃さ'],softness:['softness','影のボケ']},
  body:{turn:['yaw'],head:['eye'],sight:['eye'],lean:['lean'],lower:['lower'],hipX:['x'],hipZ:['z'],turret:['yaw'],gun:['pitch'],
    forward:['z'],lift:['height'],out:['x'],foot:['yaw'],arm:['raise','肩'],elbow:['bend','肘'],swing:['swivel','肩'],
    shoulder:['raise','肩'],pod:['pitch'],podYaw:['yaw'],bank:['roll'],flight:['pitch']},
};
function rangeLabel(scope,key,label){
  let entry;
  if(scope==='item')entry=[key];
  else if(scope==='body'){
    const joint=key.replace(/[LR][FBM]?$/,'');
    if(part!=='戦車砲'&&(!advanced || !/^(arm|elbow|swing|head|turn)$/.test(joint)))entry=rangeIcons.body[joint];
  }else entry=rangeIcons[scope]?.[key];
  if(!entry)return '<label for="slide-'+key+'">'+label+'</label>';
  const [name,short]=entry,[shape,arrow]=diagrams[name];
  return '<label class="diagram" for="slide-'+key+'"><svg aria-hidden="true" viewBox="0 0 32 28">'+
    '<path d="'+shape+'"/><path d="'+arrow+'"/></svg>'+(short?'<b aria-hidden="true">'+short+'</b>':'')+
    (label===short?'':'<span>'+label+'</span>')+'</label>';
}
function ranges(scope,arr) {
  return '<div class="ranges">'+arr.map(([key,label,min,max,step,unit])=>{
    const attrs=' data-scope="'+scope+'" data-field="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'"';
    return '<div class="range">'+rangeLabel(scope,key,label)+
      '<input type="range" id="slide-'+key+'" aria-label="'+label+'"'+attrs+'>'+
      '<span class="value"><input type="number" aria-label="'+label+'の数値" inputmode="decimal"'+attrs+'><i>'+unit+'</i></span></div>';
  }).join('')+'</div>';
}
function dataFor(scope) {
  if(scope==='item')return current();
  if(scope==='body')return current()?.values;
  if(scope==='stage')return stage.lighting;
  return state[scope];
}
// controlsFor reuses its definitions for each equipment / gait combination.
const fieldMaps=new WeakMap();
function jointField(input,unit=current()){
  if(input.dataset.scope!=='body')return;
  const controls=controlsFor(unit);
  if(!fieldMaps.has(controls))
    fieldMaps.set(controls,new Map(Object.values(controls).flat().map(field=>[field[0],field])));
  return fieldMaps.get(controls).get(input.dataset.field);
}
function inputSign(input,control){
  if(input.dataset.scope==='body'&&input.dataset.field==='lower')return -1;
  return advanced?control?.[6]?.sign??1:1;
}
function displayLimits(unit,control,sign){
  const [lo,hi]=manualRange(unit,control);
  return sign===(control[6]?.sign??1)?[lo,hi]:[-hi,-lo];
}
const cameraAxes=[dist('lateral','左右移動',-20,20),dist('altitude','高さ',.1,32),
  ['heading','左右の向き',-180,180,.1,'°'],['tilt','上下の向き',-89.8,79,.1,'°']];
function syncValues(scope,skip) {
  const position=tab==='photo'?view.framing(state.camera):null;
  const posed=playback()&&tab==='pose'?visibleUnit(current()):current();
  for (const input of $$('#panel [data-field]')) {
    if((scope && input.dataset.scope!==scope) || input===skip)continue;
    const {field}=input.dataset;
    const control=jointField(input,posed),meta=control?.[6];
    let number=position?.[field] ?? (input.dataset.scope==='body'?posed.values:dataFor(input.dataset.scope))?.[field] ?? 0;
    if(!skip&&position&&oneOf(field,position)) {
      const axis=cameraAxes.find(([key])=>key===field);
      input.min=Math.min(axis[2],Math.floor(number*10)/10);
      input.max=Math.max(axis[3],Math.ceil(number*10)/10);
    }
    if(control) {
      const sign=inputSign(input,control);
      number=bodyValue(posed,control)*sign;
      const [lo,hi]=displayLimits(posed,control,sign);
      const outside=number<lo-1e-6||number>hi+1e-6;
      input.disabled=lo===hi;
      input.title='通常 '+lo+'〜'+hi+control[5]+(outside?'（通常範囲外）':'');
      input.closest('.range').classList.toggle('beyond',outside);
      // Keep saved poses intact, including a running leg outside the manual range.
      if(!skip) {
        const step=Number(input.step);
        input.min=number<lo-1e-6?Number((Math.floor(number/step+1e-7)*step).toFixed(6)):lo;
        input.max=number>hi+1e-6?Number((Math.ceil(number/step-1e-7)*step).toFixed(6)):hi;
      }
    }
    const decimals=meta?2:input.step==='1'?0:input.step==='0.1'?1:2;
    input.value=Number(number.toFixed(decimals));
    if(input.type==='range') colorTrack(input);
  }
  if(posed?.type==='panther'&&(!scope||scope==='body')){
    const slider=panel.querySelector('input[type=range][data-field^=lift]');
    if(slider)showLiftRange(slider,posed);
  }
  const note=$('#rig-limit');
  if(note) note.hidden=!panel.querySelector('.range.beyond');
  if(tab==='pose'&&(!scope||scope==='body'))syncPoseResets(current());
}
// Keep one scale while a leg is moved. Probe the very same constraints as
// a drag to each end, including foot clearance and the opposite support.
function showLiftRange(slider,unit){
  const key=slider.dataset.field,model=currentModel(),row=slider.closest('.range');
  const min=Number(slider.min),max=Number(slider.max),now=unit.values[key]??0;
  const active=model?.type==='panther'&&!playback()?.playing;
  const end=n=>!active||n===now?n:constrainPose(model,unit,{[key]:n},controlsFor(unit))[key]??now;
  const lo=end(min),hi=end(max);
  const limited=lo>min+.0001||hi<max-.0001;
  slider.classList.toggle('reach',limited);
  if(limited){
    const percent=n=>100*(n-min)/(max-min)+'%';
    slider.style.setProperty('--start',percent(lo));
    slider.style.setProperty('--stop',percent(hi));
  }
  const text='この姿勢での足上げ '+Number(lo.toFixed(2))+'〜'+Number(hi.toFixed(2))+' m';
  if(active){
    slider.title=row.querySelector('input[type=number]').title=text;
    slider.setAttribute('aria-valuetext',Number(now.toFixed(2))+' m、'+text);
  }else slider.removeAttribute('aria-valuetext');
}
function colorTrack(input){
  input.style.setProperty('--val',100*(Number(input.value)-Number(input.min))/(Number(input.max)-Number(input.min)||1)+'%');
}
function itemTitle(u) {
  return '<div class="item-title"><h2>'+objectName(selected)+'</h2><div class="actions">'+tool('copy','複製','clone')+
    tool('remove','削除','delete')+'</div></div>';
}
const clearSceneButton=()=>button('empty-confirm','機体と小物をすべて削除','','danger','delete');
function placementPanel(u) {
  return itemTitle(u)+section('位置',ranges('item',position),
    button('pick-position','場所を指定','','','target'))+
    section('向きと傾き',ranges('item',turn),button('straight','水平に戻す','','','reset'))+
    (!machines[u.type]?section('縮尺',ranges('item',scaling),button('reset-scale','1倍に戻す','','','reset')):'')+
    row(button('set-down','地面に置く','','ghost','down'))+
    '<div class="row clear-scene">'+clearSceneButton()+'</div>';
}
let advanced=false;
const easyNames={turn:'左右に向ける',head:'センサーの向き',armR:'肩を上げる',armL:'肩を上げる',
  elbowL:'肘を曲げる',elbowR:'肘を曲げる',swingR:'肩の左右',swingL:'肩の左右'};
function isSimple(key){
  return key in easyNames || /^(lean|lower|forward[LR][FBM]?|lift[LR][FBM]?|out[LR][FBM]?|foot[LR][FBM]?|shoulder[LR]|pod(Yaw)?[LR]|turret|launcher|gun|gunYaw|tow|tilt|steer|gate|flight|bank|rotor|radar)$/.test(key);
}
function radioMode(name,title,items,value){
  return '<div class="leg-mode '+name+'" role="radiogroup" aria-label="'+title+'">'+
    items.map(([key,text])=>'<label><input type="radio" name="'+name+'" value="'+key+'"'+
      (value===key?' checked':'')+'>'+text+'</label>').join('')+'</div>';
}
function bodyPanel(u,fields) {
  const hm=isType12(u.type), side=(hm||['tiger','panther','autruche'].includes(u.type))&&legSide(part);
  let before='',after='';
  if(side) {
    const manual=!playback(u)&&manualLeg(u,side);
    if(!advanced && manual)return '<div class="ranges">'+hint('関節の角度は「詳細設定」で調整できます。')+
      button('foot-mode','角度の指定を解除して足の位置に戻す',side,'ghost','reset')+'</div>';
    if(advanced)before=radioMode('leg-mode',part+'の操作方法',
      [['foot','足の位置'],['angles','関節の角度']],manual?'angles':'foot');
    fields=fields.filter(field=>field[6]?.shared||!!field[6]?.direct===manual);
    if(manual) after=hint('「足の位置」に戻すと角度の指定を解除します。');
  }
  if(advanced && hm && fields.some(field=>field[6])) {
    before+='<span id="rig-limit" hidden>通常範囲外</span>';
  }
  if(advanced && hm && part.includes('腕')) after=hint('肩と肘のXをマイナスにすると、腕が前に上がります。');
  if(hm && part==='頭部' && u.values.headPitch)
    after=hint('頭部を戻すと上下の角度も解除されます。');
  return before+ranges('body',fields)+after;
}
function motionButtons(){
  const m=playback();
  return '<div class="row strides">'+Object.keys(gaitNames).filter(k=>k!=='roll'||canRoll(current().type)).map(k=>
    button('stride',({walk:'歩く',run:'走る',roll:'ローラー'})[k],k,m?.gait===k?'active':'ghost',m?.gait===k&&m.playing?'pause':'play')).join('')+'</div>';
}
function motionPanel(){
  return '<div class="transport">'+
    '<label class="scrub"><input id="stride" aria-label="再生位置" type="range" min="0" max="1000" step="1">'+
    '<output id="phase" for="stride"></output></label></div>';
}
const stanceField=k=>['lean','lower','hipX','hipZ'].includes(k);
const bothNozzles=k=>!advanced&&/^(thruster|amount|direction)R$/.test(k);
function poseSections(u){
  const track=playback(u);
  const {'戦車砲':gun,...raw}=controlsFor(track?{...u,gait:track.gait}:u),parts={},walker=!!machines[u.type].legs;
  const seat=raw['砲塔']?'砲塔':'胴体';
  if(walker)parts['全身']=raw['胴体'].filter(([k])=>stanceField(k));
  for(const [p,fields] of Object.entries(raw)){
    if(gun&&(p==='右腕'||p==='左腕')){
      if(p==='右腕')parts['戦車砲']=gun;
    }else if(walker&&p==='胴体') {
      const torso=fields.filter(([k])=>!stanceField(k));
      if(torso.length)parts[p]=torso;
    }else if(walker&&!advanced&&['頭部','照準器','上面'].includes(p)){
      parts[seat].push(...fields.filter(([k])=>k==='head'||k==='sight'));
    }else if(u.type==='autruche'&&p==='砲塔'){
      // Keep the gun's stabilisation and older saves, without an elevation control.
      parts[p]=fields.filter(([key])=>key!=='gun');
    }else parts[p]=fields.slice();
  }
  return parts;
}
function poseFields(u,p,fields){
  if(p==='全身'){
    // Positive lower is a drop in the file. Panther rest drives knee travel through full extension.
    const knee=u.type==='panther'&&u.pose==='stand'&&!u.gait&&!playback(u);
    const label=knee?'膝の屈伸':machines[u.type].legs===2?'腰の高さ':'車高';
    fields=fields.map(f=>f[0]==='lower'?['lower',label,-f[3],-f[2],f[4],knee?'':f[5]]:f);
  }
  if(!advanced)fields=fields.filter(([k])=>isSimple(k)||p==='翼・ルーバー'||bothNozzles(k)||k==='sight')
    .map(([k,label,...rest])=>[k,bothNozzles(k)?label.replace(/^右/,''):easyNames[k]??label,...rest]);
  return playback(u)||u.pose!=='kneel'?fields:fields.filter(([k])=>!['lower','hipX','hipZ'].includes(k));
}
const lowerEdit=()=>part==='全身'||part.endsWith('脚');
function resetSelection(u){
  if(lowerEdit())bakeMotion(u);
  const group=poseSections(u)[part],base=poses[u.type][u.pose][1];
  if(part==='全身'||part==='胴体'||part==='砲塔'){
    if(part==='全身'){delete u.values.runYaw;delete u.values.runChest;delete u.values.stepShift;delete u.values.stepTwist}
    for(const [k] of group){
      if(k in base)u.values[k]=base[k];else delete u.values[k];
      if(k==='head')delete u.values.headPitch;
    }
  }else resetPart(u,part);
  const m=playback(u);
  if(m)for(const [key] of group)delete m.overrides[key];
}
function syncPoseResets(u) {
  const one=panel.querySelector('[data-act=part-reset]');
  if(!one)return;
  const base={values:poses[u.type][u.pose][1]};
  const changed=fields=>fields.some(field=>(field[0]==='head'&&u.values.headPitch)||
    (field[6]?.direct?u.values[field[0]]!==undefined:bodyValue(u,field)!==bodyValue(base,field)));
  one.disabled=!(part==='全身'&&(u.values.runYaw||u.values.runChest||u.values.stepShift||u.values.stepTwist))&&!changed(poseSections(u)[part]||[])&&!u.values['toeFlex'+legSide(part)]&&!u.values['legReach'+legSide(part)];
}
function posePanel(u) {
  const m=playback(u);
  const base={...createUnit(u.type),stores:u.stores};
  const options=Object.fromEntries(Object.entries(poses[u.type]).map(([k,[label]])=>[
    k,tile(thumbName({...base,pose:k}))+label]));
  const sections={},parts={};
  for(const [p,fields] of Object.entries(poseSections(u))){
    const visible=poseFields(u,p,fields);
    if(!visible.length)continue;
    sections[p]=visible;
    const combined=!advanced&&u.type!=='autruche'&&machines[u.type].legs&&(p==='胴体'||p==='砲塔');
    if(u.type==='panther'&&p==='胴体')parts[p]=advanced?'上半身':'頭・上半身';
    else parts[p]=combined?(isType12(u.type)?'頭・上半身':'頭・砲塔'):p;
  }
  if(sections['戦車砲']&&(part==='右腕'||part==='左腕'))part='戦車砲';
  if(part==='戦車砲'&&!sections[part]&&sections['右腕'])part='右腕';
  if(!sections[part])part=Object.keys(sections)[0];
  const count=Object.keys(options).length;
  const aiming=canAim(u.type,u.stores)?row(button('aim','砲口を向ける','','ghost','target')):'';
  const mode='<label class="detail-switch"><input type="checkbox" name="editor-mode" role="switch"'+(advanced?' checked':'')+'><span></span>詳細設定</label>';
  const resetOne=button('part-reset',parts[part]+(u.gait?'を「歩行」に戻す':'だけ戻す'),'','','reset');
  const grid=choices('pose',u.gait||m?'':u.pose,options,count===9||count===3?3:4,'tile');
  const stride=machines[u.type].legs?motionButtons():'';
  const dust=dustAvailable(u,m?.gait??u.gait)?'<label class="detail-switch dust-switch"><input name="dust" role="switch" type="checkbox"'+
    (u.dust!==false?' checked':'')+'><span></span>土煙</label>':'';
  const cols=Object.keys(parts).length>6?3:Math.min(3,Object.keys(parts).length);
  return itemTitle(u)+
    '<section class="actions-pose">'+stride+(m?motionPanel():'')+'<div class="pose-nav">'+
    (u.gait&&!m?'<span class="adopted">'+smallName(u)+'から採用した姿勢</span>':'')+
    '<div class="section-nav">'+button('jump','パーツ調整','part','','jump')+'</div></div>'+
    '<div class="preset-grid" role="group" aria-label="基本姿勢">'+grid+'</div>'+
    dust+aiming+'</section>'+
    section('パーツ調整',choices('part',part,parts,cols)+
      '<div class="reset-row">'+resetOne+'</div>'+bodyPanel(u,sections[part]),mode);
}
const lowerBase='#b9b8b3';
const solidColors={graphite:paints.graphite,od:['OD','#60634a'],desert:['デザート','#b19772']};
const splitColors={sky:['水色',paints.skySplit[1]],mint:['薄緑','#8a9e89'],rose:['淡赤','#b58e8a']};
function colorStrip(action,selected,options,lower=''){
  return '<div class="swatches">'+Object.entries(options).map(([key,[name,color]])=>{
    const sample=lower?'<i class="pair"><span style="background:'+color+'"></span><span style="background:'+lower+'"></span></i>':
      '<span style="background:'+color+'"></span>';
    return '<button data-act="'+action+'" data-key="'+key+'" aria-label="'+name+'" title="'+name+
      '" aria-pressed="'+(selected===key)+'">'+sample+'</button>';
  }).join('')+'</div>';
}
function coatControls(u){
  const split=u.paint==='skySplit';
  const solid=u.paint==='graphite'||u.paint==='custom';
  if(!solid&&!split)return '';
  const base=split?u.upperColor||paints.skySplit[1]:u.paint==='custom'?u.color:paints.graphite[1];
  const lower=u.lowerColor||lowerBase,options=split?splitColors:solidColors;
  const key=(!split||lower===lowerBase)&&Object.keys(options).find(k=>options[k][1]===base);
  const picker=(label,id,field,value)=>{
    const title=label+'の色を調整';
    return '<label title="'+title+'">'+
      '<input id="'+id+'-color" type="color" aria-label="'+title+'" data-color="'+field+'" value="'+value+'"></label>';
  };
  return '<div class="coat">'+colorStrip('coat',key,options,split?lowerBase:'')+
    '<div class="pickers'+(split?' split':'')+'">'+icon('mix')+(split?picker('上半身','upper','upperColor',base)+picker('下半身','lower','lowerColor',lower):
      picker('単色','custom','color',base))+'</div></div>';
}

let station='armR',weaponLoad;
// Map label, then equipment choice. Presentation order is independent of saved IDs.
const hmLabels={
  none:['なし','なし'],
  smoothbore120:['120mm滑腔砲','12式 120mm滑腔砲'],
  xm813:['M813','M813A1 30mm機関砲'],
  kem:['KEM','MGM-166 KEM'],
  javelin:['ジャヴェリン','FGM-148 ジャヴェリン 4連装ポッド'],
  stinger:['スティンガー','AIM-92 スティンガー 2連装'],
  hydra:['ハイドラ','ハイドラ70 19連装ポッド']
};
const podLabels={
  gatling:['GAU-8A','GAU-8A 30mmガトリング砲ポッド'],
  kem:['AT-25','AT-25ストライクKEM 4連装ポッド']
};
function weaponTile(id,panther){
  const image=id==='none'?'<span class="empty-mount">'+icon('close')+'</span>':
    tile((panther?'pantherWeapon:':'weapon:')+id);
  return image+'<span class="weapon-name">'+(panther?podLabels:hmLabels)[id][1]+'</span>';
}
// Viewed from the front. Each label and its attachment point are one control.
const podOptions={armR:['右腕','gatling','kem'],armL:['左腕','gatling','kem']};
function mountMap(u){
  const panther=u.type==='panther';
  const labels=panther?podLabels:hmLabels,arms=panther?pantherLoad(u):u.stores;
  const silhouette='<span class="front-model" data-preview="outline:'+u.type+'" aria-hidden="true"></span>';
  const mountsAt=panther?{armR:[114,81,81],armL:[206,81,81]}:
    {outerR:[102,46,25],innerR:[127,55,85],armR:[110,96,145],outerL:[218,46,25],innerL:[193,55,85]};
  const buttons=Object.entries(mountsAt).map(([key,[x,y,labelY]])=>{
    const side=x<160?'right':'left',start=x<160?69:251;
    return '<div class="mount '+side+'" style="--x:'+x/3.2+'%;--y:'+y/2+'%;--label:'+labelY/2+'%">'+
      '<svg viewBox="0 0 320 200" preserveAspectRatio="none" aria-hidden="true"><path d="M'+start+' '+labelY+' L'+x+' '+y+'"/></svg>'+
      '<label for="pin-'+key+'" aria-hidden="true"></label><button id="pin-'+key+'" data-act="station" data-key="'+key+'" data-station="'+key+'" aria-pressed="'+(key===station)+'">'+
      '<b>'+(panther?podOptions:mounts.stations)[key][0]+'</b><small>'+labels[arms[key]][0]+'</small></button></div>';
  });
  return '<div class="pylons">'+silhouette+buttons.join('')+'</div>';
}
function pylons(u){
  const panther=u.type==='panther',slots=panther?podOptions:mounts.stations;
  if(!oneOf(station,slots))station=panther?'armR':'innerL';
  const [title,...allowed]=slots[station],arms=panther?pantherLoad(u):u.stores;
  const order=Object.keys(panther?podLabels:hmLabels);
  const options=Object.fromEntries(order.filter(id=>allowed.includes(id)).map(id=>[id,weaponTile(id,panther)]));
  return section('兵装',mountMap(u)+
    '<h4>'+title+'の兵装</h4>'+choices('weapon',arms[station],options,allowed.length===2?2:3,'tile'));
}
function paintPanel(u) {
  const options=paintOptions(u.type);
  const hm=isType12(u.type),active=hm&&u.paint==='custom'?'graphite':u.paint;
  const samples={};
  for(const [key,[name]] of Object.entries(options)){
    if(hm&&key==='custom')continue;
    const label=hm?({graphite:'単色',skySplit:'上下塗り分け'})[key]||name:name;
    const paint=key===active?u.paint:key;
    samples[key]=tile(thumbName({...u,pose:'stand',gait:null,paint}))+label;
  }
  const currentPaint=oneOf(u.paint,options)?'':hint('現在の塗装　'+paints[u.paint][0]);
  return itemTitle(u)+section('塗装',currentPaint+choices('paint',active,samples,hm?3:2,'tile')+
      (hm?coatControls(u):u.paint==='custom'?'<label class="color-pick" title="単色を調整">'+icon('mix')+'<input type="color" aria-label="単色を調整" id="custom-color" value="'+u.color+'"></label>':''),
      (u.type==='highmacs'||u.type==='panther')?jumpTo('兵装を選ぶ','stores'):'')+
    (u.type==='highmacs'||u.type==='panther'?pylons(u):'');
}
function prepareWeapons(){
  if(!presets)return;
  const needs=key=>!presets.has('weapon:'+key)&&panel.querySelector('[data-preview="weapon:'+key+'"]');
  const wanted=needs('smoothbore120')?'smoothbore120':needs('hydra')?'highmacs-b':null;
  if(weaponLoad?.asset!==wanted){weaponLoad?.abort();weaponLoad=null}
  if(!wanted||fleet.cache.has(wanted)){
    weaponLoad?.abort();weaponLoad=null;return;
  }
  if(weaponLoad)return;
  const job=weaponLoad=new AbortController();
  job.asset=wanted;
  fleet.request(wanted,job.signal).then(queueThumbnails).catch(()=>{
    if(!job.signal.aborted)for(const node of panel.querySelectorAll('[data-preview^="weapon:"]:empty')){
      if(!weaponGeometry(node.dataset.preview.split(':')[1]))node.textContent='選んで再試行';
    }
  }).finally(()=>{if(weaponLoad===job)weaponLoad=null});
}
function changeStore(value){
  const u=current(),k=station;
  if(u?.type==='panther'){
    if(pantherLoad(u)[k]===value||!oneOf(k,podOptions)||!oneOf(value,podLabels))return;
    remember();
    u.stores={...pantherLoad(u),[k]:value};
    clampPantherArms(u);
    if(playback(u))clampPantherArms({...u,values:playback(u).overrides});
    refreshInstance(selected);renderUI();draw();
    panel.querySelector('[data-act="weapon"][aria-pressed=true]')?.focus({preventScroll:true});
    return;
  }
  if(u?.type!=='highmacs'||u.stores[k]===value||!mounts.stations[k].slice(1).includes(value))return;
  const stores={...u.stores,[k]:value};
  withData([{...u,stores}],()=>{
    if(current()!==u||tab!=='paint'||station!==k)return;
    remember();
    if(k==='armR'&&value!=='smoothbore120'){
      const overrides=playback(u)?.overrides;
      for(const key of ['gun','gunYaw','stepGun']){
        delete u.values[key];
        if(overrides)delete overrides[key];
      }
    }
    u.stores=stores;refreshInstance(selected);renderUI();draw();
    panel.querySelector('[data-act="weapon"][aria-pressed=true]')?.focus({preventScroll:true});
  });
}
function stagePanel() {
  const s=state.stage;
  let html='<div class="item-title"><h2>舞台と照明</h2>'+'<button class="ghost" data-act="add-prop" aria-label="小物を追加" title="小物を追加">'+icon('plus')+'小物</button>'+'</div>';
  html+=section('地面',choices('terrain',s.terrain,stages),jumpTo('照明の調整へ','reset-light'));
  const custom=s.backdrop==='custom'||oneOf(s.backdrop,legacyBackgrounds);
  const color=legacyBackgrounds[s.backdrop]??s.backdropColor??'#ffffff';
  html+=section('背景','<div class="stage-colors">'+colorStrip('backdrop',s.backdrop,backgrounds)+
    '<label class="backdrop-picker'+(custom?' active':'')+'" title="好きな色を指定">'+
    '<input type="color" id="backdrop-color" aria-label="好きな色を指定" value="'+color+'">'+icon('mix')+'</label></div>'+
    choices('backdrop',s.backdrop,{fuji:'富士山と初日の出'},1));
  return html+section('照明','<p id="fixed-light">朝日の位置に合わせて照明を固定しています。</p>'+ranges('stage',lights),
    button('reset-light','初期値に戻す','','','reset'));
}
function syncLighting(){
  const fixed=state.stage.backdrop==='fuji';
  panel.querySelector('[data-act=jump][data-key=reset-light]').hidden=fixed;
  panel.querySelector('#fixed-light').hidden=!fixed;
  panel.querySelector('[data-act=reset-light]').disabled=fixed;
  for(const input of panel.querySelectorAll('[data-scope=stage]'))input.disabled=fixed;
}
function photoPanel() {
  const c=state.camera;
  const items=columns(4,'<button data-act="ratio" data-key="preview" aria-label="表示範囲をすべて撮影" title="表示範囲をすべて撮影" aria-pressed="'+(c.ratio==='preview')+'">'+
    '<svg aria-hidden="true" viewBox="0 0 42 32"><path d="M3 11V3h9m18 0h9v8m0 10v8h-9m-18 0H3v-8" stroke-width="2.5"/>'+
    '<path d="M8 23l8-10 6 7 4-4 8 7z" fill="currentColor" stroke="none"/><circle cx="28" cy="10" r="2.6" fill="currentColor" stroke="none"/></svg></button>'+
    Object.entries(ratios).map(([key,r])=>{
    const w=Math.min(36,26*r),h=w/r;
    return '<button data-act="ratio" data-key="'+key+'" aria-label="'+key+'" aria-pressed="'+(key===c.ratio)+'">'+
      '<svg aria-hidden="true" viewBox="0 0 42 32"><rect x="'+(42-w)/2+'" y="'+(32-h)/2+'" width="'+w+
      '" height="'+h+'" rx="1.5" fill="currentColor" fill-opacity=".12"/></svg><span>'+key+'</span></button>';
  }).join(''));
  const sizes=Object.fromEntries([1280,1920,2560].map(k=>[k,k+' px']));
  return '<div class="item-title"><h2>撮影</h2></div>'+
    '<div class="view-pair">'+button('remember','撮影設定を一時保存','','ghost','pin')+
    button('views','撮影設定を開く（'+state.views.length+'）','','ghost','photos')+'</div>'+
    section('縦横比',items,jumpTo('画像サイズへ','size'))+
    section('カメラ',ranges('camera',cameraAxes)+ranges('camera',optics(view.largeScene||c.focus>125?320:125))+row(button('focus','ピントを合わせる','','ghost','target')),button('camera-reset','カメラを初期化','','ghost','reset'))+
    section('画像の長辺',choices('size',c.size,sizes)+row(button('download','PNGを保存（'+photoSize(c,el).join(' × ')+'）','','primary','down')));
}
function syncTabs(){
  $('#view-actions').hidden=tab==='photo';
  for(const b of $$('#tabs button')){
    if(b.dataset.key===tab) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current');
  }
}
function rebuildPanel(top=false) {
  endGuide();
  const old=panel.scrollTop;
  const u=current();
  if(!machines[u?.type]&&['pose','paint'].includes(tab))tab='place';
  syncTabs();
  if(tab==='stage'){panel.innerHTML=stagePanel();syncLighting()}
  else if(tab==='photo')panel.innerHTML=photoPanel();
  else if(!u)panel.innerHTML='<div class="empty"><h2>空の舞台</h2>'+
    (state.hidden?.length?'非表示の簡易モデル'+state.hidden.length+'点は保存時に残ります。':'')+tool('add','機体や小物を追加','plus')+button('sample','作例を開く','','ghost')+'</div>';
  else panel.innerHTML=({place:placementPanel,pose:posePanel,paint:paintPanel})[tab](u);
  syncValues();syncTransport();
  panel.scrollTop=top?0:old;
  prepareWeapons();queueThumbnails();
}
function objectButtons(list=false){
  return state.units.map((u,i)=>{
    const name=objectName(i),m=playback(u);
    const description=m?(m.playing?'▶ ':'Ⅱ ')+gaitNames[m.gait]:machines[u.type]?smallName(u):'小物';
    const short=name.replace('（ジャヴェリン）','').replace(' ブラッドレー','').replace(' コマンチ','').replace('HIGH-MACS','HM').replace('（旧データ）','（旧）');
    const activity=m?' data-playback="'+(m.playing?'playing':'paused')+'"':'';
    const label=m?gaitNames[m.gait]+(m.playing?' 再生中':' 一時停止'):description;
    const selectButton='<button data-act="select" data-key="'+i+'"'+activity+' aria-pressed="'+(i===selected)+'" aria-label="'+name+' '+label+'">'+
      tile(thumbName(u))+'<span><b>'+name+'</b><b class="compact">'+short+'</b><small>'+description+
      '</small></span></button>';
    return list?selectButton+tool('remove-listed',name+'を削除','delete',i):selectButton;
  }).join('');
}
// Keep native touch scrolling. Capture the mouse only after a drag so
// clicks and keyboard activation on individual items still select them.
let listDrag=null,blockRosterClick=false;
roster.addEventListener('pointerdown',e=>{
  blockRosterClick=false;
  if(e.pointerType!=='mouse'||e.button!==0||roster.scrollWidth<=roster.clientWidth)return;
  if(e.clientY>=roster.getBoundingClientRect().top+roster.clientHeight)return;
  listDrag={id:e.pointerId,x:e.clientX,start:roster.scrollLeft};
});
roster.addEventListener('pointermove',e=>{
  if(listDrag?.id!==e.pointerId||!(e.buttons&1))return;
  const delta=e.clientX-listDrag.x;
  if(!blockRosterClick){
    if(Math.abs(delta)<5)return;
    roster.setPointerCapture(e.pointerId);
    roster.classList.add('dragging');blockRosterClick=true;
  }
  roster.scrollLeft=listDrag.start-delta;
});
function endRosterDrag(e){
  if(e.pointerId!==listDrag?.id)return;
  listDrag=null;roster.classList.remove('dragging');
}
for(const key of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(key,endRosterDrag,true);
roster.addEventListener('dragstart',e=>e.preventDefault());
roster.addEventListener('click',e=>{
  if(blockRosterClick&&e.detail>0)e.stopPropagation();
  blockRosterClick=false;
},true);
roster.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.shiftKey||Math.abs(e.deltaX)>=Math.abs(e.deltaY)||roster.scrollWidth<=roster.clientWidth)return;
  e.preventDefault();
  roster.scrollLeft+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?roster.clientWidth:1);
},{passive:false});

function rebuildList() {
  roster.innerHTML=objectButtons();
  roster.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  queueThumbnails();
}
function renderUI(top=false){
  actionState();
  rebuildList();rebuildPanel(top);
  updateMarker();updateCrop();
}
function openDialog(title,body,kind) {
  endGuide();
  menu=kind;
  $('#dialog-title').textContent=title;
  $('#dialog-body').innerHTML=body;
  $('#dialog-body').scrollTop=0;
  if(!dialog.open)dialog.showModal();
  queueThumbnails();
}
function hiddenList(hidden) {
  if(!hidden?.length)return '';
  const counts=new Map();
  for(const {unit} of hidden)counts.set(unit.type,(counts.get(unit.type)??0)+1);
  const rows=[...counts].map(([id,count])=>'<li><span>'+retired[id].label+'</span><b>'+count+'点</b></li>');
  return '<h3>非表示の簡易モデル（計'+hidden.length+'点）</h3><ul class="hidden-models">'+rows.join('')+'</ul>'+
    hint('画面や写真には写りません。再保存すると、元の位置・ポーズ・塗装もファイルに残ります。');
}
function objectList(){
  openDialog('配置したもの','<div class="object-list">'+(objectButtons(true) || hint('表示中の機体や小物はありません。'))+'</div>'+hiddenList(state.hidden)+
    row(tool('add','機体や小物を追加','plus')+clearSceneButton()),'objects');
}
function fileHelp(){
  openDialog('ジオラマ・撮影設定の保存について',
    '<div class="file-help">'+
    '<h3>'+icon('save')+'今のジオラマを残す</h3>'+
    '<p>画面上の<strong>「保存」</strong>を押すと、作品のファイルが端末にダウンロードされます。機体や小物の配置、ポーズ、舞台、カメラの状態をまとめて残しておけます。</p>'+
    '<p class="aside">※作品のファイルは「～.diorama.json」という形式です。</p>'+
    '<p class="aside">※自動保存はありません。大事なジオラマは閉じる前に保存しておきましょう！</p>'+
    (newYearEdition?'<p>左上の水引のボタンで年賀状と通常版を切り替えられます。保存できるのは表示中の作品です。両方を残すには、ページを閉じたり再読み込みしたりする前に、それぞれ保存してください。</p>':'')+
    '<h3>'+icon('folder')+'保存した作品をもう一度見る</h3>'+
    '<p><strong>「開く」</strong>を押し、保存しておいた作品のファイルを選んでください。</p>'+
    '<p class="aside">※ファイルを開くと、今の画面はその作品に切り替わってしまいます。作っている最中のジオラマを残しておきたい場合は、かならず先に保存してください。</p>'+
    '<h3>'+icon('pin')+'同じ構図で何度も撮る</h3>'+
    '<p>気に入った構図ができたら、<strong>「撮影」</strong>タブで<strong>「撮影設定を一時保存」</strong>を押します。別の角度から眺めたあとも、「撮影設定を開く」からすぐに構図が選べます。<br>'+
    '撮影設定では、カメラの位置や向き、画角、ピント、画像サイズなどが記録されます。機体の配置やポーズ、照明は含まれません。</p>'+
    '<p><strong>「撮影設定を一時保存」しただけでは、ジオラマクリエーターを閉じると、撮影設定は消えてしまいます！<br>'+
    '撮影設定をずっと残しておくには、まず「撮影設定を一時保存」してから、右上の「保存」ボタンを押して、作品のファイルをダウンロードしてください。</strong></p>'+
    '<h3>キーボードショートカット</h3>'+
    '<dl class="shortcuts">'+[
      ['＋','機体と小物を追加'],
      ['Shift + Delete','選んだ機体や小物を削除'],
      ['Ctrl + D','選んだ機体や小物を複製'],
      ['Ctrl + Z','元に戻す'],
      ['Ctrl + Y','やり直す'],
      ['Ctrl + S','作品を保存'],
      ['Ctrl + O','作品を開く'],
      ['Esc','配置を中止、または画面を閉じる'],
      ['？','ヘルプを開く'],
      ['矢印','プレビューで視点を回す'],
      ['Shift + 矢印','プレビューで視点を平行移動'],
      ['[','プレビューを拡大'],
      [']','プレビューを縮小'],
      ['Enter','配置先を選ぶとき、プレビュー中央の地面に置く'],
      ['Shift + 矢印','スライダーを10目盛りずつ調整']
    ].map(([key,action])=>'<dt><kbd>'+key+'</kbd></dt><dd>'+action+'</dd>').join('')+
    '</dl><p>Macでは Ctrl の代わりに ⌘ を使います。</p></div>','help');
}

function showViews() {
  const list=state.views.map((c,i)=>'<div class="view-row">'+button('recall','撮影設定 '+(i+1)+'<small>'+(c.ratio==='preview'?'枠全体':c.ratio)+'　'+c.size+' px　画角 '+c.fov+'°</small>',i,'','camera')+
      tool('delete-view','撮影設定 '+(i+1)+' を削除','delete',i)+'</div>').join('');
  const help='<p class="view-help">カメラの位置や向き、画角、ピントなどの撮影設定を一時保存しておくことができます。保存した撮影設定を開くと、構図を呼び出せます。</p>'+
    '<p>なお、<strong>一時保存しただけの撮影設定は、画面を閉じると消えてしまいます</strong>。次回以降も使うには、一時保存したあと、忘れずに右上の<strong>「保存」</strong>を押して作品を保存してください。（作品と同じファイルに撮影設定が保存されます）</p>';
  openDialog('撮影設定を開く',help+list+
    row(button('remember','撮影設定を一時保存','','primary','pin')),'views');
}
let catalogueLoad;
const groups={units:'AWGS',props:'小物'};
// Keep earlier works editable while limiting the first release's picker.
const galleryUnits=Object.keys(machines).filter(id=>
  machines[id].group===groups.units&&!machines[id].sameAs&&id!=='sturmtiger');
function gallery(group) {
  const ids={
    units:['highmacs','panther','tiger','autruche'].filter(id=>galleryUnits.includes(id)),
    props:Object.keys(props)
  };
  const content=Object.keys(groups).map(key=>{
    const formal={panther:'パンター歩行戦闘車',tiger:'ティーガー歩行戦闘車'};
    const cards=ids[key].map(type=>{
      const aliases=type==='highmacs'?'<small>12式・VW-1</small>':'';
      return button('choose',tile(type)+'<b>'+(formal[type]??nameOf({type}))+'</b>'+aliases,type);
    }).join('');
    return '<section class="catalogue-group" aria-labelledby="heading-'+key+'" id="list-'+key+'">'+
      '<h3 id="heading-'+key+'" tabindex="-1">'+groups[key]+'</h3><div class="gallery">'+cards+'</div></section>';
  }).join('');
  const filter='<div class="catalogue-filter">'+choices('gallery',group,groups,2)+'</div>';
  openDialog('機体と小物を追加',filter+content,'gallery');
  const body=$('#dialog-body'),bar=$('.catalogue-filter');
  const links=$$('[data-act=gallery]'),sections=$$('.catalogue-group');
  const offset=section=>section.getBoundingClientRect().top-bar.getBoundingClientRect().bottom;
  function markSection(){
    if(menu!=='gallery')return;
    const atEnd=body.scrollTop>0&&body.scrollTop+body.clientHeight>=body.scrollHeight-1;
    const target=atEnd?sections.at(-1):sections.findLast(s=>offset(s)<=2)??sections[0];
    for(const link of links)link.setAttribute('aria-pressed',String(target?.id==='list-'+link.dataset.key));
  }
  function jump(key,keyboard=false){
    const section=$('#list-'+key);
    if(!section||section.hidden)return;
    body.scrollTop=key==='units'?0:body.scrollTop+offset(section);
    if(keyboard)section.querySelector('h3').focus({preventScroll:true});
    markSection();
  }
  for(const link of links){
    link.setAttribute('aria-controls','list-'+link.dataset.key);
    link.addEventListener('click',event=>jump(link.dataset.key,event.detail===0));
  }
  body.onscroll=markSection;
  jump(group);
}
function preloadGallery(keys) {
  catalogueLoad=new AbortController();
  const {signal}=catalogueLoad;
  for(const type of keys) {
    const item=createUnit(type);
    if(!assetNames(item).every(id=>fleet.cache.has(id))) {
      fleet.load([item],signal).then(()=>{if(!signal.aborted)queueThumbnails()}).catch(()=>{
        if(!signal.aborted) {
          const node=$('.gallery [data-preview="'+type+'"]');
          if(node)node.textContent='選んで再試行';
        }
      });
    }
  }
}
dialog.addEventListener('close',()=>{if(dialog.open)return;menu='';catalogueLoad?.abort();catalogueLoad=null;$('#dialog-body').onscroll=null;$('#dialog-body').replaceChildren()});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)dialog.close();
});

const limits={bytes:1024*1024, machines:8, items:64, views:32, fields:192};
const totalMessage='機体と小物は合わせて'+limits.items+'点までです。';
const machineMessage='機体は'+limits.machines+'機までです。';
const viewsMessage='撮影設定は'+limits.views+'件までです。';
function placementLimit(type){
  if(state.units.length+(state.hidden?.length??0)>=limits.items)return totalMessage;
  if(oneOf(type,machines)&&state.units.filter(u=>oneOf(u.type,machines)).length>=limits.machines)return machineMessage;
  return '';
}
const workFile={id:'diorama',title:'作品',description:'ジオラマの作品',type:'application/json',
  ext:'.json',suffix:'.diorama.json',strip:/(?:\.diorama)?\.json$/i};
const photoFile={id:'diorama-png',title:'PNG画像',description:'PNG画像',type:'image/png',
  ext:'.png',suffix:'.png',strip:/\.png$/i};
function offerDownload(blob,suggestedName,format){
  openDialog(format.title+'をダウンロード',
    '<form id="save-work"><label class="save-name">ファイル名<span class="filename-row">'+
    '<input name="filename" maxlength="140" required spellcheck="false" aria-label="ファイル名" aria-describedby="suffix">'+
    '<span id="suffix">'+format.suffix+'</span></span></label>'+
    '<div class="row"><button type="button" data-act="close">キャンセル</button><button type="submit" class="primary">ダウンロード</button></div></form>','save');
  const form=$('#save-work'), field=form.elements.filename;
  field.value=suggestedName.slice(0,-format.suffix.length);
  field.oninput=()=>field.setCustomValidity('');
  field.onchange=()=>{field.value=field.value.trim().replace(format.strip,'')};
  form.onsubmit=e=>{
    e.preventDefault();
    const stem=field.value.trim().replace(format.strip,'');
    if(!stem||/[\\/:*?"<>|\u0000-\u001f]/.test(stem)||/[. ]$/.test(stem)){
      field.setCustomValidity('ファイル名には文字または数字を使い、記号や末尾の空白を取り除いてください。');
      field.reportValidity();return;
    }
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=stem+format.suffix;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    dialog.close();
  };
}
async function saveFile(format,makeBlob){
  const now=new Date(), two=n=>String(n).padStart(2,'0');
  const stamp=now.getFullYear()+two(now.getMonth()+1)+two(now.getDate())+'-'+two(now.getHours())+two(now.getMinutes())+two(now.getSeconds());
  const suggestedName='gungriffonjp-diorama-'+stamp+format.suffix;
  lock(true);
  let file,stream;
  try{
    // Open the picker during the click, before rendering can consume user activation.
    if(typeof window.showSaveFilePicker==='function'){
      try{
        file=await window.showSaveFilePicker({id:format.id,suggestedName,excludeAcceptAllOption:true,
          types:[{description:format.description,accept:{[format.type]:[format.ext]}}]});
      }catch(error){
        if(error.name==='AbortError')return;
        if(error.name!=='SecurityError')throw error;
      }
      if(file&&!file.name.toLowerCase().endsWith(format.ext)){
        note('名前の末尾を '+format.ext+' にして保存してください。');return;
      }
    }
    const blob=await makeBlob();
    if(!blob)return;
    if(!file){offerDownload(blob,suggestedName,format);return}
    stream=await file.createWritable();
    await stream.write(blob);
    await stream.close();
    note(format.title+'を保存しました。');
  }catch{
    if(stream)await stream.abort().catch(()=>{});
    status('保存できませんでした。保存場所やファイル名を変えてお試しください。',button('dismiss','閉じる'));
  }finally{lock(false)}
}
async function save() {
  if(busy||dialog.open)return;
  pauseAll();
  const {hidden=[],units:visible,...scene}=state;
  // Insert from the end so several hidden units at one boundary keep their order.
  const units=visible.map(visibleUnit);
  for(let i=hidden.length-1;i>=0;i--)units.splice(hidden[i].at,0,hidden[i].unit);
  const data=JSON.stringify({format:'gungriffon-diorama',version:2,units,...scene},null,2);
  return saveFile(workFile,()=>new Blob([data],{type:workFile.type}));
}
async function photograph() {
  if(busy||dialog.open||capture||!started)return;
  pauseAll();endGuide();cancel();capture=true;
  cancelAnimationFrame(frame);clearTimeout(fullTimer);stopLens();
  try{await saveFile(photoFile,renderPhoto)}
  finally{capture=false;draw()}
}
async function renderPhoto(){
  status('画像を書き出し中…','',true);
  let stageReady=false;
  try {
    await Promise.all([stage.ready(),afterPaint()]);
    stageReady=true;
    for(const {model} of instances)model.detail(false);
    view.invalidateLight();
    const img=await view.take(state.camera);
    status();return img;
  } catch {
    status(stageReady?'画像を保存できませんでした。画像の長辺を短くしてお試しください。':
      '小物の画像を読み込めませんでした。通信を確認し、もう一度お試しください。',button('dismiss','閉じる'));
  }
  return null;
}

// Only the typed fields below are ever used as scene data or UI labels.
class SceneLimitError extends Error {}
function checkSize(count,max,message){
  if(count>max)throw new SceneLimitError(message);
}
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
// Bound native parser allocations before JSON.parse. This scans delimiters
// outside strings only. JSON.parse is still responsible for the syntax.
function checkStructure(text,check) {
  // root, stage, camera, two arrays, each item + its values and stores, each view.
  const maxContainers=5+3*limits.items+limits.views, commas=[0];
  let quoted=false, containers=0;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted&&ch==='\\'){i++;continue}
    if(ch==='"'){quoted=!quoted;continue}
    if(quoted)continue;
    if(ch==='{'||ch==='['){
      check(commas.length<=4&&++containers<=maxContainers);
      commas.push(0);
    }else if(ch==='}'||ch===']'){
      check(commas.length>1);
      commas.pop();
    }else if(ch===',')check(++commas[commas.length-1]<limits.fields);
  }
  check(!quoted&&commas.length===1);
}
function parseFile(text) {
  const check=ok=>{if(!ok)throw new Error('invalid scene')};
  checkStructure(text,check);
  const raw=JSON.parse(text);
  check(isRecord(raw)&&raw.format==='gungriffon-diorama'&&[1,2].includes(raw.version)&&Array.isArray(raw.units)&&Array.isArray(raw.views));
  check(Object.keys(raw).every(k=>['format','version','units','views','stage','camera'].includes(k)));
  checkSize(raw.units.length,limits.items,totalMessage);
  checkSize(raw.views.length,limits.views,viewsMessage);
  // Only two lists are used. Each record is flat except for a unit's pose and equipment.
  function record(obj,unit=false){
    check(isRecord(obj)&&Object.keys(obj).length<=limits.fields);
    for(const [key,value] of Object.entries(obj)){
      check(key.length<=64&&!['__proto__','constructor','prototype'].includes(key));
      if(unit&&(key==='values'||key==='stores'))record(value);
      else check(typeof value==='boolean'||Number.isFinite(value)||(typeof value==='string'&&value.length<=128));
    }
  }
  record(raw.camera);record(raw.stage);
  for(const c of raw.views)record(c);
  for(const u of raw.units)record(u,true);
  checkSize(raw.units.filter(u=>typeof u.type==='string'&&oneOf(u.type,machines)).length,limits.machines,machineMessage);
  const rangesInto=(target,from,fields,optional=false)=>{
    for(const [key,,lo,hi] of fields) {
      const value=from[key];
      if(optional && value===undefined) continue;
      check(Number.isFinite(value)&&value>=lo&&value<=hi);
      target[key]=value;
    }
  };
  const enumInto=(target,from,key,options)=>{
    check(typeof from[key]==='string' && oneOf(from[key],options));target[key]=from[key];
  };
  const camera=from=>{
    const c=initialCamera();
    rangesInto(c,from,[...optics(raw.version===1?125:320),dist('x','',-100,100),dist('y','',-5,125),dist('z','',-100,100),
      angles('az','',181),angles('el','',90),dist('distance','',.5,raw.version===1?110:230)]);
    enumInto(c,from,'ratio',{preview:true,...ratios});
    check([1280,1920,2560].includes(from.size));c.size=from.size;
    return c;
  };
  const stage=initialStage();
  for(const [key,dict] of Object.entries({style:{model:1,field:1},terrain:stages,backdrop:{...backgrounds,...legacyBackgrounds,custom:true,fuji:true},...climates}))
    enumInto(stage,raw.stage,key,dict);
  // Retain the camera and lighting from field scenes, but open on the tabletop.
  stage.style='model';
  rangesInto(stage,raw.stage,lights);
  if(stage.backdrop==='custom'||raw.stage.backdropColor!==undefined){
    check(typeof raw.stage.backdropColor==='string'&&/^#[a-fA-F0-9]{6}$/.test(raw.stage.backdropColor));
    stage.backdropColor=raw.stage.backdropColor;
  }
  const units=[],hidden=[];
  for(const from of raw.units){
    check(typeof from.type==='string' && knownType(from.type));
    const u=createUnit(from.type);
    rangesInto(u,from,[...position,...turn,...scaling]);
    if(oneOf(u.type,props)){
      if(u.type==='sheep'&&from.sheepPose!==undefined){
        check([0,1,2].includes(from.sheepPose));
        u.sheepPose=from.sheepPose;
      }
      units.push(u);continue;
    }
    check(isRecord(from.values));
    check(u.scale===1 && typeof from.color==='string' && /^#[a-fA-F0-9]{6}$/.test(from.color));
    u.color=from.color;
    for(const key of ['upperColor','lowerColor'])if(from[key]!==undefined){
      check(isType12(u.type)&&typeof from[key]==='string'&&/^#[a-fA-F0-9]{6}$/.test(from[key]));
      u[key]=from[key];
    }
    enumInto(u,from,'pose',poses[u.type]);
    enumInto(u,from,'paint',paints);
    if(u.type==='highmacs')u.stores=readStores(from,raw.version,check);
    if(u.type==='panther'&&from.stores!==undefined){
      const arms=from.stores;
      check(arms&&Object.keys(arms).length===2&&Object.keys(podOptions).every(k=>typeof arms[k]==='string'&&oneOf(arms[k],podLabels)));
      u.stores={armR:arms.armR,armL:arms.armL};
    }
    if(from.dust!==undefined){
      check((canRoll(u.type)||isType12(u.type))&&typeof from.dust==='boolean');
      if(!from.dust)u.dust=false;
    }
    check(from.rollPhase===undefined||from.gait==='roll');
    if(from.gait!==undefined){
      check(poseSpecs[u.type].legs>0&&u.pose==='step');
      if(from.gait==='roll'){
        check(canRoll(u.type)&&Number.isFinite(from.rollPhase)&&from.rollPhase>=0&&from.rollPhase<=1);
        u.rollPhase=from.rollPhase;
      }else check(['walk','run'].includes(from.gait));
      u.gait=from.gait;
    }
    readPoseValues(u,from.values,rangesInto,check);
    if(oneOf(u.type,retired))hidden.push({at:units.length,unit:u});
    else units.push(u);
  }
  return {stage,units,hidden,camera:camera(raw.camera),views:raw.views.map(camera)};
}
function loadScene(next) {
  withData(next.units,()=>{
    remember();state=next;selected=next.units.length?0:-1;
    cancel();applyScene();renderUI(true);
  },'open',next.stage.backdrop);
}
async function openFile(file) {
  if(!file||busy)return;
  lock(true);status('ファイルを読み込み中…','',true);
  try {
    checkSize(file.size,limits.bytes,'1 MiBを超えるファイルは開けません。');
    if(!file.size||!/\.json$/i.test(file.name))throw new Error('invalid file');
    const [data]=await Promise.all([file.arrayBuffer(),afterPaint()]);
    const next=parseFile(new TextDecoder('utf-8',{fatal:true}).decode(data));
    lock(false);
    const count=next.units.length, vehicles=next.units.filter(u=>oneOf(u.type,machines)).length;
    const large=vehicles>limits.machines/2||count>limits.items/2;
    if(!large&&!next.hidden.length){loadScene(next);return}
    const message=large?'機体'+vehicles+'機と小物'+(count-vehicles)+'点を表示します。端末によっては読み込みに時間がかかり、操作が重くなることがあります。':
      count?'表示できる機体や小物'+count+'点と、舞台・撮影設定を読み込みます。':
      '表示できる機体や小物はありません。舞台と撮影設定を読み込みます。';
    status();
    openDialog(next.hidden.length?'一部を非表示にして開きますか？':'配置数の多いファイルを開きますか？','<p>'+message+'</p>'+hiddenList(next.hidden)+
      row(button('close','キャンセル','','ghost')+'<button class="primary" id="open-partial">開く</button>'),'partial');
    $('#open-partial').onclick=()=>{dialog.close();loadScene(next)};
  } catch(error) {
    lock(false);
    status(error instanceof SceneLimitError?error.message:'このファイルを開けません。ジオラマの保存ファイルを選んでください。',button('dismiss','閉じる'));
  }
}
$('#file').addEventListener('change',e=>{
  openFile(e.target.files[0]);e.target.value='';
});

let rangeEdit;
// A constrained joint can lie between slider ticks. The change event
// following input echoes the rounded display, not another requested angle.
const jointEcho=new WeakMap();
function beginRange(input) {
  if(!rangeEdit || rangeEdit.input!==input) rangeEdit={input,before:snapshot(),saved:false};
  if(!rangeEdit.saved) {remember(rangeEdit.before);rangeEdit.saved=true}
}
function updateValue(input,final=false) {
  if(input.id==='backdrop-color'){
    const s=state.stage;
    if(s.backdrop!=='custom'||s.backdropColor!==input.value){
      const restore=s.backdrop==='fuji';
      beginRange(input);
      s.backdrop='custom';s.backdropColor=input.value;
      for(const b of panel.querySelectorAll('[data-act=backdrop]'))b.setAttribute('aria-pressed','false');
      input.parentElement.classList.add('active');
      if(restore){updateStage();syncOverview();syncLighting();syncValues('stage')}
      else stage.update(s);
    }
  } else if(input.type==='color') {
    const u=current(),key=input.dataset.color||'color';
    if(u[key]!==input.value||(key==='color'&&u.paint!=='custom')){
      beginRange(input);
      u[key]=input.value;
      if(key==='color')u.paint='custom';
    }
    refreshInstance(selected);
    if(final){rebuildPanel();rebuildList()}
  } else {
    const {scope,field}=input.dataset;
    if(!field||scope==='stage'&&state.stage.backdrop==='fuji')return;
    const num=input.valueAsNumber;
    const lo=Number(input.min),hi=Number(input.max);
    const value=clamp(num,lo,hi);
    const target=dataFor(scope);
    if(!Number.isFinite(value) || (!final && value!==num)) {
      if(final)syncValues(scope);
      return;
    }
    const control=jointField(input);
    const sign=inputSign(input,control),stored=value*sign;
    const framing=scope==='camera'&&oneOf(field,view.framing(target));
    const old=framing?view.framing(target)[field]:control?bodyValue(current(),control):target[field]??0;
    const body=scope==='body',u=current(),m=body&&playback();
    const pair=body&&bothNozzles(field)?field.slice(0,-1)+'L':null;
    let limited=false;
    const echo=final&&jointEcho.get(input)===input.value;
    jointEcho.delete(input);
    if(!echo&&(old!==stored || (pair&&target[pair]!==stored) || (m&&m.overrides[field]!==stored))){
      let changes={[field]:stored};
      if(pair)changes[pair]=stored;
      if(body){
        const frame=visibleUnit(u);
        const direct=control?.[6]?.direct&&legSide(part);
        changes=constrainPose(currentModel(),frame,changes,controlsFor(frame),direct?explainFloorStop:null);
        if(field in changes)clearFloorStop();
        limited=Math.abs((changes[field]??bodyValue(frame,control))-stored)>1e-6;
      }
      if(Object.keys(changes).length){
        beginRange(input);
        if(m&&lowerEdit()){
          bakeMotion(u);
          rangeEdit.baked=true;
        }
        if(framing)view.reframe(target,rangeEdit.before.data.camera,field,stored);
        else if(body)applyPoseChanges(u,changes);
        else target[field]=stored;
      }
    }
    if(input.type==='range')colorTrack(input);
    syncValues(scope,final||limited?null:input);
    if(!final&&limited&&control?.[6]?.direct)jointEcho.set(input,input.value);
    if(final&&rangeEdit?.baked)renderUI();
    // Keyboard steps and pointer drags can both fire change after input.
    if(tab==='photo'&&scope==='camera'&&(field==='blur'||field==='focus')){
      if(old!==stored)draw(false,'draft');
      if(final)rangeEdit=null;
      return;
    }
    if(scope==='stage') {
      stage.update(state.stage);
      if(field==='shadow')instances.forEach((v,i)=>v.contact.update(v.model,visibleUnit(state.units[i]),stage.lighting));
      if(field==='brightness')instances.forEach((entry,i)=>updateDust(entry,visibleUnit(state.units[i])));
      view.invalidateLight();
    } else if(scope!=='camera') {
      refreshInstance(selected,scope==='item');
      if(!final && old!==stored)beginGuide(input,Math.sign((stored-old)*sign));
    }
  }
  draw(!final,'',!final&&input.dataset.scope==='camera');
  if(final)rangeEdit=null;
}
function switchLeg(s,manual){
  clearFloorStop();
  remember();
  bakeMotion(current());
  setLegMode(current(),currentModel().bones,s,manual);
  cancel();refreshInstance(selected);rebuildPanel();showPart();draw();
  panel.querySelector('[name=leg-mode]:checked')?.focus({preventScroll:true});
}
panel.addEventListener('focusin',e=>{if(prompt?.repeat&&e.target.matches('input'))cancel()});
panel.addEventListener('pointerdown',e=>{
  if(e.target.id==='stride' && playback()?.playing)playMotion(false);
  if(prompt?.repeat&&e.target.closest('input,label'))cancel();
  beginGuide(e.target);
});
panel.addEventListener('keydown',e=>{
  const input=e.target;
  if(input.dataset.field && /^(Arrow|Home|End|Page)/.test(e.key))
    beginGuide(input,['ArrowDown','ArrowLeft','Home','PageDown'].includes(e.key)?-1:1);
  if(!e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  // In a number field Shift+Left/Right still selects text.
  const slider=input.type==='range';
  if(!slider && input.type!=='number')return;
  const up=e.key==='ArrowUp'||(slider&&e.key==='ArrowRight');
  const down=e.key==='ArrowDown'||(slider&&e.key==='ArrowLeft');
  if(!up&&!down)return;
  e.preventDefault();
  const before=input.value;
  if(up)input.stepUp(10);else input.stepDown(10);
  if(input.value===before)return;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
});
for(const key of ['pointerup','pointercancel','blur'])window.addEventListener(key,endGuide);
panel.addEventListener('keyup',e=>{if(e.target===guide?.input)endGuide()});
panel.addEventListener('input',e=>{
  const input=e.target;
  if(input.id==='stride'){
    const motion=playback();
    if(!motion)return;
    if(motion.playing)playMotion(false);
    motion.phase=input.valueAsNumber/1000;
    refreshInstance(selected);syncTransport();syncValues('body');draw(true);return;
  }
  updateValue(input);
});
panel.addEventListener('change',e=>{
  const input=e.target;
  if(input.id==='stride'){draw();return}
  if(input.name==='dust'){
    const u=current();
    remember();
    if(input.checked)delete u.dust;
    else u.dust=false;
    refreshInstance(selected);draw();
    return;
  }
  if(input.name==='editor-mode'){
    advanced=input.checked;
    if(!advanced&&['頭部','照準器','上面'].includes(part)&&machines[current().type]?.legs)part=controlsFor(current())['砲塔']?'砲塔':'胴体';
    rebuildPanel();
    panel.querySelector('[name=editor-mode]').focus({preventScroll:true});
  } else if(input.name==='leg-mode') {
    switchLeg(legSide(part),input.value==='angles');
  } else updateValue(input,true);
});
panel.addEventListener('focusout',e=>{
  if(e.target===guide?.input)endGuide();
  if(e.target.type==='number') {syncValues(e.target.dataset.scope);rangeEdit=null}
});
function rememberCamera() {
  if(state.views.length>=limits.views){note(viewsMessage);return}
  remember();
  state.views.push({...state.camera});
  if(menu==='views') showViews();
  else {
    note('撮影設定 '+state.views.length+' を一時保存しました。');
    actionState();if(tab==='photo')rebuildPanel();
  }
}

function applyPoseChanges(u,changes) {
  const m=playback(u);
  applyLegEdit(u,changes);
  for(const [key,value] of Object.entries(changes)){
    if(key==='gun')delete u.values.stepGun;
    u.values[key]=value;
    if(m)m.overrides[key]=value;
  }
}
function aim(point) {
  const u=current(),frame=visibleUnit(u),model=currentModel();
  const target={...frame,values:{...frame.values}};
  const error=model.aimAt(target,point);
  const request=Object.fromEntries(Object.entries(target.values).filter(([k,v])=>v!==frame.values[k]));
  const changes=constrainPose(model,frame,request,controlsFor(frame));
  applyPoseChanges(u,changes);
  refreshInstance(selected);
  if(error>.15||Object.keys(request).some(k=>Math.abs((changes[k]??frame.values[k]??0)-request[k])>1e-6))
    note('可動範囲の端まで向けました。');
}

async function placeAt(point){
  if(!validPlacement(point)) {
    const message='黄色い点線の内側を'+pointVerb()+'してください。';
    if(prompt.repeat)note(message);
    else $('#prompt span').textContent=message;
    return;
  }
  const round=n=>Math.round(n*100)/100;
  if(prompt.action==='add') {
    const unit=prompt.repeat?stateCopy(prompt.unit):prompt.unit;
    unit.x=round(point.x);unit.z=round(point.z);
    if(machines[unit.type]){
      // A cached model still needs a new instance, shadows and the first draw.
      // Leave the preview in place until addUnit replaces it in the same frame.
      lock(true);
      $('#prompt').hidden=true;
      status(nameOf(unit)+'を配置中…','',true);
      try {
        await afterPaint();
        addUnit(unit);
        await afterScenePaint();
      }finally{
        lock(false);
        if($('#status').classList.contains('busy'))status();
      }
    }else{
      if(prompt.repeat)status();
      addUnit(unit,prompt.repeat);
    }
  } else {
    remember();Object.assign(current(),{x:round(point.x),z:round(point.z)});
    cancel();refreshInstance(selected,true);rebuildPanel();draw();
  }
}
function changeStage(key,value){
  const s=state.stage;
  if (s[key]===value)return;
  remember();cancel();s[key]=value;
  updateStage();renderUI();draw();
}
function updateStage(){
  stage.update(state.stage);
  instances.forEach((entry,i)=>{
    const u=visibleUnit(state.units[i]);
    entry.contact.update(entry.model,u,stage.lighting);
    updateDust(entry,u);
  });
  view.invalidateLight();
}
function wide() {
  const active=$('#studio').classList.toggle('wide');
  const b=$('[data-act=wide]');
  b.setAttribute('aria-pressed',String(active));
  b.setAttribute('aria-label',b.title=active?'編集画面に戻る':'画面を広げる');
  b.innerHTML=icon(active?'shrink':'expand');
  cancel();draw();
}
function startScene(data) {
  state=data;
  selected=state.units.length?0:-1;
  tab=state.units.length?(yearActive?'photo':'pose'):'place';
  started=true;cancel();applyScene();renderUI(true);
}
// Keep the two works (including animation tracks keyed by unit) in this tab only.
function activateWork(work) {
  ({state,yearActive,selected,tab,part,station,advanced,undo,redo}=work);
  pointers.clear();drag=null;rangeEdit=null;
  for(const u of state.units){
    const motion=playback(u);
    if(motion)motion.last=0;
  }
  applyScene();renderUI(true);
  panel.scrollTop=work.scroll;
}
async function switchWork() {
  if(!newYearEdition||!started||drag||prompt||capture||busy)return;
  const keyboard=yearButton.matches(':focus-visible');
  const next=otherScene??{state:sample(false),yearActive:false,selected:0,tab:'pose',part:'胴体',
    station:'armR',advanced:false,undo:[],redo:[],scroll:0};
  await withData(next.state.units,()=>{
    // Snapshot at commit time so cancelling or retrying never loses intervening edits.
    const currentWork={state,yearActive,selected,tab,part,station,advanced,undo,redo,scroll:panel.scrollTop};
    try{
      activateWork(next);
      otherScene=currentWork;
    }catch(error){
      activateWork(currentWork);
      throw error;
    }
  },'switch',next.state.stage.backdrop);
  if(keyboard&&document.activeElement===document.body)yearButton.focus({preventScroll:true});
}
function scrollPanelTo(action='part') {
  const section=panel.querySelector(action==='stores'?'[data-station]':'[data-act="'+action+'"]')?.closest('section');
  if(!section)return;
  panel.scrollTop+=section.getBoundingClientRect().top-panel.getBoundingClientRect().top;
}
function showPart() {
  scrollPanelTo();
  const mode=panel.querySelector('[name=leg-mode]');
  if(mode) {
    const first=panel.querySelector('[data-act=part][aria-pressed=true]').getBoundingClientRect();
    const last=panel.querySelector('.ranges').getBoundingClientRect();
    const area=panel.getBoundingClientRect();
    panel.scrollTop+=Math.max(0,Math.min(first.top-area.top-6,last.bottom-area.bottom+8));
  }
}
function act(b) {
  dispatchAction(b.dataset.act,b.dataset.key,b);
}
function dispatchAction(a,k,b=null) {
  const u=current(),c=state.camera;
  const previous=b!==null&&document.activeElement===b;
  if (a==='stop') {activeLoad?.abort();return}
  if (busy)return;
  if(a==='newyear'){switchWork();return}
  if(prompt&&a!=='cancel'&&a!=='dismiss'&&(a!=='save'||prompt.repeat))cancel();
  if(a==='stride'){startMotion(k);return}
  if(a==='dismiss'){status();return}
  if(a==='retry'){status();retry?.();return}
  if(a==='empty'){
    status();startScene({units:[],stage:initialStage(),camera:defaultCamera(),views:[]});
    lock(false);return;
  }
  if(a==='cancel') {cancel();return}
  if(a==='close') {dialog.close();return}
  if(a==='wide') {wide();return}
  if(a==='open') {$('#file').click();return}
  if(a==='save') {save();return}
  if(a==='help') {fileHelp();return}
  if(a==='undo'||a==='redo') {a==='undo'?restore(undo,redo):restore(redo,undo);return}
  if (a==='views'){showViews();return}
  if (a==='remember'){rememberCamera();return}
  if (a==='recall') {
    state.camera={...state.views[Number(k)]};dialog.close();rebuildPanel();draw();return;
  }
  if(a==='delete-view') {
    remember();state.views.splice(Number(k),1);
    showViews();actionState();if(tab==='photo')rebuildPanel();return;
  }
  if(a==='download'){photograph();return}
  if(a==='tab'){setTab(k);return}
  if(a==='weapon'){changeStore(k);return}
  if(a==='station'){
    station=k;rebuildPanel();scrollPanelTo('stores');
    panel.querySelector('[data-station="'+k+'"]').focus({preventScroll:true});return;
  }
  if(a==='jump'){
    scrollPanelTo(k);
    const field=k==='stores'?panel.querySelector('[data-station][aria-pressed=true]'):panel.querySelector('[data-act="'+k+'"][aria-pressed=true]')||panel.querySelector('[data-act="'+k+'"]');
    field?.focus({preventScroll:true});return;
  }
  if(a==='select') {
    cancel();
    if(dialog.open)dialog.close();
    select(Number(k),tab==='stage'||tab==='photo'?'place':tab);
    draw();return;
  }
  if (a==='objects'){objectList();return}
  if(a==='remove-listed'){
    const index=Number(k),top=$('#dialog-body').scrollTop;
    removeUnit(index);
    objectList();
    $('#dialog-body').scrollTop=top;
    const next=Math.min(index,state.units.length-1);
    const target=next<0?$('#dialog [data-act=add]'):$('.object-list [data-act=remove-listed][data-key="'+next+'"]');
    target.focus({preventScroll:true});
    if(next>=0)target.scrollIntoView({block:'nearest'});
    return;
  }
  if (a==='gallery')return;
  if (a==='add'||a==='add-prop'){
    cancel();gallery(a==='add-prop'?'props':'units');return;
  }
  if (a==='choose'){
    if(!galleryUnits.includes(k)&&!oneOf(k,props))return;
    const reason=placementLimit(k);
    if(reason){dialog.close();note(reason);return}
    const unit=nextPlacement(k);
    const place=async signal=>{
      if(state.camera.y>=8 && state.units.some(u=>isAir(u.type))){
        const {x,y,z,az,el,distance,focus,fov}=initialCamera();
        Object.assign(state.camera,{x,y,z,az,el,distance,focus,fov});
      }
      let preview=null;
      if(machines[k]){
        preview=placementPreview(unit);
        try{
          const point=initialPlacement();
          if(point){
            preview.show(point,false);
            await afterScenePaint(signal);
            signal.throwIfAborted();
          }
        }catch(e){
          preview.dispose();draw();throw e;
        }
      }
      promptFor('add','',{unit,preview,repeat:oneOf(k,props)});
    };
    dialog.close();
    withData([unit],place,machines[k]?'place':'');
    return;
  }
  if (a==='empty-confirm'){
    openDialog('機体と小物をすべて削除しますか？','<p>配置した'+state.units.length+'点を削除します。舞台と撮影設定は残ります。</p>'+
      (state.hidden?.length?hint('非表示の簡易モデル'+state.hidden.length+'点はファイルに残ります。'):'')+
      row(button('close','キャンセル','','ghost')+button('clean','すべて削除','','primary')),'empty');return;
  }
  if(a==='clean'){
    remember();state.units=[];selected=-1;
    for(const entry of state.hidden??[])entry.at=0;
    dialog.close();cancel();applyScene();renderUI();return;
  }
  if(a==='sample') {
    const data=sample();
    withData(data.units,()=>{remember();startScene(data)},'sample',data.stage.backdrop);return;
  }
  if(a==='copy') {
    const reason=placementLimit(u.type);
    if(reason){note(reason);return}
    const copy=stateCopy(visibleUnit(u));
    promptFor('add','',{unit:copy});return;
  }
  if(a==='remove') {removeUnit(selected);return}
  if (a==='pick-position'){promptFor('move','点線内の移動先を'+pointVerb());return}
  if (a==='aim') {promptFor('aim','砲口を向ける場所を'+pointVerb());return}
  if (a==='focus'){promptFor('focus','ピントを合わせる場所を'+pointVerb());return}
  if (a==='near'||a==='ground') {
    cancel();const model=currentModel();
    view.center(c,model.bounds().bounds,a==='ground',model);cameraChanged();return;
  }
  if(a==='all'&&state.stage.backdrop==='fuji'){
    const target=sunriseCamera(c.ratio);
    target.size=c.size;
    if(Object.keys(target).some(key=>c[key]!==target[key])){
      remember();state.camera=target;cameraChanged();
    }
    return;
  }
  if (a==='all'){cancel();home();return}
  if (a==='camera-reset'){
    remember();
    state.camera={...defaultCamera(),ratio:c.ratio,size:c.size};
    rebuildPanel();cameraChanged();return;
  }
  if(a==='backdrop'&&k==='fuji'){
    withData([],()=>changeStage(a,k),'',k).then(()=>{
      if(previous&&!busy)panel.querySelector('[data-act=backdrop][data-key=fuji]')?.focus({preventScroll:true});
    });
    return;
  }
  if (['terrain','backdrop'].includes(a))changeStage(a,k);
  else if(a==='reset-light'){
    if(state.stage.backdrop==='fuji')return;
    remember();
    for(const [field] of lights)state.stage[field]=initialStage()[field];
    applyScene();rebuildPanel();
  } else if (a==='ratio'||a==='size') {
    remember();c[a]=a==='ratio'?k:Number(k);rebuildPanel();draw();
  } else if (a==='part') {
    part=k;cancel();rebuildPanel();
    const block=$('#panel .ranges');
    if(block.getBoundingClientRect().bottom>panel.getBoundingClientRect().bottom) showPart();
  } else if(a==='foot-mode'){
    switchLeg(k,false);
  } else {
    if(!u)return;
    const old=snapshot();
    if(a==='set-down') u.height=u.pitch=u.roll=0;
    else if(a==='reset-scale'&&oneOf(u.type,props))u.scale=1;
    else if(a==='straight') u.pitch=u.roll=0;
    else if(a==='pose'){tracks.delete(u);delete u.gait;delete u.rollPhase;setPose(u,k)}
    else if(a==='paint'){
      if(k==='graphite'&&u.paint==='custom')return;
      u.paint=k;
    }else if(a==='coat'){
      if(u.paint==='skySplit'){
        u.upperColor=splitColors[k][1];u.lowerColor=lowerBase;
      }else{
        u.color=solidColors[k][1];u.paint=k==='graphite'?k:'custom';
      }
    }
    else if(a==='part-reset') resetSelection(u);
    else return;
    remember(old);cancel();refreshInstance(selected);renderUI();draw();
  }
  if(previous&&!b.isConnected) {
    const next=$$('[data-act]').find(node=>node.dataset.act===a&&node.dataset.key===k);
    next?.focus({preventScroll:true});
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-act]');
  if(button && !button.disabled)act(button);
});

const pinch=()=>{
  const [a,b]=[...pointers.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
};
function pick(x,y,exclude=-1) {
  const ray=view.ray(state.camera,x,y);
  let nearest=null;
  for (const [i,{model}] of instances.entries()) {
    if(i===exclude)continue;
    const {distance,part,bounds}=model.bounds(ray);
    if(distance<(nearest?.distance??Infinity)) nearest={i,part,distance,bounds,point:ray.at(distance,V())};
  }
  return nearest;
}
function clicked(x,y) {
  if(prompt) {
    if(['add','move'].includes(prompt.action))placeAt(placementPoint(x,y));
    else {
      const isAim=prompt.action==='aim';
      const here=pick(x,y,isAim?selected:-1)?.point||view.onGround(state.camera,x,y);
      if(!here){note('地面か機体を'+pointVerb()+'してください。');return}
      remember();
      if(isAim) aim(here);
      else view.focusAt(state.camera,here);
      cancel();rebuildPanel();draw();
    }
    return;
  }
  if(['photo','stage'].includes(tab)||$('#studio').classList.contains('wide'))return;
  const hit=hovered(x,y);
  if(!hit)return;
  if(tab==='pose'&&hit.part) {
    selected=hit.i;part=hit.part;
    const raw=controlsFor(current());
    if(!advanced&&machines[current().type].legs&&['頭部','照準器','上面'].includes(part))part=raw['砲塔']?'砲塔':'胴体';
    if(part==='胴体'&&raw['砲塔'])part='全身';
    const fields=poseSections(current())[part];
    if(fields&&!poseFields(current(),part,fields).length)advanced=true;
    renderUI();
    showPart();
  } else select(hit.i,tab);
  draw();
}

function hovered(x,y) {
  if(prompt||!started||busy||!['place','pose','paint'].includes(tab)||$('#studio').classList.contains('wide'))return null;
  // Let the handle under the selected model act as a drag target even between its feet.
  if(tab==='place'&&!$('#marker').hidden) {
    const m=$('#marker').getBoundingClientRect();
    if(Math.hypot(x-m.x-m.width/2,y-m.y-m.height/2)<=18)return {i:selected};
  }
  return pick(x,y);
}
// Gestures here are handled by pointer events. Cancel the native fling
// so it cannot consume the next tap on a toolbar button.
el.addEventListener('touchmove',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
el.addEventListener('contextmenu',e=>e.preventDefault());
const canNavigate=()=>view&&!capture&&(started&&!busy||!!activeLoad);
el.addEventListener('pointerdown',e=>{
  if(!canNavigate())return;
  if(!busy&&prompt?.action==='add'&&e.button===2){e.preventDefault();cancel();return}
  const x=e.clientX,y=e.clientY;
  el.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x,y});
  if(pointers.size>1) {drag={mode:'pinch',...pinch(),moved:true};return}
  const hit=tab==='place'?hovered(x,y):null;
  const move=hit && hit.i===selected;
  const placing=!busy&&prompt?.action==='add'&&e.pointerType!=='touch';
  const mode=e.button!==0||e.shiftKey?'pan':placing?'place':move?'move':'orbit';
  if(mode==='place')previewPlacement(e);
  const ground=move?view.onGround(state.camera,x,y,current().height):null;
  drag={mode,x,y,startX:x,startY:y,moved:false,navigating:busy,ground,orig:move?stateCopy(current()):null};
});
el.addEventListener('pointerleave',()=>prompt?.preview?.show(null));
el.addEventListener('pointermove',e=>{
  if(!busy&&prompt?.action==='add'&&(!drag||drag.mode==='place')){
    previewPlacement(e);return;
  }
  if(!drag&&e.pointerType==='mouse'&&!prompt) {
    const hit=hovered(e.clientX,e.clientY);
    el.className=hit?(tab==='place'&&hit.i===selected?'draggable':'over'):'';
  }
  if(!drag||!canNavigate()||!pointers.has(e.pointerId))return;
  const x=e.clientX,y=e.clientY;
  pointers.set(e.pointerId,{x,y});
  const c=state.camera;
  if(pointers.size>=2) {
    const next=pinch();
    view.pan(c,next.x-drag.x,next.y-drag.y);
    view.zoom(c,drag.distance/next.distance);
    drag={mode:'pinch',...next,moved:true};
    cameraChanged(true);return;
  }
  if(!drag.moved){
    if(Math.hypot(x-drag.startX,y-drag.startY)<(e.pointerType==='touch'?7:4))return;
    if(drag.mode==='move')remember();
    drag.moved=true;
  }
  const dx=x-drag.x,dy=y-drag.y;
  drag.x=x;drag.y=y;
  if(drag.mode==='move') {
    const target=view.onGround(c,x,y,current().height);
    const u=current(), start=drag.orig;
    const scale=2*c.distance*Math.tan(toRad(view.camera.fov)*.5)/el.clientHeight;
    const angle=toRad(c.az);
    if(target && drag.ground && c.el>10) {
      u.x=start.x+target.x-drag.ground.x;u.z=start.z+target.z-drag.ground.z;
    } else {
      u.x+=scale*(dx*Math.cos(angle)+dy*Math.sin(angle));
      u.z+=scale*(dy*Math.cos(angle)-dx*Math.sin(angle));
    }
    u.x=clamp(Math.round(u.x*100)/100,-width/2,width/2);
    u.z=clamp(Math.round(u.z*100)/100,-depth/2,depth/2);
    refreshInstance(selected,true);syncValues('item');draw(true);
  } else {
    if(drag.mode==='pan')view.pan(c,dx,dy);else view.orbit(c,dx,dy);
    cameraChanged(true);
  }
});
function endPointer(e){
  if(!pointers.delete(e.pointerId)||!drag)return;
  if(pointers.size) {
    if(pointers.size>1)drag={mode:'pinch',...pinch(),moved:true};
    else drag={mode:'orbit',...pointers.values().next().value,moved:true};
    return;
  }
  if(drag.mode==='place'){
    drag=null;
    if(e.type!=='pointerup'||e.button!==0){cancel();return}
    const point=placementPoint(e.clientX,e.clientY);
    if(!point)prompt?.preview?.show(null);
    placeAt(point);return;
  }
  const tap=!busy&&started&&!drag.navigating&&!drag.moved&&e.type==='pointerup'&&e.button===0;
  drag=null;
  if(tap)clicked(e.clientX,e.clientY);
  else {if(!lastOrbit)view.invalidateLight();draw()}
}
for(const key of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(key,endPointer);
el.addEventListener('wheel',e=>{
  e.preventDefault();
  if(!canNavigate())return;
  view.zoom(state.camera,Math.exp(clamp(e.deltaY*(e.deltaMode?12:1),-210,210)*.0016));
  cameraChanged(true);
},{passive:false});

document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||dialog.open||welcome.open||e.isComposing||e.keyCode===229)return;
  if(!siteMenu.hidden&&e.key==='Escape'){
    showSiteMenu(false);siteToggle.focus();return;
  }
  if(!prompt&&tab==='pose'&&playback()&&e.key==='Escape'){endMotion();return}
  if(e.target.closest('input,select,textarea')||e.target.isContentEditable||e.altKey||!siteMenu.hidden)return;
  if(e.key==='Escape'){
    if(activeLoad)activeLoad.abort();
    else if(busy)return;
    else if(prompt)cancel();
    else if($('#studio').classList.contains('wide'))wide();
    else if(started)status();
    return;
  }
  if(!canNavigate())return;
  const key=e.key.toLowerCase();
  const command=e.ctrlKey||e.metaKey;
  if(!busy&&started&&!drag&&!prompt){
    let action;
    if(command){
      if(!e.shiftKey&&key==='o')action='open';
      if(!e.shiftKey&&key==='d')action='copy';
    }else if(e.key==='+'||e.code==='NumpadAdd'||(e.key==='='&&e.shiftKey&&e.code==='Equal'))action='add';
    else if(e.key==='?')action='help';
    else if(e.key==='Delete'&&e.shiftKey)action='remove';
    if(action){
      e.preventDefault();
      if(e.repeat||(!current()&&(action==='copy'||action==='remove')))return;
      dispatchAction(action);
      if(action==='help')dialog.querySelector('.shortcuts').scrollIntoView({block:'center'});
      return;
    }
  }
  if(command){
    if(busy||!started||drag)return;
    if(key==='z'||key==='y'){
      e.preventDefault();
      if(e.shiftKey||key==='y')restore(redo,undo);else restore(undo,redo);
    }
    if(key==='s'){e.preventDefault();if(prompt?.repeat)cancel();save()}
    return;
  }
  // The physical keys producing brackets differ on JIS and US keyboards.
  if(!drag&&!e.shiftKey&&(e.key==='['||e.key===']')){
    e.preventDefault();
    view.zoom(state.camera,e.key==='['?1/1.1:1.1);
    cameraChanged(true);return;
  }
  if(e.target!==el)return;
  const directions={ArrowUp:[0,-12],ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowDown:[0,12]};
  const c=state.camera;
  if(Object.hasOwn(directions,e.key)) {
    const [x,y]=directions[e.key];
    if(e.shiftKey)view.pan(c,x,y);else view.orbit(c,x,y);
  } else if(e.key==='Enter'&&!busy&&!drag&&prompt){
    e.preventDefault();
    if(e.repeat)return;
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(['add','move'].includes(prompt.action)&&!placementPoint(x,y)){
      note('プレビュー中央に点線内の地面を映してください。');return;
    }
    clicked(x,y);return;
  } else return;
  e.preventDefault();cameraChanged(true);
});

function start(){
  if(!window.WebGL2RenderingContext || !window.DecompressionStream) {
    lock(true);status('このページにはWebGL 2と圧縮データの読み込みに対応したブラウザが必要です。');
    return;
  }
  try {
    view=new View(el,scene);
    stage=new Stage(scene,matchMedia('(max-width: 900px)').matches,()=>{view.invalidateLight();draw()});
    stage.update(state.stage);draw();
    new ResizeObserver(()=>{
      if(tab==='photo'&&state.camera.ratio==='preview'){
        const b=panel.querySelector('[data-act=download]');
        if(b)b.lastChild.textContent='PNGを保存（'+photoSize(state.camera,el).join(' × ')+'）';
      }
      draw();
    }).observe(el);
    el.addEventListener('webglcontextlost',e=>{
      e.preventDefault();stopLens();
      status('3D表示が中断しました。保存ボタンから編集データを保存できます。');
    });
    el.addEventListener('webglcontextrestored',()=>{view.invalidateLight();draw();status()});
    syncTabs();syncOverview();
    withData(state.units,()=>startScene(state),'start',state.stage.backdrop);
    welcome.addEventListener('close',()=>el.focus({preventScroll:true}),{once:true});
    welcome.showModal();
    loadThumbnails();
  } catch(e) {
    console.warn(e);
    lock(true);
    status('3D画面を開けませんでした。ブラウザでWebGLが使えるか確認してください。');
  }
}
start();
