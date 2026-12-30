import * as T from '/diorama/assets/vendor/three.module.min.js';
import { RAD, toRad } from '/diorama/models.js?v=18.52.1';

const clamp = T.MathUtils.clamp;
const V = (x,y,z) => new T.Vector3(x,y,z);
export const ratios = { '4:3':4/3, '3:2':1.5, '16:9':16/9, '1:1':1, '3:4':3/4, '2:3':2/3, '9:16':9/16 };
export const initialCamera = () => ({
  x:1.3, y:1.38, z:0, az:-17, el:22, distance:38.9, fov:31, roll:0,
  ratio:'preview', focus:38.9, blur:0, size:1920,
});

export function frameSize(width,height,ratio) {
  if(ratio==='preview')return [width,height];
  const w=Math.min(width,height*ratios[ratio]);
  return [w,w/ratios[ratio]];
}
export function photoSize(state,canvas) {
  const r=state.ratio==='preview'?Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight):ratios[state.ratio];
  return r>=1 ? [state.size,Math.round(state.size/r)] : [Math.round(state.size*r),state.size];
}

function offset(c) {
  const az=toRad(c.az),el=toRad(c.el);
  return V(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el));
}
function configure(camera,c,width,height) {
  const center=V(c.x,c.y,c.z);
  camera.position.copy(center).addScaledVector(offset(c),c.distance);
  camera.lookAt(center);
  camera.rotateZ(toRad(c.roll));
  camera.aspect=width/height;
  // The chosen photo rectangle always has the same composition on both devices.
  // Keep the original lens for the uncropped preview and its matching export.
  const [,h]=frameSize(width,height,c.ratio==='preview'?'3:2':c.ratio);
  camera.fov=2*Math.atan(Math.tan(toRad(c.fov)*.5)*height/h)/RAD;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
function right(camera) {return V().setFromMatrixColumn(camera.matrixWorld,0)}
function up(camera) {return V().setFromMatrixColumn(camera.matrixWorld,1)}

// Resolve lens blur from scene depth. Samples significantly behind an in-focus
// foreground edge must not bleed over it.
class FocusPass {
  constructor() {
    this.target = new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:2});
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.params = {
      frame:{value:this.target.texture}, zBuffer:{value:this.target.depthTexture},
      near:{value:0}, far:{value:0}, strength:{value:0}, focus:{value:0}, pixel:{value:new T.Vector2()}, taps:{value:28},
    };
    const quad = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      depthWrite:false,depthTest:false,uniforms:this.params,
      vertexShader:`
        varying vec2 coords;
        void main(){coords=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        uniform sampler2D frame,zBuffer;
        uniform float near,far,strength,focus;
        uniform int taps;
        uniform vec2 pixel;
        varying vec2 coords;
        float depthAt(vec2 uv) {
          float z=texture2D(zBuffer,uv).r;
          return near*far/(far-(far-near)*z);
        }
        float radius(float d) {
          return min(abs(1.-focus/max(.02,d)),1.)*strength;
        }
        void main() {
          float z=depthAt(coords), coc=radius(z);
          vec3 sum=texture2D(frame,coords).rgb;
          float weight=1.;
          if(coc>.28) {
            vec2 seed=vec2(1.,0.);
            for(int i=0;i<28;++i) {
              if(i>=taps)break;
              seed=mat2(-.73737,.67549,-.67549,-.73737)*seed;
              float factor=sqrt((float(i)+.5)/float(taps));
              vec2 at=coords+seed*pixel*coc*factor;
              float zd=depthAt(at);
              float w=zd>z ? 1. : smoothstep(factor*coc-.6,factor*coc+.6,radius(zd));
              sum+=texture2D(frame,at).rgb*w;
              weight+=w;
            }
          }
          gl_FragColor=vec4(sum/weight,1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.scene.add(quad);
  }
  render(renderer,scene,camera,c,w,h,reuse,draft) {
    const refresh=!reuse||this.target.width!==w||this.target.height!==h;
    this.target.setSize(w,h);
    const u=this.params;
    u.near.value=camera.near; u.far.value=camera.far;
    u.focus.value=c.focus; u.strength.value=c.blur*frameSize(w,h,c.ratio)[1]/7500;
    u.pixel.value.set(1/w,1/h);
    u.taps.value=draft?8:28;
    if(refresh){
      renderer.setRenderTarget(this.target);
      try {renderer.render(scene,camera)}
      finally {renderer.setRenderTarget(null)}
    }
    renderer.render(this.scene,this.camera);
  }
}

// Project the selected object, including moving parts and cutout foliage.
// The rim sits outside that silhouette and is depth tested against the scene.
class SelectionGlow {
  constructor(){
    this.target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1)});
    this.depth=new T.MeshBasicMaterial({colorWrite:false});
    this.scene=new T.Scene();
    this.camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.params={mask:{value:this.target.depthTexture},pixel:{value:new T.Vector2()},
      sceneDepth:{value:null},blurred:{value:false}};
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:this.params,transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 coords;
        void main(){coords=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
        uniform sampler2D mask,sceneDepth;
        uniform vec2 pixel;
        uniform bool blurred;
        varying vec2 coords;
        void main(){
          if(texture2D(mask,coords).r<1.)discard;
          float front=1.,edge=0.,halo=0.;
          for(int i=0;i<8;i++){
            float a=float(i)*.78539816;
            vec2 dir=vec2(cos(a),sin(a))*pixel;
            float z=texture2D(mask,coords+dir*1.55).r;
            float outer=texture2D(mask,coords+dir*3.55).r;
            front=min(front,min(z,outer));
            edge+=float(z<1.);
            halo+=float(outer<1.);
          }
          if(front>=1.)discard;
          float depth=front-.000012;
          if(blurred && depth>texture2D(sceneDepth,coords).r)discard;
          gl_FragDepth=max(0.,depth);
          float line=smoothstep(0.,2.8,edge);
          gl_FragColor=vec4(1.,.53+.31*line,.08+.24*line,min(.96,.79*line+.072*halo));
        }`,
    })));
  }
  render(renderer,scene,camera,object,width,height,depth){
    this.target.setSize(width,height);
    const layers=camera.layers.mask, material=scene.overrideMaterial, clear=renderer.autoClear;
    // Retain the material's alpha test on leaves. A solid depth override
    // would outline the rectangular cards instead of the visible branches.
    const selected=[];
    let cutout=false;
    object.traverseVisible(o=>{
      if(!o.isMesh)return;
      selected.push([o,o.layers.mask]);
      o.layers.enable(1);
      if(o.material.alphaTest>0)cutout=true;
    });
    try{
      camera.layers.set(1);
      scene.overrideMaterial=cutout?null:this.depth;
      renderer.setRenderTarget(this.target);
      renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(null);
      camera.layers.mask=layers;
      scene.overrideMaterial=material;
      for(const [mesh,mask] of selected)mesh.layers.mask=mask;
    }
    this.params.pixel.value.set(1/width,1/height);
    this.params.sceneDepth.value=depth;
    this.params.blurred.value=!!depth;
    renderer.autoClear=false;
    try{renderer.render(this.scene,this.camera)}
    finally{renderer.autoClear=clear}
  }
}

