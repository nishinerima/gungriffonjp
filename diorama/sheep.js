import * as T from '/diorama/assets/vendor/three.module.min.js';

// German Blackheaded Mutton ewe. Shoulder 0.76 m. Forward is +Z.
// Side and front proportions after VDL (SKF2), Morigl-Hof's pasture
// photographs and the Bavarian LfL breed description. No photo textures.
const {PI,cos,sin,sqrt,abs,max,min}=Math, tau=2*PI;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const smooth=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;
const ink=0x211d1c,coal=0x342e2b,tan=0x56453c;

// Tileable locks, with a darker parting and finer loose fibre. Relief is
// fixed in the coat's UV and mipmapped for small placements on the road.
function locks(){
  const N=256,pixels=new Uint8Array(N*N*4);
  let seed=389;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const table=Float32Array.from({length:64*64},random);
  function grain(u,v,f){
    const x=u*f,y=v*f,a=Math.floor(x),b=Math.floor(y),mask=f-1;
    const h=(i,j)=>table[(i&mask)+64*(j&mask)];
    return mix(mix(h(a,b),h(a+1,b),smooth(x-a)),mix(h(a,b+1),h(a+1,b+1),smooth(x-a)),smooth(y-b));
  }
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const u=i/N,v=j/N;
    const a=u+.057*grain(u,v,8)+.009*grain(u,v,32),b=v+.046*grain(v,u,8);
    const crease=abs(grain(a,b,16)-.5);
    const clump=min(1,crease*4.5);
    const f=.4*clump+.26*grain(a,b,32)+.2*grain(a,b,64)+.14*random();
    const k=4*(i+N*j);
    pixels[k]=pixels[k+1]=pixels[k+2]=Math.round(129+126*f);
    pixels[k+3]=255;
  }
  // Constant sample for the eyes, hooves and tags in this same draw.
  pixels[0]=pixels[1]=pixels[2]=255;
  const t=new T.DataTexture(pixels,N,N);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;
  t.needsUpdate=true;
  return t;
}

// Cubic interpolation through measured cross sections. The seam of a loft
// shares its normals but keeps distinct UVs, including in the distant mesh.
function curve(rows,x){
  const i=min(Math.floor(x),rows.length-2),t=x-i;
  return rows[i].map((b,j)=>{
    const a=rows[max(i-1,0)][j],c=rows[i+1][j],d=rows[min(i+2,rows.length-1)][j];
    return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  });
}
// The model and contact shadows use the same stagger and toe centres.
const stances=[[-.061,.069],[.079,-.046],[.031,-.055]].map(([fore,hind])=>
  [-1,1].flatMap(side=>[true,false].map(front=>({
    front,side,x:side*(front ? .112 : .125),z:front ? .315 : -.365,
    advance:(front ? fore : hind)*side
  }))));
export const sheepPose=unit=>unit.sheepPose===1||unit.sheepPose===2 ? unit.sheepPose : 0;
const toeCenter=.026;

