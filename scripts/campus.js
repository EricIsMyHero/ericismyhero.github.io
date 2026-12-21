// A small orthographic campus model for the settings sheet. Coordinates are
// relative to the centre of the entrance, with y up and z toward the viewer.
(() => {
  const canvas = document.getElementById('campusScene');
  const ctx = canvas.getContext('2d');
  const sheet = document.getElementById('sheet-settings');
  const mode = document.getElementById('campusMode');
  const choices = Array.from(document.querySelectorAll('#themeOptions button'));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const skies = {
    unec:['#071942','#2364ad','#ffbe92','#195980'],
    ocean:['#032c4a','#01899d','#91ecd9','#067281'],
    sunset:['#58255f','#fa7762','#ffce79','#8c3853'],
    midnight:['#050723','#292466','#947ccb','#332d66'],
    arctic:['#74bced','#bce4ff','#fffffa','#7cabc6'],
    candy:['#ab7bff','#ffb7db','#fff3d9','#e14f96'],
    slate:['#6482a8','#cad8e5','#ffe7c8','#445d71'],
    solar:['#772425','#eb8e33','#ffe19d','#98462c'],
    forest:['#052c39','#137365','#f7dc91','#16744a'],
    sakura:['#632264','#de759b','#ffceba','#e982a3'],
    rose:['#440c36','#c33260','#ffa780','#aa1f4f'],
    neon:['#120939','#0e485b','#31ffbd','#046567'],
    rainbow:['#371373','#8b55d4','#ff9c8c','#306caf']
  };
  let theme, day, previous, changed=0, frame, visible=false;
  const tau=2*Math.PI;
  const noise=i=>Math.abs(Math.sin(i*36.241)*9451)%1;
  function polygon(points,color){
    ctx.fillStyle=color;
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    ctx.closePath();ctx.fill();
  }
  function ellipse(x,y,w,h,color,angle=0){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.ellipse(x,y,w,h,angle,0,tau);ctx.fill();
  }
  function rect(x,y,w,h,color){
    ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
  }
  function sky(colors,alpha){
    const g=ctx.createLinearGradient(0,0,0,152);
    colors.slice(0,3).forEach((color,i)=>g.addColorStop(i/2,color));
    ctx.globalAlpha=alpha;rect(0,0,450,180,g);ctx.globalAlpha=1;
  }
  function skyline(time,progress){
    if(!day) {
      for(let i=1;i<54;i++) {
        const r=.28+noise(i)*.84;
        ellipse(noise(i+28)*450,noise(i+4)*92,r,r,'rgba(255,250,216,'+(.64+.32*Math.sin(i+time*2))+')');
      }
    }
    const sunny=day || ['solar','sunset','forest'].includes(theme);
    const y=theme==='sunset'?52+progress*38:39+(1-progress)*44;
    const glow=ctx.createRadialGradient(84,y,10,84,y,61);
    glow.addColorStop(0,'#ffefa06b');glow.addColorStop(1,'#ffda8800');
    rect(23,y-61,122,122,glow);
    if(sunny) ellipse(84,y,18,18,'#fff3ae');
    else {
      ctx.beginPath();ctx.arc(84,y,16,-1.38,1.15,true);
      ctx.arc(94,y-3,13.7,1.8,4.18);
      ctx.fillStyle='#fff7cf';ctx.fill();
    }
    if(theme==='rainbow'){
      ['#ff6565','#ffbc49','#ffe355','#5fee91','#58c8fe','#a58cff'].forEach((color,i)=>{
        ctx.beginPath();ctx.arc(140,137,97-i*4,Math.PI,tau);ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();
      });
    }
    for(let i=0;i<8;i++){
      const x=(i*107+time*3)%580-65,py=43+noise(i)*57;
      ellipse(x,py,22+noise(i+10)*16,2.5,'#fffae42e');
      ellipse(x+10,py-3,15,3,'#fffae425');
    }
    // Baku skyline with three curved towers above the bay.
    const ink=skies[theme][0];
    ctx.globalAlpha=.52;
    for(let i=0;i<46;i++){
      const h=10+noise(i)*39;
      rect(i*10,136-h,12,h,ink);
    }
    for(const [x,h] of [[330,59],[351,71],[373,52]]){
      ctx.beginPath();ctx.moveTo(x-9,123);ctx.quadraticCurveTo(x-10,89,x+13,123-h);
      ctx.quadraticCurveTo(x+6,93,x+11,123);ctx.fillStyle=ink;ctx.fill();
    }
    ctx.globalAlpha=1;
    rect(0,123,450,57,theme==='ocean'?'#007d92':skies[theme][3]);
    for(let i=0;i<64;i++){
      const x=(noise(i+3)*480+time*(theme==='ocean'?12:2))%480-18;
      rect(x,125+noise(i)*55,5+noise(i+15)*18,1,'#ffffff42');
    }
    if(theme==='ocean') for(let i=0;i<4;i++){
      const x=(i*130+time*29)%500-25,py=147+Math.sin(i+time*3)*8;
      ellipse(x,py,7,3,'#ffc577');
      polygon([[x-5,py],[x-11,py-3],[x-11,py+3]],'#fff4c1');
    }
  }

  function building(angle){
    const cs=Math.cos(angle),sn=Math.sin(angle);
    const point=(x,y,z)=>[225+x*cs-z*sn,143-y+(z*cs+x*sn)*.24];
    const wall=day?'#ffebc9':'#e4c5a2', trim=day?'#fffcf3':'#ffedcc';
    const side=day?'#c09d83':'#937478',roof=day?'#54708b':'#365180';
    const shadow=day?'#334764':'#132945';
    // Draw the far roof and return walls first, then the front facade.
    function box(x,y,z,w,h,d,front,top=trim,edge=side){
      const at=(a,b,c)=>point(x+a,y+b,z+c);
      const end=angle>0?w:0;
      polygon([at(end,0,0),at(end,0,d),at(end,h,d),at(end,h,0)],edge);
      polygon([at(0,h,0),at(w,h,0),at(w,h,d),at(0,h,d)],top);
      polygon([at(0,0,d),at(w,0,d),at(w,h,d),at(0,h,d)],front);
    }
    ellipse(222,151,154,16,'#06122e44');
    box(-138,-7,-38,276,7,97,shadow,side);
    box(-126,0,-29,252,59,54,wall);
    box(-130,59,-32,260,4,60,trim,roof);
    box(-124,63,-29,248,4,53,roof,roof);
    for(let row=0;row<2;row++){
      for(let i=-7;i<=7;i++){
        const x=i*16,y=7+row*26;
        box(x-5,y,25,10,17,1,side);
        const light=day?shadow:noise(i+21*row)>.3?'#ffce77':'#ffedb2';
        box(x-4,y+1,26,8,15,.6,light);
        box(x-.5,y,27,1,17,.2,roof);
        box(x-4,y+10,27,8,1,.2,roof);
        box(x-6,y-1,25,12,2,4,trim);
      }
    }
    for(const y of [0,28,55]) box(-127,y,25,254,3,5,trim);
    box(-53,0,28,106,63,6,side);
    box(-43,0,34,86,55,1,shadow);
    for(const x of [-28,0,28]) box(x-7,0,35,14,34,1,day?roof:'#ffcc77');
    for(let i=0;i<4;i++) box(-59+i*2,i*2,33,118-i*4,2,35-i*5,wall);
    for(const x of [-45,-27,-9,9,27,45]){
      box(x-5,8,39,10,4,11,trim);
      box(x-3.5,12,40,7,40,9,trim);
      box(x-5,52,39,10,4,11,trim);
    }
    box(-54,56,28,108,16,25,roof);
    box(-58,72,24,116,4,32,trim);
    polygon([point(-57,76,56),point(0,97,56),point(57,76,56)],trim);
    polygon([point(-42,78,56),point(0,93,56),point(42,78,56)],wall);
    const [x,y]=point(0,64,54);
    ctx.save();ctx.translate(x,y);ctx.transform(cs,.24*sn,0,1,0,0);
    ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';
    ctx.fillText('U N E C',0,5);ctx.restore();
    const [u,v]=point(0,97,56);
    rect(u-1,v-33,1.6,34,trim);
    ['#00b5e2','#ef3340','#509e2f'].forEach((color,i)=>rect(u,v-33+i*4.5,25,4.5,color));
    ellipse(u+12,v-26,3,3,'white');ellipse(u+13,v-26,2.4,2.4,'#ef3340');
    polygon(Array.from({length:16},(_,i)=>{
      const radius=i%2===0?1.9:.8;
      return [u+16+radius*Math.cos(i*tau/16),v-26+radius*Math.sin(i*tau/16)];
    }),'white');
  }

  function landscape(time){
    const snow=theme==='arctic',candy=theme==='candy';
    const green=skies[theme][3];
    for(const [i,x] of [63,90,117,334,362,387].entries()){
      const h=[30,46,33,39,49,27][i];
      const y=148+i%3*4;
      ellipse(x,y,19,4,'#13254066');
      rect(x-2,y-h,4,h,'#624139');
      const color=candy?['#ff74ab','#fff5a6','#9259cb'][i%3]:green;
      if(snow||theme==='forest'){
        for(let j=0;j<3;j++){
          const py=y-6-j*12,r=17-j*3;
          polygon([[x-r,py],[x,py-29],[x+r,py]],snow?'#f3fcff':green);
          polygon([[x,py],[x,py-29],[x+r,py]],'#09385244');
        }
      } else {
        ellipse(x,y-h,15,h*.62,color);
        ellipse(x-4,y-h-4,9,h*.46,'#ffffff29');
      }
    }
    if(['sakura','forest','rose','arctic','candy'].includes(theme)) for(let i=0;i<24;i++){
      const x=450*noise(i+20)+Math.sin(time+i)*13,y=(noise(i)*180+time*(11+noise(i)*18))%180;
      if(candy){
        polygon([[x-8,y-4],[x+8,y+4],[x+8,y-4],[x-8,y+4]],'#fffaf1');
        ellipse(x,y,5,5,i%2?'#ff416c':'#864ad6');
      }else if(snow){
        for(let j=0;j<3;j++) ellipse(x,y,3.7,.8,'#ffffffda',j*Math.PI/3);
      }else ellipse(x,y,4,1.7,theme==='forest'?'#a8df6c':'#ffbdd8',time+i);
    }
  }

  let lastDraw=0;
  function animate(now){
    if(now-lastDraw<32) frame=requestAnimationFrame(animate);
    else draw(now);
  }
  function draw(now){
    frame=0;
    lastDraw=now;
    if(!visible||document.hidden||!sheet.classList.contains('is-open')) return;
    const still=motion.matches||document.documentElement.classList.contains('lite-mode');
    const time=still?0:now/1000;
    const progress=still?1:Math.min(1,Math.max(0,(now-changed)/850));
    ctx.setTransform(2,0,0,2,0,0);
    if(previous&&progress<1) sky(skies[previous],1);
    sky(skies[theme],progress);
    skyline(time,progress);
    building(.21+.17*Math.sin(progress*Math.PI)+.03*Math.sin(time*.7));
    landscape(time);
    if(!still) frame=requestAnimationFrame(animate);
  }
  function redraw(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  function sync(){
    const current=document.body.dataset.theme||'unec';
    if(!Object.hasOwn(skies,current)) return;
    previous=theme||current;
    theme=current;
    changed=performance.now();
    day=document.documentElement.style.colorScheme==='light';
    mode.dataset.day=String(day);
    const active=choices.find(b=>b.dataset.theme===theme);
    document.getElementById('campusName').textContent=active.textContent.trim();
    choices.forEach(b=>b.setAttribute('aria-pressed',String(b===active)));
    redraw();
  }
  function step(delta){
    const i=choices.findIndex(b=>b.dataset.theme===theme);
    const button=choices[(i+delta+choices.length)%choices.length];
    applyTheme(button.dataset.theme,button);
  }
  mode.addEventListener('click',window.UNEC.toggleLightDark);
  document.getElementById('campusPrev').onclick=()=>step(-1);
  document.getElementById('campusNext').onclick=()=>step(1);
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['data-theme']});
  new MutationObserver(redraw).observe(sheet,{attributes:true,attributeFilter:['class']});
  new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;redraw();}).observe(canvas);
  document.addEventListener('visibilitychange',redraw);
  motion.addEventListener('change',redraw);
  sync();
})();
