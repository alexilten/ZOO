/* ------------------------------------------------------------------
   The deck: one page per screen, pinned model pages, chapters.
   Same engine as the Jeddah Tower site, with a live 3D stage and
   the Explorer mounted as a full-bleed page.
------------------------------------------------------------------- */
import { createModel } from './model.js?v=10';
import { mountExplorer } from './explorer.js?v=10';

const S = window.SITE;
const track = document.getElementById('track');
const viewport = document.getElementById('viewport');
const progress = document.querySelector('#progress span');
const menu = document.getElementById('menu');
const menuBtn = document.getElementById('menu-btn');
const panel = document.getElementById('menu-panel');
const stage = document.getElementById('stage');

const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------------------------------------------------------------
   Build the flat page list
--------------------------------------------------------------- */
const pages = [];
const chapterStart = {};
function add(html, kind, chapter, hash, extra = '') {
  const el = document.createElement('section');
  el.className = `page ${kind} ${extra}`;
  el.innerHTML = kind.startsWith('app') ? html : `<div class="frame">${html}</div>`;
  track.appendChild(el);
  pages.push({ el, kind, chapter, hash, dark: /\bdark\b/.test(extra) });
  return el;
}

// The building: text pages slide over one pinned, live model
const Bd = S.building;
let bFirst = -1, bLast = -1, model = null;
if (Bd) {
  const n = Bd.steps.length;
  bFirst = pages.length;
  Bd.steps.forEach((st, si) => {
    const facts = st.facts ? `<dl class="facts rv" style="--i:4">${st.facts.map(([v, k]) => `<div><dt>${esc(v)}</dt><dd>${esc(k)}</dd></div>`).join('')}</dl>` : '';
    const list = si === n - 1 ? `<ol class="unpack">${S.chapters.map((c, i) => `
        <li class="rv" style="--i:${i * .5 + 4}"><a href="#${c.id}" data-go="${c.id}"><span class="n">${pad(i + 1)}</span><span>${esc(c.title)}</span><span class="a">→</span></a></li>`).join('')}</ol>` : '';
    const brand = si === 0 ? `<div class="brand rv" style="--i:0"><span>NUZOO</span><i></i><span class="caps">Wildlife beyond limits</span></div>` : '';
    add(`
      <div class="tcol">
        ${brand}
        <div class="tstep caps rv" style="--i:0"><span class="n">${pad(si + 1)}</span><span class="of">/ ${pad(n)}</span><span class="k">${esc(st.kicker)}</span></div>
        <div class="ticks rv" style="--i:1">${Bd.steps.map((_, i) => `<i class="${i < si ? 'done' : i === si ? 'now' : ''}"></i>`).join('')}</div>
        <h2 class="rv" style="--i:2">${esc(st.title)}</h2>
        <p class="body rv" style="--i:3">${esc(st.body)}</p>
        ${facts}${list}
        ${si === 0 ? `<a class="begin caps rv" style="--i:6" href="#${Bd.id}-2" data-go="${Bd.id}-2"><i></i>Scroll to begin</a>` : ''}
        ${si === 2 || si === 4 ? `<div class="note rv" style="--i:6">${esc(Bd.note)}</div>` : ''}
      </div>`, 'tower', Bd.id, si ? `${Bd.id}-${si + 1}` : '', st.mode === 'night' ? 'night' : '');
  });
  bLast = pages.length - 1;
  chapterStart[Bd.id] = bFirst - 1;
}
const inStage = i => bFirst >= 0 && i >= bFirst && i <= bLast;

