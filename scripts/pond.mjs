import {simulation} from './simulation.mjs';
import {causticPixels} from './caustics.mjs';
import * as T from '../vendor/three-0.160.1/three.module.min.js';

const tau=Math.PI*2;
function canvas(w,h) {
  const el=document.createElement('canvas');
  el.width=w; el.height=h;
  return el.getContext('2d');
}
function oval(c,x,y,w,h,fill,a=0) {
  c.beginPath(); c.ellipse(x,y,w,h,a,0,tau);
  c.fillStyle=fill; c.fill();
}
function glow(c,x,y,r,...colors) {
  const g=c.createRadialGradient(x,y,0,x,y,r);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
  return g;
}
function random(seed) {
  return ()=> (seed=seed*16807%2147483647)/2147483647;
}

function garden(c,w,h,night) {
  const rand=random(4527), s=Math.min(w,h);
  c.fillStyle=glow(c,w*.34,h*.28,Math.max(w,h)*.84,...(night?
    ['#18829b','#0a3c61','#031632']:['#52d5c1','#078893','#003e55']));
  c.fillRect(0,0,w,h);
  for(let i=0;i<420;i++) {
    const x=w*rand(),y=h*rand(),r=s*(.012+rand()**3*.10);
    const edge=Math.min(x,y,w-x,h-y)<s*.10;
    c.globalAlpha=edge ? .36 : .085;
    oval(c,x,y,r,r*(.56+rand()*.42),glow(c,x-r*.3,y-r*.4,r*1.35,'#a4cfc0','#264e57','#001525'),rand()*tau);
  }
  c.globalAlpha=1;
  for(let i=0;i<1600;i++) oval(c,w*rand(),h*rand(),rand()*1.3,1,'#dcfff734');
  for(const [u,v,angle] of [[0,0,0],[1,1,Math.PI],[0,.91,-1.3]]) {
    c.save(); c.translate(w*u,h*v); c.rotate(angle);
    for(let i=0;i<46;i++) {
      const x=rand()*s*.42,y=rand()*s*.19;
      c.beginPath(); c.moveTo(0,0);
      c.quadraticCurveTo(x*.4,y,x,y);
      c.quadraticCurveTo(x*.4,y*.83,0,0);
      c.fillStyle=i%2?'#065951a1':'#0b736489';c.fill();
    }
    c.scale(s/500,s/500);
    for(let i=0;i<12;i++){
      const x=rand()*152,y=rand()*100,r=13+rand()*31;
      oval(c,x+4,y+10,r*1.1,r,'#00293766');
      c.save(); c.translate(x,y); c.rotate(rand()*tau);
      c.beginPath(); c.moveTo(0,0); c.arc(0,0,r,.22,tau); c.closePath();
      c.fillStyle=glow(c,4,6,r,i%3?'#93be5d':'#b5d269','#39925a','#116253');
      c.fill();c.strokeStyle='#d6ffa449';c.lineWidth=1.4;c.stroke();
      for(let a=.25;a<tau;a+=.41) {
        c.beginPath();c.moveTo(0,0);c.lineTo(.92*r*Math.cos(a),.92*r*Math.sin(a));c.lineWidth=.55;c.stroke();
      }
      c.restore();
    }
    if (v!==.91) {
      c.translate(91,75);
      oval(c,2,6,34,32,'#00333261');
      for(let i=0;i<25;i++){
        c.rotate(2.4);const r=34-i*.92;
        oval(c,0,-r*.52,8,r*.56,glow(c,0,-r*.8,r,'#fffdf7','#ffcee2','#be4079'));
      }
      oval(c,0,0,7,7,'#ffc02e');
    }
    c.restore();
  }
}

