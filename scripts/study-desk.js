(function (U,L) {
  'use strict';
  const tr = (az,en) => lang === 'en' ? en : az;
  const esc = U.esc;
  const button = (caption,action,primary=false) =>
    `<button type="button" class="btn btn--sm btn--${primary?'primary':'secondary'}" data-desk="${action}">${esc(caption)}</button>`;
  const titles = () => ({
    bookmarks:tr('Əlfəcinlər','Bookmarks'), cards:tr('Yaddaş kartları','Flashcards'), offline:tr('Oflayn kitabxana','Offline library')
  });
  const icons = {bookmarks:'bookmark',cards:'layers',offline:'download'};
  const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baku'}).format(new Date());
  const menu = document.getElementById('studyDesk');
  function labels() {
    menu.innerHTML = Object.entries(titles()).map(([type,title]) =>
      `<button type="button" data-open="${type}" aria-haspopup="dialog">${U.ic(icons[type])}<span>${esc(title)}</span></button>`).join('');
  }
  labels();
  menu.onclick = event => {
    const type = event.target.closest('[data-open]')?.dataset.open;
    if (type) open(type);
  };
  window.addEventListener('unec:langchange', () => { labels(); U.renderFunctionDirectory(); });

  function open(type, context = {}) {
    const uid = L.owner();
    const dialog = document.createElement('dialog');
    dialog.className = 'study-desk';
    dialog.setAttribute('aria-labelledby','deskTitle');
    dialog.innerHTML = `<header>${U.ic(icons[type])}<h2 id="deskTitle">${esc(titles()[type])}</h2>
      <button type="button" class="icon-btn" aria-label="${esc(tr('Bağla','Close'))}">${U.ic('x')}</button></header>
      <div class="desk-content"></div>`;
    const body = dialog.querySelector('.desk-content');
    const close = () => dialog.close();
    const lifetime = new AbortController();
    const options = {signal:lifetime.signal};
    for (const event of ['unec:ownerchange','unec:routechange']) window.addEventListener(event,close,options);
    context.reader?.addEventListener('close',close,options);
    dialog.onclose = () => { lifetime.abort(); dialog.remove(); };
    dialog.querySelector('header button').onclick = close;
    document.body.append(dialog);
    dialog.showModal();
    if (type === 'offline') { U.library.show(dialog); return; }

    const rows = () => L.read(type,uid);
    const save = (id,row) => {
      const next = rows().filter(r => r.id !== id);
      if (row) next.unshift(row);
      if (next.length > 500 || !L.write(type,uid,next)) {
        alert(tr('Saxlanılmadı. Yaddaşı və 500 qeyd limitini yoxla.','Not saved. Check storage and the 500 item limit.'));
        return false;
      }
      return true;
    };
    const marks = type === 'bookmarks';
    let subject=context.subject ?? null;
    const cancel = () => button(tr('Geri','Back'),'list');
    const edit = row => {
      const a = marks ? 'title' : 'front', b = marks ? 'note' : 'back';
      const first = marks ? tr('Başlıq','Title') : tr('Sual','Question');
      const second = marks ? tr('Qeyd','Note') : tr('Cavab','Answer');
      body.innerHTML = `<form>
        ${marks?'':`<label>${tr('Fənn','Subject')}<input name="subject" maxlength="256" placeholder="${tr('Ümumi','General')}"></label>`}
        <label>${first}<textarea name="a" required maxlength="${marks?120:1500}" rows="${marks?1:3}"></textarea></label>
        <label>${second}<textarea name="b" ${marks?'':'required'} maxlength="1500" rows="4"></textarea></label>
        <div>${cancel()}<button type="submit" class="btn btn--primary btn--sm">${tr('Saxla','Save')}</button></div>
      </form>`;
      const form = body.querySelector('form');
      form.elements.a.value = row[a] || '';
      form.elements.b.value = row[b] || '';
      if (!marks) form.elements.subject.value=row.subject ?? subject ?? '';
      form.elements.a.focus();
      form.onsubmit = e => {
        e.preventDefault();
        const left = form.elements.a.value.trim(), right = form.elements.b.value.trim();
        if (!left || (!marks && !right) || left.length > (marks?120:1500) || right.length>1500) {
          alert(tr('Sahələri və mətn uzunluğunu yoxla.','Check the fields and text length.'));
          return;
        }
        const item = {...row,id:row.id || crypto.randomUUID(),[a]:left,[b]:right};
        if (!marks) {
          item.subject=form.elements.subject.value.trim();
          subject=item.subject;
          if (!row.id || row.front!==left || row.back!==right) {
            item.stage=0;
            item.due=row.reviewed===today() ? row.due : today();
          }
        }
        if (save(item.id,item)) list();
      };
    };
    const material = row => U.getIndex().find(m => L.version(m) === row.version);
    let visible, queue, current, groups;
    function list() {
      visible = rows();
      if (marks && context.material) visible = visible.filter(row => row.version === L.version(context.material));
      let dashboard='';
      if (!marks) {
        const {target,reward}=window.UNECMissionRules.cards;
        const done=visible.filter(r=>r.reviewed===today()).length;
        groups=[...new Set(visible.map(r=>r.subject||''))].sort((a,b)=>a.localeCompare(b,'az'));
        if (!groups.includes(subject)) subject=null;
        dashboard=`<div class="deck-goal"><div><b>${tr('Günün hədəfi','Daily goal')}</b><strong>${Math.min(done,target)} / ${target}</strong></div>
          <progress aria-label="${tr('Günün hədəfi','Daily goal')}" value="${done}" max="${target}"></progress>
          <small>${uid?tr('Hər kart gündə bir dəfə sayılır. Sinxronlaşdıqdan sonra','Each card counts once per day. After sync')+' · +'+reward+' XP':
            tr('XP qazanmaq üçün hesabına daxil ol.','Sign in to earn XP.')}</small></div>
          <label class="deck-filter">${tr('Fənn','Subject')}<select>
          <option value="">${tr('Bütün fənlər','All subjects')} · ${visible.length}</option>
          ${groups.map((name,i)=>`<option value="${i+1}">${esc(name||tr('Ümumi','General'))} · ${visible.filter(r=>(r.subject||'')===name).length}</option>`).join('')}
          </select></label>`;
        if (subject!==null) visible=visible.filter(r=>(r.subject||'')===subject);
      }
      const due = visible.filter(row => row.due <= today());
      const add = marks ? (context.material ? button(tr('Bu səhifəni saxla','Bookmark this page')+' · '+context.page,'add',true) : '') :
        button(tr('Yeni kart','New card'),'add',true) + (due.length ? button(tr('Təkrar et','Review')+' · '+due.length,'practice') : '');
      body.innerHTML = dashboard+`<div class="desk-tools">${add}</div>`;
      if (!marks) {
        const select=body.querySelector('select');
        select.selectedIndex=groups.indexOf(subject)+1;
        select.onchange=()=>{
          subject=groups[select.selectedIndex-1]??null;
          list();
          body.querySelector('select').focus();
        };
      }
      if (!visible.length) {
        const hint = document.createElement('p');
        hint.textContent = marks ? tr('PDF oxuyucusunda səhifəyə əlfəcin əlavə et.','Bookmark a page in the PDF reader.') :
          tr('Öz sualını yaz və ya səhv dəftərindəki məşqdən kart yarat.','Write a question or create a card from mistake practice.');
        body.append(hint);
      }
      visible.forEach((r,i) => {
        const article = document.createElement('article');
        article.dataset.index = i;
        const m = marks && material(r);
        const detail = marks ? (m?.name || tr('Versiya dəyişib','Version changed'))+' · '+tr('Səh. ','p. ')+r.page :
          (r.subject||tr('Ümumi','General'))+' · '+tr('Təkrar','Review')+' · '+r.due;
        article.innerHTML = `<small>${esc(detail)}</small><strong>${esc(marks?r.title:r.front)}</strong>
          ${marks && r.note ? '<p>'+esc(r.note)+'</p>':''}
          <div>${marks ? (m ? button(tr('Aç','Open'),'go') : '') : button(tr('Məşq','Practice'),'one')}
          ${marks && r.note ? button(tr('Kart yarat','Make card'),'card') : ''}
          ${button(tr('Düzəliş','Edit'),'edit')}${button(tr('Sil','Delete'),'delete')}</div>`;
        body.append(article);
      });
      dialog.scrollTop = 0;
    }
    function next() {
      current = queue.shift();
      if (!current) { list(); return; }
      body.innerHTML = `<article class="desk-review"><small>${tr('Qalıb','Remaining')} · ${queue.length+1}</small>
        <strong>${esc(current.front)}</strong>${button(tr('Cavabı göstər','Show answer'),'flip',true)}
        <section hidden><p>${esc(current.back)}</p>
          ${button(tr('Sualı göstər','Show question'),'front')}
          <div>${button(tr('Yenidən','Again'),'again')}
        ${button(tr('Bilirəm','Got it'),'known',true)}</div></section></article>${cancel()}`;
      dialog.scrollTop=0;
      body.querySelector('button').focus();
    }
    body.onclick = e => {
      const action = e.target.closest('[data-desk]')?.dataset.desk;
      if (!action || L.owner() !== uid) return;
      const row = visible?.[e.target.closest('article')?.dataset.index];
      switch (action) {
        case 'list': list(); break;
        case 'add': edit(marks ? {version:L.version(context.material),page:context.page,title:tr('Səhifə ','Page ')+context.page} : {}); break;
        case 'edit': edit(row); break;
        case 'delete':
          if (confirm(tr('Bu qeydi silmək istəyirsən?','Delete this item?')) && save(row.id)) list();
          break;
        case 'go':
          close();
          if (context.reader) context.jump(row.page);
          else U.reader.open(material(row),false,null,row.page);
          break;
        case 'card':
          close();
          open('cards',{draft:{subject:material(row)?.subject,front:row.title,back:row.note}});
          break;
        case 'practice': case 'one':
          queue = row ? [row] : visible.filter(r=>r.due<=today()).sort((a,b)=>a.due.localeCompare(b.due));
          next();
          break;
        case 'flip':
          body.querySelector('.desk-review').classList.add('turned');
          body.querySelector('section').hidden = false;
          e.target.closest('button').hidden = true;
          body.querySelector('[data-desk=again]').focus({preventScroll:true});
          break;
        case 'front':
          body.querySelector('.desk-review').classList.remove('turned');
          body.querySelector('section').hidden=true;
          body.querySelector('[data-desk=flip]').hidden=false;
          body.querySelector('[data-desk=flip]').focus({preventScroll:true});
          break;
        case 'again': case 'known': {
          const latest=rows().find(r=>r.id===current.id);
          if (!latest || latest.front!==current.front || latest.back!==current.back) { list(); break; }
          if (save(current.id,window.UNECFlashcards.review(latest,action==='known',today()))) next();
          break;
        }
      }
    };
    window.addEventListener('unec:studychange', event => {
      if (event.detail.keys.includes(type) && !body.querySelector('form,.desk-review')) list();
    },options);
    if (context.draft) edit(context.draft);
    else list();
  }
  U.desk = {open};
})(window.UNEC,window.UNECLearning);