export function sheep(Material,indexLevels,pose=0,material){
  const pos=[],colors=[],uv=[],finish=[],faces=[],far=[],seams=[],coat=[];
  const fleece=0xf6ebd6, chin=0x292324;
  const color=new T.Color();
  function vertex(p,col,rough,u,v,shade=1){
    if(u===undefined){
      if(rough>=.8){
        // Finer coat at the face, ears and stockings.
        u=p.x*56+p.z*29;v=p.y*25+p.x*9-p.z*16;
        shade*=1.27;
      }else u=v=.5/256;
    }
    color.set(col).multiplyScalar(shade);
    pos.push(p.x,p.y,p.z);colors.push(color.r,color.g,color.b);
    uv.push(u,v);finish.push(Math.round(rough*255),0);
  }
  function loft(rows,n,steps,sample,flip=false){
    const start=pos.length/3,stride=n+1,m=(rows.length-1)*steps;
    for(let j=0;j<=m;j++){
      const row=curve(rows,j/steps),base=start+j*stride;
      seams.push(base,base+n);
      for(let i=0;i<=n;i++){
        const t=tau*(i/n-.5);
        sample(row,sin(t),cos(t),i/n,j/m);
      }
    }
    function join(out,du,dv){
      const point=(j,i)=>start+stride*j+i;
      for(let j=0;j<m;j+=dv)for(let i=0;i<n;i+=du){
        const a=point(j,i),b=point(j+dv,i),c=a+du,d=b+du;
        if(flip)out.push(a,c,b,b,c,d);
        else out.push(a,b,c,b,d,c);
      }
      for(let i=du;i<n-du;i+=du){
        const a=point(0,0),b=point(m,0);
        if(flip)out.push(a,a+i+du,a+i,b,b+i,b+i+du);
        else out.push(a,a+i,a+i+du,b,b+i+du,b+i);
      }
    }
    join(faces,1,1);join(far,n>=32?4:2,steps%2===0?2:1);
  }
  // The fleece has several scales: the broad volume, larger folds at the
  // shoulder and flanks, and shallow irregular clumps on the outline.
  function wool(p,normal,u,v,shade=1,amp=1){
    const {x,y,z}=p;
    const wave=sin(54*y+5*x+sin(18*z))+sin(31*z-19*y+2*sin(23*x));
    const ridge=sin(165*z+39*y+3*sin(41*x+11*y)+1.3*sin(y*53+x*64));
    const lock=sin(163*x+134*y+sin(97*z))*sin(191*z-67*y+3*sin(44*x));
    const flank=smooth(max(0,min(1,(.35-abs(z))*8,(.74-y)*7)));
    const part=(.5-.5*sin(174*z+1.7*sin(21*y+32*z)+sin(46*y+45*x)))**4;
    const k=amp*(.0028*wave+.003*ridge+.0035*lock-.007*part*flank);
    p.addScaledVector(normal,k);
    // Project the same wool across adjoining surfaces, with longer
    // vertical locks over the belly and shorter curls on the breast.
    coat.push(pos.length/3);
    u=6*p.z+(5-4*flank)*p.x+.035*sin(25*y+15*x);
    v=2.8*p.y-2*abs(p.x)+.045*sin(42*z+18*x);
    vertex(p,fleece,.96,u,v,(.94+k*10-.17*part*flank)*shade);
  }
  // Rump to chest and then up to the poll. Each section stores the ends
  // of its dorsal-ventral diameter (z,y), and the lateral half width.
  const trunk=[
    [-.494,.526,-.495,.495,.04],[-.487,.615,-.48,.405,.108],
    [-.438,.701,-.419,.351,.16],[-.355,.748,-.333,.333,.197],
    [-.247,.758,-.242,.318,.198],[-.095,.751,-.11,.288,.21],
    [.05,.749,.045,.294,.215],[.177,.753,.182,.32,.2],
    [.252,.758,.3,.344,.197],[.306,.763,.395,.381,.18],
    [.349,.784,.469,.463,.154],[.378,.824,.503,.56,.127],
    [.41,.868,.531,.651,.105],[.444,.917,.565,.723,.094],
    [.483,.936,.546,.784,.079],[.512,.929,.53,.846,.061]
  ];
  // Grazing: extend the nape down and forward from the withers.
  // The throat folds back behind the jaw, clear of the near foreleg.
  if(pose===1)trunk.splice(7,9,
    [.177,.746,.182,.318,.2],[.271,.732,.28,.333,.197],
    [.363,.701,.361,.316,.18],[.444,.642,.412,.284,.164],
    [.529,.562,.46,.25,.148],[.605,.49,.505,.225,.131],
    [.666,.414,.544,.207,.11],[.705,.366,.574,.205,.09],
    [.732,.325,.603,.214,.078]);
  if(pose===2)trunk.splice(9,7,
    [.289,.777,.393,.395,.18],[.313,.818,.464,.487,.154],
    [.335,.866,.488,.581,.127],[.356,.91,.503,.675,.105],
    [.381,.952,.519,.741,.094],[.406,.975,.501,.831,.079],
    [.441,.98,.471,.89,.061]);
  loft(trunk,80,6,([a,h,b,l,w],s,c,u,v)=>{
    const t=(1+c)/2,z=mix(b,a,t),y=mix(l,h,t);
    const x=s*w*(1+.095*c*c),point=V(x,y,z);
    const direction=V(s,c*(h-l),c*(a-b));
    direction.y*=1/max(.135,Math.hypot(h-l,a-b));
    direction.z*=1/max(.135,Math.hypot(h-l,a-b));
    if(pose===1)direction.z*=-1;
    if(pose===2){
      const turn=smooth(max(0,(v-.55)/.45));
      point.x+=.112*turn;
      point.z-=.49*x*turn;
    }
    wool(point,direction.normalize(),u*4,v*5.8,1-.16*max(0,-c),.9);
  });

  // Stand with the far forefoot and near hind foot a little forward.
  for(const {side,front,x,z,advance} of stances[pose]){
    const leg=(h,f,r,d,q=1)=>[h,z+f+q*advance,r,d];
    const upper=front?[
      leg(.296,-.004,.036,.043),leg(.347,-.004,.059,.068),leg(.396,.004,.077,.102,.5),
      leg(.482,.009,.087,.124,.18),leg(.553,.008,.074,.121,0),leg(.646,0,.035,.07,0)
    ]:[
      leg(.232,-.028,.03,.036),leg(.269,-.02,.048,.053,.94),leg(.311,.002,.065,.084,.84),
      leg(.38,.018,.079,.105,.58),leg(.458,.025,.089,.124,.22),leg(.548,.035,.08,.124,0),
      leg(.658,.027,.037,.066,0)
    ];
    loft(upper,36,4,([y,f,r,d],s,c,u,v)=>{
      const p=V(x*(1-.16*v*v)+s*r,y+.009*cos(5*c)*max(0,1-3*v),f+c*d);
      wool(p,V(s,0,c),u*2,v*1.38,.78+.18*v+.045*side*s,.88);
    },true);
    const shank=[
      leg(.032,.009,.02,.021),leg(.059,.003,.025,.03),leg(.094,-.005,.027,.028),
      leg(.122,-.007,.021,.022),leg(.171,-.009,.019,.021)
    ];
    if(front)shank.push(leg(.227,-.003,.021,.024),leg(.26,.002,.026,.03),
      leg(.293,-.004,.027,.035),leg(.353,-.005,.031,.036));
    else shank.push(leg(.211,-.026,.024,.032),leg(.231,-.029,.028,.033),
      leg(.256,-.029,.027,.032),leg(.324,.015,.037,.05,.63));
    loft(shank,24,4,([y,f,r,d],s,c,u,v)=>{
      vertex(V(x+r*s,y,f+d*c),coal,.85,undefined,undefined,.85+c*.19+side*s*.17+.12*sin(11*v));
    },true);
    // Two horn walls, separated at the toe and meeting the pastern.
    for(const toe of [-1,1]){
      loft([[0,toeCenter,.0125,.041],[.006,toeCenter,.013,.042],[.027,.02,.0135,.037],
        [.045,.011,.013,.025],[.059,.003,.01,.018]],20,2,([h,f,r,d],s,c)=>{
        vertex(V(x+toe*(.012+.0035*c)+r*s,max(0,h),z+f+advance+c*d),0x292523,.54);
      },true);
    }
  }
  loft([[.43,-.514,.012,.01],[.45,-.515,.029,.028],[.507,-.513,.038,.034],
    [.563,-.501,.043,.04],[.618,-.472,.051,.042],[.684,-.409,.048,.034],[.708,-.356,.032,.028]],32,6,([y,z,r,d],s,c,u,v)=>{
    wool(V(r*s,y,z+d*c),V(s,0,c),u,v,.94,.41);
  },true);

  // Facial sections pass through the temples, cheek, bridge and muzzle.
  // Keep all cranial landmarks rigid in the same local frame.
  const [origin,pitch,yaw]=[
    [V(0,.84,.48),0,-.18],
    [V(0,.255,.647),.907,.061],
    [V(.105,.895,.434),-.134,1.278]
  ][pose];
  const rotation=new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'));
  const head=(x,y,z)=>V(x,y,z*.94).applyQuaternion(rotation).add(origin);
  function oval(at,radii,paint,rough,roll=0,n=20){
    const [x,y,z]=at,[a,b,d]=radii;
    loft([[-1.554],[0],[1.554]],n,n/2,([lat],s,c)=>{
      const u=a*s*cos(lat),v=b*c*cos(lat);
      vertex(head(x+u*cos(roll)-v*sin(roll),y+v*cos(roll)+u*sin(roll),z+d*sin(lat)),paint,rough);
    });
  }
  const skull=[
    [-.055,.038,.029,.016],[-.042,.079,-.009,.051],[-.016,.099,-.064,.071],
    [.026,.103,-.081,.085],[.057,.093,-.10,.088],[.087,.077,-.116,.081],
    [.12,.052,-.13,.074],[.16,.014,-.14,.063],[.195,-.025,-.14,.055],
    [.211,-.044,-.134,.054],[.221,-.055,-.122,.052],[.23,-.061,-.114,.049],
    [.236,-.067,-.111,.042],[.241,-.072,-.108,.036],[.245,-.079,-.105,.028],
    [.247,-.085,-.101,.021],[.248,-.09,-.095,.007]
  ];
  loft(skull,80,6,([z,h,b,w],s,c,u,v)=>{
    const y=mix(b,h,(c+1)*.5);
    const patch=(cy,cz,ry,rz)=>Math.exp(-(((y-cy)/ry)**2+((z-cz)/rz)**2));
    const brow=patch(.06,.07,.019,.037),socket=patch(.04,.071,.012,.022);
    const cheek=patch(-.025,.08,.045,.044);
    const x=(w+.008*cheek+.015*brow-.004*socket)*s;
    // Roll the bridge into the split muzzle. The nares are depressions
    // in that surface, with raised outer rims and a central groove.
    const r=abs(x),wing=y+.087-.50*r;
    const dist=((r-.015)/.012)**2+(wing/.0048)**2;
    const snout=smooth(min(1,max(0,(z-.205)*34)));
    const pit=snout*Math.exp(-dist),rim=snout*Math.exp(-.24*dist);
    const divide=snout*Math.exp(-((x/.0025)**2))*smooth(min(1,max(0,(-y-.079)*120)));
    const shade=1+.29*max(0,c)+.24*brow-.45*socket+.14*cheek+.46*snout;
    const lip=smooth(min(1,max(0,(z-.204)*38)))*Math.exp(-(((y+.11-.002*cos(98*x))/.0022)**2));
    const pad=head(x,y,z+.006*rim-.010*pit-.0035*divide-.003*lip);
    vertex(pad,0x363131,.86-.33*rim,undefined,undefined,shade*(1-.94*sqrt(pit))*(1-.74*divide)*(1-.88*lip));
  });
  // Tuft extending from the woolly nape onto the brow.
  loft([[-.064,.053,.036,.026],[-.028,.097,.043,.075],[.018,.111,.055,.066],
    [.05,.104,.067,.056],[.067,.093,.052,.044],[.08,.081,.05,.028]],
    36,4,([z,h,l,w],s,c,u,v)=>{
      const p=head(w*s,mix(l,h,(c+1)*.5),z);
      wool(p,V(s,c,0),u,v*.55,.86,.71);
    });
  for(const side of [-1,1]){
    const asym=side<0?.01:-.01;
    // The centre of each pinna is cupped towards the back. The thickened
    // leading and trailing edges wrap around rather than using flat cards.
    loft([[.062,.041,.019,.024,.016],[.09,.048,.011,.031,.019],
      [.133,.062,-.002,.039,.02],[.166,.073,-.01,.034,.016],
      [.194,.085,-.017,.022,.011],[.21,.091,-.022,.004,.004]],
      32,4,([x,y,z,h,d],s,c,u,v)=>{
        const hollow=max(0,c)*max(0,1-1.55*abs(s))*sin(PI*v);
        const p=head(side*x,y+h*s+v*asym,z+c*d-.024*hollow+.008*s);
        vertex(p,c>.38?tan:ink,.89,undefined,undefined,1+.24*hollow);
      },side<0);
    // Small unprinted pasture tags, recessed into the bowl of the ear.
    oval([side*.136,.06+.5*asym,.008],[.011,.0135,.004],0xd4a13a,.62,.12*side,16);
    // Eyelids and pupil follow the oblique plane of the orbital rim.
    const eye=(u,v,d)=>head(side*(.071+.831*d-.556*u),.041+v,.07+.556*d+.831*u);
    function lens(w,h,depth,off,paint,rough){
      loft([[-1.55],[0],[1.55]],24,6,([a],s,c)=>{
        vertex(eye(w*s*cos(a),h*c*cos(a),off+depth*sin(a)),paint,rough);
      },side===1);
    }
    lens(.019,.010,.008,.001,0x191413,.23);
    lens(.012,.007,.005,.0046,0x4b321d,.26);
    lens(.010,.0027,.002,.0085,0x0e0d0c,.21);
    for(const k of [-1,1]){
      loft([[-1],[0],[1]],12,8,([a],s,c)=>{
        const t=1-a*a,r=k===1?.0055:.0032;
        vertex(eye(.021*a,k*(.002+.008*t)+s*r,-.004+.009*t-.004*a+c*r),k===1?coal:ink,.87);
      });
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Uint16BufferAttribute(colors.map(c=>Math.round(min(1,c)*65535)),3,true));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('finish',new T.Uint8BufferAttribute(finish,2,true));
  g.setIndex(faces);
  g.computeVertexNormals();
  const normals=g.attributes.normal;
  // A common normal field rounds off joins where the shoulder, thighs
  // and dock meet the fleece. Two weighted passes over the same lattice.
  const field=new Map(),blend=V(),n=V();
  for(const write of [false,true])for(const i of coat){
    const x=pos[i*3]*23,y=pos[i*3+1]*23,z=pos[i*3+2]*23;
    const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z);
    n.fromBufferAttribute(normals,i);
    blend.set(0,0,0);
    for(let k=c;k<c+2;k++)for(let j=b;j<b+2;j++)for(let h=a;h<a+2;h++){
      const weight=(1-abs(x-h))*(1-abs(y-j))*(1-abs(z-k)),key=h+64*j+4096*k;
      if(write)blend.addScaledVector(field.get(key),weight);
      else{
        if(!field.has(key))field.set(key,V());
        field.get(key).addScaledVector(n,weight);
      }
    }
    if(write){
      n.lerp(blend.normalize(),.84).normalize();
      normals.setXYZ(i,n.x,n.y,n.z);
    }
  }
  for(let i=0;i<seams.length;i+=2){
    const a=seams[i],b=seams[i+1];
    const v=V().fromBufferAttribute(normals,a).add(V().fromBufferAttribute(normals,b)).normalize();
    for(const k of [a,b])normals.setXYZ(k,v.x,v.y,v.z);
  }
  g.setAttribute('normal',new T.BufferAttribute(Int16Array.from(normals.array,n=>Math.round(32767*n)),3,true));
  indexLevels(g,faces,far);
  if(!material){
    const map=locks();
    material=new Material({vertexColors:true,map,bumpMap:map,bumpScale:.0027,side:T.DoubleSide});
  }
  const mesh=new T.Mesh(g,material);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
// One transparent mesh for the diffuse belly shade and all four toes.
// Project onto the ground and fade each contact as its own foot rises.
export function sheepContact(map){
  const contacts=stances.map(legs=>[V(0,0,-.01),...legs.map(({x,z,advance})=>V(x,0,z+advance+toeCenter))]);
  const pos=[],uv=[],paint=[],indices=[];
  contacts[0].forEach((_,i)=>{
    const w=i ? .062 : .283,d=i ? .084 : .565,a=4*i;
    for(const [u,v] of [[0,0],[0,1],[1,1],[1,0]]){
      pos.push(w*(2*u-1),0,d*(2*v-1));
      uv.push(u,v);paint.push(1,1,1,1);
    }
    indices.push(a,a+1,a+2,a,a+2,a+3);
  });
  const g=new T.BufferGeometry();
  const points=new T.Float32BufferAttribute(pos,3),rgba=new T.Float32BufferAttribute(paint,4);
  g.setAttribute('position',points);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setAttribute('color',rgba);g.setIndex(indices);
  const mat=new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false});
  const object=new T.Mesh(g,mat),p=V();
  object.position.y=.002;
  return {
    object,
    update(instance,unit,stage){
      object.visible=stage.terrain!=='none'&&stage.shadow>0;
      if(!object.visible)return;
      const transform=instance.object.matrixWorld;
      mat.opacity=stage.shadow/100*(stage.terrain==='snow' ? .57 : 1);
      const centres=contacts[sheepPose(unit)];
      let visible=false;
      for(let i=0;i<centres.length;i++){
        const height=p.copy(centres[i]).applyMatrix4(transform).y/unit.scale;
        const fade=smooth(max(0,1-abs(height)/(i ? .09 : .42)));
        if(fade>0)visible=true;
        for(let j=i*4;j<i*4+4;j++){
          p.fromArray(pos,3*j).add(centres[i]).applyMatrix4(transform);
          points.setXYZ(j,p.x,0,p.z);
          rgba.setW(j,fade*(i ? .81 : .26));
        }
      }
      object.visible=visible;
      points.needsUpdate=rgba.needsUpdate=true;
      g.computeBoundingSphere();
    },
    dispose(){g.dispose();mat.dispose();object.removeFromParent()}
  };
}