// Paint the skin once. The transparent margins carry the rays of the paired fins.
function skin(id) {
  const c=canvas(500,200);
  const gold=id==='ogon', dark=id==='showa';
  const white=gold?'#ffb516':'#fff8ea';
  for(const side of [-1,1]){
    c.save();c.translate(0,100);c.scale(1,side);
    for(const [x,y,size] of [[126,31,1],[265,22,.58],[370,0,1.26]]){
      c.save();c.translate(x,y);c.scale(size,size);
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(10,52,59,69,90,52);
      c.quadraticCurveTo(58,28,46,0);
      c.fillStyle=gold?'#ffda77db':'#fffaf1c4';c.fill();
      for(let j=0;j<10;j++){
        c.beginPath();c.moveTo(j*3,0);c.quadraticCurveTo(18+j*4,30,37+j*5,55);
        c.strokeStyle='#fffce890';c.stroke();
      }
      c.restore();
    }
    c.restore();
  }
  c.beginPath();c.moveTo(14,100);
  c.bezierCurveTo(18,35,127,35,207,51);
  c.bezierCurveTo(284,64,335,91,414,89);
  c.lineTo(414,111); c.bezierCurveTo(335,109,284,136,207,149);
  c.bezierCurveTo(127,165,18,165,14,100);
  c.fillStyle=white;c.fill();c.clip();
  const rand=random(dark?827:27);
  if(dark||id==='kohaku') {
    for(const [x,y,r,color] of [[63,95,29,0],[157,70,44,0],[204,123,31,0],[292,97,32,0],[368,112,17,0],...(dark?[[88,139,34,1],[125,54,23,1],[248,85,41,1],[334,107,25,1]]:[])]) {
      for(let i=0;i<18;i++) oval(c,x+(rand()-.5)*r,y+(rand()-.5)*r,r*.63,r*.55,color?'#192432':'#fc4116',rand()*tau);
    }
  }
  for(let x=115;x<405;x+=9) for(let y=39;y<166;y+=12) {
    c.beginPath();c.arc(x,y+x%2*6,7,-1,1);c.strokeStyle=rand()<.5?'#75340438':'#ffffff72';c.lineWidth=1.6;c.stroke();
  }
  const shade=c.createLinearGradient(0,42,0,158);
  ['#00182699','#ffffff09','#ffffff66','#ffffff00','#002a42a1'].forEach((v,i)=>shade.addColorStop(i/4,v));
  c.fillStyle=shade;c.fillRect(0,0,500,200);
  oval(c,228,99,80,6,'#ffffff6b',.02);
  for(const y of [63,137]){
    oval(c,57,y,10,9,'#e8af49');oval(c,57,y,8,7,'#061c28');oval(c,55,y-2,3,3,'white');
  }
  return c.canvas;
}

// Loft an elliptical body along the spine, with flexible flat edges for fins.
function koiMesh(image) {
  const texture=new T.CanvasTexture(image);
  texture.colorSpace=T.SRGBColorSpace;
  const geometry=new T.PlaneGeometry(1,.4,48,16);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const t=p.getX(i)+.5,y=p.getY(i);
    const r=.115*Math.sqrt(Math.max(0,1-((t-.28)/.53)**2));
    p.setZ(i,Math.sqrt(Math.max(0,r*r-y*y)));
  }
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map:texture,transparent:true,roughness:.55}));
  const rest=p.array.slice();
  let shared;
  return {mesh,animate(phase){
    const kernel=window.UNECStudyKernel;
    if(kernel){
      const ptr=kernel.api.spine(phase);
      shared??=new Float32Array(kernel.api.memory.buffer,ptr,p.array.length);
      p.array.set(shared);
    }else for(let i=0;i<p.count;i++) {
      const t=rest[i*3]+.5;
      p.setY(i,rest[i*3+1]+(.012+.115*t*t)*Math.sin(phase-5*t));
    }
    p.needsUpdate=true;
    geometry.computeVertexNormals();
  },dispose(){geometry.dispose();texture.dispose();mesh.material.dispose();}};
}

function caustics(){
  const c=canvas(480,480);
  const data=c.createImageData(480,480);
  const api=simulation();
  if(api){
    const ptr=api.caustics();
    data.data.set(new Uint8Array(api.memory.buffer,ptr,data.data.length));
  }else data.data.set(causticPixels());
  c.putImageData(data,0,0);
  return c.canvas;
}