// Contents
add(`
  <div class="intro">
    <div class="caps rv" style="--i:0">${esc(S.project)} &nbsp;·&nbsp; ${esc(S.stage)}</div>
    <h1 class="rv" style="--i:1">${esc(S.title).replace(' ', ' <b>')}</b></h1>
    <p class="lede rv" style="--i:2">${esc(S.lede)}</p>
    <a class="begin caps rv" style="--i:3" href="#${S.chapters[0].id}" data-go="${S.chapters[0].id}"><i></i>Scroll to continue</a>
  </div>
  <ol class="toc">
    ${S.chapters.map((c, i) => `
      <li class="rv" style="--i:${i + 2}"><a href="#${c.id}" data-go="${c.id}">
        <span class="n">${pad(i + 1)}</span>
        <span class="t">${esc(c.title)}<span class="s">${esc(c.sub)}</span></span>
        <span class="c">${c.pages.some(p => p.type === 'app') ? '<em>Live</em>' : `${c.pages.length} pages`}</span>
        <span class="a">→</span>
      </a></li>`).join('')}
  </ol>`, 'landing', null, 'contents');
const contentsAt = pages.length - 1;

const apps = [];
S.chapters.forEach((c, ci) => {
  const num = pad(ci + 1), dk = c.dark ? 'dark' : '';
  chapterStart[c.id] = pages.length;
  add(`
    <div class="head">
      <div class="caps rv" style="--i:0">Chapter ${num}</div>
      <div class="num rv" style="--i:1">${num}</div>
      <h2 class="rv" style="--i:2">${esc(c.title)}</h2>
      <p class="sub rv" style="--i:3">${esc(c.sub)}</p>
      <p class="lede rv" style="--i:4">${esc(c.lede)}</p>
      <div class="deliv caps rv" style="--i:5"><span>Deliverable</span><span>${esc(c.deliverable)}</span></div>
    </div>
    <ol class="list">
      ${c.pages.map((p, pi) => `
        <li class="rv" style="--i:${Math.min(pi, 16) * .35 + 3}"><a href="#${c.id}-${pi + 1}" data-go="${c.id}-${pi + 1}">
          <span class="pn">${num}.${pad(pi + 1)}</span><span>${esc(p.title)}</span>
          ${p.type === 'placeholder' ? '<span class="tag">To develop</span>' : p.type === 'app' ? '<span class="tag live">Live</span>' : p.type === 'video' ? '<span class="tag live">Motion</span>' : '<span></span>'}
        </a></li>`).join('')}
    </ol>`, 'chapter', c.id, c.id, dk);

  c.pages.forEach((p, pi) => {
    const hash = `${c.id}-${pi + 1}`, label = `${num}.${pad(pi + 1)}`;
    if (p.type === 'image') add(`<img data-src="${esc(p.src)}" alt="${esc(p.title)}" decoding="async">`, 'media image', c.id, hash, dk);
    else if (p.type === 'photo') add(`<img data-src="${esc(p.src)}" alt="${esc(p.title)}" decoding="async" class="${p.fit === 'contain' ? 'contain' : ''}">
        <div class="cap rv" style="--i:2"><span class="caps">${label}</span><b>${esc(p.title)}</b>${p.cap ? `<span>${esc(p.cap)}</span>` : ''}</div>`, 'media photo', c.id, hash, dk);
    else if (p.type === 'video') add(`<video data-src="${esc(p.src)}" poster="${esc(p.poster || '')}" muted loop playsinline preload="none" aria-label="${esc(p.title)}"></video>
        <div class="cap rv" style="--i:2"><span class="caps">${label} · Motion</span><b>${esc(p.title)}</b>${p.cap ? `<span>${esc(p.cap)}</span>` : ''}</div>`, 'media video photo', c.id, hash, dk);
    else if (p.type === 'statement') add(`
        <div class="where"><span class="caps rv" style="--i:0">${num} &nbsp;${esc(c.title)}</span><span class="caps rv" style="--i:0">${label}</span></div>
        <div class="st-body">
          <div class="caps k rv" style="--i:1">${esc(p.kicker || '')}</div>
          <h3 class="rv" style="--i:2">${esc(p.title)}</h3>
          <p class="lead rv" style="--i:3">${esc(p.body)}</p>
        </div>
        <div class="st-cols">${(p.cols || []).map(([h, t], i) => `<div class="rv" style="--i:${i + 4}"><b>${esc(h)}</b><p>${esc(t)}</p></div>`).join('')}</div>`, 'statement', c.id, hash, dk);
    else if (p.type === 'render') add(`
        <img data-src="${esc(p.night || p.day)}" alt="${esc(p.title)}" decoding="async" class="r-img">
        ${p.day && p.night ? `<img data-src="${esc(p.day)}" alt="" decoding="async" class="r-img r-day">` : ''}
        <div class="r-cap rv" style="--i:2">
          <span class="caps">${label}${p.room ? ` · ${esc(p.room)}` : ''}</span>
          <b>${esc(p.title)}</b>
          ${p.note ? `<span class="r-note">${esc(p.note)}</span>` : ''}
        </div>
        ${p.day && p.night ? `<div class="r-seg rv" style="--i:3"><button class="on" data-r="night">After Dark</button><button data-r="day">Day</button></div>` : ''}`,
        'media photo render', c.id, hash);
    else if (p.type === 'grid') add(`
        <div class="g-head">
          <div><div class="caps rv" style="--i:0">${label} &nbsp;·&nbsp; ${esc(p.kicker || '')}</div><h3 class="rv" style="--i:1">${esc(p.title)}</h3></div>
          <p class="rv" style="--i:2">${esc(p.body || '')}</p>
        </div>
        <div class="g-grid">${p.items.map((it, k) => `
          <button class="g-tile rv" style="--i:${2 + k * .25}" data-lb="${esc(it.src)}">
            ${/\.mp4$/.test(it.src) ? `<video data-src="${esc(it.src)}" poster="${esc(it.poster)}" muted loop playsinline preload="none"></video><span class="g-m">Motion</span>`
              : `<img data-src="${esc(it.src)}" alt="${esc(it.t)}" decoding="async">`}
            <span class="g-c"><b>${esc(it.t)}</b>${it.room ? `<span>${esc(it.room)} · ${esc((window.BLDG.zones.find(z => z.id === it.room) || {}).name || '')}</span>` : ''}</span>
          </button>`).join('')}</div>`, 'grid', c.id, hash, dk);
    else if (p.type === 'app') { const el = add(`<div class="app-host"></div>`, 'app', c.id, hash); if (p.app) el.dataset.app = p.app; apps.push(el); }
    else add(`
        <svg class="border" preserveAspectRatio="none"><rect x="0" y="0" width="100%" height="100%"/></svg>
        <div class="where"><span class="caps rv" style="--i:0">${num} &nbsp;${esc(c.title)}</span></div>
        <div class="body"><h3 class="rv" style="--i:1">${esc(p.title)}</h3><div class="pill rv" style="--i:2">In development</div>
        <p class="brief rv" style="--i:3">${esc(p.brief)}</p></div>
        <div class="pageno caps rv" style="--i:4">${label}</div>`, 'placeholder', c.id, hash, dk);
  });
});

