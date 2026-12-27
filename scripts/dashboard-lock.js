// A voluntary screen lock. Never persist an unlocked state or a recovery code.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const view=$('dash-user-view'), gate=$('dash-gate'), guest=$('dash-guest-view');
  const panel=$('dash-security'), settings=$('dash-security-options');
  const tr=(az,en)=>lang==='en'?en:az;
  const onPage=()=>window.UNEC?.route?.tab==='dashboard';
  const supported=()=>window.PublicKeyCredential?.parseCreationOptionsFromJSON &&
    PublicKeyCredential.parseRequestOptionsFromJSON && PublicKeyCredential.prototype.toJSON;
  const channel=window.BroadcastChannel?new BroadcastChannel('unec-dashboard-lock'):null;
  let owner='', open=false, enabled=false, minutes=5, generation=0, timer, deadline=0;
  let setup=null, busy=false, controller, showSettings=false;
  const allowed=()=>open && onPage() && owner===getCurrentUser()?.uid && (!enabled || Date.now()<deadline);
  const button=(action,title,style='primary')=>
    `<button type="button" class="btn btn--${style}" data-operation="${action}">${title}</button>`;
  const unavailable=()=>tr('Bu brauzer giriş açarını dəstəkləmir. Brauzeri yenilə.','Update your browser to use passkeys.');
  const recovery=()=>tr('Bərpa kodu','Recovery code');
  const title=()=>tr('Dashboard kilidi','Dashboard lock');

  function conceal(){
    generation++;
    controller?.abort();
    clearTimeout(timer);
    busy=open=false;
    setup=null;
    view.hidden=view.inert=true;
    panel.open=false;
    settings.replaceChildren();
    gate.hidden=true;
    gate.replaceChildren();
    window.UNECWrapped?.close();
    window.StudentProfile?.closeEditor();
    $('dash-badge-detail')?.close();
    $('dash-profile-edit')?.classList.add('hidden');
    $('dash-profile-facts')?.classList.remove('hidden');
    $('quizResultsOverlay')?.classList.add('hidden');
    $('quiz-results-body')?.replaceChildren();
    $('dash-recent-quizzes')?.replaceChildren();
  }
  function lock(){
    conceal();
    if(onPage() && owner && owner===getCurrentUser()?.uid){
      controller=new AbortController();
      showLock();
    }
  }
  function touch(){
    if(!open||!enabled)return;
    if(Date.now()>=deadline)return lock();
    deadline=Date.now()+minutes*60000;
    clearTimeout(timer);
    timer=setTimeout(lock,minutes*60000);
  }
  function showLock(error=false){
    gate.hidden=false;
    gate.innerHTML=`<span class="dash-login-prompt-icon">${UNEC.ic('lock')}</span><h2>${title()}</h2>
      ${error?`<p>${tr('Kilid yoxlanmadı. İnternet bağlantını yoxla.','Unable to check the lock. Check your connection.')}</p>
        ${button('retry',tr('Yenidən yoxla','Retry'))}`:
        `<p>${supported()?tr('Profilini və sınaq nəticələrini görmək üçün cihazında girişi təsdiqlə.','Verify on your device to see your profile and results.'):unavailable()}</p>
        ${supported()?button('unlock',tr('Kilidi aç','Unlock')):''}
        <details><summary>${tr('Açara çıxışın yoxdur?','Lost access to your passkey?')}</summary>
          <label>${recovery()}<input id="dash-recovery" autocomplete="off" spellcheck="false" maxlength="80"></label>
          ${button('recover',tr('Kodla kilidi söndür','Disable lock with code'),'secondary')}
        </details>`}
      <p role="status"></p>${button('logout',tr('Çıxış','Sign out'),'ghost')}`;
  }
  function options(){
    const toggle=panel.querySelector('summary');
    const status=enabled?tr('Kilid açılıb','Unlocked'):tr('Kilid aktiv deyil','Lock disabled');
    toggle.title=title()+' · '+status;
    toggle.setAttribute('aria-label',toggle.title);
    toggle.dataset.unlocked=String(enabled && open);
    toggle.querySelector('use').setAttribute('href',enabled && open?'#i-unlock':'#i-lock');
    const delay=`<label>${tr('Fəaliyyətsiz qaldıqda kilidlə','Lock after inactivity')}
      <select id="dash-delay">${[1,5,15].map(n=>`<option value="${n}" ${minutes===n?'selected':''}>${n} ${tr('dəqiqə','min')}</option>`).join('')}</select></label>`;
    let content;
    if(setup){
      content=`<p>${tr('Açarını itirsən, kilidi bu birdəfəlik kodla söndürə bilərsən. Kodu təhlükəsiz yerdə saxla.','Save this one-time code in a safe place. It can disable the lock if you lose your key.')}</p>
        <code>${setup.code.match(/.{4}/g).join('-')}</code>
        <label><input type="checkbox" id="dash-saved"> ${tr('Kodu saxladım','I saved the code')}</label>
        ${button('register',tr('Giriş açarı yarat','Create passkey'))}
        ${button('cancel',tr('Ləğv et','Cancel'),'secondary')}`;
    }else if(enabled){
      content=`<p>${tr('Dashboard-dan çıxanda və ya tətbiq arxa plana keçəndə kilid dərhal bağlanır.','Leaving Dashboard or switching apps locks it immediately.')}</p>
        ${button('lock',tr('İndi kilidlə','Lock now'))}${delay}
        ${button('timer',tr('Müddəti yadda saxla','Save timer'),'secondary')}
        ${button('disable',tr('Kilidi söndür','Disable lock'),'ghost')}`;
    }else{
      content=`<p>${tr('Bu hesabın Dashboard ekranını bütün cihazlarda barmaq izi, üz tanıma və ya ekran kilidi ilə qoru. Digər bölmələr açıq qalır.','Protect this account’s Dashboard on all devices with fingerprint, face or screen lock. Other sections remain accessible.')}</p>
        ${supported()?delay+button('enable',tr('Kilidi aktivləşdir','Enable lock')):`<p>${unavailable()}</p>`}`;
    }
    settings.innerHTML='<strong>'+title()+' · '+(enabled?tr('Aktiv','On'):tr('Sönülü','Off'))+'</strong>'+content+'<p role="status"></p>';
    if(setup){
      const register=settings.querySelector('[data-operation="register"]');
      register.disabled=true;
      $('dash-saved').onchange=e=>{register.disabled=!e.target.checked;};
    }
  }
  function reveal(state){
    setup=null;
    enabled=state.enabled;
    minutes=state.minutes;
    open=true;
    deadline=Date.now()+minutes*60000;
    touch();
    gate.hidden=true;
    gate.replaceChildren();
    options();
    renderDashboard();
    view.hidden=view.inert=false;
    if(showSettings)focusSettings();
  }

  async function request(action,body,signal){
    const user=getCurrentUser();
    if(user?.uid!==owner||signal.aborted)throw new Error('stale');
    const idToken=await user.getIdToken();
    const response=await fetch('https://ericismyhero-github-io.vercel.app/api/ask',{
      method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
      body:JSON.stringify({action:'dashboard-'+action,idToken,...body})
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error);
    if(['finish','recover','status'].includes(action) &&
      (typeof data.enabled!=='boolean'||![1,5,15].includes(data.minutes)))throw new Error('invalid');
    return data;
  }
  async function enter(){
    conceal();
    owner=getCurrentUser()?.uid||'';
    guest.hidden=!!owner;
    if(!owner||!onPage()||document.hidden)return;
    const seq=generation;
    controller=new AbortController();
    gate.hidden=false;
    gate.textContent=tr('Kilid yoxlanır…','Checking lock…');
    try{
      const state=await request('status',{},controller.signal);
      if(seq!==generation)return;
      enabled=state.enabled;
      if(enabled)showLock();else reveal(state);
    }catch{if(seq===generation)showLock(true);}
  }
  async function operate(event){
    const action=event.target.closest('[data-operation]')?.dataset.operation;
    if(!action||busy)return;
    if(action==='retry')return enter();
    if(action==='logout')return signOut();
    if(action==='lock')return lock();
    if(action==='cancel'){setup=null;options();return;}
    if(action==='register'&&!$('dash-saved')?.checked)return;
    const seq=generation, signal=controller.signal;
    const message=(open?settings:gate).querySelector('[role=status]');
    const purpose=action==='register'?'enable':action;
    const control=event.target.closest('button');
    busy=control.disabled=true;
    message.textContent=tr('Təsdiq gözlənilir…','Waiting for verification…');
    try{
      let state;
      if(action==='recover'){
        state=await request('recover',{code:$('dash-recovery').value},signal);
      }else{
        const begin=setup||await request('begin',{purpose,minutes:Number($('dash-delay')?.value)},signal);
        if(seq!==generation)return;
        if(action==='enable'){
          if(!/^[0-9a-f]{32}$/.test(begin.code))throw new Error('invalid');
          setup=begin; options(); return;
        }
        const credential=action==='register'?
          await navigator.credentials.create({publicKey:PublicKeyCredential.parseCreationOptionsFromJSON(begin.options),signal}):
          await navigator.credentials.get({publicKey:PublicKeyCredential.parseRequestOptionsFromJSON(begin.options),signal});
        if(seq!==generation)return;
        state=await request('finish',{purpose,response:credential.toJSON()},signal);
      }
      if(seq!==generation)return;
      if(action!=='unlock')channel?.postMessage('refresh');
      if(action==='register')return enter();
      reveal(state);
    }catch(e){
      if(seq!==generation)return;
      if(e.message==='lock_changed')return enter();
      if(action==='register'){
        await enter();
        if(allowed()&&!enabled){
          focusSettings();
          settings.querySelector('[role=status]').textContent=tr('Giriş açarı yaradılmadı. Yenidən cəhd et.','Passkey was not created. Try again.');
        }
        return;
      }
      message.textContent=e.message==='recent_login_required'?
        tr('Təhlükəsizlik üçün hesabdan çıx, yenidən daxil ol və 5 dəqiqə ərzində kilidi aktivləşdir.','For security, sign out, sign in again and enable the lock within 5 minutes.'):
        tr('Təsdiq alınmadı. Yenidən cəhd et.','Verification failed. Try again.');
    }finally{
      if(seq===generation){busy=false;control.disabled=false;}
    }
  }
  function focusSettings(){
    showSettings=false;
    panel.open=true;
    panel.querySelector('summary').focus({preventScroll:true});
    panel.scrollIntoView({block:'center'});
  }
  function shortcut(){
    const link=$('dash-settings-link');
    link.hidden=!getCurrentUser();
    link.querySelector('h3').textContent=tr('Təhlükəsizlik','Security');
    link.querySelector('span').textContent=title();
    link.querySelector('button').onclick=()=>{
      UNEC.closeSheet();
      if(allowed())return focusSettings();
      showSettings=true;
      if(!onPage())UNEC.go('/dashboard');
    };
  }
  document.addEventListener('DOMContentLoaded',shortcut);
  window.addEventListener('unec:langchange',shortcut);
  window.addEventListener('unec:authchange',shortcut);
  gate.addEventListener('click',operate);
  settings.addEventListener('click',operate);
  for(const event of ['keydown','pointerdown','scroll'])window.addEventListener(event,touch,{capture:true,passive:true});
  window.addEventListener('unec:ownerchange',()=>{owner='';showSettings=false;conceal();guest.hidden=!!getCurrentUser();});
  window.addEventListener('unec:authchange',()=>{if(onPage()&&owner!==(getCurrentUser()?.uid||''))enter();});
  window.addEventListener('unec:routechange',()=>{if(!onPage()){showSettings=false;conceal();}});
  window.addEventListener('unec:langchange',()=>{if(onPage())enter();});
  window.addEventListener('pagehide',conceal);
  window.addEventListener('pageshow',e=>{if(e.persisted&&onPage())enter();});
  document.addEventListener('visibilitychange',()=>{
    if(!onPage())return;
    if(document.hidden)conceal();else enter();
  });
  channel?.addEventListener('message',()=>{if(onPage())enter();});
  window.DashboardLock={enter,allowed};
})();
