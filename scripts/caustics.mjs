const tau=Math.PI*2;
function random(seed) {
  return ()=> (seed=seed*16807%2147483647)/2147483647;
}

export function causticPixels(){
  const field=new Float32Array(480*480);
  const rand=random(677);
  field.fill(1e6);
  const second=field.slice();
  for(let n=0;n<64;n++){
    const a=rand()*480,b=rand()*480;
    for(let j=-80;j<80;j++) for(let i=-80;i<80;i++){
      const k=((Math.floor(b)+j+480)%480)*480+(Math.floor(a)+i+480)%480;
      const d=i*i+j*j;
      if(d<field[k]) {second[k]=field[k];field[k]=d;}
      else if(d<second[k]) second[k]=d;
    }
  }
  const data=new Uint8ClampedArray(480*480*4);
  for(let y=0;y<480;y++) for(let x=0;x<480;x++){
    const u=Math.round(x+6*Math.sin(y*tau/120)+4*Math.sin((x+y)*tau/80));
    const v=Math.round(y+9*Math.sin(x*tau/160)+4*Math.cos(y*tau/80));
    const i=(v+480)%480*480+(u+480)%480;
    const k=(y*480+x)*4;
    data.set([191,255,248,120*Math.exp((field[i]-second[i])/165)],k);
  }
  return data;
}
