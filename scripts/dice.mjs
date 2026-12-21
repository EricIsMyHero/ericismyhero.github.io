import {draw,lines,simulate} from './dice-model.mjs';

export function mount(root,language,resumeBonus=false){
  const U=window.UNEC,{ic,esc}=U;
  const tx=(az,en)=>language==='en'?en:az;
  const modes=[
    ['subject','book-open','Fənn','Subject'],['test','clipboard-check','Test','Test'],
    ['topic','layers','Mövzu','Topic'],['group','users','Qrup','Group'],
    ['stats','bar-chart','Ehtimal','Probability'],['bonus','zap','Bonus','Bonus']
  ];
  const topics=()=>tx('Tələb və təklif\nİnflyasiya\nİstehsal xərcləri\nBazar tarazlığı\nPul siyasəti\nValyuta məzənnələri',
    'Supply and demand\nInflation\nProduction costs\nMarket equilibrium\nMonetary policy\nExchange rates');
  const subjects=Object.keys(U.getSubjectCatalog()).filter(s=>U.entriesForSubject(null,s).length);
  const semesters=new Map(subjects.map(s=>[s,materialSubjectSemesters(s,U.getSubjectCatalog()[s],getSelectedMajor())]));
  let term=0;
  const catalog=UNECTestBank.catalog(data,BASE);
  const tests=Object.values(catalog).flat();
  const lists={topic:topics(),group:''};
  const used=new Set(),counts=Array(6).fill(0);
  const account=window.getCurrentUser?.();
  let mode=resumeBonus?'bonus':'subject',filter='',scene,alive=true,busy=false,face=5,choice,bonus,error=false,timer;
  const find=s=>root.querySelector(s);
  const eligible=()=>mode==='subject'?subjects.filter(s=>!term||semesters.get(s).includes(term)):mode==='test'?tests.filter(t=>!filter||t.subject===filter):
    mode==='topic'||mode==='group'?lines(lists[mode]):[];
  const total=()=>counts.reduce((a,b)=>a+b,0);
  const chance=()=>tx('Nəzəri ehtimal','Theoretical probability')+' · 1/6 ≈ 16.67%';
  root.innerHTML=`<section class="jd">
    <header><a href="#/games">${ic('arrow-left')}</a><h1 id="gamesTitle" tabindex="-1">Jelly Dice</h1></header>
    <div class="jd-modes"></div>
    <div class="jd-layout">
      <div class="jd-stage">
        <div class="jd-die" aria-hidden="true"><span class="jd-flat"></span></div>
        <button class="jd-roll" data-action="roll"></button>
      </div>
      <div class="jd-panel"><h2></h2><div class="jd-controls"></div><div class="jd-output" aria-live="polite"></div></div>
    </div>
  </section>`;

  function showFace(value,duration=0){
    face=value;
    const flat=find('.jd-flat');
    flat.textContent=String.fromCodePoint(0x267f+face);
    if(duration&&!scene)flat.animate?.([{transform:'rotate(0)'},{transform:'translateY(-30px) rotate(180deg)'},{transform:'rotate(360deg)'}],{duration});
    scene?.roll(face,duration);
  }
  function buttons(){
    const size=eligible().length;
    const roll=find('.jd-roll');
    const remaining=mode==='group'?size-used.size:size;
    roll.disabled=busy||(mode==='bonus'&&!!account&&(!bonus||!!bonus.face))||
      (!['bonus','stats'].includes(mode)&&remaining===0);
    roll.innerHTML=ic(mode==='bonus'?'zap':'rotate')+(busy?tx('Gözlə…','Please wait…'):
      mode==='bonus'&&!account?tx('Daxil ol','Sign in'):
      mode==='bonus'&&bonus?.face?tx('Bonus alındı','Bonus claimed'):tx('Zəri at','Roll dice'));
    for(const el of root.querySelectorAll('.jd-controls :is(select,textarea,button),.jd-modes button'))el.disabled=busy;
    const info=find('.jd-size');
    if(info)info.textContent=remaining?tx('Seçim sayı','Available choices')+' · '+remaining+'   /   '+tx('Ehtimal','Chance')+' · 1/'+remaining:
      size?tx('Tur bitdi','Round complete'):tx('Seçim yoxdur','No options');
  }
  function result(){
    const output=find('.jd-output');
    if(mode==='stats'){
      output.innerHTML=`<div class="jd-total">${tx('Atış sayı','Rolls')} <b>${total()}</b></div>
        ${counts.map((n,i)=>{
          const share=total()?100*n/total():0;
          return `<div class="jd-bar"><span>${String.fromCodePoint(0x2680+i)}</span>
            <progress max="100" value="${share}" aria-label="${i+1}"></progress>
            <b>${n}</b><small>${share.toFixed(1)}%</small></div>`;
        }).join('')}`;
    }else if(mode==='bonus'){
      output.innerHTML=error?`<button data-action="retry">${tx('Yenidən yoxla','Retry')}</button>`:
        !account?tx('Bonus üçün hesabına daxil ol.','Sign in to claim your bonus.'):
        !bonus?tx('Yoxlanılır…','Checking…'):bonus.face?
          `<strong>${bonus.face} × 5 = ${bonus.face*5} XP</strong><p>${tx('Bu günün bonusu hesabına əlavə edilib.','Today’s bonus is in your account.')}</p>`:
          tx('Bugünkü atışın hazırdır.','Your daily roll is ready.');
    }else if(choice){
      let label=mode==='test'?choice.subject:choice,action='';
      if(mode==='subject')action=`<a href="${esc(U.subjectHref(choice))}">${tx('Fənni aç','Open subject')} ${ic('chevron-right')}</a>`;
      if(mode==='test'){
        const active=typeof testState!=='undefined'&&testState.currentQuiz.length;
        action=`<p>${esc(choice.name)}</p>`+(active?tx('Əvvəlcə açıq testi bağla.','Close the active test first.'):
          `<a href="#/tests?dice=${encodeURIComponent(choice.file)}">${tx('Testi aç','Open test')} ${ic('chevron-right')}</a>`);
      }
      const done=mode==='group'&&used.size===eligible().length;
      output.innerHTML=`<small>${tx('Seçim','Selected')}</small><strong>${esc(label)}</strong>${action}
        ${done?`<p>${tx('Hər kəsin növbəsi çatdı.','Everyone has had a turn.')}</p>`:''}`;
    }else output.innerHTML='';
    buttons();
  }
  function render(){
    find('.jd header a').setAttribute('aria-label',tx('Oyunlar','Games'));
    find('.jd-modes').innerHTML=modes.map(([key,icon,az,en])=>
      `<button data-mode="${key}" aria-pressed="${key===mode}">${ic(icon)}${tx(az,en)}</button>`).join('');
    const headings={
      subject:tx('Hansı fənni oxuyum?','What should I study?'),
      test:tx('Test seçimi','Pick a practice test'),
      topic:tx('Mövzu seçimi','Choose a topic'),
      group:tx('Kimin növbəsidir?','Whose turn is it?'),
      stats:tx('Ehtimal təcrübəsi','Probability lab'),
      bonus:tx('Gündəlik bonus','Daily bonus')
    };
    find('.jd-panel h2').textContent=headings[mode];
    let content='';
    if(mode==='subject')content=`<label>${tx('Semestr','Semester')}
      <select><option value="0">${tx('Bütün semestrlər','All semesters')}</option>
        ${Array.from({length:8},(_,i)=>i+1).filter(i=>subjects.some(s=>semesters.get(s).includes(i)))
          .map(i=>`<option value="${i}" ${term===i?'selected':''}>${tx('Semestr','Semester')} ${i}</option>`).join('')}
      </select></label><p>${tx('Zəri at və UNEC kataloqundan seçilən fənnin materiallarına keç.','Roll to explore a subject from your UNEC materials catalogue.')}</p>`;
    if(mode==='test')content=`<label>${tx('Fənn','Subject')}<select><option value="">${tx('Bütün fənlər','All subjects')}</option>
      ${Object.keys(catalog).sort((a,b)=>a.localeCompare(b,'az')).map(s=>`<option ${s===filter?'selected':''}>${esc(s)}</option>`).join('')}</select></label>
      <p>${tx('Yalnız açıq testlər seçilir. Atış test limitini azaltmır.','Only public tests are included. Rolling does not use your test allowance.')}</p>`;
    if(mode==='topic'||mode==='group'){
      content=`<label>${tx('Hər sətirdə bir '+(mode==='topic'?'mövzu':'ad'),mode==='topic'?'One topic per line':'One name per line')}
        <textarea rows="5" maxlength="5000" autocomplete="off" spellcheck="false" placeholder="${mode==='group'?'Aysel&#10;Murad&#10;Leyla':''}">${esc(lists[mode])}</textarea></label>`;
      if(mode==='group')content+=`<p>${tx('Adlar serverə göndərilmir. Hər ad bir dəfə seçilir.','Names stay on this page. Each name is picked once.')}</p>
        <button data-action="reset">${tx('Yeni tur','New round')}</button>`;
    }
    if(mode==='stats')content=`<p>${chance()}</p><div class="jd-batch"><button data-action="100">+100</button>
      <button data-action="1000">+1000</button><button data-action="reset">${tx('Sıfırla','Reset')}</button></div>`;
    if(mode==='bonus')content=`<p>${tx('Gündə bir atış. Hər xal 5 XP qazandırır. Bonus Bakı vaxtı ilə 00:00-da yenilənir.','One roll per day. Earn 5 XP per pip. Resets at midnight Baku time.')}</p>`;
    if(!['bonus','stats'].includes(mode))content+='<p class="jd-size"></p>';
    find('.jd-controls').innerHTML=content;
    result();
  }

  async function request(op){
    const response=await fetch((typeof BACKEND_URL!=='undefined'&&BACKEND_URL||'https://ericismyhero-github-io.vercel.app')+'/api/push',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'dice',op,idToken:await account.getIdToken()})
    });
    if(!response.ok)throw Error('unavailable');
    return response.json();
  }
  let checking=false;
  async function status(){
    if(!account||checking||busy)return;
    checking=true;error=false;bonus=null;
    result();
    try{
      bonus=await request('status');
      if(alive&&mode==='bonus'&&bonus.face)showFace(bonus.face);
    }catch{error=true;}
    checking=false;
    if(alive&&mode==='bonus')result();
  }
  function sample(n){
    simulate(n).forEach((amount,i)=>counts[i]+=amount);
  }
  async function roll(){
    if(busy)return;
    if(mode==='bonus'&&!account)return openAuthModal('login');
    busy=true;buttons();
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('lite-mode');
    const duration=still?0:1150;
    let value=Math.floor(Math.random()*6)+1;
    if(mode==='bonus'){
      try{
        bonus=await request('roll');
        if(!alive)return;
        value=bonus.face;
        const progress=window.getProfile?.()?.progress;
        if(progress){
          progress.xp=Math.max(progress.xp||0,bonus.xp);
          progress.rank=getRankInfo(progress.xp).rank.name;
          if(progress.xp>=500)progress.badges=[...new Set([...(progress.badges||[]),'active_student',...(progress.xp>=2000?['unec_legend']:[])])];
          U.renderProgress();
        }
      }catch{
        if(alive){error=true;busy=false;bonus=null;result();}
        return;
      }
    }
    showFace(value,duration);
    timer=setTimeout(()=>{
      if(!alive)return;
      if(mode==='stats')counts[value-1]++;
      else if(mode!=='bonus'){
        choice=draw(eligible(),mode==='group'?used:undefined);
        if(mode==='group'&&choice)used.add(choice);
      }
      busy=false;result();
      if(matchMedia('(max-width:740px)').matches)find('.jd-output').scrollIntoView({block:'nearest',behavior:still?'instant':'smooth'});
    },duration);
  }
  function click(event){
    const b=event.target.closest('button');
    if(!b||busy)return;
    if(b.dataset.mode){
      mode=b.dataset.mode;choice=null;render();
      find('[aria-pressed=true]').focus({preventScroll:true});
      if(mode==='bonus'){showFace(5);status();}
      return;
    }
    const action=b.dataset.action;
    if(action==='roll')return roll();
    if(action==='retry')return status();
    if(action==='reset'){if(mode==='stats')counts.fill(0);else used.clear();choice=null;}
    if(action==='100'||action==='1000')sample(Number(action));
    result();
  }
  function edit(e){
    if(e.target.matches('textarea')){lists[mode]=e.target.value;if(mode==='group')used.clear();}
    else if(e.target.matches('select')){if(mode==='subject')term=Number(e.target.value);else filter=e.target.value;}
    else return;
    choice=null;result();
  }
  const clock=setInterval(()=>{
    if(mode==='bonus'&&bonus&&!document.hidden&&bonus.day!==new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baku'}).format(new Date()))status();
  },30000);
  root.addEventListener('click',click);
  root.addEventListener('input',edit);
  render();showFace(face);
  if(resumeBonus)status();
  import('./jelly.mjs').then(({jelly})=>{
    if(!alive)return;
    scene=jelly(find('.jd-die'));
    if(scene){find('.jd-flat').hidden=true;showFace(face);}
  }).catch(()=>{}); // The Unicode die preserves all controls when WebGL is unavailable.
  function dispose(){
    alive=false;clearTimeout(timer);clearInterval(clock);
    root.removeEventListener('click',click);root.removeEventListener('input',edit);
    scene?.dispose();root.replaceChildren();
  }
  dispose.inBonus=()=>mode==='bonus';
  dispose.language=next=>{
    const original=lists.topic===topics();
    language=next;
    if(original){lists.topic=topics();if(mode==='topic')choice=null;}
    render();
  };
  return dispose;
}
