import {test} from 'node:test';
import assert from 'node:assert/strict';
import {start,quote,ship,sale,sell,skip,restore,finished} from '../scripts/economy-model.mjs';

const order={product:0,port:0,units:8};
test('costs use integer qəpik, import and export convert opposite sides',()=>{
  const game=start();
  const exp=quote(game,order),imp=quote(game,{...order,product:2});
  assert.equal(exp.cost,exp.buy+exp.freight+exp.duty);
  assert.equal(exp.buy,exp.price*8);
  assert.equal(imp.buy,Math.round(imp.price*8*imp.fx/100));
  assert.equal(exp.duty,Math.round((exp.buy+exp.freight)*exp.tariff/100));
  assert.equal(exp.exporting,true);
  assert.equal(imp.exporting,false);
  assert.notEqual(exp.freight,quote(game,{...order,port:1}).freight);
});
test('cannot overspend or bypass the port and sale phases',()=>{
  const s=start();
  for(const units of [-2,0,1.2,21,NaN])assert.throws(()=>ship(s,{...order,units}));
  assert.throws(()=>ship(s,{...order,product:3,units:20}));
  assert.throws(()=>sell(s,0));
  const loaded=ship(s,order);
  assert.throws(()=>ship(loaded,order));
  assert.throws(()=>skip(loaded));
  assert.throws(()=>sell(loaded,100));
  assert.equal(s.cash,1000000);
});
test('demand responds to price, excess stock clears at discount and the ledger balances',()=>{
  const s=start(), loaded=ship(s,{...order,units:16});
  const low=sale(loaded,-10), high=sale(loaded,10);
  assert.ok(high.sold<low.sold);
  assert.ok(high.clearance>0);
  assert.equal(high.revenue,high.price*high.sold+high.clearance);
  const next=sell(loaded,10);
  assert.equal(next.cash,s.cash+high.profit);
  assert.equal(next.cash,loaded.cash+high.revenue);
  assert.equal(next.week,2);
  assert.throws(()=>sell(next,10));
});
test('restoration replays decisions, including pending cargo, without trusting saved money',()=>{
  const state=ship(skip(sell(ship(start(),order),0)),order);
  assert.deepEqual(restore({...state,cash:42}),state);
  assert.deepEqual(restore({history:[{units:-1}]}),start());
});
test('a profitable strategy can reach the target and week eight is final',()=>{
  let game=start();
  for(let n=0;n<8;n++){
    const outcomes=[skip(game)];
    for(let product=0;product<4;product++) for(let port=0;port<2;port++) for(let units=1;units<=20;units++){
      const choice={product,port,units};
      if(quote(game,choice).cost<=game.cash)
        for(const rate of [-10,0,10])outcomes.push(sell(ship(game,choice),rate));
    }
    game=outcomes.sort((a,b)=>b.cash-a.cash)[0];
  }
  assert.ok(game.cash>=1500000);
  assert.ok(finished(game));
  assert.throws(()=>skip(game));
  assert.throws(()=>ship(game,order));
});
test('break-even rounds up and the forecast discounts surplus just like an actual sale',()=>{
  const s=skip(start()),q=quote(s,{product:2,port:1,units:19});
  assert.ok(q.breakEven*q.units>=q.cost);
  assert.ok((q.breakEven-1)*q.units<q.cost);
  assert.equal(q.estimate,q.forecast*q.demand+Math.round(q.forecast*.55*(q.units-q.demand))-q.cost);
});
test('repeating the preset shipment misses the target, but using market information can beat it',()=>{
  let preset=start(),managed=start();
  while(!finished(preset)){
    preset=sell(ship(preset,order),0);
    const options=[];
    for(let product=0;product<4;product++)for(let port=0;port<2;port++)for(let units=1;units<=20;units++){
      const q=quote(managed,{product,port,units});
      if(q.cost<=managed.cash)options.push(q);
    }
    const loaded=ship(managed,options.sort((a,b)=>b.estimate-a.estimate)[0]);
    const best=[-10,0,10].map(r=>sale(loaded,r)).sort((a,b)=>b.profit-a.profit)[0];
    managed=sell(loaded,best.rate);
  }
  assert.ok(preset.cash<1500000);
  assert.ok(managed.cash>=1500000);
});
