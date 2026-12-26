import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('switching accounts while export is pending stops local reads and download', async () => {
  let user = {uid:'alice',getIdToken:async()=> 'fixture'};
  let reads = 0, downloads = 0;
  const window = new EventTarget(), document = new EventTarget();
  window.UNEC = {toast(){}};
  window.UNECStudy = {owns:()=>true,keys:[]};
  const button = {disabled:false};
  const click = new Event('click');
  const response = Promise.withResolvers();
  const requested = Promise.withResolvers();
  document.closest = selector => selector === '#accountExport' ? button : null;
  document.createElement = () => ({click(){downloads++;}});
  vm.runInNewContext(readFileSync('scripts/account.js','utf8'),{
    window,document,lang:'az',getCurrentUser:()=>user,
    UNECLearning:{key:k=>k},localStorage:{getItem(){reads++;return null;}},
    fetch:()=>{requested.resolve();return response.promise;},
    Blob,URL,setTimeout:fn=>fn()
  });
  document.dispatchEvent(click);
  await requested.promise;
  user = {uid:'bob'};
  response.resolve({ok:true,json:async()=>({account:{uid:'alice'}})});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(button.disabled,false);
  assert.equal(reads,0);
  assert.equal(downloads,0);
});