add(`
  <div class="caps rv" style="--i:0">${esc(S.project)} &nbsp;·&nbsp; ${esc(S.stage)}</div>
  <h2 class="rv" style="--i:1">Life is the art.<br>NUZOO is the frame.</h2>
  <p class="lede rv" style="--i:2">A working site. The model and its data live in <code>assets/building.js</code>.</p>
  <div class="ends rv" style="--i:3">
    <a class="back" href="#" data-go="contents">↑ &nbsp;Contents</a>
    <a class="back" href="explorer/" target="_blank" rel="noopener">Open the Explorer full screen ↗</a>
    <a class="back" href="explorer/?crowd=1" target="_blank" rel="noopener">Open the live crowd full screen ↗</a>
  </div>`, 'end', null, 'end');

/* ---------------------------------------------------------------
   Menu
--------------------------------------------------------------- */
panel.innerHTML = `
  <div class="where caps">Contents</div>
  ${Bd ? `<a href="#${Bd.id}" data-go="${Bd.id}" data-ch="${Bd.id}" style="--i:0"><span class="n">00</span><span>${esc(Bd.title)}<small>${esc(Bd.sub)}</small></span><span></span></a>` : ''}
  <a href="#contents" data-go="contents" style="--i:1"><span class="n"></span><span>Contents</span><span></span></a>
  <hr>
  ${S.chapters.map((c, i) => `
    <a href="#${c.id}" data-go="${c.id}" data-ch="${c.id}" style="--i:${i + 1}">
      <span class="n">${pad(i + 1)}</span><span>${esc(c.title)}<small>${esc(c.sub)}</small></span><span></span>
    </a>`).join('')}
  <hr>
  <a href="explorer/" target="_blank" rel="noopener" style="--i:${S.chapters.length + 1}"><span class="n">↗</span><span>Explorer, full screen<small>The live model on its own</small></span><span></span></a>
  <a href="explorer/?crowd=1" target="_blank" rel="noopener" style="--i:${S.chapters.length + 2}"><span class="n">↗</span><span>Live crowd, full screen<small>The Explorer with its crowd on</small></span><span></span></a>`;
