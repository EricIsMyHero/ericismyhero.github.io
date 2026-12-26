import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,advance,unlock,prepare,seal,period} from '../scripts/offline-written.mjs';
const pack={name:'Statistics',questions:['One','Two','Three'].map((title,i)=>({title,page:i+1}))};
test('offline clock catches up after sleep and locks answers at the deadline',()=>{
 const run=begin(pack,100);
 run.answers[0]='answer';
 assert.equal(advance(run,99+period),false);
 assert.equal(advance(run,100+2*period),true);
 assert.equal(run.index,2);
 assert.equal(run.deadline,100+3*period);
 assert.equal(advance(run,100+12*period),true);
 assert.equal(run.index,3);
 assert.equal(run.answers[0],'answer');
 assert.equal(advance(run,100+15*period),false);
});
test('early next gives a full interval and replay keeps questions only',()=>{
 const run=begin(pack,0);
 run.answers[0]='draft';
 advance(run,1000,true);
 assert.equal(run.deadline,period+1000);
 assert.equal(run.index,1);
 assert.deepEqual(begin(run,10).answers,['','','']);
});
test('offline copy requires the correct password and account, and rejects tampering',async()=>{
 const key=await prepare('long offline passphrase','student');
 const run=begin(pack,1);
 run.answers[0]='personal answer';
 const a=await seal(key,run),b=await seal(key,run);
 assert.notEqual(a,b);
 assert.ok(!a.includes('personal answer')&&!a.includes('Statistics'));
 assert.deepEqual((await unlock(a,'long offline passphrase','student')).run,run);
 await assert.rejects(unlock(a,'wrong password','student'));
 await assert.rejects(unlock(a,'long offline passphrase','another'));
 await assert.rejects(unlock(a.slice(0,-7)+'altered','long offline passphrase','student'));
});
