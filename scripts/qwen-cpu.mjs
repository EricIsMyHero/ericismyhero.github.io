import {Wllama} from '../vendor/wllama-2.3.7/wllama.mjs';
import {loadCpuModel} from './qwen-engine.mjs';

export async function createCpuEngine(cacheOnly){
  const wasm=new URL('../vendor/wllama-2.3.7/wllama.wasm',import.meta.url);
  const runtime=new Wllama({'single-thread/wllama.wasm':wasm.href},{
    suppressNativeLog:true,logger:{debug(){},log(){},warn(){},error(){}}
  });
  const blob=await loadCpuModel(self.caches,cacheOnly,self.fetch.bind(self));
  await runtime.loadModel([blob],{n_threads:1,n_ctx:4096,n_batch:128});
  // Share the same bounded prompt, validation and reset path as WebLLM.
  return {
    resetChat:()=>runtime.kvClear(),
    chat:{completions:{async create({messages,temperature,max_tokens}){
      const content=await runtime.createChatCompletion(messages,{
        sampling:{temp:temperature},nPredict:max_tokens,useCache:false
      });
      return {choices:[{message:{content}}]};
    }}}
  };
}