let lights;
export function pond(host,state,mini){
  const floor=canvas(1,1),shadows=canvas(1,1),water=canvas(1,1);
  const world=new T.Scene(), camera=new T.OrthographicCamera(0,1,1,0,1,2000);
  camera.position.z=1000;
  const sun=new T.DirectionalLight(0xfffaea,2.25);
  sun.position.set(-1,1,2);
  world.add(new T.AmbientLight(0xeeffff,1.85),sun);
  host.append(floor.canvas,shadows.canvas);
  let renderer;
  try {
    const el=document.createElement('canvas');
    const context=el.getContext('webgl2',{alpha:true,antialias:true});
    if(context){
      renderer=new T.WebGLRenderer({canvas:el,context,alpha:true,antialias:true});
      host.append(el);
    }
  } catch { /* Canvas projection remains available. */ }
  host.append(water.canvas);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const school=[],rings=[],pellets=[];
  let w=0,h=0,len,time=0,frame,last=0,rain=false,audio,noise,visible=true,night=state.special;
  const starts=[[.48,.46,-.55],[.71,.61,2.15],[.27,.66,.95],[.64,.29,-2.75]];
  function update(data){
    if(night!==data.special){night=data.special;size();}
    if(w && reduced) resume();
    for(const {id} of data.fish) {
      if(school.some(f=>f.id===id)) continue;
      const image=skin(id),model=renderer?koiMesh(image):null;
      if(model) world.add(model.mesh);
      const [x,y,angle]=starts[school.length];
      school.push({id,image,model,x,y,angle,phase:school.length*2});
    }
  }
  update(state);
  function size(){
    w=host.clientWidth;h=host.clientHeight;
    if(!w||!h) return;
    const ratio=Math.min(devicePixelRatio,mini?1:1.6);
    for(const c of [water,floor,shadows]){
      c.canvas.width=w*ratio;c.canvas.height=h*ratio;
      c.scale(ratio,ratio);
    }
    len=Math.min(w*.41,h*.42,mini?93:230);
    Object.assign(camera,{right:w,top:h});camera.updateProjectionMatrix();
    renderer?.setPixelRatio(ratio);renderer?.setSize(w,h,false);
    garden(floor,w,h,night);
    if(!mini) lights??=caustics();
    resume();
  }
  const resize=new ResizeObserver(size);
  resize.observe(host);
  function ripple(x,y){
    if(reduced&&!rings.length&&!rain) resume();
    if(rings.length<50) rings.push({x,y,t:0});
  }
  function touch(e){
    if(mini || (e.type==='pointermove'&&!e.buttons)) return;
    const rect=host.getBoundingClientRect();
    ripple(e.clientX-rect.left,e.clientY-rect.top);
  }
  host.onpointerdown=host.onpointermove=touch;
  function swim(f,i,dt) {
    const length=len*(1-i*.065);
    const target=pellets[i%pellets.length];
    const goalX=target?.x??(.50+.26*Math.cos(time*.21+i*2.1));
    const goalY=target?.y??(.49+.24*Math.sin(time*.29+i*2.1));
    const kernel=window.UNECStudyKernel;
    let ate;
    if(kernel){
      const {api,buf}=kernel;
      for(let n=0;n<school.length;n++){
        buf[2*n]=school[n].x;
        buf[2*n+1]=school[n].y;
      }
      ate=api.swim(school.length,i,w,h,length,goalX,goalY,f.angle,f.phase,dt,Number(!!target));
      f.x=buf[0]; f.y=buf[1]; f.angle=buf[2]; f.phase=buf[3];
    }else{
      let dx=(goalX-f.x)*w,dy=(goalY-f.y)*h;
      for(const other of school) {
        if(other===f) continue;
        const ax=(f.x-other.x)*w,ay=(f.y-other.y)*h;
        const distance=Math.max(1,Math.hypot(ax,ay));
        const space=length*(target ? .25 : .59);
        if(distance<space){
          dx+=ax*(space-distance)*4/distance;
          dy+=ay*(space-distance)*4/distance;
        }
      }
      const delta=Math.atan2(dy,dx)-f.angle;
      const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
      const effort=target?1.9:1;
      f.angle+=Math.max(-1.6,Math.min(1.6,turn*2.2))*dt*effort;
      const speed=length*(.22+.05*Math.cos(f.phase)) * effort * (Math.abs(turn)>1.4 ? .32 : 1);
      f.x=Math.max(.18,Math.min(.82,f.x+speed*Math.cos(f.angle)*dt/w));
      f.y=Math.max(.18,Math.min(.82,f.y+speed*Math.sin(f.angle)*dt/h));
      f.phase+=dt*(2.6+i*.2)*effort;
      ate=target&&Math.hypot(dx-length*.4*Math.cos(f.angle),dy-length*.4*Math.sin(f.angle))<length*.17;
    }
    const x=f.x*w,y=f.y*h;
    if(ate){
      ripple(target.x*w,target.y*h);pellets.splice(pellets.indexOf(target),1);
    }
    shadows.save();
    shadows.translate(x+length*.07,y+length*.1);
    shadows.rotate(f.angle); shadows.scale(1,.35);
    oval(shadows,0,0,length*.51,length*.51,glow(shadows,0,0,length*.51,'#001d2f88','#001d2f55','#001d2f00'));
    shadows.restore();
    if(f.model){
      const mesh=f.model.mesh;
      mesh.position.set(x,h-y,i*35);
      mesh.scale.setScalar(length);
      mesh.rotation.z=Math.PI-f.angle;
      f.model.animate(f.phase);
    }else{
      water.save();water.translate(x,y);water.rotate(f.angle+Math.PI);
      water.drawImage(f.image,-length/2,-length*.2,length,length*.4);
      water.restore();
    }
  }
  function draw(now){
    if(now-last<(mini||reduced?80:32)){frame=requestAnimationFrame(draw);return;}
    const dt=Math.min(.1,(now-last)/1000);last=now;
    if(!w||!h) return;
    if(!reduced||rain||rings.length||pellets.length) frame=requestAnimationFrame(draw);
    const step=reduced&&!pellets.length?0:dt;
    time+=step;
    shadows.clearRect(0,0,w,h);
    water.clearRect(0,0,w,h);
    school.forEach((f,i)=>swim(f,i,step));
    renderer?.render(world,camera);
    if(mini) return;
    water.save();
    water.globalCompositeOperation='screen';
    for(let i=0;i<2;i++){
      water.save();
      water.translate(w/2+Math.sin(time*.32+i)*32,h/2+time*(i?4:-5)%480);
      water.rotate(.07*Math.sin(time*.25+i)+i);
      water.globalAlpha=(night ? .16 : .31)+.07*Math.sin(time*.45+i);
      water.fillStyle=water.createPattern(lights,'repeat');
      const extent=w+h+550;
      water.fillRect(-extent,-extent,2*extent,2*extent);
      water.restore();
    }
    for(let i=0;i<36;i++){
      const x=w*(.5+.47*Math.cos(i*4.32+time*.03)),y=h*(.5+.49*Math.sin(i*5+time*.04));
      const r=(1+Math.sin(i+time))*1.6+.5;
      oval(water,x,y,r*3,r*3,glow(water,x,y,3*r,night?'#ffdf91':'#ffffffaa','#ffffff00'));
    }
    water.restore();
    if(rain&&Math.random()<dt*18) ripple(Math.random()*w,Math.random()*h);
    for(let i=rings.length-1;i>=0;i--){
      const r=rings[i];r.t+=dt;
      if(r.t>=1.4){rings.splice(i,1);continue;}
      for(const k of [0,10,19]) {
        const radius=r.t*62-k;
        if(radius<0)continue;
        water.beginPath();water.arc(r.x,r.y,radius,0,tau);
        water.strokeStyle=`rgba(220,255,255,${.65*(1-r.t/1.4)})`;
        water.lineWidth=1.5;water.stroke();
      }
    }
    for(let i=pellets.length-1;i>=0;i--){
      const p=pellets[i];p.life-=dt;
      if(p.life<0) pellets.splice(i,1);
      else oval(water,p.x*w,p.y*h,4,4,glow(water,p.x*w-1,p.y*h-1,5,'#ffe99d','#b05413'));
    }
  }
  function resume(){
    cancelAnimationFrame(frame);
    if(visible&&!document.hidden) frame=requestAnimationFrame(draw);
    if(audio) (document.hidden||!visible?audio.suspend():audio.resume()).catch(()=>{});
  }
  const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume();});
  view.observe(host);
  document.addEventListener('visibilitychange',resume);
  function sound(){
    if(audio){audio.close();audio=null;return false;}
    if(!window.AudioContext) return false;
    audio=new AudioContext();
    const buffer=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=Math.random()*.18-.09;
    noise=audio.createBufferSource();noise.buffer=buffer;noise.loop=true;
    const filter=audio.createBiquadFilter();filter.frequency.value=820;
    noise.connect(filter).connect(audio.destination);noise.start();
    return true;
  }
  return {update,toggle(key){
      if(key==='sound') return sound();
      rain=!rain;
      resume();
      return rain;
    },
    feed(){
      const x=.39+.22*Math.random(),y=.37+.24*Math.random();
      ripple(w*x,h*y);
      for(let i=0;i<6;i++) pellets.push({x:x+Math.random()*.12-.06,y:y+Math.random()*.12-.06,life:9});
    },
    dispose(){
      cancelAnimationFrame(frame);resize.disconnect();view.disconnect();
      document.removeEventListener('visibilitychange',resume);
      audio?.close();school.forEach(f=>f.model?.dispose());renderer?.dispose();renderer?.forceContextLoss();
    }};
}
