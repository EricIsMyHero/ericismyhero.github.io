import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quote,sale} from '../scripts/economy-model.mjs';

const binary = readFileSync(new URL('../scripts/simulation.wasm', import.meta.url));
const {exports: wasm} = new WebAssembly.Instance(new WebAssembly.Module(binary));
const values = (ptr,n) => Array.from(new Int32Array(wasm.memory.buffer,ptr,n));

test('all 1280 trade quotes and 3840 sales match the original ledger exactly',()=>{
  for(let week=1;week<=8;week++) for(let product=0;product<4;product++)
    for(let port=0;port<2;port++) for(let units=1;units<=20;units++){
      const q=quote({week},{product,port,units});
      const args=[week,product,port,units];
      assert.deepEqual(values(wasm.quote(...args),12),
        [q.price,q.buy,q.freight,q.tariff,q.duty,q.cost,q.fx,q.market,q.demand,q.forecast,q.breakEven,q.estimate]);
      for(const rate of [-10,0,10]){
        const r=sale({week,cargo:q},rate);
        assert.deepEqual(values(wasm.sale(...args,rate),8),
          [r.change,r.demand,r.price,r.sold,r.clearance,r.revenue,r.profit,r.fx]);
      }
    }
});
test('invalid trade arguments return a null pointer',()=>{
  for(const input of [[0,0,0,1],[9,0,0,1],[1,-1,0,1],[1,4,0,1],[1,0,2,1],[1,0,0,0],[1,0,0,21]]){
    assert.equal(wasm.quote(...input),0);
    assert.equal(wasm.sale(...input,0),0);
  }
  assert.equal(wasm.sale(1,0,0,1,11),0);
});
test('aquarium water light texture matches the JavaScript fallback byte for byte',async()=>{
  const {causticPixels}=await import('../scripts/caustics.mjs');
  const expected=causticPixels();
  const ptr=wasm.caustics();
  const actual=new Uint8ClampedArray(wasm.memory.buffer,ptr,480*480*4);
  assert.equal(actual.findIndex((v,i)=>v!==expected[i]),-1);
});