const setMenu = open => {
  menu.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', open);
  menuBtn.setAttribute('aria-label', open ? 'Close chapters' : 'Open chapters');
};
menuBtn.addEventListener('click', e => { e.stopPropagation(); setMenu(!menu.classList.contains('open')); });
document.addEventListener('click', e => { if (!menu.contains(e.target)) setMenu(false); });

/* ---------------------------------------------------------------
   The pinned model
--------------------------------------------------------------- */
function stageModel() {
  if (model || !Bd) return model;
  const host = document.createElement('div');
  host.className = 'sframe';
  stage.appendChild(host);
  model = createModel(host, { interactive: false, frame: 300, offsetX: .22, state: Bd.steps[0].pose, streets: true, safeLeft: .42 });
  return model;
}
function setStep(k, { instant } = {}) {
  const st = Bd.steps[k]; if (!st) return;
  const m = stageModel();
  if (m.mode !== (st.mode || 'day')) m.setMode(st.mode || 'day');
  m.setLabels(!!st.labels);
  m.to({ ...st.pose }, instant ? 0 : 1400);
  document.body.classList.toggle('stage-night', st.mode === 'night');
}

/* ---------------------------------------------------------------
   Navigation engine
--------------------------------------------------------------- */
let index = 0, moving = false, endTimer = 0;
const H = () => viewport.clientHeight;

function place(i, dur) {
  track.style.setProperty('--dur', dur + 'ms');
  progress.parentElement.style.setProperty('--dur', dur + 'ms');
  track.classList.toggle('is-moving', dur > 0);
  track.style.transform = `translate3d(0, ${-i * H()}px, 0)`;
  progress.style.height = (i / (pages.length - 1) * 100) + '%';
  if (bFirst >= 0) {
    const off = i < bFirst ? bFirst - i : i > bLast ? bLast - i : 0;
    stage.style.setProperty('--dur', dur + 'ms');
    stage.classList.toggle('is-moving', dur > 0);
    stage.style.transform = `translate3d(0, ${off * H()}px, 0)`;
    stage.style.visibility = Math.abs(off) <= 1 || dur > 0 ? '' : 'hidden';
    model && model.pause(Math.abs(off) > 1 && dur === 0);
  }
  document.body.classList.toggle('is-dark', !!pages[i].dark || pages[i].el.classList.contains('night'));
}

