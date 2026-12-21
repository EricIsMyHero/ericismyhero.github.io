import * as T from '../vendor/three-0.160.1/three.module.min.js';

// Instanced boxes keep the quay, building details and cargo to a few draw calls.
export function harbor(host){
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,6,-6,.1,90);
  const light=new T.DirectionalLight(0xffe4bb,2.35);
  light.position.set(-9,17,8);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:1,far:55});
  light.shadow.mapSize.set(1024,1024);
  light.shadow.normalBias=.025;
  scene.add(light,new T.HemisphereLight(0xe4f6ff,0xb5daee,1.95));
  const cube=new T.BoxGeometry(),paint=new T.MeshStandardMaterial({roughness:.82});
  const boxes=[],transform=new T.Object3D();
  function box(x,y,z,w,h,d,color,rot=0){
    transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.z=rot;transform.updateMatrix();
    boxes.push([transform.matrix.clone(),new T.Color(color)]);
  }
  function batch(parent){
    const mesh=new T.InstancedMesh(cube,paint,boxes.length);
    boxes.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);boxes.length=0;
    return mesh;
  }
  const navy=0x15395a,ivory=0xfff2d4,red=0xef493c,orange=0xffab21;
  const colors=[red,0x02a88e,orange,0x3276df,0x7a58b7];
  const group=()=>{const g=new T.Group();scene.add(g);return g;};
  const sea=new T.PlaneGeometry(55,55,112,112);
  sea.rotateX(-Math.PI/2);
  const surface=new T.Mesh(sea,new T.MeshStandardMaterial({color:0x078da6,roughness:.4,flatShading:true}));
  surface.receiveShadow=true;scene.add(surface);
  for(let i=0;i<250;i++){
    const x=Math.sin(i*724.2)*14,z=Math.cos(i*317.6)*12;
    box(x,.02,z,.08+i%9*.055,.014,.033,i%4?0x4fc4d0:0xabefeb);
  }
  box(-1,.02,-6,22,1,12,0x55748b);
  box(-1,.55,-6,22,.13,12,0xa6b3b8);
  box(-1,.62,-3.1,22,.03,1.55,0x526678);
  for(let i=-11;i<10;i++){
    box(i,.65,-3.1,.54,.03,.05,ivory);
    box(i,.6,-.12,.98,.14,.24,i%2?orange:navy);
    box(i,.18,.04,.18,.62,.16,navy);
  }
  for(let i=0;i<3;i++){
    const x=-6+i*4;
    box(x,1.46,-6,3.8,1.7,3.6,ivory);
    box(x,2.38,-6,4,.22,3.85,i===1?red:navy);
    for(let k=-1;k<=1;k++){
      box(x+k*1.1,1.2,-4.18,.85,1.14,.1,navy);
      box(x+k*1.1,2,-4.18,.86,.3,.1,0x3894bb);
    }
  }
  for(let i=0;i<24;i++){
    const x=-7.5+(i%5)*1.49+(i>=15?10:0);
    box(x,.97+Math.floor(i%15/5)*.71,-1.32,1.42,.68,.94,colors[(i*3+Math.floor(i/5))%5]);
  }
  // Lattice boom, service cabin and hanging spreader.
  for(const x of [-2.16,-.68])for(const z of [-1.85,-.44]){
    box(x,2.67,z,.22,4.14,.22,orange);
    box(x,.83,z,.5,.46,.48,navy);
  }
  for(const z of [-1.85,-.44])for(const y of [1.6,3,4.35]){
    box(-1.42,y,z,.115,2,.115,orange,.81);
    box(-1.42,y,z,.115,2,.115,orange,-.81);
  }
  box(-1.42,4.91,-1.13,2.1,.34,2.05,navy);
  for(const x of [-1.86,-.98])box(x,5.27,.18,.22,.41,7.7,orange);
  for(let i=0;i<13;i++)box(-1.42,5.46,-3.48+i*.61,1,.08,.09,ivory);
  box(-1.42,4.89,-3.2,1.2,.73,1.1,navy);
  box(-.34,4.54,-.33,.8,.79,1,ivory);
  box(-.34,4.64,.19,.68,.4,.05,navy);
  for(let i=0;i<4;i++)box(7,1+i*.75,-4,1.2-i*.13,.78,1.2-i*.13,i%2?red:ivory);
  box(7,3.7,-4,1.38,.13,1.38,navy);
  box(7,4.1,-4,.72,.74,.72,0xffdb59);
  box(7,4.54,-4,1,.18,1,red);
  batch(scene);
  const ship=group();
  box(0,.12,0,7.9,.66,2.14,red);
  box(0,.55,0,8.1,.67,2.24,navy);
  box(0,.92,0,8.17,.14,2.29,ivory);
  for(let i=0;i<6;i++){
    const w=2.19-i*.34;
    box(4.14+i*.19,.5+i*.032,0,.2,.93,w,navy);
    box(4.14+i*.19,.99+i*.032,0,.21,.09,w,ivory);
  }
  box(-3.16,1.72,0,1.35,1.45,1.87,ivory);
  box(-3.16,2.42,0,1.52,.42,2.05,navy);
  box(-3.16,2.72,0,1.64,.19,2.11,ivory);
  box(-3.59,3.16,0,.43,.78,.65,red);
  box(-3.59,3.57,0,.45,.17,.68,navy);
  for(let i=0;i<4;i++)box(-3.63+.31*i,1.8,.95,.2,.23,.04,navy);
  batch(ship);
  const logo=document.createElement('canvas');
  logo.width=512;logo.height=96;
  const pen=logo.getContext('2d');
  pen.fillStyle='white';pen.font='bold 72px sans-serif';pen.textAlign='center';pen.fillText('U N E C',256,76);
  const label=new T.CanvasTexture(logo);
  const lettering=new T.Mesh(new T.PlaneGeometry(2.5,.5),new T.MeshBasicMaterial({map:label,transparent:true}));
  lettering.position.set(-.2,.55,1.13);ship.add(lettering);
  for(let i=0;i<20;i++){
    box(-1.76+i%5*1.21,1.32+Math.floor(i/10)*.69,(Math.floor(i/5)%2-.5)*1.03,1.15,.64,.97,colors[(i+Math.floor(i/5)*2)%5]);
  }
  const cargo=batch(ship);
  const hook=group();
  box(0,0,0,1.4,.18,1,navy);
  box(0,-.4,0,1.21,.64,.92,orange);
  batch(hook);
  const ropes=[-.45,.45].map(x=>{
    box(x,0,0,.035,1,.035,navy);
    return batch(scene);
  });
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=0,visible=false,angle=.38,drag,departure=0,direction=1;
  function cameraView(){
    camera.position.set(22*Math.sin(angle),14,22*Math.cos(angle));
    camera.lookAt(0,2.45,0);
  }
  function draw(now){
    const still=motion.matches||document.documentElement.classList.contains('lite-mode');
    if(!still)frame=requestAnimationFrame(draw);
    if(!still&&now-last<40)return;
    last=now;
    const t=still?0:now/1000;
    const p=sea.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      p.setY(i,.055*Math.sin(x*2+z*3+t*1.9)+.034*Math.cos(z*5-t*2.4));
    }
    p.needsUpdate=true;
    const fraction=still||!departure?1:Math.min(1,(now-departure)/2500);
    const offset=fraction<.5?fraction*2:(fraction-1)*2;
    ship.position.set(.6+direction*offset**3*20,.08+.05*Math.sin(t*1.9),3.23);
    ship.rotation.x=.018*Math.sin(t*1.6);
    hook.position.set(-1.42,3.9+.5*Math.cos(t*1.6),1+.99*Math.sin(t*.8));
    for(const rope of ropes){
      rope.position.set(-1.42,(5.2+hook.position.y)/2,hook.position.z);
      rope.scale.y=5.2-hook.position.y;
    }
    cameraView();renderer.render(scene,camera);
  }
  function refresh(){
    cancelAnimationFrame(frame);
    if(visible&&!document.hidden){last=-100;frame=requestAnimationFrame(draw);}
  }
  canvas.onpointerdown=e=>{drag={x:e.clientX,angle};canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{
    if(!drag)return;
    angle=Math.max(-.8,Math.min(.85,drag.angle+(drag.x-e.clientX)*.007));refresh();
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  const resize=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const height=Math.max(11.5,15*h/w),width=height*w/h;
    Object.assign(camera,{left:-width/2,right:width/2,top:height/2,bottom:-height/2});
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);refresh();
  });
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
  host.append(canvas);
  resize.observe(host);view.observe(host);
  document.addEventListener('visibilitychange',refresh);
  motion.addEventListener('change',refresh);
  return {
    update(n,travel=false,exporting=true){
      cargo.count=n;
      if(travel){departure=performance.now();direction=exporting?1:-1;}
      refresh();
    },
    dispose(){
      visible=false;cancelAnimationFrame(frame);resize.disconnect();view.disconnect();
      document.removeEventListener('visibilitychange',refresh);
      motion.removeEventListener('change',refresh);
      scene.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
      for(const item of [cube,paint,sea,surface.material,lettering.geometry,lettering.material,label,light.shadow])item.dispose();
      renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}
