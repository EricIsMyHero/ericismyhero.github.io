(() => {
  'use strict';
  const U=window.UNEC, {ic,tr}=U, rules=window.UNECMissionRules;
  const root=document.getElementById('missionRoot');
  const preview=document.querySelector('#missionPreview span');
  const endpoint=(typeof BACKEND_URL!=='undefined'&&BACKEND_URL||'https://ericismyhero-github-io.vercel.app')+'/api/push';
  const tx=(az,en)=>lang==='en'?en:az;
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baku'}).format(new Date());
  const user=()=>window.getCurrentUser?.();
  const active=()=>['missions','dashboard','home'].includes(U.route?.tab);
  const empty={values:[0,0,0,0],complete:0,earned:0,stars:0};
  let tab='daily', data, failed=false, generation=0, running=false, queued=false, lastDay=today();
  let updatedAt=0;
  const visited=new Set();

  function render(){
    window.dispatchEvent(new Event('unec:missionprogress'));
    preview.textContent=data?data.daily.complete+' / 4':'';
    if(U.route?.tab!=='missions')return;
    const name=tr('navMissions');
    if(user()&&!data){
      root.innerHTML=`<h1>${name}</h1><p role="status">${failed?tx('İrəliləyiş yüklənmədi.','Progress unavailable.'):tx('Yüklənir…','Loading…')}</p>
        ${failed?`<button data-retry>${ic('rotate')} ${tx('Yenidən yoxla','Retry')}</button>`:''}`;
      return;
    }
    const daily=tab==='daily', summary=data?.[tab]||empty;
    const {targets,rewards,bonus}=rules[tab];
    const max=rewards.reduce((a,b)=>a+b,bonus);
    const items=[
      ['clipboard-check','tests',tx('%d test sualını cavablandır','Answer %d quiz questions')],
      ['timer','timer',tx('%d dəqiqə fokuslan','Focus for %d minutes')],
      ['book-open','materials',tx('%d fərqli fənnə bax','Visit %d different subjects')],
      ['target','tests',daily?tx('Testdən ən azı 90% al','Score at least 90%'):tx('%d testdən ən azı 90% al','Score 90% or more on %d tests')]
    ];
    const cards=data?.cards || {...rules.cards,value:0};
    const cardTask=tx('fərqli kartı təkrar et','different flashcards to review');
    const award=daily?'mission_day':'mission_week';
    const unlocked=data?.badges.includes(award);
    const badge=daily?tx('Məqsədli gün','Focused day'):tx('Həftənin ustası','Weekly champion');
    const labels=[tx('Gündəlik','Daily'),tx('Həftəlik','Weekly')];
    const stars=[1,2,3].map(n=>ic('star',summary.stars>=n?'earned':'')).join('');
    root.innerHTML=`<div class="ms-heading"><h1>${name}</h1>
      <div class="ms-period">${['daily','weekly'].map((key,i)=>`<button data-period="${key}" aria-pressed="${tab===key}">${labels[i]}</button>`).join('')}</div></div>
      <section class="ms-sky" aria-live="polite">
        <div class="ms-stars" role="img" aria-label="${summary.stars} / 3 ${tx('ulduz','stars')}">${stars}</div>
        <h2>${summary.complete} / 4 ${tx('missiya','missions')}</h2>
        <div class="ms-meter">${[1,2,3,4].map(n=>`<i class="${summary.complete>=n?'filled':''}"></i>`).join('')}</div>
        <p>${summary.earned} / ${max} XP</p>
      </section>
      ${!user()?`<div class="ms-notice">${tx('İrəliləyişini saxlamaq və XP qazanmaq üçün hesabına daxil ol.','Sign in to save progress and earn XP.')}<button data-login>${tx('Daxil ol','Sign in')}</button></div>`:''}
      ${failed?`<div class="ms-notice" role="alert">${tx('Son yeniləmə alınmadı.','Update failed.')} <button data-retry>${tx('Yenilə','Retry')}</button></div>`:''}
      <div class="ms-list">${items.map(([icon,href,label],i)=>{
        const goal=targets[i], value=Math.min(goal,summary.values[i]),done=value>=goal;
        const title=label.replace('%d',goal);
        return `<a href="#/${href}" class="ms-row ${done?'done':''}">
          <span class="ms-icon">${ic(done?'circle-check':icon)}</span>
          <div><strong>${title}</strong>
            <div class="ms-track"><progress max="${goal}" value="${value}" aria-label="${title}"></progress><small>${value}/${goal}</small></div>
          </div><b>+${rewards[i]} XP</b>${ic('chevron-right')}</a>`;
      }).join('')}</div>
      <div class="ms-bonus"><span class="ms-icon">${ic('trophy')}</span>
        <div><strong>${tx('Dörd missiyanı tamamla','Complete all four missions')}</strong>
        <small>${badge} · ${unlocked?tx('Nişan qazanılıb','Badge earned'):tx('Xüsusi nişan','Special badge')}</small></div>
        <b>${summary.complete===4?'✓ ':''}+${bonus} XP</b></div>
      ${daily?`<button type="button" class="ms-row ms-cards" data-cards>
        <span class="ms-icon">${ic(cards.value>=cards.target?'circle-check':'layers')}</span>
        <span><strong>${tx('Əlavə missiya','Bonus mission')} · ${cards.target} ${cardTask}</strong>
        <span class="ms-track"><progress max="${cards.target}" value="${cards.value}" aria-label="${tx('Kartlar','Cards')}"></progress><small>${cards.value}/${cards.target}</small></span></span>
        <b>+${cards.reward} XP</b>${ic('chevron-right')}</button>`:''}
      <p class="ms-note">${daily?tx('Hər gün Bakı vaxtı ilə 00:00-da yenilənir.','Resets at midnight Baku time.'):tx('Bazar ertəsi Bakı vaxtı ilə 00:00-da yenilənir.','Resets on Monday at midnight Baku time.')}
      ${tx('XP avtomatik əlavə olunur. 1, 2 və 4 missiya üçün müvafiq olaraq 1, 2 və 3 ulduz qazanırsan.','XP is added automatically. Finish 1, 2 or 4 missions to earn 1, 2 or 3 stars.')}</p>`;
  }

  async function sync(){
    const account=user(),epoch=generation;
    if(!account)return;
    if(running){queued=true;return;}
    running=true;
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'missions',idToken:await account.getIdToken()})});
      if(!response.ok)throw Error('unavailable');
      const result=await response.json();
      if(epoch!==generation)return;
      data=result;failed=false;updatedAt=Date.now();
      const progress=window.getProfile?.()?.progress;
      if(progress){
        const changed=progress.xp<result.xp||result.badges.some(id=>!progress.badges?.includes(id));
        progress.xp=Math.max(progress.xp||0,result.xp);
        progress.badges=[...new Set([...(progress.badges||[]),...result.badges])];
        progress.rank=getRankInfo(progress.xp).rank.name;
        U.renderProgress();
        if(changed&&U.route?.tab==='dashboard')renderDashboard();
      }
      if(result.gain) U.toast(tr('navMissions')+' · +'+result.gain+' XP');
    }catch{
      if(epoch===generation)failed=true;
    }finally{
      if(epoch===generation){
        running=false;
        render();
        if(queued){queued=false;sync();}
      }
    }
  }

  async function visit(route){
    const account=user(),epoch=generation;
    if(!account||route?.tab!=='courses'||!['pdfs','material'].includes(route.view))return;
    const subject=route.subject;
    if(!subject||!Object.hasOwn(U.getSubjectCatalog(),subject))return;
    if(route.view==='material'&&!U.resolveEntry(route))return;
    const day=today(),key=day+subject;
    if(visited.has(key))return;
    visited.add(key);
    try{
      await getDb().collection('users').doc(account.uid).collection('progress').doc('main').update({
        ['missionActivity.'+day+'.subjects']:firebase.firestore.FieldValue.arrayUnion(subject)
      });
      if(epoch===generation)sync();
    }catch{if(epoch===generation)visited.delete(key);}
  }

  root.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-cards'))return U.desk.open('cards');
    if(button.hasAttribute('data-login'))return openAuthModal('login');
    if(button.hasAttribute('data-retry'))return sync();
    if(button.dataset.period){
      tab=button.dataset.period;
      render();
      root.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
  });
  function route(){
    if(!active())root.replaceChildren();
    else {
      render();
      if(U.route.tab!=='home'||(!running&&(!data||failed||Date.now()-updatedAt>60000)))sync();
    }
    visit(U.route);
  }
  window.addEventListener('unec:routechange',route);
  window.addEventListener('unec:ownerchange',()=>{
    generation++;visited.clear();data=null;tab='daily';running=queued=failed=false;
    root.replaceChildren();preview.textContent='';render();
  });
  window.addEventListener('unec:authchange',route);
  window.addEventListener('unec:langchange',render);
  window.addEventListener('unec:cards-synced',sync);
  window.addEventListener('unec:pondreward',sync);
  window.addEventListener('online',()=>{if(user())route();});
  function rollover(){
    if(document.hidden||(!active()&&!visited.size)||lastDay===today())return;
    lastDay=today();visited.clear();data=null;failed=false;
    if(active()){render();sync();}
  }
  document.addEventListener('visibilitychange',rollover);
  setInterval(rollover,30000);
  window.UNECMissions={sync,summary:()=>({complete:data?.daily.complete,failed})};
  if(U.route)route();
})();
