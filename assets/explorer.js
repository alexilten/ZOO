/* ------------------------------------------------------------------
   The Explorer: the live dashboard around the model.
   mountExplorer(root, { embedded }) builds the whole UI into root.
   embedded = inside the page deck: a plain wheel turns the page,
   a pinch (ctrl + wheel) zooms the model.
------------------------------------------------------------------- */
import { createModel, VIEWS } from './model.js?v=10';
import { mountVisit } from './visit.js';
import { mountExport } from './export-panel.js';

const B = window.BLDG;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const ft = v => { const s = v < 0 ? '−' : '+'; v = Math.abs(v); const f = Math.floor(v), i = Math.round((v - f) * 12); return `${s}${f}′-${i}″`; };
const hour = h => { const H = Math.floor(h) % 24, m = Math.round((h % 1) * 60); const ap = H >= 12 ? 'pm' : 'am'; const h12 = ((H + 11) % 12) + 1; return `${h12}:${String(m).padStart(2, '0')} ${H === 0 && h >= 24 ? 'am' : ap}`; };

const PRESETS = [
  { k: 'roof', t: 'Roof', z: 90 },
  { k: 'l2', t: 'Level 2', z: 20.5 },
  { k: 'ground', t: 'Ground', z: 7 },
  { k: 'basement', t: 'Basement', z: -8 }
];

