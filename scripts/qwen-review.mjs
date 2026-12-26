import {modelFit,probeDevice,profiles} from './local-ai-check.mjs?v=2';
import {models,clearModelCache} from './qwen-engine.mjs';

const tr=(az,en)=>typeof lang!=='undefined' && lang==='en'?en:az;
class QwenReview extends HTMLElement {
  connectedCallback(){
    const active=this.hasAttribute('draft'), offline=this.hasAttribute('offline');
    this.innerHTML=`<details>
      <summary>Qwen · ${tr('Cihazda ilkin rəy','On-device feedback')} <small>Beta</small></summary>
      <p>${offline?tr('Yalnız əvvəlcədən yüklənmiş model internetsiz işləyə bilər. Cavabın cihazda qalır.',
        'Offline feedback requires a previously loaded model. Your answer stays on this device.'):active?tr('Rəy bu cihazda hazırlanır. Sınaq cavabın həmişəki kimi serverdə saxlanılır və yekunda orada qiymətləndirilir.',
        'Feedback runs here. Your exam draft is still saved and graded on the server.'):
        tr('Sual və cavab yalnız bu cihazda işlənir. Sınaq başlamır, gündəlik limit sərf olunmur.',
        'Your question and answer stay on this device. This does not start an exam or use your daily allowance.')}</p>
      <p class="wp-muted">${tr('Model PDF-i görmür. Rəy səhv ola bilər və Dashboard balına təsir etmir.',
        'The model cannot see the PDF. Feedback can be wrong and does not affect your Dashboard score.')}</p>
      <label>${tr('Model və təxmini endirmə həcmi','Model and estimated download')}
        <select>${profiles.map((m,i)=>`<option value="${i}">${m.name} · ~${i?'1.1 GB':'400 MB'}</option>`).join('')}</select>
      </label>
      <p class="wp-muted">${tr('İlk dəfə Wi-Fi ilə yüklə. Model faylları Hugging Face və GitHub-dan alınır və brauzerdə saxlanıla bilər.',
        'Use Wi-Fi for the first load. Model files come from Hugging Face and GitHub and may be cached by your browser.')}</p>
      <div class="wp-actions">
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
    this.select=this.querySelector('select');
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
      this.revised=true;
    },options);
    const reset=()=>{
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
  state(phase,message){
    clearTimeout(this.timer);
    this.phase=phase;
    this.statusNode.textContent=message;
    const idle=phase==='off',ready=phase==='ready',loading=phase==='load';
    const btn=key=>this.querySelector('[data-act="'+key+'"]');
    this.select.disabled=!idle;
    btn('load').hidden=!idle;
    btn('clear').hidden=!idle;
    btn('stop').hidden=idle||phase==='clear';
    btn('stop').textContent=ready?tr('Modeli bağla','Unload model'):tr('Ləğv et','Cancel');
    btn('review').disabled=!ready;
    this.progress.hidden=!loading;
    if(loading||phase==='review'){
      this.timer=setTimeout(()=>this.stop(tr('Vaxt bitdi. Yenidən cəhd et.','Timed out. Try again.')),loading?600000:120000);
    }
  }
  stop(message){
    this.worker?.terminate();
    this.worker=null;
    this.feedback.textContent='';
    this.state('off',message);
  }
  async clearCache(){
    if(this.phase!=='off')return;
    this.state('clear',tr('Keş silinir…','Clearing cache…'));
    try{
      await clearModelCache(window.caches);
      this.state('off',tr('Model keşi silindi.','Model cache cleared.'));
    }catch{this.state('off',tr('Keşi silmək mümkün olmadı.','Unable to clear cache.'));}
  }
  async load(){
    if(this.phase!=='off')return;
    const index=Number(this.select.value);
    this.progress.removeAttribute('value');
    this.state('load',tr('Cihaz yoxlanılır…','Checking device…'));
    const fail=()=>this.stop(tr('Model açılmadı. Bağlantını və yaddaşı yoxla və ya daha kiçik modeli seç.',
      'Model unavailable. Check connectivity and memory or choose a smaller model.'));
    const attempt=this.attempt=Symbol();
    try{
      const device=await probeDevice(navigator,window.isSecureContext);
      if(this.phase!=='load'||this.attempt!==attempt||!this.isConnected)return;
      if(device.gpu!=='passed'||!device.wasm||typeof Worker==='undefined'){
        return this.stop(tr('Bu brauzerdə WebGPU yoxlaması keçmədi. Model endirilmədi.',
          'WebGPU check failed in this browser. Nothing downloaded.'));
      }
      if(modelFit(device,profiles[index])==='low'){
        return this.stop(tr('Bu model üçün RAM və ya brauzer yaddaşı azdır.','Insufficient RAM or browser storage for this model.'));
      }
      this.statusNode.textContent=tr('Model hazırlanır…','Preparing model…');
      const worker=this.worker=new Worker(new URL('./qwen-worker.mjs',import.meta.url),{type:'module'});
      worker.onerror=()=>{if(this.worker===worker)fail();};
      worker.onmessage=({data})=>{
        if(this.worker!==worker)return;
        if(data.type==='progress'){
          this.progress.value=Math.max(0,Math.min(1,Number(data.progress)||0));
        }else if(data.type==='ready'){
          this.state('ready',tr('Model hazırdır.','Model ready.'));
        }else if(data.type==='feedback'){
          this.state('ready',this.revised?tr('Mətn dəyişdi. Yenidən yoxla.','Text changed. Check again.'):tr('İlkin rəy','Draft feedback'));
          if(!this.revised)this.feedback.textContent=data.feedback;
        }else if(this.phase==='review'){
          this.stop(tr('Rəy alınmadı. Daha qısa cavabla yenidən yoxla.','Feedback failed. Retry with a shorter answer.'));
        }else fail();
      };
      worker.postMessage({action:'load',model:models[index]});
    }catch{if(this.phase==='load'&&this.attempt===attempt)fail();}
  }
  review(){
    if(this.phase!=='ready')return;
    const question=this.activeDraft?this.question.textContent:this.question.value;
    const answer=this.answer.value;
    if(!question.trim()||!answer.trim()){
      this.statusNode.textContent=tr('Sualı və cavabı doldur.','Enter a question and an answer.');
      return;
    }
    this.revised=false;
    this.feedback.textContent='';
    this.state('review',tr('Cavab cihazda yoxlanılır…','Checking on your device…'));
    this.worker.postMessage({action:'review',question,answer,lang:tr('az','en')});
  }
}
customElements.define('qwen-review',QwenReview);