const previewRatio=.77;
export class View {
  constructor(element,scene) {
    this.canvas=element;
    this.scene=scene;
    this.renderer=new T.WebGLRenderer({canvas:element,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.shadowMap.needsUpdate=true;
    this.camera=new T.PerspectiveCamera(31,1,.075,520);
    this.raycaster=new T.Raycaster();
  }

  configure(c) {
    configure(this.camera,c,Math.max(1,this.canvas.clientWidth),Math.max(1,this.canvas.clientHeight));
  }
  previewHeight(ratio=previewRatio) {return Math.round(this.canvas.clientHeight*ratio)}
  render(c,interactive,exporting=false,selection=null,lens='',ratio=previewRatio) {
    const canvas=this.canvas;
    const pixelRatio=interactive?ratio:Math.min(devicePixelRatio,1.55);
    const [w,h]=exporting ? photoSize(c,canvas) : [Math.round(canvas.clientWidth*pixelRatio), Math.round(canvas.clientHeight*pixelRatio)];
    if (!w || !h) return;
    if(canvas.width!==w || canvas.height!==h) this.renderer.setSize(w,h,false);
    configure(this.camera,c,w,h);
    const reuse=!!lens&&this.lensReady;
    this.lensReady=false;
    if (!interactive && (c.blur>0 || lens==='draft')) {
      this.pass ||= new FocusPass();
      this.pass.render(this.renderer,this.scene,this.camera,c,w,h,reuse,lens==='draft');
      this.lensReady=!exporting&&!selection;
    } else this.renderer.render(this.scene,this.camera);
    if(lens){
      const gl=this.renderer.getContext();
      this.lensFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
    }
    if(selection && !exporting){
      this.glow ||= new SelectionGlow();
      const depth=c.blur>0&&!interactive?this.pass.target.depthTexture:null;
      this.glow.render(this.renderer,this.scene,this.camera,selection,canvas.clientWidth,canvas.clientHeight,depth);
    }
  }
  // Poll once per animation frame. Never wait for the GPU on the UI thread.
  lensBusy(cancel=false) {
    if(!this.lensFence)return false;
    const gl=this.renderer.getContext();
    if(!cancel && gl.clientWaitSync(this.lensFence,0,0)===gl.TIMEOUT_EXPIRED)return true;
    gl.deleteSync(this.lensFence);
    this.lensFence=null;
    return false;
  }
  invalidateLight() {this.renderer.shadowMap.needsUpdate=true}

  ray(c,x,y) {
    this.configure(c);
    const rect=this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new T.Vector2((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height),this.camera);
    return this.raycaster.ray.clone();
  }
  onGround(c,x,y,level=0) {
    const ray=this.ray(c,x,y);
    if(Math.abs(ray.direction.y)<.02) return null;
    return ray.intersectPlane(new T.Plane(V(0,1,0),-level),V());
  }
  framing(c) {
    const az=toRad(c.az);
    return {lateral:c.x*Math.cos(az)-c.z*Math.sin(az),altitude:c.y+c.distance*Math.sin(toRad(c.el)),
      heading:-c.az,tilt:-c.el};
  }
  reframe(c,start,key,value) {
    const delta=value-this.framing(start)[key],az=toRad(start.az);
    const eye=V(start.x,start.y,start.z).addScaledVector(offset(start),start.distance);
    const next={az:start.az,el:start.el};
    if(key==='lateral')eye.addScaledVector(V(Math.cos(az),0,-Math.sin(az)),delta);
    if(key==='altitude')eye.y=value;
    if(key==='heading')next.az=-value;
    if(key==='tilt')next.el=-value;
    // Move the orbit pivot along the viewing ray to stay in the saved scene.
    // Reuse the initial distance throughout a drag, even when reversing direction.
    const dir=offset(next);
    let near=.5,far=230;
    for(const [axis,lo,hi] of [['x',-100,100],['y',-5,125],['z',-100,100]]) {
      const d=dir[axis],v=eye[axis];
      if(Math.abs(d)<1e-10){if(v<lo||v>hi)return;continue}
      const a=(v-lo)/d,b=(v-hi)/d;
      near=Math.max(near,Math.min(a,b));
      far=Math.min(far,Math.max(a,b));
    }
    if(far<near)return;
    const distance=clamp(start.distance,near,far),p=eye.addScaledVector(dir,-distance);
    Object.assign(c,next,{distance,x:clamp(p.x,-100,100),y:clamp(p.y,-5,125),z:clamp(p.z,-100,100)});
  }
  pan(c,dx,dy) {
    this.configure(c);
    const m=2*c.distance*Math.tan(toRad(this.camera.fov)/2)/this.canvas.clientHeight;
    const v=right(this.camera).multiplyScalar(-dx*m).addScaledVector(up(this.camera),dy*m);
    c.x=clamp(c.x+v.x,-55,55);
    c.y=clamp(c.y+v.y,-1,48);
    c.z=clamp(c.z+v.z,-55,55);
    this.preventClipping(c);
  }
  orbit(c,dx,dy) {
    c.az=((c.az-dx*.32+540)%360)-180;
    c.el=clamp(c.el+dy*.29,-79,89.8);
    this.preventClipping(c);
  }
  preventClipping(c) {
    const minHeight=.09;
    c.y=Math.max(c.y,minHeight-c.distance*Math.sin(toRad(89.8)));
    const minAngle=Math.asin(clamp((minHeight-c.y)/c.distance,-1,1))/RAD;
    c.el=Math.max(c.el,minAngle);
  }
  zoom(c,ratio) {
    c.distance=clamp(c.distance*ratio,.55,this.largeScene?230:Math.max(108,c.distance));
    this.preventClipping(c);
  }
  // At a downward angle the nearest foot can extend below the frame even if
  // the model's vertical midpoint is centered. Fit the posed body, keeping a
  // long weapon out of the height calculation. Props fit on both axes.
  portraitDistance(c,model,size,r,tangent) {
    const eye=offset(c), right=V().crossVectors(V(0,1,0),eye).normalize(), up=V().crossVectors(eye,right);
    // Keep about 10% clear above and below a posed machine.
    const origin=V(c.x,c.y,c.z), p=V(), k=(model.bodyBoxes?1.25:1.18)/tangent;
    let top=-Infinity,bottom=-Infinity,width=0;
    function include(box,matrix) {
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        p.set(x,y,z).applyMatrix4(matrix).sub(origin);
        const depth=p.dot(eye), height=p.dot(up)*k;
        top=Math.max(top,depth+height);
        bottom=Math.max(bottom,depth-height);
        if(!model.bodyBoxes)width=Math.max(width,depth+Math.abs(p.dot(right))*k/r);
      }
    }
    if(!model.bodyBoxes){
      include(model.box,model.object.matrixWorld);
      return Math.max(top,bottom,width);
    }
    const transform=new T.Matrix4();
    for(const {box,i} of model.bodyBoxes){
      include(box,transform.multiplyMatrices(model.rig.matrixWorld,model.skeleton.bones[i].matrixWorld));
    }
    // Moving the target vertically balances the upper and lower frame margins.
    const shift=(top-bottom)/(2*k*up.y);
    c.y+=shift;
    const d=(top+bottom)*.5-shift*eye.y;
    return Math.max(d,Math.hypot(size.x,size.z)*.52*.59/tangent+size.z*.21);
  }
  center(c,box,low=false,model=null) {
    const center=box.getCenter(V()), size=box.getSize(V());
    c.x=center.x;c.z=center.z;c.y=center.y;
    const large=Math.max(size.x,size.y,size.z)>25;
    const preview=model&&!low&&c.ratio==='preview';
    const ratio=ratios[c.ratio]??ratios['3:2'];
    const r=preview?Math.max(1,this.canvas.clientWidth)/Math.max(1,this.canvas.clientHeight):ratio;
    const portrait=model&&r<1&&!large;
    const machine=portrait&&model.bodyBoxes;
    if(machine){
      c.x=model.object.position.x;c.z=model.object.position.z;
      if(low)c.fov=Math.max(c.fov,43);
    }
    c.el=12;c.roll=0;
    const tangent=Math.tan(toRad(c.fov)*.5);
    if(portrait&&!low){
      // Uncropped previews keep the horizontal field of the 3:2 lens.
      const lens=preview?tangent*ratios['3:2']/r:tangent;
      c.distance=clamp(this.portraitDistance(c,model,size,r,lens),1.8,95);
    }else{
      const span=machine?Math.max(size.y,Math.hypot(size.x,size.z)*.52):Math.max(size.y,Math.hypot(size.x,size.z)/ratio);
      c.distance=clamp((span*.59)/tangent+size.z*.21,1.8,95);
    }
    if(low)c.el=Math.asin(clamp((1.05-c.y)/c.distance,-.92,.92))/RAD;
    c.focus=c.distance;
    if(large)this.fitLarge(c,box,low);
  }
  // The transport aircraft can span the entire set. Include the depth of
  // each projected corner, especially in the narrow 9:16 photo frame.
  fitLarge(c,box,low=false) {
    const center=box.getCenter(V());
    c.x=center.x;c.z=center.z;c.y=center.y;
    const p=V(), inverse=this.camera.matrixWorldInverse;
    let tangent;
    for(const distance of [low?110:108,154,230]) {
      c.distance=distance;
      if(low)c.el=Math.asin((1.05-c.y)/c.distance)/RAD;
      this.configure(c);
      tangent=0;
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        p.set(x,y,z).applyMatrix4(inverse);
        tangent=Math.max(tangent,Math.abs(p.y)/-p.z,Math.abs(p.x)/(-p.z*(ratios[c.ratio]??ratios['3:2'])));
      }
      if(tangent<.81)break;
    }
    c.fov=clamp(Math.ceil(2*Math.atan(tangent*1.07)/RAD),12,85);
    c.focus=c.distance;
  }
  focusAt(c,point) {
    this.configure(c);
    c.focus=clamp(-point.clone().applyMatrix4(this.camera.matrixWorldInverse).z,.2,this.largeScene?320:125);
  }
  take(c) {
    this.render(c,false,true);
    return new Promise((resolve,reject)=>{
      this.canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('画像の書き出しに失敗しました。')),'image/png');
    });
  }
}
