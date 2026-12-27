(() => {
  'use strict';
  const dialog = document.getElementById('student-profile');
  const tr = (az,en) => lang === 'en' ? en : az;
  const fields = () => [
    ['faculty','landmark',tr('Fakültə','Faculty')],
    ['major','book-open',tr('İxtisas','Major')],
    ['year','graduation-cap',tr('Kurs','Year')],
    ['rank','sparkles',tr('Səviyyə','Level')]
  ];
  let current;

  // Only the source document travels with a button. The server looks up its author.
  function author(record,kind,room,message,css,label,avatar=false) {
    const esc = UNEC.esc;
    if (!record.uid) return `<span class="${css}">${esc(label)}</span>`;
    const title = t('studentProfile')+' · '+(record.name || t('dashStudent'));
    const source = JSON.stringify({kind,room,message});
    return `<button type="button" class="${css}" data-student="${esc(source)}"
      aria-haspopup="dialog" aria-label="${esc(title)}" ${avatar?'tabindex="-1"':''}>${esc(label)}</button>`;
  }
  function close() {
    current?.controller.abort();
    current = null;
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
  }
  const valid = state => current === state && dialog.open && getCurrentUser()?.uid === state.uid &&
    (!state.editor || DashboardLock.allowed());
  async function api(state,action,params={}) {
    const idToken = await getCurrentUser().getIdToken();
    if (!valid(state)) return;
    const response = await fetch('https://ericismyhero-github-io.vercel.app/api/ask',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...params,action:'student-profile-'+action,idToken}),
      signal:AbortSignal.any([state.controller.signal,AbortSignal.timeout(15000)])
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }
  function card(data) {
    const {esc,ic} = UNEC;
    const name = data.name || t('dashStudent');
    const rows = fields().filter(([key])=>data[key]).map(([key,icon,label])=>
      `<div><dt>${ic(icon)}${label}</dt><dd>${esc(data[key])}</dd></div>`).join('');
    return `<div class="sp-cover"><span>${esc(Array.from(name)[0].toLocaleUpperCase(lang==='en'?'en':'az'))}</span>
      <h3 dir="auto">${esc(name)}</h3></div>
      ${data.bio ? `<p dir="auto" class="sp-bio">${esc(data.bio)}</p>` : ''}
      ${rows ? '<dl>'+rows+'</dl>' : ''}
      ${!data.bio && !rows ? '<p>'+tr('Bu profildə əlavə məlumat paylaşılmayıb.','No additional details have been shared.')+'</p>' : ''}
      ${data.mine ? '<a class="btn btn--secondary" href="#/dashboard">Dashboard '+ic('chevron-right')+'</a>' : ''}`;
  }
  function form(data) {
    return `<form>
      <p>${tr('Yazışmada adına toxunan, hesaba daxil olmuş tələbələr təqdimatını və seçdiyin məlumatları görəcəklər.',
        'Signed-in students who tap your name in discussions can see your bio and the fields you select.')}</p>
      <label>${tr('Haqqımda','About me')}
        <textarea rows="3" name="bio" maxlength="160" placeholder="${tr('Maraqların və öyrəndiyin mövzular','Your interests and study topics')}">${UNEC.esc(data.bio)}</textarea>
      </label>
      <small>${tr('160 simvola qədər. Əlaqə məlumatlarını yazma.','Up to 160 characters. Leave out contact information.')}</small>
      <fieldset><legend>${tr('Profildə göstər','Show on profile')}</legend>
      ${fields().map(([key,icon,label])=>`<label>${UNEC.ic(icon)}${label}<input type="checkbox" name="${key}" ${data[key]?'checked':''}></label>`).join('')}
      </fieldset>
      <div role="alert"></div>
      <button type="submit" class="btn btn--primary">${tr('Yadda saxla','Save')}</button>
    </form>`;
  }
  async function open(source) {
    const user = getCurrentUser();
    if (!user) return openAuthModal('login');
    if (!source && !DashboardLock.allowed()) return;
    close();
    const state = current = {uid:user.uid,editor:!source,controller:new AbortController()};
    dialog.innerHTML = `<div class="sp-head"><h2 id="student-title">${t('studentProfile')}</h2>
      <button class="icon-btn" type="button" data-close aria-label="${tr('Bağla','Close')}">${UNEC.ic('x')}</button></div>
      <div class="sp-body"><p role="status">${tr('Yüklənir…','Loading…')}</p></div>`;
    dialog.querySelector('[data-close]').onclick = close;
    dialog.showModal();
    const body = dialog.querySelector('.sp-body');
    try {
      const data = await api(state,source?'view':'settings',source||{});
      if (!valid(state)) return;
      body.innerHTML = source ? card(data) : form(data);
    } catch (err) {
      if (!valid(state)) return;
      if (err.message==='404') {
        body.textContent = tr('Profil mövcud deyil.','Profile unavailable.');
        return;
      }
      body.innerHTML = `<p>${tr('Profil yüklənmədi.','Unable to load profile.')}</p>
        <button class="btn btn--secondary">${tr('Yenidən yoxla','Retry')}</button>`;
      body.querySelector('button').onclick = () => open(source);
    }
  }
  dialog.onsubmit = async event => {
    event.preventDefault();
    const state = current, form = event.target;
    if (!state?.editor || !valid(state) || form.querySelector('button').disabled) return;
    const settings = {bio:form.elements.bio.value.trim()};
    for (const [key] of fields()) settings[key] = form.elements[key].checked;
    const controls = form.querySelectorAll('button,textarea,input');
    controls.forEach(el=>el.disabled=true);
    try {
      await api(state,'save',{settings});
      if (!valid(state)) return;
      close();
      UNEC.toast(tr('Tələbə profili yadda saxlanıldı.','Student profile saved.'));
    } catch {
      if (!valid(state)) return;
      controls.forEach(el=>el.disabled=false);
      form.querySelector('[role=alert]').textContent = tr('Yadda saxlanılmadı. Yenidən yoxla.','Could not save. Try again.');
    }
  };
  dialog.oncancel = close;
  dialog.onclose = () => { if (!dialog.open) close(); };
  document.addEventListener('click',event=>{
    const trigger = event.target.closest('button[data-student]');
    if (trigger) open(JSON.parse(trigger.dataset.student));
  });
  document.getElementById('student-settings').onclick = () => open();
  for (const event of ['routechange','ownerchange','langchange'])
    window.addEventListener('unec:'+event,close);
  window.StudentProfile = {author,closeEditor:()=>{if(current?.editor)close();}};
})();
