import {holiday, paint, duration} from './holiday.mjs';

const home = () => ['', '#', '#/', '#/home'].includes(location.hash);
const key = 'unec-holiday-shown';
function present() {
  if (!home() || document.hidden || document.querySelector('dialog[open]')) return;
  const en = typeof lang !== 'undefined' && lang === 'en';
  const event = holiday(new Date(), en);
  if (!event) return;
  let store;
  try { store = localStorage; if (store.getItem(key) === event.day) return; }
  catch { try { store = sessionStorage; if (store.getItem(key) === event.day) return; } catch { return; } }

  const modal = document.createElement('dialog');
  if (!modal.showModal) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  modal.className = 'holiday-intro';
  modal.setAttribute('aria-label',event.cards.flat().join(' '));
  modal.innerHTML = `<div class="holiday-film">
    <video muted playsinline aria-hidden="true" poster="/media/baku-celebration.webp"></video>
    <canvas width="720" height="1280" aria-hidden="true"></canvas>
    <button type="button" autofocus>${en?'Skip':'Keç'} <span aria-hidden="true">›</span></button>
    <div class="holiday-progress"></div>
  </div>`;
  const video = modal.querySelector('video');
  const ctx = modal.querySelector('canvas').getContext('2d');
  if (!ctx) return;
  const progress = modal.querySelector('.holiday-progress');
  let frame, timer;
  const events = new AbortController();
  const close = () => {
    events.abort();
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    video.pause();
    modal.close();
    modal.remove();
  };
  modal.querySelector('button').onclick = close;
  modal.oncancel = close;
  for (const type of ['hashchange','pagehide']) window.addEventListener(type,close,{signal:events.signal});
  document.body.append(modal);
  modal.showModal();
  try { store.setItem(key,event.day); } catch {}
  if (still) {
    const lines = event.cards[1].slice();
    if (event.day.endsWith('12-31')) lines[2] = en?'Happy New Year!':'və Yeni iliniz mübarək!';
    paint(ctx,[[],lines],3);
    timer = setTimeout(close,5000);
    return;
  }
  video.muted = true;
  video.src = '/media/baku-celebration.mp4';
  video.play().catch(()=>{}); // The poster and captions work even if autoplay is denied.
  const start = performance.now();
  function tick(now) {
    const seconds = Math.max(0,(now-start)/1000);
    if (seconds >= duration) return close();
    paint(ctx,event.cards,seconds);
    progress.style.transform = 'scaleX(' + seconds/duration + ')';
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  timer = setTimeout(close, duration*1000 + 300);
}

if (home() && new URLSearchParams(location.search).get('splash') !== 'off') {
  if (document.documentElement.hasAttribute('data-splash')) {
    window.addEventListener('unec:splash-done', e => { if (e.detail.ok) present(); },{once:true});
  } else {
    present();
  }
}
