import {modelFit,probeDevice,profiles,cpuIndex} from './local-ai-check.mjs?v=3';
import {localModels as models,clearModelCache} from './qwen-engine.mjs';

import {runReview,requestFeedback} from './hybrid-review.mjs';

const marker='unec-qwen-loaded-v1';
function cachedModel(){
  try{return models.indexOf(localStorage.getItem(marker));}catch{return -1;}
}
const tr=(az,en)=>typeof lang!=='undefined' && lang==='en'?en:az;
class QwenReview extends HTMLElement {
  connectedCallback(){
    const active=this.hasAttribute('draft'), offline=this.hasAttribute('offline');
    this.innerHTML=`<details>
      <summary>${tr('Cavaba ilkin rəy','Draft feedback')} <small>Beta</small></summary>
      ${offline?'':`<label>${tr('Rəy rejimi','Feedback mode')}
        <select data-source autocomplete="off">
          <option value="local">${tr('Cihazda','On device')} · Qwen</option>
          <option value="auto">${tr('Avtomatik','Automatic')} · Qwen / Groq</option>
          <option value="cloud">${tr('Bulud','Cloud')} · Groq</option>
        </select></label>`}
      <p class="review-policy"></p>
      ${active&&!offline?`<p>${tr('Sınaq cavabın seçilən rejimdən asılı olmayaraq serverdə saxlanılır və yekunda orada qiymətləndirilir.',
        'Exam drafts are saved and graded on the server regardless of feedback mode.')}</p>`:''}
      <p class="wp-muted">${tr('Model PDF-i görmür. Rəy səhv ola bilər və Dashboard balına təsir etmir.',
        'The model cannot see the PDF. Feedback can be wrong and does not affect your Dashboard score.')}</p>
      <div class="model-options"><label>${tr('Model və təxmini endirmə həcmi','Model and estimated download')}
        <select data-model>${profiles.map((m,i)=>`<option value="${i}">${m.name} · ~${i===1?'1.1 GB':'400 MB'}</option>`).join('')}</select>
      </label>
      <p class="wp-muted">${tr('WebGPU yoxdursa, CPU seç. CPU daha yavaş işləyir. İlk dəfə Wi-Fi ilə yüklə. Model faylları Hugging Face və GitHub-dan alınır və brauzerdə saxlanıla bilər.',
        'Choose CPU without WebGPU. CPU runs more slowly. Use Wi-Fi for the first load. Model files come from Hugging Face and GitHub and may be cached by your browser.')}</p>
      </div><div class="wp-actions">
        <button type="button" class="btn btn--secondary" data-act="load">${tr('Modeli yüklə','Load model')}</button>
        <button type="button" class="btn btn--secondary" data-act="stop"></button>
        <button type="button" class="btn btn--ghost" data-act="clear">${tr('Model keşini sil','Clear model cache')}</button>
      </div>
      <progress hidden max="1" aria-label="${tr('Model yüklənir','Loading model')}"></progress>
      ${active?'':`<label>${tr('Sual','Question')}<textarea rows="2" maxlength="600" autocomplete="off" spellcheck="false"></textarea></label>
        <label>${tr('Cavabın','Your answer')}<textarea rows="4" maxlength="4000" autocomplete="off" spellcheck="false"></textarea></label>`}
      <button type="button" class="btn btn--primary" data-act="review">${tr('Cihazda yoxla','Check on device')}</button>
      <div role="status"></div><p class="qwen-feedback" aria-live="polite"></p>
    </details>`;
    this.activeDraft=active;
    this.controls=new AbortController();
    const options={signal:this.controls.signal};
    const [question,answer]=this.querySelectorAll('textarea');
    this.question=active?document.getElementById(offline?'ow-question':'wp-question'):question;
    this.answer=active?document.getElementById(offline?'ow-answer':'wp-answer'):answer;
    this.statusNode=this.querySelector('[role=status]');
    this.feedback=this.querySelector('.qwen-feedback');
    this.offline=offline;
    this.source=this.querySelector('[data-source]');
    this.select=this.querySelector('[data-model]');
    if(!navigator.gpu)this.select.selectedIndex=cpuIndex;
    else if(cachedModel()>=0)this.select.selectedIndex=cachedModel();
    this.source?.addEventListener('change',()=>{
      this.feedback.textContent='';
      this.state(this.worker?'ready':'off','');
    },options);
    this.progress=this.querySelector('progress');
    this.addEventListener('click',event=>{
      const action=event.target.closest('button')?.dataset.act;
      if(action==='load')this.load();
      if(action==='review')this.review();
      if(action==='stop')this.stop(tr('Model dayandırıldı.','Model stopped.'));
      if(action==='clear')this.clearCache();
    },options);
    for(const field of [this.question,this.answer])field?.addEventListener('input',()=>{
      this.feedback.textContent='';
      if(this.phase==='review')this.stop(tr('Mətn dəyişdi. Yenidən yoxla.','Text changed. Check again.'));
      else if(this.phase==='ready'||this.phase==='off')this.statusNode.textContent='';
    },options);
    const reset=()=>{
      if(this.source)this.source.value='local';
      this.stop('');
      if(!active){this.question.value='';this.answer.value='';}
      this.querySelector('details').open=false;
    };
    for(const name of ['unec:ownerchange','pagehide','unec:routechange'])window.addEventListener(name,reset,options);
    this.state('off','');
  }
  disconnectedCallback(){
    this.controls?.abort();
    this.stop('');
  }
  get mode(){return this.offline?'local':this.source.value;}
  state(phase,message){
    this.phase=phase;
    this.statusNode.textContent=message;
    const idle=phase==='off',ready=phase==='ready',loading=phase==='load';
    const btn=key=>this.querySelector('[data-act="'+key+'"]');
    const cloud=this.mode==='cloud',auto=this.mode==='auto';
    this.querySelector('.review-policy').textContent=this.offline?
      tr('Oflayn məşq yalnız cihazdakı Qwen modelindən istifadə edir.','Offline practice only uses Qwen on this device.'):
      this.mode==='local'?tr('İlkin rəy üçün mətn cihazdan çıxmır. AI limiti sərf olunmur.',
        'Local feedback stays on your device and uses no AI allowance.'):
      (auto?tr('Əvvəlcə hazır və ya yaddaşdakı Qwen sınanır. Alınmasa, Groq işlədilir. ',
        'Uses loaded or cached Qwen first. If unavailable, switches to Groq. '):'')+
      tr('Groq sualı və cavabı alır. Uğurlu rəy gündəlik AI limitindən 1 sorğu istifadə edir.',
        'Groq receives the question and answer. A successful review uses one daily AI request.');
    if(this.source)this.source.disabled=!idle&&!ready;
    this.querySelector('.model-options').hidden=cloud;
    this.select.disabled=!idle;
    btn('load').hidden=!idle||cloud;
    btn('clear').hidden=!idle||cloud;
    btn('stop').hidden=idle||phase==='clear';
    btn('stop').textContent=ready?tr('Modeli bağla','Unload model'):tr('Ləğv et','Cancel');
    btn('review').textContent=cloud?tr('Groq ilə yoxla','Check with Groq'):auto?
      tr('Avtomatik yoxla','Check automatically'):tr('Cihazda yoxla','Check on device');
    btn('review').disabled=!ready&&(!idle||this.mode==='local');
    this.progress.hidden=!loading;
  }
  release(){
    this.worker?.terminate();
    this.worker=null;
  }
  stop(message){
    this.operation?.abort();
    this.release();
    this.feedback.textContent='';
    this.state('off',message);
  }
  async clearCache(){
    if(this.phase!=='off')return;
    this.state('clear',tr('Keş silinir…','Clearing cache…'));
    try{
      await clearModelCache(window.caches);
      localStorage.removeItem(marker);
      this.state('off',tr('Model keşi silindi.','Model cache cleared.'));
    }catch{this.state('off',tr('Keşi silmək mümkün olmadı.','Unable to clear cache.'));}
  }
  send(data,signal,timeout){
    signal.throwIfAborted();
    const worker=this.worker;
    return new Promise((resolve,reject)=>{
      const abort=()=>finish(Error('cancelled'));
      const timer=setTimeout(()=>finish(Error('timeout')),timeout);
      function finish(error,value){
        clearTimeout(timer);
        signal.removeEventListener('abort',abort);
        worker.onmessage=worker.onerror=null;
        if(error)reject(error);else resolve(value);
      }
      signal.addEventListener('abort',abort,{once:true});
      worker.onerror=()=>finish(Error('local_unavailable'));
      worker.onmessage=({data:reply})=>{
        if(reply.type==='progress'){
          this.progress.value=Math.max(0,Math.min(1,Number(reply.progress)||0));
        }else if(reply.type==='ready'&&data.action==='load')finish();
        else if(reply.type==='feedback'&&data.action==='review')finish(null,reply.feedback);
        else finish(Error(reply.reason||'local_unavailable'));
      };
      try{worker.postMessage(data);}catch(error){finish(error);}
    });
  }
  async startWorker(index,cacheOnly,signal){
    const device=await probeDevice(navigator,window.isSecureContext,6000,profiles[index].cpu);
    signal.throwIfAborted();
    if(device.gpu==='insecure')throw Error('insecure');
    if(!device.wasm||typeof Worker==='undefined')throw Error('runtime');
    if(profiles[index].cpu){
      if(!device.cpu)throw Error('runtime');
    }else if(device.gpu!=='passed'){
      if(!device.cpu)throw Error('runtime');
      this.select.selectedIndex=cpuIndex;
      throw Error('gpu');
    }
    if(modelFit(cacheOnly?{...device,space:null}:device,profiles[index])==='low')throw Error('low');
    this.statusNode.textContent=tr('Qwen hazırlanır…','Preparing Qwen…');
    this.worker=new Worker(new URL('./qwen-worker.mjs',import.meta.url),{type:'module'});
    await this.send({action:'load',model:models[index],cacheOnly},signal,cacheOnly?30000:600000);
    signal.throwIfAborted();
    try{localStorage.setItem(marker,models[index]);}catch{}
  }
  async load(){
    if(this.phase!=='off')return;
    this.progress.removeAttribute('value');
    this.state('load',tr('Cihaz yoxlanılır…','Checking device…'));
    const {signal}=this.operation=new AbortController();
    try{
      await this.startWorker(this.select.selectedIndex,this.offline||!navigator.onLine,signal);
      if(!signal.aborted)this.state('ready',tr('Model hazırdır.','Model ready.'));
    }catch(e){
      if(!signal.aborted)this.stop(this.errorText(e));
    }
  }
  errorText(error){
    const errors={
      gpu:['WebGPU yoxlaması keçmədi. CPU seçildi. Başlamaq üçün “Modeli yüklə” düyməsinə bas.','WebGPU check failed. CPU selected. Press Load model to start.'],
      runtime:['Brauzerdə lokal model üçün lazımi dəstək yoxdur. Brauzeri və ya Android System WebView-i yenilə.','Missing local runtime support. Update the browser or Android System WebView.'],
      insecure:['Saytı HTTPS ilə aç.','Open the site over HTTPS.'],
      not_cached:['Model yaddaşda yoxdur. İnternetə qoşulub modeli yüklə.','Model not cached. Connect and load it first.'],
      download_failed:['Model endirilmədi. İnternet bağlantısını yoxla.','Model download failed. Check your connection.'],
      low:['RAM və ya yaddaş kifayət etmir.','Insufficient RAM or storage.'],
      offline:['İnternet yoxdur. Cihazda yoxlamanı seç.','Offline. Try on-device feedback.'],
      quota_exceeded:['Gündəlik AI limiti bitdi. Qwen ilə cihazda yoxlaya bilərsən.','AI quota reached. Try Qwen on device.'],
      too_fast:['Bir neçə saniyə sonra yenidən yoxla.','Try again in a few seconds.'],
      login_required:['Yenidən daxil ol.','Sign in again.'],
      local_unavailable:['Qwen işləmədi. Modelin yükləndiyini və cihazın uyğunluğunu yoxla.','Qwen unavailable. Check the model download and device compatibility.']
    };
    return tr(...(errors[error.message]||['Rəy alınmadı. Yenidən cəhd et.','Feedback unavailable. Please try again.']));
  }
  async review(){
    if(!['ready','off'].includes(this.phase))return;
    const question=this.activeDraft?this.question.textContent:this.question.value;
    const answer=this.answer.value;
    if(!question.trim()||!answer.trim()){
      this.statusNode.textContent=tr('Sualı və cavabı doldur.','Enter a question and an answer.');
      return;
    }
    const owner=window.getCurrentUser?.(),mode=this.mode;
    const draft={question,answer,lang:tr('az','en')};
    const {signal}=this.operation=new AbortController();
    const index=cachedModel();
    this.feedback.textContent='';
    this.state('review',tr('Qwen yoxlayır…','Checking with Qwen…'));
    try{
      const result=await runReview({
        mode,offline:this.offline,online:()=>navigator.onLine,signal,
        localAvailable:!!this.worker||index>=0,
        local:async()=>{
          try{
            if(!this.worker){
              this.select.selectedIndex=index;
              await this.startWorker(index,true,signal);
            }
            return await this.send({action:'review',...draft},signal,this.select.selectedIndex===cpuIndex?300000:120000);
          }catch(error){
            if(!signal.aborted)this.release();
            throw error;
          }
        },
        cloud:()=>{
          this.statusNode.textContent=tr('Groq yoxlayır…','Checking with Groq…');
          return requestFeedback(draft,owner,signal);
        }
      });
      if(signal.aborted)return;
      const label=result.source==='cloud'?'Groq · '+tr('Qalan AI sorğusu','AI requests left')+' '+result.remaining:
        tr('Qwen · Cihazda','Qwen · On device');
      this.state(this.worker?'ready':'off',label);
      this.feedback.textContent=result.feedback;
    }catch(e){
      if(!signal.aborted)this.state(this.worker?'ready':'off',this.errorText(e));
    }
  }
}
customElements.define('qwen-review',QwenReview);
