import * as T from '../vendor/three-0.160.1/three.module.min.js';

// A rounded shell and inset lenses share the same animated stretch.
export function jelly(host){
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
  if(!gl)return;
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.1,50);
  camera.position.set(3.6,6.9,6.6);camera.lookAt(0,1.21,0);
  const parent=new T.Group(),die=new T.Group();
  parent.add(die);scene.add(parent);
  const shell=new T.BoxGeometry(2,2,2,32,32,32);
  const pos=shell.attributes.position,normal=shell.attributes.normal;
  for(let i=0;i<pos.count;i++){
    const p=new T.Vector3().fromBufferAttribute(pos,i),core=p.clone().clampScalar(-.66,.66);
    const n=p.sub(core).normalize();
    core.addScaledVector(n,.34);
    pos.setXYZ(i,core.x,core.y,core.z);
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  const material=new T.ShaderMaterial({
    vertexShader:`varying vec3 N,V,P;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        V=-p.xyz; N=normalMatrix*normal; P=position;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`varying vec3 N,V,P;
      void main(){
        vec3 n=normalize(N),v=normalize(V),r=reflect(-v,n);
        float edge=pow(1.-max(0.,dot(n,v)),2.);
        float light=clamp(n.y*.48+.52,0.,1.);
        float scatter=smoothstep(1.,1.43,length(P));
        vec3 blue=mix(vec3(.015,.065,.54),vec3(.03,.6,1.),light);
        blue=mix(blue,vec3(.43,.17,.98),max(0.,-n.x)*.68);
        blue+=vec3(.18,.58,.69)*(edge+scatter*.64);
        blue+=vec3(.06,.13,.28)*smoothstep(.84,1.,-P.y);
        float a=pow(max(0.,dot(r,normalize(vec3(-.62,.67,.4)))),35.);
        float b=pow(max(0.,dot(r,normalize(vec3(.64,.5,-.6)))),15.);
        blue+=vec3(1.,1.,1.)*(a*.95+b*.72);
        blue+=vec3(.39,.63,.88)*smoothstep(.965,.998,r.y);
        gl_FragColor=vec4(blue,1.);
      }`
  });
  die.add(new T.Mesh(shell,material));
  const up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1);
  const axes=[null,[0,1,0],[0,0,1],[1,0,0],[-1,0,0],[0,0,-1],[0,-1,0]];
  const pip=new T.SphereGeometry(.151,24,12);
  const white=new T.MeshPhongMaterial({color:0xfffafa,shininess:55});
  const rim=new T.MeshBasicMaterial({color:0x1443b0});
  const diagonal=[[-1,-1],[1,1]],four=[...diagonal,[1,-1],[-1,1]];
  const dots=[null,[[0,0]],diagonal,[...diagonal,[0,0]],four,[...four,[0,0]],[...four,[-1,0],[1,0]]];
  for(let f=1;f<=6;f++){
    const face=new T.Group();
    face.quaternion.setFromUnitVectors(front,new T.Vector3(...axes[f]));
    for(const [x,y] of dots[f]){
      const lip=new T.Mesh(pip,rim),lens=new T.Mesh(pip,white);
      lip.position.set(.437*x,.437*y,1);lip.scale.set(1.12,1.12,.11);
      lens.position.set(.437*x,.437*y,1.015);lens.scale.z=.34;
      face.add(lip,lens);
    }
    die.add(face);
  }
  scene.add(new T.HemisphereLight(0xf5fcff,0x96c6ff,2.1));
  const light=new T.DirectionalLight(0xffffff,2.1);
  light.position.set(-2,6,4);scene.add(light);
  const plate=new T.Mesh(new T.CylinderGeometry(2.47,2.43,.15,96),
    new T.MeshPhongMaterial({color:0x247ac8,transparent:true,opacity:.42}));
  plate.position.y=-.08;scene.add(plate);
  for(const radius of [2.22,2.46]){
    const ring=new T.Mesh(new T.TorusGeometry(radius,.016,8,96),new T.MeshBasicMaterial({color:0x90edff,transparent:true,opacity:.8}));
    ring.rotation.x=Math.PI/2;scene.add(ring);
  }
  const shade=document.createElement('canvas');shade.width=shade.height=128;
  const c=shade.getContext('2d'),g=c.createRadialGradient(64,64,10,64,64,63);
  g.addColorStop(0,'#001534ee');g.addColorStop(1,'#00144300');c.fillStyle=g;c.fillRect(0,0,128,128);
  const texture=new T.CanvasTexture(shade);
  const shadow=new T.Mesh(new T.PlaneGeometry(3.8,3.6),new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.02;shadow.renderOrder=2;scene.add(shadow);
  let frame=0,face=5;
  function paint(){renderer.render(scene,camera);}
  function roll(value,duration){
    cancelAnimationFrame(frame);
    const initial=die.quaternion.clone();
    const target=new T.Quaternion().setFromUnitVectors(new T.Vector3(...axes[value]),up);
    const start=performance.now();
    face=value;
    function animate(now){
      const t=duration?Math.min(1,Math.max(0,(now-start)/duration)):1;
      const turn=1-(1-Math.min(1,t/.69))**2;
      die.quaternion.copy(initial).slerp(target,turn);
      parent.rotation.set(turn*Math.PI*2,turn*Math.PI*4,0);
      const arc=t<.65?t/.65:(t-.65)/.35;
      const height=4*arc*(1-arc)*(t<.65?1.45:.39);
      const impact=Math.exp(-Math.pow((t-.65)*20,2));
      const scale=1+.065*Math.sin(t*Math.PI)-.3*impact;
      parent.scale.set(1/Math.sqrt(scale),scale,1/Math.sqrt(scale));
      parent.position.y=height+scale;
      shadow.material.opacity=1-height*.49;
      paint();
      if(t<1)frame=requestAnimationFrame(animate);
    }
    animate(start);
  }
  const size=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.fov=Math.max(32,32/camera.aspect);
    camera.updateProjectionMatrix();paint();
  });
  host.append(canvas);size.observe(host);roll(face,0);
  return {roll,dispose(){
    cancelAnimationFrame(frame);size.disconnect();
    const resources=new Set([texture]);
    scene.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material);}});
    resources.forEach(item=>item.dispose());
    renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }};
}
