import * as T from '../vendor/three-0.160.1/three.module.min.js';
import {species} from './forest-model.mjs';

// One instanced draw per primitive, even for full plots.
export function grove(host){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-7,7,5,-5,.1,80);
  const sun=new T.DirectionalLight(0xffdfac,2.5),sky=new T.HemisphereLight(0xecffff,0xeac699,1.8);
  sun.position.set(-6,12,5);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:35});
  sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.022;
  scene.add(sky,sun);
  const mat=new T.MeshStandardMaterial({flatShading:true,roughness:.9});
  const luminous=new T.MeshBasicMaterial();
  const shapes={
    box:new T.BoxGeometry(),rock:new T.DodecahedronGeometry(1),
    trunk:new T.CylinderGeometry(.74,1,1,8),pine:new T.ConeGeometry(1,1,9),
    slab:new T.CylinderGeometry(1,1,1,48),lit:new T.BoxGeometry()
  };
  const parts=new Map(),obj=new T.Object3D(),land=new T.Group();
  scene.add(land);
  function part(shape,color,x,y,z,w,h,d,rz=0,ry=0){
    obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(0,ry,rz);obj.updateMatrix();
    if(!parts.has(shape))parts.set(shape,[]);
    parts.get(shape).push([obj.matrix.clone(),new T.Color(color)]);
  }
  function assemble(){
    for(const [shape,list] of parts){
      const mesh=new T.InstancedMesh(shapes[shape],shape==='lit'?luminous:mat,list.length);
      list.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c);});
      mesh.castShadow=mesh.receiveShadow=shape!=='lit';
      land.add(mesh);
    }
    parts.clear();
  }
  function clear(){
    for(const item of land.children)item.dispose();
    land.clear();
  }
  const sign=document.createElement('canvas');
  sign.width=384;sign.height=112;
  const c=sign.getContext('2d');
  c.fillStyle='#103961';c.fillRect(0,0,384,112);
  c.fillStyle='#fff9cf';c.font='bold 90px sans-serif';c.textAlign='center';c.fillText('UNEC',192,89);
  const ink=new T.CanvasTexture(sign);
  const plaque=new T.Mesh(new T.PlaneGeometry(1.06,.31),new T.MeshBasicMaterial({map:ink}));
  plaque.position.set(0,1.35,-.97);
  scene.add(plaque);
  const tau=Math.PI*2;
  const random=i=>Math.abs(Math.sin(i*76.15)*7483.67)%1;
  const wood=0x814431;
  function cabin(night){
    const box=(...args)=>part('box',...args);
    box(wood, .0,.19,-1.85,2.65,.25,2.12);
    box(0xd48952,0,.8,-1.85,2.18,1.18,1.65);
    box(0x513143,0,.74,-1,.55,.97,.09);
    box(0x784136,.74,1.98,-2.13,.31,1.19,.34);
    for(const s of [-1,1]){
      box(0xb95339,s*.63,1.68,-1.84,1.62,.18,2.14,-s*.55);
      box(0x643047,s*1.31,1.27,-1.84,.14,.17,2.22);
      box(0xf4ae60,s*.24,1.51,-1.8,.75,.52,1.55,-s*.55);
      box(wood,s*.75,.82,-1,.54,.67,.12);
      part('lit',night?0xffca61:0xffed9f,s*.75,.82,-.93,.42,.55,.05);
      box(wood,s*.75,.82,-.89,.043,.55,.06);
      box(wood,s*.75,.81,-.89,.45,.05,.06);
      box(wood,s*1.11,.82,-1.78,.09,.71,.85);
      part('lit',0xffd380,s*1.16,.82,-1.78,.06,.58,.72);
    }
    box(0x593047,0,2.12,-1.85,.19,.19,2.18);
    for(let i=0;i<23;i++){
      const z=-.74+i*.282;
      box(i%2?0xb97442:0xd18c51,0,.19,z,1.05,.13,.258);
      if(i%4===1)for(const s of [-1,1]){
        part('trunk',wood,s*.53,.09,z,.064,1,.064);
        part('lit',0xffcb55,s*.53,.64,z,.12,.17,.12);
      }
    }
    for(const s of [-1,1])box(wood,s*.46,.06,2.45,.11,.16,6.67);
  }

  function tree(x,z,type,height,seed){
    const color=species[type][2],bark=type===5?0xf2dbb3:0x673b30;
    const r=height*.24;
    part('trunk',bark,x,.12+height*.26,z,height*.041,height*.54,height*.041);
    for(let j=0;j<3;j++){
      const angle=j*tau/3+seed;
      part('trunk',bark,x+Math.cos(angle)*r*.18,.14+height*.07,z+Math.sin(angle)*r*.18,
        r*.12,r*.7,r*.12,.65,angle);
    }
    if([0,3,6].includes(type)){
      for(let j=0;j<3;j++){
        const width=r*(type===6?.62:1)*(1-j*.18);
        part('pine',new T.Color(color).multiplyScalar(.72+j*.22),x,.15+height*(.5+j*.178),z,
          width,.47*height,width,0,j*.4);
      }
    }else{
      for(let j=0;j<6;j++){
        const a=j*tau/5+seed,dx=j===5?0:Math.cos(a)*r*.58,dz=j===5?0:Math.sin(a)*r*.58;
        part('rock',new T.Color(color).multiplyScalar(.79+j*.075),
          x+dx,.16+height*(j===5?.84:.63+.1*random(j+seed)),z+dz,r*.85,r*(type===5?1.45:1.04),r*.83,a);
      }
    }
  }

  // Sparkle texture for windows, fireflies and reflections.
  const soft=document.createElement('canvas');soft.width=soft.height=64;
  const pen=soft.getContext('2d'),gradient=pen.createRadialGradient(32,32,0,32,32,32);
  ['#ffffff','#fff8a5dd','#ffe53e44','#ffbe0000'].forEach((v,i)=>gradient.addColorStop([0,.13,.35,1][i],v));
  pen.fillStyle=gradient;pen.fillRect(0,0,64,64);
  const glow=new T.CanvasTexture(soft);
  const points=new T.BufferGeometry(),locations=new T.BufferAttribute(new Float32Array(128*3),3);
  points.setAttribute('position',locations);
  const flies=new T.Points(points,new T.PointsMaterial({map:glow,size:.36,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  flies.frustumCulled=false;scene.add(flies);
  const water=new T.Mesh(new T.CylinderGeometry(5.94,5.82,.83,96),new T.MeshPhongMaterial({shininess:47}));
  water.position.y=-.68;water.receiveShadow=true;
  scene.add(water);
  const rim=new T.Mesh(new T.TorusGeometry(5.92,.03,6,96),new T.MeshBasicMaterial({color:0x86efff}));
  rim.rotation.x=Math.PI/2;rim.position.y=-.29;scene.add(rim);
  const canoe=new T.Group();scene.add(canoe);
  for(let i=-5;i<=5;i++){
    const slice=new T.Mesh(shapes.box,new T.MeshStandardMaterial({color:i===0||Math.abs(i)===3?0xffbc65:0xc44c29}));
    slice.position.set(i*.135,i*i*.003,0);
    slice.scale.set(.14,.18,.49-.015*i*i);canoe.add(slice);
  }
  const lamp=new T.PointLight(0xff9645,0,5);
  lamp.position.set(0,1.5,.15);scene.add(lamp);
  let zone=0,angle=.33,drag,frame,last=0,visible=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function update(plants,area,page){
    clear();zone=area;
    const night=zone===2;
    sky.intensity=night?1.06:1.79;
    sky.color.set(night?0x8bcaff:0xf2fffd);
    sun.intensity=night?1.9:2.25;
    sun.color.set(night?0x9fbaff:0xffdfac);
    lamp.intensity=night?7:0;
    water.material.color.set([0x177f8a,0x00abbe,0x0d4772][zone]);
    part('slab',0x163c52,0,-1.18,0,5.84,.21,5.84);
    part('slab',0x704c3b,0,-.38,-.55,4.82,.54,4.24);
    part('slab',zone===1?0xedc376:0x9a714d,0,-.15,-.55,4.78,.29,4.2);
    part('slab',[0x72ae58,0x8cbc60,0x318775][zone],0,.03,-.55,4.48,.18,3.95);
    for(let i=0;i<120;i++){
      const a=tau*i/120,r=.09+random(i)*.24;
      if(Math.abs(Math.cos(a))>.14)part('rock',i%3?0x718491:0xcac2a0,4.65*Math.cos(a),-.04,4.08*Math.sin(a)-.55,r,r*.91,r,0,a);
    }
    for(let i=1;i<=180;i++){
      const a=random(i)*tau,r=Math.sqrt(random(i+992)),x=r*4.27*Math.cos(a),z=r*3.74*Math.sin(a)-.55;
      if(Math.abs(x)<.85)continue;
      const h=.06+random(i+124)*.14;
      part('rock',i%6?0x4a9851:0xffca4e,x,.14,z,h,h*.74,h,0,a);
      if(i%8===0)part('pine',0x8bd041,x,.25,z,.09,.3,.09,.32);
    }
    // Permanent woodland frames the study cabin; the central plots belong to the student.
    for(let i=0;i<9;i++){
      const x=(i-4)*.76,z=-4.06+.14*x*x;
      tree(x,z,i%2?3:0,2.2+random(i+16)*1.5,i);
    }
    cabin(night);
    const spots=[];
    for(const [z,row] of [[.2,[1.22,2.44,3.67]],[1.51,[1.27,2.51,3.46]],[-1.15,[1.9,3.1,3.94]],[2.51,[1.31,2.39]],[-2.36,[2.43]]]){
      for(const x of row)for(const side of [-1,1])spots.push([side*x,z]);
    }
    spots.forEach(([x,z],i)=>{
      const plant=plants[i];
      part('slab',plant?0x43703c:0x588548,x,.125,z,.39,.018,.39);
      if(plant)tree(x,z,plant.type,(plant.mature?1.78:.73)*(.94+random(i+page)*.28),i+page);
      else part('slab',0x856045,x,.138,z,.23,.02,.23);
    });
    if(zone===1)for(const x of [-4.4,4.4]){
      part('slab',0xf7cf7b,x,-.21,2.14,.81,.19,.76);
      part('trunk',wood,x,.72,2.14,.095,1.75,.095);
      part('pine',0xff5848,x,1.75,2.14,.87,.58,.87);
    }
    for(let i=0;i<64;i++){
      const a=i*2.39,r=5+random(i)*.66;
      part('lit',night?0x3a95af:0x95e3e5,Math.cos(a)*r,-.255,Math.sin(a)*r,.09+.28*random(i+3),.009,.028,0,-a);
    }
    assemble();renderer.shadowMap.needsUpdate=true;
    refresh();
  }
  function draw(now){
    const still=reduced.matches||document.documentElement.classList.contains('lite-mode');
    if(!still)frame=requestAnimationFrame(draw);
    if(!still&&now-last<45)return;
    last=now;
    const t=still?0:now/1000;
    camera.position.set(Math.sin(angle)*18,12.6,Math.cos(angle)*18);camera.lookAt(0,.7,0);
    const count=zone===2?128:25;
    for(let i=0;i<count;i++){
      const a=i*2.36+.15*Math.sin(t*.43+i),r=1+random(i+57)*4;
      locations.setXYZ(i,Math.cos(a)*r,.24+2.9*random(i+102)+.23*Math.cos(t+i),Math.sin(a)*r);
    }
    locations.needsUpdate=true;points.setDrawRange(0,count);
    flies.material.size=(zone===2?.43:.19)+.046*Math.sin(t*2);
    const boatAngle=.59+.17*Math.sin(.35*t);
    canoe.position.set(4.85*Math.sin(boatAngle),-.19+.04*Math.sin(2*t),4.85*Math.cos(boatAngle));
    canoe.rotation.set(.085*Math.sin(t*1.5),boatAngle,.04*Math.cos(t*1.2));
    renderer.render(scene,camera);
  }
  function refresh(){
    cancelAnimationFrame(frame);last=-100;
    if(visible&&!document.hidden)frame=requestAnimationFrame(draw);
  }
  canvas.onpointerdown=e=>{drag={x:e.clientX,angle};canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(drag){angle=drag.angle+(drag.x-e.clientX)*.01;refresh();}};
  canvas.onlostpointercapture=()=>{drag=null;};
  const resize=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const height=Math.max(10.2,13.3*h/w),width=height*w/h;
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2});
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);refresh();
  });
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
  host.append(canvas);resize.observe(host);view.observe(host);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  return {update,spin(dir){angle+=dir*Math.PI/6;refresh();},dispose(){
    visible=false;cancelAnimationFrame(frame);resize.disconnect();view.disconnect();
    document.removeEventListener('visibilitychange',refresh);reduced.removeEventListener('change',refresh);
    clear();
    const resources=new Set([...Object.values(shapes),mat,luminous,glow,ink,sun.shadow]);
    scene.traverse(o=>{if(o.geometry){resources.add(o.geometry);resources.add(o.material);}});
    resources.forEach(r=>r.dispose());renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
