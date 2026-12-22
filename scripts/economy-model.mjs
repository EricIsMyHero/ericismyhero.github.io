import {simulation} from './simulation.mjs';
const api=simulation();

// All money is integer qəpik or US cents. Fictional teaching scenarios.
export const initial=1000000, goal=1500000, weeks=8;
export const products=[
  {az:'Pambıq',en:'Cotton',buy:41000,sell:33000,exporting:true},
  {az:'Fındıq',en:'Hazelnuts',buy:67000,sell:49800,exporting:true},
  {az:'Buğda',en:'Wheat',buy:16800,sell:43500,exporting:false},
  {az:'Avadanlıq',en:'Equipment',buy:53000,sell:119000,exporting:false}
];
export const ports=[{az:'Aktau',en:'Aktau'},{az:'Türkmənbaşı',en:'Turkmenbashi'}];
export const start=()=>({week:1,cash:initial,history:[],cargo:null});
export const finished=s=>s.week>weeks;
const fx=[170,165,178,172,160,181,175,168,174];
const shock=[0,5,-8,12,-6,4,-10,8];
function check(valid){if(!valid)throw new RangeError('Invalid trade');}

export function quote(state,{product,port,units}){
  check(!finished(state)&&!state.cargo&&Number.isInteger(product)&&products[product]&&
    Number.isInteger(port)&&ports[port]&&Number.isInteger(units)&&units>=1&&units<=20);
  const i=state.week-1,p=products[product],exporting=p.exporting;
  if(api){
    const ptr=api.quote(state.week,product,port,units);
    check(ptr);
    const [price,buy,freight,tariff,duty,cost,fx,market,demand,forecast,breakEven,estimate]=
      new Int32Array(api.memory.buffer,ptr,12);
    return {product,port,units,exporting,price,buy,freight,tariff,duty,cost,fx,market,demand,forecast,breakEven,estimate};
  }
  const price=Math.round(p.buy*(100+shock[(i+product*2)%8])/100);
  const buy=Math.round(price*units*(exporting?100:fx[i])/100);
  const freight=(port?19500:12500)+units*(port?4300:3200)+(i===3?units*2100:0);
  const tariff=(port?4:8)+(product===3?3:0)+(i===5?3:0);
  const duty=Math.round((buy+freight)*tariff/100);
  const cost=buy+freight+duty;
  const market=Math.round(p.sell*(100+shock[(i+product+port)%8]+port*3)/100);
  const demand=8+(i*3+product*2+port*4)%9;
  const forecast=Math.round(market*(exporting?fx[i]:100)/100);
  const breakEven=Math.ceil(cost/units);
  const estimate=Math.min(demand,units)*forecast+Math.round(forecast*.55*Math.max(0,units-demand))-cost;
  return {product,port,units,exporting,price,buy,freight,tariff,duty,cost,fx:fx[i],market,demand,forecast,breakEven,estimate};
}
export function ship(state,order){
  const cargo=quote(state,order);
  check(cargo.cost<=state.cash);
  return {...state,cash:state.cash-cargo.cost,cargo};
}

export function sale(state,rate){
  const q=state.cargo;
  check(q&&[-10,0,10].includes(rate));
  const i=state.week-1;
  if(api){
    const ptr=api.sale(state.week,q.product,q.port,q.units,rate);
    check(ptr);
    const [change,demand,price,sold,clearance,revenue,profit,fx]=new Int32Array(api.memory.buffer,ptr,8);
    return {rate,change,demand,price,sold,clearance,revenue,profit,fx};
  }
  const change=shock[(i+q.product*3+q.port+1)%8];
  const demand=Math.max(1,q.demand+Math.round(change/4)-rate/2);
  const price=Math.round(q.market*(100+change)*(100+rate)*(q.exporting?fx[i+1]:100)/1000000);
  const sold=Math.min(q.units,demand);
  // Surplus goes to a wholesaler at 55% of the new market price.
  const clearance=Math.round(q.market*(100+change)*55*(q.exporting?fx[i+1]:100)*(q.units-sold)/1000000);
  const revenue=sold*price+clearance;
  return {rate,change,demand,price,sold,clearance,revenue,profit:revenue-q.cost,fx:fx[i+1]};
}
export function sell(state,rate){
  const result=sale(state,rate);
  const entry={...state.cargo,result};
  return {week:state.week+1,cash:state.cash+result.revenue,cargo:null,history:[...state.history,entry]};
}
export function skip(state){
  check(!finished(state)&&!state.cargo);
  return {...state,week:state.week+1,history:[...state.history,null]};
}
export function restore(saved){
  try{
    check(Array.isArray(saved?.history)&&saved.history.length<=weeks);
    let state=start();
    for(const row of saved.history) state=row===null?skip(state):sell(ship(state,row),row.result.rate);
    return saved.cargo?ship(state,saved.cargo):state;
  }catch{return start();}
}
