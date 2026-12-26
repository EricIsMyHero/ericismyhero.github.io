import {models,review} from './qwen-engine.mjs';

let engine, loading=false;
self.onmessage=async ({data})=>{
  try {
    if(data.action==='load' && !engine && !loading && models.includes(data.model)){
      loading=true;
      if(data.cacheOnly){
        // WebLLM populates CacheStorage with Cache.add, independently of fetch.
        // This worker lives only for this model. Never refill missing shards here.
        const blocked=async()=>{throw Error('not_cached');};
        self.fetch=blocked;
        self.Cache.prototype.add=blocked;
        self.Cache.prototype.addAll=blocked;
      }
      const {CreateMLCEngine}=await import('../vendor/web-llm-0.2.89/webllm.mjs');
      engine=await CreateMLCEngine(data.model,{
        logLevel:'SILENT',
        initProgressCallback:({progress})=>postMessage({type:'progress',progress})
      });
      // Only accept draft text after initialization. No inference-time fetches.
      self.fetch=async()=>{throw Error('network_disabled');};
      postMessage({type:'ready'});
    }else if(data.action==='review' && engine){
      const feedback=await review(engine,data);
      postMessage({type:'feedback',feedback});
    }
  } catch {
    postMessage({type:'error'});
  }
};
