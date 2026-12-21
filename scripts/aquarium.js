(() => {
  const U = window.UNEC;
  const {ic,esc,tr,toast} = U;
  const root = document.getElementById('aqRoot');
  const preview = document.getElementById('aqPreview');
  const endpoint = (typeof BACKEND_URL !== 'undefined' && BACKEND_URL || 'https://ericismyhero-github-io.vercel.app') + '/api/push';
  const species = {kohaku:'Kohaku',showa:'Showa',ogon:'Golden Ogon',platinum:'Platinum'};
  const demo = {fish:['kohaku','showa','ogon'].map(id=>({id})),food:5};
  let cleanup;

  async function mount() {
    cleanup?.();
    const route = U.route;
    const mini = route?.tab === 'dashboard';
    const guest = !window.getCurrentUser?.();
    if (mini ? guest : route?.tab !== 'aquarium') return;
    const user = window.getCurrentUser?.();
    const shared = !mini && route.query.pond !== undefined;
    const host = mini ? preview : root;
    const tx = (az,en)=>lang==='en'?en:az;
    const title = tr('navAquarium');
    const errorText = tx('Akvarium açılmadı. Yenidən yoxla.','Could not open the aquarium. Try again.');
    let scene, state, busy=false, alive=true;
    const abort = new AbortController();
    cleanup = () => {
      alive=false;
      abort.abort();
      scene?.dispose();
      host.replaceChildren();
      preview.hidden=true;
    };
    const find = selector=>host.querySelector(selector);
    async function call(op,extra={}) {
      const response = await fetch(endpoint,{method:'POST',signal:abort.signal,
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({idToken:await user.getIdToken(),action:'aquarium',op,revision:state?.revision,...extra})});
      const data=await response.json();
      if (!response.ok) throw new Error(data.error);
      return data;
    }
    const button=(action,label,icon,detail='')=>`<button type="button" data-a="${action}" aria-label="${label}" title="${label}" ${detail}>${ic(icon)}</button>`;
    const own=`<a href="#/aquarium">${tx('Öz akvariumum','My aquarium')} ${ic('chevron-right')}</a>`;
    const feedLabel=tx('Yem ver','Feed koi');
    const food=tx('yem','food');
    const day=tx('gün','days');
    const unlock=tx('Ardıcıl aktiv günlər','Consecutive active days');
    const rows = () => Object.entries(species).map(([id,type])=>{
      const fish=state.fish.find(f=>f.id===id);
      const cost=state.prices[id];
      const label=fish?.name?esc(fish.name):type;
      const edit=tx('Adını dəyiş','Rename')+' · '+type;
      return `<div class="aq-row" data-id="${id}">
        <span class="aq-icon ${id}">${ic('fish')}</span><span>${label}${fish?.name?`<small>${type}</small>`:''}</span>
        ${fish?button('edit',edit,'pencil'):cost?`<button data-a="buy" aria-label="${tx('Al','Buy')} ${type} · ${cost} XP" ${state.balance<cost?'disabled':''}>${cost} XP</button>`:`<small>${ic('lock')} 7 ${day}</small>`}
      </div>`;
    }).join('');
    function refresh() {
      find('.aq-feed').disabled=!state.food;
      find('.aq-food').textContent=state.food+' '+food;
      if (guest) return;
      find('.aq-balance').textContent=state.balance+' XP';
      find('.aq-list').innerHTML=rows();
    }
    let pending=false;
    function applyState(next) {
      state=next;
      scene?.update(state);
      if (!mini) {
        refresh();
        find('.aq-night').textContent=state.special?'✓':'';
      }
    }
    async function reward() {
      if (busy) {pending=true;return;}
      busy=true;
      try {
        const next=await call('load');
        if (alive) applyState(next);
      } catch {
        if (alive&&!mini) toast(tx('Balansı yeniləmək alınmadı.','Could not refresh balance.'));
      } finally {finish();}
    }
    function finish() {
      busy=false;
      if (pending&&alive) {pending=false;reward();}
    }
    if (!mini) host.innerHTML=`<h1>${title}</h1><p role="status">${tx('Yüklənir…','Loading…')}</p>`;
    try {
      const {encode,decode}=await import('./pond-share.mjs');
      if (!alive) return;
      state=shared?decode(route.query.pond):guest?{...demo}:await call('load');
      if (!alive) return;
      if (!state) {
        host.innerHTML=`<p>${tx('Keçid etibarsızdır.','Invalid link.')}</p>${own}`;
        return;
      }
      const tank='<div class="aq-water" aria-hidden="true"></div>';
      if (mini) {
        host.hidden=false;
        host.innerHTML=`${tank}<strong>${title} ${ic('chevron-right')}</strong>`;
      } else {
        const heading=shared?tx('Paylaşılan akvarium','Shared aquarium'):title;
        const help=tx('Suya toxunaraq dalğa yarat.','Touch the water to make ripples.');
        host.innerHTML=`<header><h1>${heading}</h1>
          ${!guest&&!shared?button('share',tx('Yalnız balıqların növlərini və akvarium görünüşünü paylaş','Share species and pond appearance only'),'share'):''}</header>
          <div class="aq-grid">
            <div class="aq-stage">${tank}
              <div class="aq-toolbar">
                ${button('rain',tx('Yağış','Rain'),'rain','aria-pressed="false"')}
                ${button('sound',tx('Su səsi','Water sounds'),'sound','aria-pressed="false"')}
                ${button('full',tx('Tam ekran','Full screen'),'expand','aria-pressed="false"')}
              </div>
              <div class="aq-controls">${shared?own:`<button class="aq-feed" data-a="feed">${ic('fish')} ${feedLabel} <span class="aq-food" aria-live="polite"></span></button>`}</div>
            </div>
            ${shared?'':`<aside>
              ${guest?`<h2>${tx('Sınaq akvariumu','Demo aquarium')}</h2>
                <p>${tx('Öz akvariumunu yaratmaq və dərslərdən yem qazanmaq üçün hesabına daxil ol.','Sign in to start your aquarium and earn food by studying.')}</p>
                <button data-a="login">${ic('log-in')} ${tx('Daxil ol','Sign in')}</button>`:
                `<div class="aq-head"><h2>${tx('Balıqlarım','My koi')}</h2><strong class="aq-balance"></strong></div>
                <div class="aq-list"></div><p>${tx('Balıq alanda ümumi XP və rütbən dəyişmir.','Buying koi keeps your lifetime XP and rank intact.')}</p>`}
              <h2>${tx('Yem qazan','Earn food')}</h2>
              <a href="#/timer">${ic('timer')} 25 ${tx('dəq fokus','min focus')} <b>+10 ${food}</b></a>
              <a href="#/tests">${ic('clipboard-check')} ${tx('Testi bitir','Finish a test')} <b>+5 ${food}</b></a>
              <h2>${unlock}</h2>
              <p>7 ${day} · Platinum ${state.fish.some(f=>f.id==='platinum')?'✓':''}<br>
              30 ${day} · ${tx('Ay işığı','Moonlight')} <span class="aq-night">${state.special?'✓':''}</span></p>
            </aside>`}
          </div><p class="aq-help">${shared?tx('Bu görünüş yalnız baxış üçündür.','This snapshot is read-only.'):help}</p>`;
        if (!shared) refresh();
        host.addEventListener('click',async e=>{
          const btn=e.target.closest('[data-a]');
          if (!btn || busy) return;
          const action=btn.dataset.a;
          const id=btn.closest('[data-id]')?.dataset.id;
          const stage=find('.aq-stage');
          if (action==='login') return openAuthModal('login');
          if (action==='full') {
            if (document.fullscreenElement) return document.exitFullscreen();
            if (stage.requestFullscreen) {
              try {await stage.requestFullscreen();return;} catch {}
            }
            btn.setAttribute('aria-pressed',stage.classList.toggle('aq-full'));
            return;
          }
          if (action==='sound'||action==='rain') {
            if (scene) btn.setAttribute('aria-pressed',scene.toggle(action));
            return;
          }
          if (shared) return;
          if (action==='share') {
            const url=location.origin+location.pathname+'#/aquarium?pond='+encode(state);
            try {
              await navigator.clipboard.writeText(url);
              toast(tx('Keçid kopyalandı. Adlar və hesab məlumatları gizlidir.','Link copied. Names and account details stay private.'));
            } catch { prompt(tx('Keçidi kopyala','Copy link'),url); }
            return;
          }
          if (guest) {
            if (action==='feed'&&state.food) {state.food--;scene?.feed();refresh();}
            return;
          }
          const extra={id};
          if (action==='edit') {
            const name=prompt(tx('Balığın adı (1–24 simvol)','Koi name (1–24 characters)'),state.fish.find(f=>f.id===id).name);
            if (!name?.trim()) return;
            if (name.trim().length>24) return toast(tx('Ən çox 24 simvol yaz.','Use up to 24 characters.'));
            extra.name=name.trim();
          }
          busy=true;
          btn.disabled=true;
          try {
            const next=await call(action==='edit'?'rename':action,extra);
            if (!alive) return;
            if (action==='feed') scene?.feed();
            applyState(next);
          } catch (err) {
            if (!alive) return;
            btn.disabled=false;
            toast(tx('Dəyişiklik saxlanmadı. Yenidən yoxla.','Change could not be saved. Try again.'));
            if (err.message==='refresh') mount();
          } finally {finish();}
        },{signal:abort.signal});
        document.addEventListener('fullscreenchange',()=>find('[data-a=full]').setAttribute('aria-pressed',!!document.fullscreenElement),{signal:abort.signal});
      }
      if (!guest&&!shared) window.addEventListener('unec:pondreward',reward,{signal:abort.signal});
      const {pond}=await import('./pond.mjs');
      if (alive) scene=pond(find('.aq-water'),state,mini);
    } catch {
      if (!alive) return;
      if (mini) host.hidden=true;
      else host.innerHTML=`<p role="alert">${errorText}</p><button type="button">${ic('rotate')} ${tx('Yenilə','Retry')}</button>`;
      find('button')?.addEventListener('click',mount,{once:true});
    }
  }
  for (const event of ['unec:ownerchange','unec:routechange','unec:langchange']) window.addEventListener(event,mount);
  if (U.route) mount();
})();
