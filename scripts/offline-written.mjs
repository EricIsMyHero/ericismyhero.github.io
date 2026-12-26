// A device-only practice copy never participates in the server exam protocol.
export const period=20*60*1000;
export function begin({name,questions},now){
  return {name,questions,index:0,deadline:now+period,answers:questions.map(()=>'')};
}
export function advance(run,now,next=false){
  const before=run.index;
  if(next && now<run.deadline && run.index<run.questions.length){
    run.index++;
    run.deadline=now+period;
  }
  while(run.index<run.questions.length && now>=run.deadline){
    run.index++;
    run.deadline+=period;
  }
  return before!==run.index;
}

const encoder=new TextEncoder();
const encode=bytes=>{
  let text='';
  for(const byte of bytes)text+=String.fromCharCode(byte);
  return btoa(text);
};
const decode=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
export async function prepare(password,owner,salt=crypto.getRandomValues(new Uint8Array(16))){
  const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},base,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  return {key,salt,additionalData:encoder.encode('offline-written-v1:'+owner)};
}
export async function seal({key,salt,additionalData},run){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData},key,encoder.encode(JSON.stringify(run)));
  return JSON.stringify([encode(salt),encode(iv),encode(new Uint8Array(data))]);
}
export async function unlock(raw,password,owner){
  const [salt,iv,data]=JSON.parse(raw);
  const secret=await prepare(password,owner,decode(salt));
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:secret.additionalData},secret.key,decode(data));
  return {secret,run:JSON.parse(new TextDecoder().decode(plain))};
}

const prefix='offline-written-v1:';
const tr=(az,en)=>typeof lang!=='undefined'&&lang==='en'?en:az;
const esc=s=>window.UNEC.esc(String(s));
const uid=()=>window.getCurrentUser?.()?.uid;
const button=(action,label,primary=false)=>`<button type="button" class="btn btn--${primary?'primary':'secondary'}" data-local="${action}">${label}</button>`;
const title=()=>tr('Oflayn yazılı məşq','Offline written practice');
const info=()=>tr('Hər suala 20 dəqiqə verilir. Cavablar bu cihazda qalır. Məşq gündəlik limitə və Dashboard balına təsir etmir.',
  'You have 20 minutes per question. Answers stay on this device. Practice uses no daily allowance and does not affect Dashboard scores.');