function load(i) {
  for (let k = i - 1; k <= i + 2; k++) {
    const p = pages[k]; if (!p) continue;
    p.el.querySelectorAll('[data-src]').forEach(m => { m.src = m.dataset.src; m.removeAttribute('data-src'); });
    if (p.kind === 'app' && !p.app) {
      p.app = mountExplorer(p.el.querySelector('.app-host'), {
        embedded: true,
        onMode: m => { p.el.classList.toggle('night', m === 'night'); if (pages[index] === p) document.body.classList.toggle('is-dark', m === 'night'); }
      });
      if (p.el.dataset.app === 'crowd') p.app.setCrowd(true, { at: 11 }, true);              // the same Explorer, opened on its live crowd
      setTimeout(() => { if (pages[index] !== p) p.app.model.pause(true); }, 2500);          // made ready early: rest until its page comes up
    }
  }
}

function lock(i, prev) {
  moving = false;
  track.classList.remove('is-moving');
  if (prev !== i && pages[prev]) {
    pages[prev].el.classList.remove('is-active');
    pages[prev].el.querySelectorAll('video').forEach(v => v.pause());
    if (pages[prev].app) pages[prev].app.model.pause(true);
  }
  const el = pages[i].el;
  requestAnimationFrame(() => el.classList.add('is-active'));
  stage.classList.remove('is-moving');
  if (bFirst >= 0 && !inStage(i)) { stage.style.visibility = 'hidden'; model && model.pause(true); }
  el.querySelectorAll('video').forEach(v => { v.currentTime = 0; v.play().catch(() => {}); });
  if (pages[i].app) { pages[i].app.model.pause(false); pages[i].app.model.resize(); }
  load(i + 1);
}

function go(i, opts = {}) {
  i = Math.max(0, Math.min(pages.length - 1, i));
  if (i === index && !opts.force) return;
  const prev = index, dist = Math.abs(i - prev);
  index = i;
  const dur = opts.instant ? 0 : dist <= 1 ? 950 : Math.min(1700, 1000 + 160 * Math.log2(dist));
  load(i);
  moving = dur > 0;
  clearTimeout(endTimer);
  if (inStage(i)) { stageModel().pause(false); setStep(i - bFirst, { instant: opts.instant || !inStage(prev) && dist > 1 }); }
  place(i, dur);
  endTimer = setTimeout(() => lock(i, prev), dur + 20);
  syncChrome(i);
}

function syncChrome(i) {
  const p = pages[i];
  history.replaceState(null, '', p.hash ? '#' + p.hash : location.pathname + location.search);
  panel.querySelectorAll('a[data-ch]').forEach(a => a.classList.toggle('current', a.dataset.ch === p.chapter));
}

function resolve(hash) {
  hash = (hash || '').replace(/^#/, '');
  if (!hash) return 0;
  if (hash === 'end') return pages.length - 1;
  if (Bd && hash === Bd.id) return bFirst;
  if (hash === 'contents') return contentsAt;
  if (hash in chapterStart) return chapterStart[hash];
  const m = hash.match(/^(.*)-(\d+)$/);
  if (!m || !(m[1] in chapterStart)) return 0;
  return Math.min(chapterStart[m[1]] + +m[2], pages.length - 1);
}

document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]');
  if (!a) return;
  e.preventDefault(); setMenu(false); go(resolve(a.dataset.go));
});

/* wheel: one gesture = one page; panels inside the Explorer scroll on their own */
let lastWheel = 0, lastMag = 0;
function onWheel(e) {
  const now = performance.now();
  const mag = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? Math.abs(e.deltaY) : 0;
  const sameGesture = now - lastWheel < 140;
  const tail = sameGesture && mag <= lastMag + 2;
  lastWheel = now; lastMag = mag;
  if (moving || tail || mag < 6) return;
  go(index + (e.deltaY > 0 ? 1 : -1));
}
function scrollsInside(e) {
  const box = e.target.closest && e.target.closest('.xp-panel, .xp-card');
  if (!box || box.scrollHeight <= box.clientHeight + 1) return false;
  const atTop = box.scrollTop <= 0, atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
  return !((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atEnd));
}
viewport.addEventListener('wheel', e => {
  if (e.ctrlKey) { e.preventDefault(); return; }          // pinch: the Explorer zooms, the page stays
  if (scrollsInside(e)) { lastWheel = performance.now(); return; }
  e.preventDefault(); onWheel(e);
}, { passive: false });
stage.addEventListener('wheel', e => { e.preventDefault(); onWheel(e); }, { passive: false });

