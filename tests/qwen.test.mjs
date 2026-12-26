import test from 'node:test';
import assert from 'node:assert/strict';
import {review,models,clearModelCache} from '../scripts/qwen-engine.mjs';
import {prebuiltAppConfig} from '../vendor/web-llm-0.2.89/webllm.mjs';

test('both local model identifiers are available in the bundled WebLLM version',()=>{
  assert.equal(models.length,2);
  for(const id of models){
    const record=prebuiltAppConfig.model_list.find(row=>row.model_id===id);
    assert.ok(record.model.startsWith('https://huggingface.co/mlc-ai/'));
    assert.ok(record.model_lib.endsWith('webgpu.wasm'));
  }
});

test('feedback uses the current draft only and resets chat even on failure',async()=>{
  let resets=0, sent;
  const engine={resetChat:async()=>resets++,chat:{completions:{create:async body=>{
    sent=body;
    return {choices:[{message:{content:'  Add one example.  '}}]};
  }}}};
  const input={question:'What is demand?',answer:'Demand is…',lang:'az',idToken:'secret',score:10};
  assert.equal(await review(engine,input),'Add one example.');
  assert.equal(resets,1);
  assert.match(sent.messages[0].content,/Azerbaijani/);
  assert.deepEqual(JSON.parse(sent.messages[1].content),{question:input.question,answer:input.answer});
  engine.chat.completions.create=async()=>{throw Error('lost')};
  await assert.rejects(review(engine,input));
  assert.equal(resets,2);
  for(const answer of [' ','x'.repeat(4001)])await assert.rejects(review(engine,{...input,answer}));
  assert.equal(resets,2);
});

test('removing models leaves site and PDF caches intact',async()=>{
  const removed=[];
  await clearModelCache({keys:async()=>['unec-static-1','webllm/model','webllm/config','webllm/wasm','pdf'],delete:async k=>removed.push(k)});
  assert.deepEqual(removed.sort(),['webllm/config','webllm/model','webllm/wasm']);
});