function install(root){
  let version=0,session=null,pending=null,busy=false;
  const find=s=>root.querySelector(s);
  const onTests=()=>window.UNEC?.route?.tab==='tests';
  const active=()=>session?.run.deadline && session.run.index<session.run.questions.length;
  const msg=s=>{if(find('#ow-status'))find('#ow-status').textContent=s;};
  function close(){
    version++;
    session=pending=null;
    busy=false;
    render();
  }
  function copies(){
    try{
      const id=uid();
      if(id)return localStorage.getItem(prefix+id)?[id]:[];
      if(navigator.onLine)return [];
      return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort().map(k=>k.slice(prefix.length));
    }catch{return [];}
  }
  // Each save snapshots the current answer before yielding. Ignore older
  // completions and refuse to overwrite a newer copy from a different tab.
  async function save(s){
    const seq=++s.seq;
    msg(tr('Saxlanılır…','Saving…'));
    try{
      const raw=await seal(s.secret,s.run);
      if(s.seq!==seq)return;
      const k=prefix+s.owner;
      if(localStorage.getItem(k)!==s.raw)throw Error('conflict');
      localStorage.setItem(k,raw);
      s.raw=raw;
      if(s===session){
        if(!navigator.serviceWorker?.controller)msg(tr('Cihazda saxlanıldı. Səhifəni oflayn açmaq üçün internet varkən yenilə.',
          'Saved on device. Reload while online before opening offline.'));
        else msg(tr('Cihazda saxlanıldı','Saved on device'));
      }
    }catch{
      if(s===session && seq===s.seq)msg(tr('Saxlanmadı. Başqa pəncərəni və yaddaşı yoxla. Cavablarını köçür.',
        'Not saved. Check other tabs and storage. Copy your answers.'));
    }
  }
  function tick(){
    if(!active())return;
    const now=Date.now(),r=session.run;
    if(advance(r,now)){render();save(session);return;}
    const clock=find('[role=timer]');
    const seconds=Math.ceil((r.deadline-now)/1000);
    if(clock)clock.textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function render(){
    const ids=copies();
    root.toggleAttribute('data-open',!!(pending||session));
    root.hidden=!onTests()||(!session&&!pending&&!ids.length);
    if(root.hidden){root.replaceChildren();return;}
    const r=session?.run;
    let html='';
    if(!r){
      const creating=!!pending;
      const select=ids.length>1&&!creating?`<select aria-label="${title()}">${ids.map((_,i)=>`<option value="${i}">${tr('Nüsxə','Copy')} ${i+1}</option>`).join('')}</select>`:'';
      html=`<details ${creating||!navigator.onLine?'open':''}><summary>${title()}</summary>
        <p>${info()}</p>${select}
        <label>${tr('Oflayn parol','Offline password')}<input type="password" autocomplete="off" maxlength="128"></label>
        ${creating?`<p class="wp-muted">${tr('Ən azı 8 simvol seç. Hesab parolunu işlətmə. Parol bərpa olunmur. Brauzer məlumatlarını silsən, nüsxə də silinəcək.',
          'Use at least 8 characters, different from your account password. It cannot be recovered. Clearing browser data deletes your copy.')}</p>`:''}
        <div class="wp-actions">${creating?button('prepare',tr('Şifrələ və saxla','Encrypt and save'),true)+button('cancel',tr('Ləğv et','Cancel')):
          button('unlock',tr('Nüsxəni aç','Open copy'),true)+(uid()?button('delete',tr('Sil','Delete')):'')}</div></details>`;
    }else{
      const count=r.questions.length, i=r.index;
      html=`<h2>${title()}</h2><p class="wp-muted">${esc(r.name)}</p>`;
      if(!r.deadline){
        html+=`<p>${count} ${tr('sual','questions')} · ${info()}</p>${button('start',tr('Oflayn başla','Start offline'),true)}`;
      }else if(active()){
        html+=`<div class="wp-top"><strong>${i+1} / ${count}</strong><span class="wp-clock" role="timer"></span></div>
          <h3 id="ow-question">${esc(r.questions[i].title)}</h3>
          <textarea id="ow-answer" aria-labelledby="ow-question" maxlength="4000" autocomplete="off" spellcheck="false">${esc(r.answers[i])}</textarea>
          <details id="ow-local" hidden><summary></summary><div></div></details>
          <qwen-review draft offline></qwen-review>
          <div class="wp-actions">${button('next',i+1===count?tr('Bitir','Finish'):tr('Növbəti sual','Next question'),true)}</div>`;
      }else{
        const answered=r.answers.filter(a=>a.trim()).length;
        html+=`<h3>${tr('Cavablandırılıb','Answered')} · ${answered} / ${count}</h3>
          ${r.questions.map((q,j)=>`<details><summary>${j+1}. ${esc(q.title)}</summary><p class="wp-answer">${esc(r.answers[j]||tr('Cavab yoxdur','Unanswered'))}</p>
          <small>${tr('Səhifə','Page')} ${Number(q.page)||1}</small></details>`).join('')}
          ${button('repeat',tr('Təkrar məşq','Try again'))}`;
      }
      html+=`<div class="wp-actions">${button('close',tr('Kilidlə','Lock'))}${button('delete',tr('Sil','Delete'))}</div>`;
    }
    root.innerHTML=`<section class="wp-card">${html}<p id="ow-status" role="status"></p></section>`;
    if(active()){
      window.WrittenPractice?.attachDraftHints('ow');
      tick();
    }
  }
  async function openCopy(action){
    const creating=action==='prepare', request=pending;
    const owner=creating?uid():copies()[Number(find('select')?.value||0)];
    const input=find('input'),password=input.value;
    if(!owner||!password||(creating&&password.length<8)){
      msg(tr('Oflayn parolu yoxla.','Check your offline password.'));return;
    }
    const id=++version;
    busy=true;
    input.value='';
    msg(tr('Hazırlanır…','Preparing…'));
    try{
      const raw=localStorage.getItem(prefix+owner);
      let data;
      if(creating){
        if(raw&&!confirm(tr('Əvvəlki nüsxə və cavablar silinsin?','Replace your previous copy and answers?'))){msg('');return;}
        const secret=await prepare(password,owner);
        if(id!==version)return;
        const pack=await request();
        if(!pack.ok)throw Error('pack');
        data={secret,run:{name:pack.name,questions:pack.questions}};
      }else data=await unlock(raw,password,owner);
      if(id!==version)return;
      pending=null;
      session={...data,owner,raw,seq:0};
      render();
      if(creating)await save(session);
    }catch{
      if(id===version)msg(creating?tr('Nüsxə hazırlanmadı. Bağlantını və PDF-dəki sual sayını yoxla.','Could not prepare the copy. Check connectivity and question count.'):
        tr('Parol yanlışdır və ya nüsxə zədələnib.','Incorrect password or damaged copy.'));
    }finally{if(id===version)busy=false;}
  }
  root.addEventListener('input',e=>{
    if(e.target.id!=='ow-answer'||!active())return;
    if(Date.now()>=session.run.deadline){tick();return;}
    session.run.answers[session.run.index]=e.target.value;
    save(session);
  });
  root.addEventListener('click',e=>{
    const action=e.target.closest('[data-local]')?.dataset.local;
    if(!action||busy)return;
    if(action==='cancel'||action==='close')return close();
    if(action==='delete'){
      if(confirm(tr('Oflayn nüsxə və cavablar silinsin?','Delete offline copy and answers?'))){
        const owner=session?.owner||uid();
        try{
          const k=prefix+owner;
          if(session && localStorage.getItem(k)!==session.raw)throw Error('changed');
          localStorage.removeItem(k);
          if(session)session.seq++;
        }catch{msg(tr('Nüsxəni silmək mümkün olmadı.','Could not delete the copy.'));return;}
        close();
      }
      return;
    }
    if(action==='unlock'||action==='prepare')return openCopy(action);
    if(!session)return;
    if(action==='repeat'&&!confirm(tr('Əvvəlki cavablar silinsin?','Clear previous answers?')))return;
    if(action==='next')advance(session.run,Date.now(),true);
    else session.run=begin(session.run,Date.now());
    render();
    root.scrollIntoView({block:'start'});
    save(session);
  });
  window.OfflineWritten={prepare(request){
    if(session&&!confirm(tr('Cari məşqi kilidləyib yeni nüsxə hazırlayaq?','Lock current practice to prepare another copy?')))return;
    close();
    pending=request;
    render();
    root.scrollIntoView({block:'center'});
    find('input').focus({preventScroll:true});
  }};
  window.addEventListener('unec:routechange',close);
  window.addEventListener('unec:ownerchange',close);
  window.addEventListener('unec:langchange',render);
  window.addEventListener('pagehide',close);
  window.addEventListener('pageshow',e=>{if(e.persisted)close();});
  window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith(prefix))close();});
  for(const event of ['online','offline'])window.addEventListener(event,()=>{if(!session&&!pending)render();});
  document.addEventListener('visibilitychange',tick);
  setInterval(tick,1000);
  render();
}
if(typeof document!=='undefined')install(document.getElementById('offline-written'));