export function mountExplorer(root, opts = {}) {
  const embedded = !!opts.embedded;
  root.classList.add('xp');
  if (embedded) root.classList.add('xp-embedded');
  root.innerHTML = `
    <div class="xp-canvas"></div>
    <header class="xp-top">
      <div class="xp-brand"><span class="caps">NUZOO</span><b>256 Grant</b><span class="caps xp-live">Explorer</span><button class="xp-exp-open" aria-expanded="false">Export</button></div>
      <div class="seg xp-views" role="tablist">
        <button data-view="axon" class="on">Axon</button><button data-view="plan">Plan</button>
        <button data-view="section">Section A</button><button data-view="long">Section B</button>
        <button data-view="elevS">Sutter elev.</button><button data-view="elevE">Grant elev.</button>
      </div>
      <div class="xp-time">
        <div class="seg xp-mode"><button data-mode="day" class="on">Day</button><button data-mode="night">After Dark</button></div>
        <label class="xp-clock" title="Daylight follows the real sun at this corner on an equinox day"><input type="range" min="9" max="24" step=".25" value="13" aria-label="Time of day"><span>1:00 pm</span></label>
      </div>
    </header>

    <aside class="xp-panel">
      <div class="xp-tabs"><div class="seg" role="tablist" aria-label="Panel">
        <button data-pane="building" role="tab" class="on" aria-selected="true">Building</button><button data-pane="crowd" role="tab" aria-selected="false">Live crowd</button></div></div>
      <div data-pane-of="building">
      <section class="xp-stats">
        <div><dt data-s="area">0</dt><dd>Net sf in view</dd></div>
        <div><dt data-s="occ">0</dt><dd>Occupants</dd></div>
        <div><dt data-s="rooms">0</dt><dd>Rooms</dd></div>
        <div><dt data-s="enc">0</dt><dd>Encounters</dd></div>
      </section>

      <section>
        <h4 class="caps">Cut</h4>
        <div class="ctl">
          <div class="row"><span>Level cut</span><output data-o="cutZ"></output></div>
          <input type="range" data-k="cutZ" min="-15" max="90" step=".5">
          <div class="chips">${PRESETS.map(p => `<button data-preset="${p.k}">${p.t}</button>`).join('')}</div>
        </div>
        <div class="ctl">
          <div class="row"><label class="tog"><input type="checkbox" data-k="yOn"><i></i>Section A-A <small>east–west</small></label><output data-o="cutY"></output></div>
          <input type="range" data-k="cutY" min="2" max="110" step=".25">
          <div class="row sub"><span>Looking</span><button class="mini" data-flip="yFlip">south</button></div>
        </div>
        <div class="ctl">
          <div class="row"><label class="tog"><input type="checkbox" data-k="xOn"><i></i>Section B-B <small>north–south</small></label><output data-o="cutX"></output></div>
          <input type="range" data-k="cutX" min="2" max="214" step=".25">
          <div class="row sub"><span>Looking</span><button class="mini" data-flip="xFlip">east</button></div>
        </div>
        <div class="ctl two">
          <div><div class="row"><span>Explode</span><output data-o="explode"></output></div><input type="range" data-k="explode" min="0" max="1" step=".01"></div>
          <div><div class="row"><span>Floors above</span><output data-o="upper"></output></div><input type="range" data-k="upper" min="0" max="1" step=".01"></div>
        </div>
      </section>

      <section>
        <h4 class="caps">Key plan <small data-kp-level>Ground</small></h4>
        <svg class="xp-key" viewBox="-70 -22 300 166" preserveAspectRatio="xMidYMid meet"></svg>
        <p class="hint">Drag a red line to move its cut. Click a room to open it.</p>
      </section>

      <section>
        <div class="row h"><h4 class="caps">Color by</h4>
          <div class="seg small xp-color"><button data-color="program" class="on">Program</button><button data-color="occupancy">Density</button><button data-color="ceiling">Ceiling</button></div></div>
        <ul class="xp-legend"></ul>
      </section>

      <section>
        <h4 class="caps">Layers</h4>
        <div class="ctl"><div class="row"><label class="tog"><input type="checkbox" data-city><i></i>Surrounding city</label></div><small class="aside" data-city-note></small></div>
        <div class="ctl"><div class="row"><label class="tog"><input type="checkbox" data-orbs checked><i></i>Room orbs</label><small class="aside">Click one to step inside</small></div></div>
        <div class="ctl"><div class="row"><label class="tog"><input type="checkbox" data-live><i></i>Live crowd</label></div><small class="aside" data-live-note></small></div>
        <div class="ctl"><div class="row"><label class="tog"><input type="checkbox" data-labels><i></i>Room names</label></div></div>
      </section>

      <section>
        <div class="row h"><h4 class="caps">Rooms</h4></div>
        <div class="xp-rooms"></div>
      </section>
      </div>
      <div data-pane-of="crowd" hidden></div>
    </aside>

    <article class="xp-card" hidden></article>
    <div class="xp-hud" hidden>
      <div class="caps" data-h-k></div>
      <b data-h-n></b>
      <p data-h-u></p>
      <div class="hb"><span>Drag to look around. Walk with W A S D or the arrow keys, or click the floor. Click an orb to jump rooms. Esc to leave.</span>
      <button data-exit>Back to the model</button></div>
    </div>
    <div class="xp-zoom"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit" aria-label="Reset view">⤢</button></div>
    <div class="xp-north" title="True north"><svg viewBox="-20 -20 40 40" role="img" aria-label="True north"><g><path d="M0 -13 L5.5 7 L0 3.6 L-5.5 7 Z"/></g></svg><span>N</span></div>
    <div class="xp-foot">Traced from the SD set, December 2026. Dimensions approximate, field verify.</div>
    <div class="xp-lightbox" hidden></div>`;

  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const model = createModel($('.xp-canvas'), { interactive: true, zoom: !embedded, labels: false, frame: 340, offsetX: -.11, state: { upper: .35 }, orbs: true, safeRight: 370,
    photos: window.VISIT && { site: window.VISIT, base: opts.base || '' } });
  const S = model.state;
  let crowd = null;                                      // the live crowd (flow.js), once it has been switched on
  mountExport(root, model, $('.xp-exp-open'));
  if (embedded) {
    model.three.renderer.domElement.addEventListener('wheel', e => {
      if (model.pov || !e.ctrlKey) return;     // plain wheel bubbles up to the deck
      e.preventDefault(); e.stopPropagation();
      model.set({ zoom: Math.max(model.city ? .16 : .45, Math.min(9, S.zoom * Math.exp(-e.deltaY * .01))) });
    }, { passive: false });
  }

  /* ---------- controls ---------- */
  const outFmt = {
    cutZ: v => v >= 90 ? 'Roof' : ft(v), cutY: v => `${ft(v).slice(1)} S`, cutX: v => `${ft(v).slice(1)} W`,
    explode: v => Math.round(v * 100) + '%', upper: v => Math.round(v * 100) + '%'
  };
  function syncControls() {
    if (crowd) $('[data-k=explode]').max = crowd.on ? 3 : 1;          // the crowd view pulls the floors further apart
    $$('input[type=range][data-k]').forEach(i => { if (document.activeElement !== i) i.value = S[i.dataset.k]; });
    $$('input[type=checkbox][data-k]').forEach(i => i.checked = S[i.dataset.k] > .5);
    $$('output[data-o]').forEach(o => o.textContent = outFmt[o.dataset.o](S[o.dataset.o]));
    $('[data-flip=yFlip]').textContent = S.yFlip ? 'north' : 'south';
    $('[data-flip=xFlip]').textContent = S.xFlip ? 'west' : 'east';
    $$('[data-preset]').forEach(b => b.classList.toggle('on', Math.abs(PRESETS.find(p => p.k === b.dataset.preset).z - S.cutZ) < .6));
    drawKeyCuts(); stats(); compass();
  }
  $$('input[type=range][data-k]').forEach(i => i.addEventListener('input', () => {
    const k = i.dataset.k, v = +i.value, p = { [k]: v };
    if (k === 'cutY') p.yOn = 1;
    if (k === 'cutX') p.xOn = 1;
    model.set(p); syncControls();
  }));
  $$('input[type=checkbox][data-k]').forEach(i => i.addEventListener('change', () => { model.set({ [i.dataset.k]: i.checked ? 1 : 0 }); syncControls(); }));
  $$('[data-flip]').forEach(b => b.addEventListener('click', () => { model.set({ [b.dataset.flip]: S[b.dataset.flip] ? 0 : 1 }); syncControls(); }));
  $$('[data-preset]').forEach(b => b.addEventListener('click', () => {
    const p = PRESETS.find(p => p.k === b.dataset.preset);
    model.to({ cutZ: p.z, upper: p.z > 80 ? .9 : 0 }, 800); keyLevel(p.z < 0 ? 'B' : 'G');
  }));

  /* views */
  function view(name) {
    $$('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === name));
    const v = { ...VIEWS[name] };
    if (name === 'plan') Object.assign(v, { cutZ: S.cutZ > 20 ? 7 : S.cutZ, upper: 0, explode: 0, xOn: 0, yOn: 0 });
    if (name === 'section') Object.assign(v, { yOn: 1, xOn: 0, yFlip: 0, cutZ: 90, explode: 0, upper: Math.max(S.upper, .6) });
    if (name === 'long') Object.assign(v, { xOn: 1, yOn: 0, xFlip: 0, cutZ: 90, explode: 0, upper: Math.max(S.upper, .6) });
    if (name === 'axon') Object.assign(v, { xOn: 0, yOn: 0 });
    if (name === 'elevS' || name === 'elevE') Object.assign(v, { xOn: 0, yOn: 0, cutZ: 90, explode: 0, upper: 1 });
    if (model.pov) model.exitPov();
    if (name === 'axon' && crowd && crowd.on) return crowd.floors();
    ['xOn', 'yOn', 'xFlip', 'yFlip'].forEach(k => { if (k in v) { model.set({ [k]: v[k] }); delete v[k]; } });
    model.to(v, 1100);
    if (v.cutZ != null) keyLevel(v.cutZ < 0 ? 'B' : 'G');
  }
  $$('[data-view]').forEach(b => b.addEventListener('click', () => view(b.dataset.view)));

  /* zoom buttons */
  $$('[data-z]').forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.z;
    if (z === 'fit' && crowd && crowd.on && S.elev > 5) crowd.floors();
    else if (z === 'fit') model.to({ zoom: 1, tx: 0, ty: S.elev < 5 ? 25 : 0, tz: 0 }, 700);
    else model.to({ zoom: Math.max(model.city ? .16 : .45, Math.min(9, S.zoom * (z === 'in' ? 1.35 : 1 / 1.35))) }, 350);
  }));

  /* day / after dark */
  const clock = $('.xp-clock input'), clockOut = $('.xp-clock span');
  function setMode(m, fromClock) {
    model.setMode(m);
    root.dataset.mode = m;
    $$('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    if (!fromClock) { clock.value = m === 'day' ? 13 : 20.5; clockOut.textContent = hour(+clock.value); }
    model.setHour(+clock.value);
    legend(); rooms(); if (current) card(current);
    opts.onMode && opts.onMode(m);
  }
  const pickMode = m => crowd && crowd.on ? m !== model.mode && crowd.jump(m === 'day' ? 13 : 20.5) : setMode(m);      // with the crowd on, its day moves instead
  $$('[data-mode]').forEach(b => b.addEventListener('click', () => pickMode(b.dataset.mode)));
  clock.addEventListener('change', () => { if (crowd && crowd.on) crowd.jump(+clock.value); });
  clock.addEventListener('input', () => {
    const h = +clock.value; clockOut.textContent = hour(h);
    if (crowd && crowd.on) return crowd.scrub(h);
    const m = h >= 18 ? 'night' : 'day';
    if (m !== model.mode) setMode(m, true); else model.setHour(h);
  });

  /* colour by */
  let colorBy = 'program';
  $$('[data-color]').forEach(b => b.addEventListener('click', () => {
    colorBy = b.dataset.color; model.setColorBy(colorBy);
    $$('[data-color]').forEach(x => x.classList.toggle('on', x === b)); legend(); rooms(); keyZones();
  }));
  function legend() {
    const ul = $('.xp-legend');
    if (colorBy === 'program') {
      const used = new Set(B.zones.map(z => model.mode === 'night' && z.nightCat ? z.nightCat : z.cat));
      ul.className = 'xp-legend';
      ul.innerHTML = Object.entries(B.cats).filter(([k]) => used.has(k)).map(([k, c]) =>
        `<li><i style="background:${c.color}"></i>${esc(c.name)}</li>`).join('');
    } else {
      const [a, b, lo, hi] = colorBy === 'occupancy' ? ['var(--ramp-lo-o)', '#ef5a2f', 'Sparse', '60 per 1,000 sf'] : ['var(--ramp-lo-c)', '#2b6e9c', '10 ft', '34 ft 6 in'];
      ul.className = 'xp-legend ramp';
      ul.innerHTML = `<li class="bar" style="background:linear-gradient(90deg, ${a}, ${b})"></li><li class="ends"><span>${lo}</span><span>${hi}</span></li>`;
    }
  }

  /* layers */
  $('[data-labels]').addEventListener('change', e => model.setLabels(e.target.checked));
  $('[data-orbs]').addEventListener('change', e => model.setOrbs(e.target.checked));

  /* the live crowd: off until asked for, and fetched the first time */
  const liveT = $('[data-live]'), liveNote = $('[data-live-note]'), LIVE = 'Visitors moving through the day';
  liveNote.textContent = LIVE;
  let crowdLoad = null, crowdWant = false;
  function pane(name) {
    $$('[data-pane]').forEach(b => { const y = b.dataset.pane === name; b.classList.toggle('on', y); b.setAttribute('aria-selected', y); });
    $$('[data-pane-of]').forEach(d => d.hidden = d.dataset.paneOf !== name);
    $('.xp-panel').scrollTop = 0;
  }
  /** on, what to start with ({ day, peak, at, heat }), and whether to open the crowd's panel. */
  async function setCrowd(on, start = {}, show = false) {
    crowdWant = liveT.checked = on;
    if (on) {
      liveNote.textContent = 'Loading…';
      try {
        crowdLoad ||= import('./flow.js?v=10').then(m => m.mountCrowd({ root, model, embedded, pane: $('[data-pane-of=crowd]'),
          setMode: m => setMode(m, true), clock: h => { if (document.activeElement !== clock || clock.value !== String(h)) clock.value = h; clockOut.textContent = hour(h); },
          off: () => setCrowd(false), changed: () => { syncControls(); if (current) card(current); } }));
        crowd = await crowdLoad;
      } catch (e) { console.error(e); crowdLoad = null; liveT.checked = crowdWant = false; liveNote.textContent = 'Could not load. Try again.'; return; }
      liveNote.textContent = LIVE;
      if (!crowdWant) return;
      crowd.start({ at: +clock.value, ...start });
      if (show) pane('crowd');
    } else { if (crowd) crowd.stop(); pane('building'); }
  }
  liveT.addEventListener('change', () => setCrowd(liveT.checked));
  $$('[data-pane]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.pane === 'crowd' && !(crowd && crowd.on)) setCrowd(true, {}, true); else pane(b.dataset.pane);
  }));

  /* surrounding city: off until asked for; pull back to take it in, and return on the way out */
  const cityT = $('[data-city]'), cityNote = $('[data-city-note]'), CITY_ZOOM = .5;
  const NOTE = 'Real blocks and heights around the site', CREDIT = 'Data © OpenStreetMap contributors, USGS lidar. Windows are illustrative.';
  cityNote.textContent = NOTE;
  let cityBack = null;
  async function setCity(on) {
    cityT.checked = on; root.classList.toggle('city', on);
    if (on) {
      cityNote.textContent = 'Loading…';
      try { await model.setCity(true); cityNote.textContent = CREDIT; }
      catch { cityT.checked = false; root.classList.remove('city'); model.setCity(false); cityNote.textContent = 'Could not load. Try again.'; return; }
      if (!cityT.checked) return;
      if (crowd && crowd.on && !model.pov && S.explode > .1) { cityBack = 1; crowd.floors('G', 1400, { zoom: CITY_ZOOM }); }       // the city only stands around a whole building
      else if (!model.pov && S.elev > 14 && S.zoom > CITY_ZOOM && S.zoom <= 1.2) { cityBack = S.zoom; model.to({ zoom: CITY_ZOOM }, 1400); }
    } else {
      model.setCity(false); cityNote.textContent = NOTE;
      if (!model.pov && (S.zoom < .45 || (cityBack && Math.abs(S.zoom - CITY_ZOOM) < .02))) model.to({ zoom: cityBack || 1 }, 900);
      cityBack = null;
    }
  }
  cityT.addEventListener('change', () => setCity(cityT.checked));

  /* eye level */
  const hud = $('.xp-hud');
  $('[data-exit]').addEventListener('click', () => model.exitPov());
  model.on('pov', p => {
    root.classList.toggle('pov', !!p);
    document.body.classList.toggle('xp-pov', !!p);
    hud.hidden = !p;
    if (!p) { keyLevel(S.cutZ < 0 ? 'B' : 'G'); drawYou(null); return; }
    const z = p.zone, night = model.mode === 'night';
    $('[data-h-k]').textContent = `${z.id} · ${z.level === 'G' ? 'Ground' : 'Basement'} · ${fmt(z.area)} sf · ${z.ceil}`;
    $('[data-h-n]').textContent = z.name;
    $('[data-h-u]').textContent = night ? z.night : z.day;
    if (kpLevel !== z.level) keyLevel(z.level);
    current = z; rooms(); keyZones();
  });
  model.on('povmove', p => drawYou(model.photo && !model.photo.at ? null : p));
  const visit = window.VISIT ? mountVisit({ root, model, base: opts.base || '', openRoom: id => openRoom(id, true) }) : null;

  /* true north, turning with the view */
  const needle = $('.xp-north g'), northN = $('.xp-north span');
  function compass() {
    const a = model.north, r = a * Math.PI / 180;
    needle.setAttribute('transform', `rotate(${a.toFixed(1)})`);
    northN.style.transform = `translate(-50%, -50%) translate(${(Math.sin(r) * 27).toFixed(1)}px, ${(-Math.cos(r) * 27).toFixed(1)}px)`;
  }
  model.on('turn', compass); model.on('povmove', compass); model.on('pov', compass);

  /* rooms list */
  function rooms() {
    const box = $('.xp-rooms');
    box.innerHTML = ['G', 'B'].map(L => `
      <div class="grp caps">${L === 'G' ? 'Ground' : 'Basement'}</div>
      ${B.zones.filter(z => z.level === L).map(z => `
        <button class="room${current && current.id === z.id ? ' on' : ''}" data-room="${z.id}">
          <i style="background:${model.zoneColor(z)}"></i><span class="id">${z.id}</span><span class="nm">${esc(z.name)}</span><span class="ar">${fmt(z.area)}</span>
        </button>`).join('')}`).join('');
  }
  root.addEventListener('click', e => {
    const r = e.target.closest('[data-room]'); if (!r) return;
    if (e.target.closest('[data-enter]')) return;
    if (model.pov) return model.enterPov(r.dataset.room);
    openRoom(r.dataset.room, true);
  });
  root.addEventListener('pointerover', e => { const r = e.target.closest('[data-room]'); if (r) model.hover(r.dataset.room); });
  root.addEventListener('pointerout', e => { const r = e.target.closest('[data-room]'); if (r) model.hover(null); });

  function openRoom(id, fly) {
    const z = B.zones.find(z => z.id === id); if (!z) return;
    // make sure the room can be seen: cut to its level
    const need = z.level === 'B' ? -8 : 7, extra = {};
    const apart = z.level === 'B' && S.explode > 1;                      // already in plain view
    if ((z.level === 'B' && S.cutZ > -1 && !apart) || (z.level === 'G' && (S.cutZ > 14 || S.cutZ < 0))) Object.assign(extra, { cutZ: need, upper: 0 });
    keyLevel(z.level);
    model.select(id);
    if (fly) model.focus(id, 1000, extra); else if (extra.cutZ != null) model.to(extra, 700);
  }

  /* selection card */
  let current = null;
  model.on('pick', z => { current = z; card(z); rooms(); keyZones(); });
  function card(z) {
    const el = $('.xp-card');
    if (!z) { el.hidden = true; return; }
    const night = model.mode === 'night';
    const media = [
      ...(z.r4 || []).map((src, i) => ({ t: 'img', src, cap: i ? 'Round 4, day' : 'Round 4, after dark' })),
      ...(z.r3 && !z.r4 ? [{ t: 'img', src: z.r3, cap: 'Round 3 view' }] : []),
      ...(z.refs || []).map(src => ({ t: 'img', src, cap: 'Reference' })),
      ...(z.motion || []).map(n => ({ t: 'vid', src: `media/motion/${n}.mp4`, poster: `media/motion/${n}.jpg`, cap: 'Motion' }))
    ];
    const base = opts.base || '';
    el.hidden = false;
    el.innerHTML = `
      <button class="x" aria-label="Close">×</button>
      <div class="caps k"><i style="background:${model.zoneColor(z)}"></i>${z.id} · ${z.level === 'G' ? 'Ground' : 'Basement'} · ${esc(B.cats[night && z.nightCat ? z.nightCat : z.cat].name)}</div>
      <h3>${esc(z.name)}</h3>
      <dl class="m">
        <div><dt>${fmt(z.area)}</dt><dd>Net sf</dd></div>
        <div><dt>${esc(z.ceil)}</dt><dd>Ceiling</dd></div>
        <div><dt>${z.occ || '–'}</dt><dd>Occupants</dd></div>
      </dl>
      ${crowd && crowd.on ? crowd.card(z) : ''}
      <div class="use ${night ? '' : 'now'}"><span class="caps">Day · 9–6</span><p>${esc(z.day)}</p></div>
      <div class="use ${night ? 'now' : ''}"><span class="caps">After Dark · 6–12</span><p>${esc(z.night)}</p></div>
      ${z.id !== 'B9' ? `<button class="enter" data-enter="${z.id}">Step inside <span>→</span></button>` : ''}
      ${visit ? visit.card(z) : ''}
      ${z.tech ? `<p class="tech"><span class="caps">Encounter / tech</span>${esc(z.tech)}</p>` : ''}
      ${z.verify ? `<p class="verify"><span class="caps">Field verify</span>${esc(z.verify)}</p>` : ''}
      ${media.length ? `<div class="strip">${media.map((m, i) => `<button data-media="${i}" title="${m.cap}">${m.t === 'img'
        ? `<img src="${base}${m.src}" alt="" loading="lazy">` : `<img src="${base}${m.poster}" alt=""><span class="play">▶</span>`}</button>`).join('')}</div>` : ''}`;
    el.querySelector('.x').onclick = () => model.select(null);
    const en = el.querySelector('[data-enter]'); if (en) en.onclick = () => model.enterPov(z.id);
    el.querySelectorAll('[data-media]').forEach(b => b.onclick = () => lightbox(media[+b.dataset.media], base));
  }
  function lightbox(m, base) {
    const lb = $('.xp-lightbox');
    lb.hidden = false;
    lb.innerHTML = m.t === 'img' ? `<img src="${base}${m.src}" alt="">` : `<video src="${base}${m.src}" autoplay loop muted playsinline></video>`;
    lb.onclick = () => { lb.hidden = true; lb.innerHTML = ''; };
  }

  /* ---------- key plan ---------- */
  const svg = $('.xp-key');
  const NS = 'http://www.w3.org/2000/svg';
  const P = pts => pts.map(([x, y]) => `${x},${111.3 - y}`).join(' ');
  let kpLevel = 'G';
  svg.innerHTML = `
    <g class="kz"></g>
    <polygon class="kp-out" points=""></polygon>
    <g class="kphotos"></g>
    <g class="kcut"><line class="ky" x1="-70" x2="230"/><rect class="kyh" x="-70" width="300" height="8"/>
      <line class="kx" y1="-22" y2="150"/><rect class="kxh" y="-22" width="8" height="172"/></g>
    <g class="you" style="display:none"><path d="M0 0 L-9 -16 A18 18 0 0 1 9 -16 Z"/><circle r="2.6"/></g>
    <text class="kst" x="100" y="${111.3 + 12}" text-anchor="middle">SUTTER ST</text>
    <text class="kst" x="${216 + 6}" y="50" transform="rotate(90 222 50)" text-anchor="middle">GRANT AVE</text>
    <g class="kn" transform="translate(-52 118) rotate(${-B.geo.bearingY})"><title>True north</title><path d="M0 -13 L5 6 L0 3 L-5 6 Z"/></g><text class="kst kn" x="-52" y="142" text-anchor="middle">N</text>`;
  function keyLevel(L) {
    kpLevel = L;
    svg.querySelectorAll('.kn').forEach(e => { e.style.display = kpLevel === 'B' ? 'none' : ''; });     // the basement fills that corner
    root.querySelector('[data-kp-level]').textContent = L === 'G' ? 'Ground' : 'Basement';
    svg.querySelector('.kp-out').setAttribute('points', P(L === 'G' ? B.ground : B.basement));
    keyZones();
  }
  function keyZones() {
    const g = svg.querySelector('.kz');
    g.innerHTML = B.zones.filter(z => z.level === kpLevel).map(z =>
      `<polygon data-room="${z.id}" class="${current && current.id === z.id ? 'on' : ''}" points="${P(z.poly)}" style="fill:${model.zoneColor(z)}"><title>${esc(z.name)}</title></polygon>`).join('');
    if (visit) svg.querySelector('.kphotos').innerHTML = visit.plan(kpLevel);
  }
  function drawKeyCuts() {
    const yy = 111.3 - S.cutY, xx = S.cutX;
    const set = (sel, a) => Object.entries(a).forEach(([k, v]) => svg.querySelector(sel).setAttribute(k, v));
    set('.ky', { y1: yy, y2: yy }); set('.kyh', { y: yy - 4 });
    set('.kx', { x1: xx, x2: xx }); set('.kxh', { x: xx - 4 });
    svg.querySelector('.ky').classList.toggle('off', !(S.yOn > .5));
    svg.querySelector('.kx').classList.toggle('off', !(S.xOn > .5));
  }
  function drawYou(p) {
    const g = svg.querySelector('.you');
    if (!p) { g.style.display = 'none'; return; }
    g.style.display = '';
    g.setAttribute('transform', `translate(${p.x} ${111.3 - p.y}) rotate(${p.yaw})`);
  }
  let drag = null;
  const svgPt = e => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  svg.addEventListener('pointerdown', e => {
    if (e.target.classList.contains('kyh') || e.target.classList.contains('ky')) drag = 'y';
    else if (e.target.classList.contains('kxh') || e.target.classList.contains('kx')) drag = 'x';
    if (drag) { svg.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = svgPt(e);
    if (drag === 'y') model.set({ yOn: 1, cutY: Math.max(2, Math.min(110, 111.3 - p.y)) });
    else model.set({ xOn: 1, cutX: Math.max(2, Math.min(214, p.x)) });
    syncControls();
  });
  svg.addEventListener('pointerup', () => drag = null);

  /* ---------- stats: what the current cut shows ---------- */
  const inKeep = z => {
    const [cx, cy] = centroidOf(z.poly);
    if (S.yOn > .5 && (S.yFlip ? cy > S.cutY : cy < S.cutY)) return false;
    if (S.xOn > .5 && (S.xFlip ? cx < S.cutX : cx > S.cutX)) return false;
    return B.levels[z.level].ff < S.cutZ;
  };
  let shown = {};
  function stats() {
    const vis = B.zones.filter(z => z.cat !== 'support' && inKeep(z));
    const v = { area: vis.reduce((a, z) => a + z.area, 0), occ: vis.reduce((a, z) => a + z.occ, 0), rooms: vis.length,
      enc: vis.filter(z => z.cat === 'encounter' || z.cat === 'immersive').length };
    Object.entries(v).forEach(([k, n]) => {
      const el = root.querySelector(`[data-s=${k}]`);
      if (shown[k] === n) return;
      const from = shown[k] || 0; shown[k] = n;
      const t0 = performance.now();
      const tick = t => { const p = Math.min(1, (t - t0) / 500); el.textContent = fmt(from + (n - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  }

  model.on('change', syncControls);

  /* keys (standalone only; the deck owns the arrows) */
  if (!embedded) {
    addEventListener('keydown', e => {
      if (e.target.closest('input')) return;
      const k = e.key.toLowerCase();
      if (k === '1') view('axon'); else if (k === '2') view('plan'); else if (k === '3') view('section'); else if (k === '4') view('long');
      else if (k === 'd') pickMode('day'); else if (k === 'n') pickMode('night');
      else if (k === 'p') setCrowd(!(crowd && crowd.on), {}, true);
      else if (k === 'c') setCity(!cityT.checked);
      else if (k === 'escape') { model.select(null); $('.xp-lightbox').hidden = true; }
    });
  }

  keyLevel('G'); legend(); rooms(); syncControls(); setMode('day');
  return { model, view, setMode, openRoom, openPhoto: id => model.enterPhoto(id), visit, setCity, setCrowd, get crowd() { return crowd; } };
}

function centroidOf(poly) {
  let a = 0, x = 0, y = 0;
  poly.forEach(([x0, y0], i) => { const [x1, y1] = poly[(i + 1) % poly.length], f = x0 * y1 - x1 * y0; a += f; x += (x0 + x1) * f; y += (y0 + y1) * f; });
  a /= 2; return [x / (6 * a), y / (6 * a)];
}