document.addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (document.body.classList.contains('xp-pov')) return;   // walking inside a room
  if (!document.getElementById('lightbox').hidden) return;
  const k = e.key;
  if (k === 'Escape') return setMenu(false);
  if (moving && k !== 'Home' && k !== 'End') return;
  if (['ArrowDown', 'PageDown', ' ', 'ArrowRight'].includes(k)) { e.preventDefault(); go(index + 1); }
  else if (['ArrowUp', 'PageUp', 'ArrowLeft'].includes(k)) { e.preventDefault(); go(index - 1); }
  else if (k === 'Home') { e.preventDefault(); go(0); }
  else if (k === 'End') { e.preventDefault(); go(pages.length - 1); }
});

/* touch: swipe pages, except inside the Explorer where a drag orbits */
let ty = null, tx = null;
viewport.addEventListener('touchstart', e => {
  if (e.target.closest('.xp')) { ty = null; return; }
  ty = e.touches[0].clientY; tx = e.touches[0].clientX;
}, { passive: true });
viewport.addEventListener('touchmove', e => { if (!e.target.closest('.xp')) e.preventDefault(); }, { passive: false });
viewport.addEventListener('touchend', e => {
  if (ty == null) return;
  const dy = ty - e.changedTouches[0].clientY, dx = tx - e.changedTouches[0].clientX;
  ty = null;
  if (moving || Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx)) return;
  go(index + (dy > 0 ? 1 : -1));
});

/* render pages: day / after dark switch */
document.addEventListener('click', e => {
  const b = e.target.closest('.r-seg [data-r]'); if (!b) return;
  const page = b.closest('.render');
  page.classList.toggle('show-day', b.dataset.r === 'day');
  page.querySelectorAll('.r-seg button').forEach(x => x.classList.toggle('on', x === b));
});

/* grid tiles open full screen */
const lb = document.createElement('div');
lb.id = 'lightbox'; lb.hidden = true;
document.body.appendChild(lb);
document.addEventListener('click', e => {
  const t = e.target.closest('[data-lb]');
  if (t) {
    const src = t.dataset.lb;
    lb.innerHTML = /\.mp4$/.test(src) ? `<video src="${esc(src)}" autoplay loop muted playsinline></video>` : `<img src="${esc(src)}" alt="">`;
    lb.hidden = false; return;
  }
  if (e.target.closest('#lightbox')) { lb.hidden = true; lb.innerHTML = ''; }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !lb.hidden) { lb.hidden = true; lb.innerHTML = ''; } });

/* app page: small up/down arrows, since the wheel belongs to the model there */
apps.forEach(el => {
  const nav = document.createElement('div');
  nav.className = 'app-nav';
  nav.innerHTML = `<button aria-label="Previous page" data-step="-1">↑</button><button aria-label="Next page" data-step="1">↓</button>`;
  nav.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) go(index + +b.dataset.step); });
  el.appendChild(nav);
});

/* ---------------------------------------------------------------
   Boot
--------------------------------------------------------------- */
addEventListener('resize', () => place(index, 0));
addEventListener('hashchange', () => { const i = resolve(location.hash); if (i !== index) go(i); });

index = resolve(location.hash);
load(index);
if (inStage(index)) setStep(index - bFirst, { instant: true });
place(index, 0);
syncChrome(index);
requestAnimationFrame(() => lock(index, index));
document.fonts && document.fonts.ready.then(() => place(index, 0));
window.deck = { go, pages: () => pages.length, resolve };
