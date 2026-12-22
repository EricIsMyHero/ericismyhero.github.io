// Species names are also used by the non-WebGL view and the collection.
export const species=[
  ['Şam','Pine','#30ab73'],['Palıd','Oak','#97ce54'],['Ağcaqayın','Maple','#f98542'],
  ['Küknar','Fir','#45b5ae'],['Albalı','Cherry','#ff9cac'],['Tozağacı','Birch','#e8c646'],
  ['Sərv','Cypress','#418f57'],['Çinar','Plane','#ca773c']
];
const size=24;
const valid=n=>Number.isSafeInteger(n)&&n>0&&Number.isSafeInteger(n*25)?n:0;
export function forest(progress={},kernel=globalThis.UNECStudyKernel){
  const planted=valid(progress.pomodoroSessions),minutes=planted*25;

  // The aquarium keeps the account's all-time active-day record.
  const best=Math.max(valid(progress.aquariumBest),valid(progress.streak));
  if(kernel){
    kernel.api.forest(planted,best,species.length);
    const [,trees,young,toTree,areas,types,plots]=kernel.buf;
    return {minutes,planted,trees,young,toTree,best,areas,types,plots};
  }
  const trees=Math.floor(minutes/60);
  return {minutes,planted,trees,young:planted-trees,toTree:60-minutes%60,best,
    areas:best>=30?3:best>=7?2:1,types:Math.min(1+Math.floor(minutes/300),species.length),
    plots:Math.max(1,Math.ceil(planted/size))};
}
export function plot(state,index,kernel=globalThis.UNECStudyKernel){
  const first=index*size;
  const length=Math.max(0,Math.min(size,state.planted-first));
  if(kernel){
    kernel.api.plot(first,length,species.length);
    return Array.from({length},(_,i)=>({type:kernel.buf[i],mature:first+i+1<=state.trees}));
  }
  return Array.from({length},(_,i)=>{
    const serial=first+i+1;
    const available=Math.min(1+Math.floor(serial/12),species.length);
    const type=serial%12===0?available-1:(serial-1)%available;
    return {type,mature:serial<=state.trees};
  });
}
