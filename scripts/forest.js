(() => {
  const U=window.UNEC,{ic,tr}=U;
  const root=document.getElementById('forestRoot');
  const shortcut=document.querySelector('#forestTimer span');
  const tx=(az,en)=>lang==='en'?en:az;
  const find=selector=>root.querySelector(selector);
  let generation=0,unsubscribe,scene,model,stats,area=0,page=0,guest=false;
  const areas=()=>[tx('Meşə bağı','Woodland'),tx('Xəzər sahili','Caspian shore'),tx('İşıqlı meşə','Firefly forest')];
  const names=()=>model.species.map(row=>row[lang==='en'?1:0]);
  const minutes=n=>n+' '+tx('dəq','min');
  const hours=n=>Math.floor(n/60)+' '+tx('saat','h')+(n%60?' '+minutes(n%60):'');
  function duration(n){return n>=60?hours(n):minutes(n);}
  function fallback(plants){
    const box=find('.sf-flat');
    if(!box)return;
    box.innerHTML=plants.map((plant,i)=>{
      const x=10+16*(i%6),y=21+Math.floor(i/6)*17;
      const crown=[0,3,6].includes(plant.type)?'M12 0 3 13h4L1 23h22l-6-10h4Z':'M12 1C1 1-5 25 12 23 29 25 23 1 12 1Z';
      return `<span style="left:${x}%;top:${y}%;color:${model.species[plant.type][2]};font-size:${plant.mature?43:23}px"><svg width=".8em" height="1em" viewBox="0 0 24 30">
        <path fill="#754829" d="M10 19h4v11h-4z"/><path fill="currentColor" d="${crown}"/>
        <path fill="#043728" opacity=".3" d="M12 5v17h6z"/></svg></span>`;
    }).join('')+`<b>UNEC</b>`;
  }
  function update(){
    const plants=model.plot(stats,page);
    const view=find('.sf-view');
    view.dataset.area=area;
    view.setAttribute('aria-label',areas()[area]+' · '+plants.length+' '+tx('bitki','plants'));
    find('.sf-zones').innerHTML=areas().map((label,i)=>`<button data-zone="${i}" aria-pressed="${i===area}" ${i>=stats.areas?'disabled':''}>
      ${ic(['leaf','ship','sparkles'][i])}${label}${i>=stats.areas?`<small>${ic('lock')} ${i===1?7:30} ${tx('gün','days')}</small>`:''}
    </button>`).join('');
    const pages=find('.sf-pages');
    pages.hidden=stats.plots<2;
    pages.innerHTML=`<button data-step="-1" aria-label="${tx('Əvvəlki sahə','Previous plot')}" ${page===0?'disabled':''}>${ic('chevron-left')}</button>
      <span>${tx('Sahə','Plot')} ${page+1} / ${stats.plots}</span>
      <button data-step="1" aria-label="${tx('Növbəti sahə','Next plot')}" ${page+1>=stats.plots?'disabled':''}>${ic('chevron-right')}</button>`;
    const metrics=[
      [duration(stats.minutes),tx('Fokus vaxtı','Focus time')],[stats.young,tx('Fidan','Saplings')],[stats.trees,tx('Ağac','Trees')]
    ];
    find('.sf-metrics').innerHTML=metrics.map(([val,key])=>`<div><dt>${key}</dt><dd>${val}</dd></div>`).join('');
    const next=names()[stats.types];
    find('.sf-info').innerHTML=`<h2>${guest?tx('Nümunə meşə','Sample forest'):tx('Növbəti ağac','Next tree')}</h2>
      ${guest?`<p>${tx('Öz meşəni böyütmək və irəliləyişini saxlamaq üçün hesabına daxil ol.','Sign in to grow your own forest and save your progress.')}</p><button data-login>${ic('log-in')} ${tx('Daxil ol','Sign in')}</button>`:
      `<p>${tx('Qalan fokus vaxtı','Remaining focus time')} · <strong>${minutes(stats.toTree)}</strong></p>
      <progress max="60" value="${60-stats.toTree}" aria-label="${tx('Növbəti ağac','Next tree')}"></progress>`}
      <p>${tx('Hər 25 dəqiqəlik fokus sessiyası bir fidan əkir. Hər 60 dəqiqədə bir fidan ağaca çevrilir.','Each 25-minute focus session plants a sapling. Every 60 minutes, one sapling becomes a tree.')}</p>
      <a href="#/timer">${ic('timer')} ${tx('Taymeri aç','Open timer')}</a>
      <h2>${tx('Ağac növləri','Tree species')} · ${stats.types}/${model.species.length}</h2>
      <div class="sf-species">${names().map((name,i)=>`<span class="${i>=stats.types?'sf-locked':''}" title="${duration(i*300)}">${i>=stats.types?ic('lock'):`<i style="background:${model.species[i][2]}"></i>`}${name}</span>`).join('')}</div>
      <p>${next?tx('Hər 5 saatda yeni növ açılır.','A new species unlocks every 5 hours.')+' '+next+' · '+duration(300-stats.minutes%300)+' '+tx('qalıb','left'):tx('Bütün növlər açılıb.','All species unlocked.')}</p>
      <h2>${tx('Ardıcıl aktivlik','Activity streak')}</h2>
      <p>${tx('Rekord','Best')} · ${stats.best} ${tx('gün','days')}<br>7 ${tx('gün','days')} · ${areas()[1]} ${stats.areas>=2?'✓':''}<br>30 ${tx('gün','days')} · ${areas()[2]} ${stats.areas>=3?'✓':''}</p>`;
    fallback(plants);
    scene?.update(plants,area,page);
  }

  function render(){
    root.innerHTML=`<header><a class="icon-btn" href="#/functions" aria-label="${tr('navFunctions')}">${ic('arrow-left')}</a>
      <h1>${tr('navForest')}</h1></header>
      <div class="sf-layout">
        <div>
          <div class="sf-view" role="img"><div class="sf-flat" aria-hidden="true"></div>
            <span class="sf-caption">${guest?tx('Nümunə','Preview'):'UNEC'}</span>
          </div>
          <div class="sf-turn" hidden>
            <button data-spin="-1" aria-label="${tx('Sola çevir','Rotate left')}">${ic('chevron-left')}</button>
            <span>${tx('Meşəni çevir','Rotate forest')}</span>
            <button data-spin="1" aria-label="${tx('Sağa çevir','Rotate right')}">${ic('chevron-right')}</button>
          </div>
          <div class="sf-pages" hidden></div>
          <div class="sf-zones"></div>
          <dl class="sf-metrics" aria-live="polite"></dl>
        </div>
        <aside class="sf-info"></aside>
      </div>`;
    update();
    const epoch=generation;
    import('./grove.mjs').then(({grove})=>{
      if(epoch!==generation)return;
      scene=grove(find('.sf-view'));
      if(scene){
        scene.update(model.plot(stats,page),area,page);
        find('.sf-flat').hidden=true;find('.sf-turn').hidden=false;
      }
    }).catch(()=>{}); // Keep the lightweight plot if WebGL cannot be initialized.
  }

  function stop(){
    generation++;
    unsubscribe?.();unsubscribe=null;
    scene?.dispose();scene=null;
    root.replaceChildren();shortcut.textContent='';
    stats=null;page=0;area=0;
  }
  async function mount(){
    stop();
    const tab=U.route?.tab;
    if(tab!=='forest'&&tab!=='timer')return;
    const user=window.getCurrentUser?.(),epoch=generation;
    guest=!user;
    if(guest&&tab==='timer'){shortcut.textContent='25 '+tx('dəq','min')+' · 1 '+tx('fidan','sapling');return;}
    if(tab==='forest')root.textContent=tx('Yüklənir…','Loading…');
    function fail(){
      if(epoch!==generation||tab!=='forest')return;
      stop();
      root.innerHTML=`<p role="alert">${tx('Meşə yüklənmədi.','Forest could not load.')}</p><button data-retry>${tx('Yenidən yoxla','Retry')}</button>`;
    }
    function accept(progress){
      if(epoch!==generation)return;
      const before=stats;
      stats=model.forest(progress);
      if(tab==='timer'){
        shortcut.textContent=stats.young+' '+tx('fidan','saplings')+' · '+stats.trees+' '+tx('ağac','trees');
        return;
      }
      if(!before){area=stats.areas-1;render();return;}
      if(stats.areas>before.areas)area=stats.areas-1;
      area=Math.min(area,stats.areas-1);
      page=stats.planted>before.planted?stats.plots-1:Math.min(page,stats.plots-1);
      if(stats.planted!==before.planted||stats.best!==before.best)update();
    }
    try{
      [model]=await Promise.all([import('./forest-model.mjs'),window.loadStudyKernel?.()]);
      if(epoch!==generation)return;
      if(guest)return accept({pomodoroSessions:48,streak:30});
      const ref=getDb().collection('users').doc(user.uid).collection('progress').doc('main');
      unsubscribe=ref.onSnapshot(snap=>accept(snap.data()||{}),fail);
    }catch{fail();}
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-login'))return openAuthModal('login');
    if(b.hasAttribute('data-retry'))return mount();
    if(b.dataset.spin)return scene?.spin(Number(b.dataset.spin));
    if(b.dataset.zone!==undefined)area=Number(b.dataset.zone);
    if(b.dataset.step)page+=Number(b.dataset.step);
    update();
    const selector=b.dataset.zone!==undefined?'[aria-pressed=true]':`[data-step="${b.dataset.step}"]:enabled`;
    (find(selector)||find('.sf-pages button:enabled'))?.focus({preventScroll:true});
  });
  for(const e of ['unec:ownerchange','unec:routechange','unec:langchange'])window.addEventListener(e,mount);
  if(U.route)mount();
})();
