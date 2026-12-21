export function lines(value){
  const entries=new Map();
  for(const line of value.split(/\r?\n/)){
    const label=line.trim().normalize('NFC').replace(/\s+/g,' ');
    const key=label.toLocaleLowerCase('az');
    if(label&&!entries.has(key))entries.set(key,label);
  }
  return [...entries.values()];
}
export function draw(items,used=new Set(),random=Math.random){
  const eligible=items.filter(item=>!used.has(item));
  return eligible[Math.floor(random()*eligible.length)];
}
export function simulate(count,random=Math.random){
  const totals=Array(6).fill(0);
  for(let i=0;i<count;i++)totals[Math.floor(random()*6)]++;
  return totals;
}
