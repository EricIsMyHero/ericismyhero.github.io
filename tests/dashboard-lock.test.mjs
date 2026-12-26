import {createHash} from 'node:crypto';
import {usagePath} from '../ai-vercel/lib/ai.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardLock } from '../ai-vercel/lib/dashboard-lock.js';

const origin='https://unecstudentshub.com';
function fixture(){
  const docs=new Map();
  let now=Date.now();
  const db={
    getDoc:async p=>structuredClone(docs.get(p)),
    createDoc:async(c,id,data)=>docs.set(c+'/'+id,{data,updateTime:1}),
    patchDoc:async(p,data,{ifUpdateTime})=>{
      assert.equal(ifUpdateTime,docs.get(p).updateTime);
      docs.set(p,{data,updateTime:ifUpdateTime+1});
    }
  };
  const run=(action,body={},uid='alice',site=origin)=>dashboardLock({
    action:'dashboard-'+action,...body
  },{uid},site,{db,now:()=>now});
  return {db,docs,run,advance:()=>now+=600000};
}

test('Dashboard starts unlocked and requires an allowed origin and fresh login to enroll',async()=>{
  const {run}=fixture();
  assert.equal((await run('status')).json.enabled,false);
  assert.equal((await run('status',{},'alice','https://invalid.example')).status,403);
  assert.equal((await run('begin',{purpose:'enable',minutes:5})).status,403);
  assert.equal((await run('recover',{code:''})).status,403);
});
test('server binds pending setup to its owner, purpose and expiry',async()=>{
  const {run,advance}=fixture();
  const idToken='test.'+Buffer.from(JSON.stringify({sub:'alice',auth_time:Date.now()/1000})).toString('base64url')+'.test';
  const {json}=await run('begin',{purpose:'enable',minutes:5,idToken});
  assert.equal(json.options.authenticatorSelection.userVerification,'required');
  assert.ok(json.code);
  assert.equal((await run('finish',{purpose:'unlock'})).status,409);
  assert.equal((await run('finish',{purpose:'enable'},'bob')).status,409);
  assert.equal((await run('finish',{purpose:'enable',response:{}})).status,403);
  advance();
  assert.equal((await run('finish',{purpose:'enable'})).status,409);
  assert.deepEqual((await run('status')).json,{enabled:false,minutes:5});
});

test('enabled accounts cannot replace the key and recovery revokes outstanding operations',async()=>{
  const {docs,run}=fixture();
  const code='1234567890abcdef'.repeat(2);
  const key={id:'dGVzdA',publicKey:'unused',counter:0,minutes:15,
    recovery:createHash('sha256').update(code).digest('hex')};
  docs.set(usagePath('alice')+'/security/dashboard',{data:{key},updateTime:1});
  assert.deepEqual((await run('status')).json,{enabled:true,minutes:15});
  assert.equal((await run('begin',{purpose:'enable',minutes:1})).status,409);
  assert.equal((await run('begin',{purpose:'timer',minutes:0})).status,403);
  const begin=await run('begin',{purpose:'disable'});
  assert.equal(begin.json.options.userVerification,'required');
  assert.equal((await run('finish',{purpose:'disable',response:{id:'another'}})).status,403);
  assert.equal((await run('recover',{code},'bob')).status,403);
  assert.equal((await run('recover',{code:'invalid'})).status,403);
  assert.equal((await run('status')).json.enabled,true);
  assert.equal((await run('recover',{code:code.match(/.{4}/g).join('-')})).json.enabled,false);
  assert.equal((await run('recover',{code})).status,403);
  assert.equal((await run('finish',{purpose:'disable'})).status,409);
});

test('locked account exports require a dedicated, origin-bound passkey before reading study records', async () => {
  const { accountAction } = await import('../ai-vercel/lib/account.js');
  const { db, docs, run } = fixture();
  const path = usagePath('alice')+'/security/dashboard';
  docs.set(path, {data:{key:{id:'YWJj',minutes:5}},updateTime:1});
  const reads = [], get = db.getDoc;
  db.getDoc = p => { reads.push(p); return get(p); };
  const download = (assertion, site=origin) => accountAction('account-export', {assertion}, {}, {
    db, origin:site, verify:async()=>({uid:'alice'})
  });
  assert.equal((await download(null, 'https://invalid.example')).status,403);
  await run('begin',{purpose:'unlock'});
  assert.equal((await download({id:'YWJj'})).status,409);
  const res = await download();
  assert.equal(res.status,403);
  assert.equal(res.json.error,'passkey_required');
  assert.equal(res.json.options.userVerification,'required');
  assert.equal(docs.get(path).data.pending.purpose,'export');
  assert.equal((await download({id:'wrong'})).status,403);
  docs.get(path).data.pending.expires=Date.now()-1;
  assert.equal((await download({id:'YWJj'})).status,409);
  assert.deepEqual([...new Set(reads)],[path]);
});
