import {start,initial,goal,weeks,products,ports,quote,ship,sale,sell,skip,restore,finished} from './economy-model.mjs';

export function mount(root,language){
  const {ic}=window.UNEC;
  const en=language==='en', tx=(az,english)=>en?english:az;
  const format=new Intl.NumberFormat(en?'en-US':'de-DE',{minimumFractionDigits:2,maximumFractionDigits:2});
  const money=(c,symbol='₼')=>(en?format.format(c/100):format.format(c/100).replaceAll('.',' '))+' '+symbol;
  const name=p=>en?p.en:p.az;
  const signed=c=>(c>0?'+':'')+money(c);
  const key='unec.port.v1.'+(window.getCurrentUser?.()?.uid||'guest');
  let state=start(),alive=true,scene,rate=0;
  const draft={product:0,port:0,units:8};
  try{
    const saved=JSON.parse(sessionStorage.getItem(key));
    state=restore(saved);
    if(state.cargo&&[-10,0,10].includes(saved.rate))rate=saved.rate;
    if(saved?.draft){
      const {product,port,units}=quote(start(),saved.draft);
      Object.assign(draft,{product,port,units});
    }
  }catch{ /* Storage can be disabled. Play continues in memory. */ }
  function save(){
    try{sessionStorage.setItem(key,JSON.stringify({...state,rate,draft}));}catch{}
  }
  const point=tx('Ələt','Alat');
  const direction=q=>q.exporting?tx('İxrac','Export'):tx('İdxal','Import');
  const route=q=>q.exporting?point+' → '+name(ports[q.port]):name(ports[q.port])+' → '+point;
  const profit=tx('Mənfəət','Profit');
  const cost=tx('Ümumi xərc','Total cost');
  const sales=tx('Satış gəliri','Revenue');
  const week=tx('Həftə','Week');
  const retry=tx('Yenidən başla','Restart');
  const line=(key,value)=>`<div class="eco-line"><span>${key}</span><b>${value}</b></div>`;
  const outcome=value=>`<span class="eco-${value<0?'loss':'gain'}">${signed(value)}</span>`;
  root.innerHTML=`<div class="eco">
    <header><a href="#/games" aria-label="${tx('Oyunlar','Games')}">${ic('arrow-left')}</a><h1 id="gamesTitle" tabindex="-1">UNEC Economy Simulator</h1>
      <button data-act="reset" title="${retry}" aria-label="${retry}">${ic('rotate')}</button></header>
    <div class="eco-stats"></div>
    <div class="eco-grid">
      <div class="eco-left">
        <div class="eco-scene"><span class="eco-route"></span></div>
        <div class="eco-last" role="status"></div>
        <details class="eco-info"><summary>${tx('Necə oynamaq olar?','How to play')}</summary>
          <p>${tx('8 həftədə 10 000 ₼ kapitalı 15 000 ₼-ə çatdır. Hər həftə bir yük göndər və satış qiymətini seç. Əlverişsiz həftəni ötürə bilərsən.','Grow ₼10,000 to ₼15,000 in eight weeks. Ship one load per week and set its selling price. You can skip a bad week.')}</p>
          <p>${tx('İdxalda alış, ixracda satış dollarla hesablanır. Rüsum alış və daşınma xərclərinin cəminə tətbiq edilir. Daşınma haqqına sabit liman xərci və hər konteyner üçün ödəniş daxildir.','Imports are bought in dollars and exports are sold in dollars. Duty applies to purchase plus freight. Freight includes a fixed port fee and a fee per container.')}</p>
          <p>${tx('Yolda bazar və məzənnə dəyişə bilər. Qiyməti artıranda tələb azalır. Qalan yük bazar qiymətinin 55%-nə satılır. Mənfəət satış gəliri ilə ümumi xərcin fərqidir.','Prices and FX can change in transit. Higher prices reduce demand. Surplus clears at 55% of market value. Profit equals revenue minus total cost.')}</p>
        </details>
      </div>
      <section class="eco-card"></section>
    </div>
    <section class="eco-log"></section>
    <small class="eco-disclaimer">${tx('Tədris ssenarisi · Qiymətlər, məzənnələr və tariflər şərtidir.','Learning scenario · Prices, exchange rates and tariffs are fictional.')}</small>
  </div>`;
  const find=s=>root.querySelector(s);
  const card=find('.eco-card');
  const buttons=(label,values,selected,field)=>`<fieldset><legend>${label}</legend><div class="eco-choices">${values.map(([value,text])=>
    `<button data-act="${field}" data-value="${value}" aria-pressed="${selected===value}">${text}</button>`).join('')}</div></fieldset>`;

  function orderView(){
    const exporting=products[draft.product].exporting;
    card.innerHTML=`<h2 tabindex="-1">${tx('Yük sifarişi','Cargo order')}</h2>
      ${buttons(tx('Ticarət','Trade'),[[0,tx('İxrac','Export')],[2,tx('İdxal','Import')]],exporting?0:2,'direction')}
      ${buttons(tx('Məhsul','Product'),products.map((p,i)=>[i,name(p)]).filter(([i])=>products[i].exporting===exporting),draft.product,'product')}
      ${buttons(tx('Xarici liman','Foreign port'),ports.map((p,i)=>[i,name(p)]),draft.port,'port')}
      <label for="ecoUnits">${tx('Konteyner sayı','Containers')} <output for="ecoUnits"></output></label>
      <input id="ecoUnits" type="range" min="1" max="20" step="1" value="${draft.units}">
      <div class="eco-invoice"></div>
      <div class="eco-actions"><button data-act="skip">${tx('Həftəni ötür','Skip week')}</button><button class="eco-primary" data-act="ship">${ic('ship')} ${tx('Al və göndər','Buy & ship')}</button></div>`;
    invoice();
  }
  function invoice(){
    const q=quote(state,draft);
    scene?.update(q.units);
    find('.eco-route').textContent=route(q);
    find('output').textContent=q.units;

    find('.eco-invoice').innerHTML=`<p>${money(q.price,q.exporting?'₼':'$')} × ${q.units} · 1 $ = ${money(q.fx)}</p>
      ${line(tx('Alış','Purchase'),money(q.buy))}
      ${line(tx('Daşınma','Freight'),money(q.freight))}
      ${line(tx('Gömrük','Duty')+' · '+q.tariff+'%',money(q.duty))}
      ${line(cost,money(q.cost))}
      ${line(tx('Zərərsiz qiymət / konteyner','Break-even per container'),money(q.breakEven))}
      <p>${tx('Tələb','Demand')} · ${q.demand} × ${money(q.forecast)}</p>
      ${line(tx('Gözlənilən mənfəət','Expected profit'),outcome(q.estimate))}
      ${q.cost>state.cash?`<p role="alert">${tx('Büdcə çatmır. Yükü azalt.','Over budget. Reduce the load.')}</p>`:''}`;
    find('[data-act=ship]').disabled=q.cost>state.cash;
  }
  function saleView(travel){
    const q=state.cargo,r=sale(state,rate);
    scene?.update(q.units,travel,q.exporting);
    find('.eco-route').textContent=route(q);
    card.innerHTML=`<h2 tabindex="-1">${tx('Satış bazarı','Sales market')}</h2>
      <p>${direction(q)} · ${name(products[q.product])} × ${q.units}</p>
      ${line(tx('Bazar dəyişikliyi','Market change'),(r.change>0?'+':'')+r.change+'%')}
      ${line(tx('Məzənnə','FX rate'),money(q.fx)+' → '+money(r.fx))}
      ${buttons(tx('Bazara nisbətən qiymət','Price vs market'),[[-10,'−10%'],[0,tx('Bazar','Market')],[10,'+10%']],rate,'rate')}
      <p>${tx('Qiymət artdıqca tələb azalır. Artıq yük bazar qiymətinin 55%-nə satılır.','Higher prices reduce demand. Surplus clears at 55% of market value.')}</p>
      ${line(tx('Tələb','Demand'),r.demand)}
      ${line(tx('Əsas satış','Retail')+' · '+r.sold+' × '+money(r.price),money(r.sold*r.price))}
      ${line(tx('Qalıq','Surplus')+' · '+(q.units-r.sold),money(r.clearance))}
      ${line(sales,money(r.revenue))}
      ${line(cost,money(q.cost))}
      ${line(profit,outcome(r.profit))}
      ${line(tx('Proqnozdan fərq','vs forecast'),outcome(r.profit-q.estimate))}
      <button data-act="sell" class="eco-primary">${tx('Satışı tamamla','Complete sale')} ${ic('chevron-right')}</button>`;
  }
  function render(travel=false){
    const end=finished(state),net=state.cash-initial+(state.cargo?.cost||0);
    find('.eco-stats').innerHTML=line(week,Math.min(state.week,weeks)+' / '+weeks)+line(tx('Balans','Cash'),money(state.cash))+line(tx('Hədəf','Target'),en?'15,000 ₼':'15 000 ₼');
    const last=state.history.at(-1);
    find('.eco-last').innerHTML=state.history.length?(last?line(week+' '+(state.week-1)+' · '+profit,outcome(last.result.profit)):tx('Həftə ötürüldü.','Week skipped.')):
      tx('8 həftədə 10 000 ₼-i 15 000 ₼-ə çatdır.','Grow ₼10,000 to ₼15,000 in eight weeks.');
    if(end){
      scene?.update(0);find('.eco-route').textContent=point;
      const trades=state.history.filter(Boolean);
      card.innerHTML=`<h2 tabindex="-1">${state.cash>=goal?tx('Hədəfə çatdın!','Target reached!'):tx('Mövsüm bitdi','Season complete')}</h2>
        ${line(tx('Reyslər','Shipments'),trades.length)}
        ${line(sales,money(trades.reduce((s,q)=>s+q.result.revenue,0)))}
        ${line(cost,money(trades.reduce((s,q)=>s+q.cost,0)))}
        ${line(profit,outcome(net))}
        ${line(tx('Gəlirlilik','Return'),(100*net/initial).toFixed(1)+'%')}
        <button data-act="again" class="eco-primary">${retry}</button>`;
    }else if(state.cargo)saleView(travel);
    else orderView();
    find('.eco-log').innerHTML=state.history.length?`<h2>${tx('Əməliyyatlar','Trade journal')}</h2>`+
      state.history.map((q,i)=>q?`<details><summary>${i+1}. ${name(products[q.product])} × ${q.units} ${outcome(q.result.profit)}</summary>
        <p>${route(q)} · ${direction(q)}</p>
        ${line(tx('Alış','Purchase'),money(q.buy))}${line(tx('Daşınma','Freight'),money(q.freight))}
        ${line(tx('Gömrük','Duty'),money(q.duty))}${line(cost,money(q.cost))}
        ${line(tx('Proqnoz','Forecast'),signed(q.estimate))}
        ${line(tx('Proqnozdan fərq','vs forecast'),outcome(q.result.profit-q.estimate))}
        ${line(sales,money(q.result.revenue))}${line(tx('Qalıq sayı','Surplus units'),q.units-q.result.sold)}</details>`:
        `<p>${i+1}. ${tx('Reys yoxdur','No shipment')}</p>`).reverse().join(''):'';
  }

  function click(e){
    const button=e.target.closest('button[data-act]');
    if(!button)return;
    const action=button.dataset.act,value=Number(button.dataset.value);
    switch(action){
      case 'reset':
        if(!confirm(tx('Cari oyunu silib yenidən başlayırsan?','Discard this game and restart?')))return;
        // fall through
      case 'again':
        state=start();Object.assign(draft,{product:0,port:0,units:8});break;
      case 'ship':state=ship(state,draft);rate=0;break;
      case 'sell':state=sell(state,rate);break;
      case 'skip':state=skip(state);break;
      case 'rate':rate=value;break;
      case 'direction':draft.product=value;break;
      case 'port':case 'product':draft[action]=value;break;
      default:return;
    }
    save();
    render(action==='ship');
    const choice=card.querySelector(`[data-act="${action}"][aria-pressed=true]`);
    if(choice)choice.focus({preventScroll:true});
    else {
      card.querySelector('h2').focus({preventScroll:true});
      root.scrollIntoView({block:'start'});
    }
  }
  function input(e){
    if(e.target.id==='ecoUnits'){draft.units=Number(e.target.value);save();invoice();}
  }
  root.addEventListener('click',click);
  root.addEventListener('input',input);
  render();
  import('./harbor.mjs').then(({harbor})=>{
    if(!alive)return;
    scene=harbor(find('.eco-scene'));
    scene?.update(finished(state)?0:state.cargo?.units??draft.units);
  }).catch(()=>{}); // The illustrated port remains usable without WebGL.
  return ()=>{
    alive=false;scene?.dispose();
    root.removeEventListener('click',click);root.removeEventListener('input',input);
  };
}
