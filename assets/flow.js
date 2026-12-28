/* ------------------------------------------------------------------
   The Crowd: a live dashboard around the simulation.
   mountCrowd(root, { embedded }) builds the UI into root and drives the
   same three.js model as the Explorer. The simulation runs in two workers
   (crowd-host.js): the crowd on screen, and the whole day run ahead.
------------------------------------------------------------------- */
import { createModel } from './model.js?v=8';

const B = window.BLDG, C = window.CROWD;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Math.round(n).toLocaleString('en-US');
const clock = h => { const m = Math.floor(h * 60 + 1e-4), H = Math.floor(m / 60) % 24; return `${((H + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${H >= 12 ? 'pm' : 'am'}`; };
const mins = s => s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`;
const TYPES = Object.keys(C.groups), ZID = B.zones.map(z => z.id), LOAD = B.totals.occupants;

const SPEEDS = [[1, 'Real time'], [10, '10×'], [60, '1 min/s'], [300, '5 min/s'], [600, '10 min/s']];
const LAYERS = [['off', 'Off'], ['now', 'Now'], ['peak', 'Peak'], ['dwell', 'Time spent'], ['walk', 'Footfall']];
const NOTE = {
  off: 'People are coloured by group.', now: 'People per m² at this moment.', peak: 'The most crowded each spot has been so far today.',
  dwell: 'Where people have spent the day, as minutes of standing or walking per m².', walk: 'Where people have walked today, as passes per spot.'
};
const DARK = ['#17304f', '#1f4a7d', '#2a6cc4', '#4f97e6', '#93c2f5', '#e4f1ff'];
const VIEW = {
  both: { azim: 32, elev: 38, zoom: .88, cutZ: 9, upper: 0, explode: 2.9, tx: -4, ty: -76, tz: 0, xOn: 0, yOn: 0 },
  G: { azim: 32, elev: 48, zoom: 1.18, cutZ: 9, upper: 0, explode: 0, tx: 0, ty: -22, tz: 10, xOn: 0, yOn: 0 },
  B: { azim: 32, elev: 48, zoom: 1.05, cutZ: -6, upper: 0, explode: 0, tx: -10, ty: -22, tz: 8, xOn: 0, yOn: 0 }
};

// a worker when the page allows one, otherwise the same code on the page
function startHost(role, onmsg) {
  const v = new URL(import.meta.url).searchParams.get('v') || '';
  return new Promise(res => {
    const local = async () => {
      for (const f of ['crowd.js', 'crowd-host.js']) if (!(f === 'crowd.js' ? window.CrowdEngine : window.CrowdHost)) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(f + (v && '?v=' + v), import.meta.url); s.onload = ok; s.onerror = no; document.head.appendChild(s); });
      const h = new window.CrowdHost[role === 'day' ? 'Day' : 'Live'](m => setTimeout(() => onmsg(m), 0));
      res({ post: m => setTimeout(() => h.on(m), 0) });
    };
    try {
      const w = new Worker(new URL(`crowd-worker.js?role=${role}${v && '&v=' + v}`, import.meta.url)); let up = false;
      w.onmessage = e => { if (e.data.k === 'up') { up = true; res({ post: m => w.postMessage(m) }); } else onmsg(e.data); };
      w.onerror = () => { if (!up) { up = true; w.terminate(); local(); } };
    } catch (e) { local(); }
  });
}

export function mountCrowd(root, opts = {}) {
  const embedded = !!opts.embedded;
  root.classList.add('xp', 'fl'); if (embedded) root.classList.add('xp-embedded');
  root.innerHTML = `
    <div class="xp-canvas"></div>
    <header class="xp-top">
      <div class="xp-brand"><span class="caps">NUZOO</span><b>256 Grant</b><span class="caps xp-live">Live crowd</span></div>
      <div class="seg xp-views" role="group" aria-label="Floors"><button data-floor="both" class="on">Both floors</button><button data-floor="G">Ground</button><button data-floor="B">Basement</button></div>
      <div class="seg" role="group" aria-label="View"><button data-angle="axon" class="on">Axon</button><button data-angle="plan">Plan</button></div>
    </header>

    <aside class="xp-panel">
      <section class="xp-stats">
        <div><dt data-s="n">0</dt><dd>Inside now</dd></div>
        <div><dt data-s="arrived">0</dt><dd>Arrived today</dd></div>
        <div><dt data-s="stay">–</dt><dd>Average visit</dd></div>
        <div><dt data-s="ease">–</dt><dd>With elbow room</dd></div>
      </section>

      <section>
        <h4 class="caps">Crowd size</h4>
        <div class="chips wrap">${C.presets.map(p => `<button data-size="${p.n}">${p.name}</button>`).join('')}</div>
        <div class="ctl"><div class="row"><span>Most people at once</span><output data-o="peak"></output></div>
          <input type="range" data-p="peak" min="50" max="${LOAD}" step="1" aria-label="Most people at once"></div>
        <div class="ctl"><div class="row"><span>Length of visit</span><output data-o="stay"></output></div>
          <input type="range" data-p="stay" min=".5" max="1.6" step=".05" aria-label="Length of visit"></div>
      </section>

      <section>
        <h4 class="caps">Kind of day</h4>
        <div class="chips wrap two">${Object.entries(C.days).map(([k, d]) => `<button data-day="${k}">${d.name}</button>`).join('')}</div>
        <p class="hint" data-daynote></p>
      </section>

      <section>
        <div class="row h"><h4 class="caps">Who comes</h4><button class="mini" data-evenmix hidden>Reset</button></div>
        <div class="fl-mix"></div>
      </section>

      <section>
        <h4 class="caps">Heatmap</h4>
        <div class="chips wrap three">${LAYERS.map(([k, t]) => `<button data-layer="${k}">${t}</button>`).join('')}</div>
        <div class="fl-bands"></div>
        <p class="hint" data-heatnote></p>
      </section>

      <section>
        <div class="row h"><h4 class="caps">Busiest rooms</h4><small class="fl-dim">people / room load</small></div>
        <div class="fl-rooms"></div>
      </section>

      <section>
        <div class="row h"><h4 class="caps">Touchpoints</h4><button class="mini" data-alltp>Show all</button></div>
        <table class="fl-tps"><thead><tr><th>Stop</th><th>Now</th><th>Today</th><th>Stay</th></tr></thead><tbody></tbody></table>
      </section>

      <section>
        <h4 class="caps">Stairs and lift</h4>
        <table class="fl-tps fl-links"><thead><tr><th></th><th>Waiting</th><th>Longest</th><th>Trips</th></tr></thead><tbody></tbody></table>
      </section>

      <section>
        <h4 class="caps">Clear the building</h4>
        <p class="hint first">Sends everyone out by the nearest stair and door, with the lift off. A flow study, not a code egress analysis.</p>
        <button class="fl-evac" data-evac>Clear the building now</button>
      </section>
    </aside>

    <article class="xp-card" hidden></article>

    <section class="fl-time">
      <div class="fl-bar">
        <button class="fl-play" data-play aria-label="Pause"></button>
        <div class="fl-clock"><b data-clock>11:00 am</b><span data-part></span></div>
        <div class="fl-show" data-show hidden></div>
        <div class="seg small fl-speed" role="group" aria-label="Playback speed">${SPEEDS.map(([v, t]) => `<button data-speed="${v}">${t}</button>`).join('')}</div>
      </div>
      <div class="fl-chart"><svg preserveAspectRatio="none" role="img" aria-label="People inside through the day. Click to jump to a time."></svg><div class="fl-tip" hidden></div></div>
      <div class="fl-parts"></div>
    </section>

    <div class="xp-hud" hidden>
      <div class="caps" data-h-k></div><b data-h-n></b><p data-h-u></p>
      <div class="hb"><span>Drag to look around. Walk with W A S D or the arrow keys, or click the floor. Esc to leave.</span><button data-exit>Back to the model</button></div>
    </div>
    <div class="xp-zoom"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit" aria-label="Reset view">⤢</button></div>`;

  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const model = createModel($('.xp-canvas'), { interactive: true, zoom: !embedded, labels: false, frame: 340, offsetX: -.11, state: VIEW.both, streets: false, lid: false, safeRight: 370 });
  model.setCalm(.42);
  if (embedded) model.three.renderer.domElement.addEventListener('wheel', e => {
    if (model.pov || !e.ctrlKey) return;
    e.preventDefault(); e.stopPropagation(); model.set({ zoom: Math.max(.45, Math.min(9, model.state.zoom * Math.exp(-e.deltaY * .01))) });
  }, { passive: false });

  /* ---------- state ---------- */
  const P = { day: 'weekday', peak: 350, stay: 1, mix: {} };
  let time = 11 * 3600, speed = 10, playing = true, layer = 'now', active = true, pending = false, stats = null, current = null, allTps = false;
  let curve = [], curveAt = 0, dayDone = false, runId = 0, wantState = false, jumping = true, evacuating = false, live = null, dayHost = null, lastHeat = null, behind = 0, loadSeq = 0, jumpSeq = 0;
  const night = () => time >= C.hours.turn * 3600;
  const params = () => ({ day: P.day, peak: P.peak, stay: P.stay, mix: { ...P.mix } });
  const inDay = () => new Set(C.days[P.day].parts.flatMap(p => Object.keys(p.mix)));

  /* ---------- hosts ---------- */
  startHost('live', onLive).then(h => { live = h; live.post({ k: 'params', p: params() }); });
  startHost('day', onDay).then(h => { dayHost = h; runDay(); });
  let debounce = 0;
  function changed() {                                       // a control moved: the live crowd bends now, the day is run again behind it
    if (live) live.post({ k: 'params', p: params() });
    clearTimeout(debounce); debounce = setTimeout(runDay, 300); sync();
  }
  function runDay() { if (!dayHost) return; runId++; curve = []; curveAt = 0; dayDone = false; wantState = true; dayHost.post({ k: 'run', id: runId, p: params() }); drawCurve(); }
  function onDay(m) {
    if (m.id !== runId) return;
    if (m.k === 'curve') {
      curve.push(...m.add); curveAt = m.at; dayDone = m.done;
      if (wantState && !evacuating && curveAt > time + 1) { wantState = false; dayHost.post({ k: 'state', t: time }); }
      drawCurve();
    } else if (m.k === 'state' && !evacuating) {
      if (jumping && Math.abs(m.state.t - time) > 2) return;     // an older jump, already overtaken
      live.post({ k: 'load', seq: ++loadSeq, state: m.state, p: params() });
    }
  }
  function jump(t) {
    time = Math.max(C.hours.open * 3600, Math.min(24 * 3600, t)); evacuating = false; jumping = true; jumpSeq = loadSeq; wantState = curveAt <= time && !dayDone;
    if (!wantState) dayHost && dayHost.post({ k: 'state', t: time });
    head(); mode();
  }
  function onLive(m) {
    if (m.k !== 'frame') return; pending = false; stats = m.stats;
    if (m.ready) {
      if (jumping && loadSeq > jumpSeq && m.seq === loadSeq) jumping = false;
      if (!jumping) time = m.t;
      if (!jumping && playing && time >= H1 * 3600 && !m.stats.n) { playing = false; sync(); }      // the day is over
      const ink = night() ? '#f3ece3' : '#22303c', col = TYPES.map(k => C.groups[k].color[night() ? 1 : 0]);
      model.setAgents(m.buf, m.buf.length / 9, 9, layer === 'off' || model.pov ? k => col[k] : () => ink);
      if (m.ran) behind += ((asked && playing ? asked - m.ran > 1 : 0) - behind) * .1;
    }
    if (m.heat && m.heat.layer === layer) { lastHeat = m.heat; paintHeat(); }
  }
  let asked = 0, tPrev = performance.now(), tUi = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.1, (now - tPrev) / 1000);
    if (!active || !live) { tPrev = now; return; }
    if (!pending) { tPrev = now; pending = true; asked = dt * speed; live.post({ k: 'tick', dt: playing ? dt : 0, speed, heat: layer }); }
    if (now - tUi > 180 && stats) { tUi = now; ui(); }
    head();
  }
  requestAnimationFrame(loop);

  /* ---------- heat ---------- */
  const W = window.CrowdGrid || (window.CrowdGrid = gridOrigins());
  function gridOrigins() { const o = p => ({ ox: Math.floor(Math.min(...p.map(q => q[0]))) - 2, oy: Math.floor(Math.min(...p.map(q => q[1]))) - 2 }); return [o(B.ground), o(B.basement)]; }
  let scale = null;
  function paintHeat() {
    if (layer === 'off' || !lastHeat) { model.setHeat('G', null); model.setHeat('B', null); return; }
    const colors = night() ? DARK : C.bands.map(b => b[1]); let stops, low;
    if (layer === 'now' || layer === 'peak') { stops = C.bands.map(b => b[0]); low = .07; scale = null; }
    else {
      const all = []; lastHeat.floors.forEach(f => { for (let i = 0; i < f.v.length; i += 2) if (f.v[i] > 0) all.push(f.v[i]); }); all.sort((a, b) => a - b);
      const top = nice(all[Math.floor(all.length * .985)] || 1); stops = [1, 2, 3, 4, 5].map(k => top * k / 6).concat(1e9); low = top * .02; scale = top;
    }
    lastHeat.floors.forEach((f, k) => model.setHeat(k ? 'B' : 'G', { ...f, ...W[k], cell: 2, stops, colors, low }));
    legend();
  }
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= v) * p; };
  let legendKey = '';
  function legend() {
    const key = [layer, night(), scale].join(); if (key === legendKey) return; legendKey = key;
    const cols = night() ? DARK : C.bands.map(b => b[1]), box = $('.fl-bands');
    if (layer === 'off') box.innerHTML = '';
    else {
      const bar = cols.map(c => `<i style="background:${c}"></i>`).join('');
      const names = scale ? `<span>0</span><span>${fmt(scale)}${layer === 'dwell' ? ' min per m²' : ' passes'}</span>` : '';
      box.innerHTML = `<div class="bar">${bar}</div>` + (scale ? `<div class="ends">${names}</div>` : `<div class="nm">${C.bands.map((b, i) => `<span>${i ? C.bands[i - 1][0] + (i === 5 ? '+' : '') : '0'}<small>${b[2]}</small></span>`).join('')}</div>`);
    }
    $('[data-heatnote]').textContent = NOTE[layer];
  }

  /* ---------- readouts ---------- */
  const set = (sel, v) => { const e = $(sel); if (e.textContent !== v) e.textContent = v; };
  function ui() {
    const s = stats;
    set('[data-s=n]', fmt(s.n)); set('[data-s=arrived]', fmt(s.arrived));
    set('[data-s=stay]', s.left > 5 ? `${Math.round(s.stay)} min` : '–'); set('[data-s=ease]', s.n ? `${Math.round((1 - s.tight) * 100)}%` : '–');
    set('[data-part]', evacuating && s.evac ? (s.evac.done ? `Clear in ${mmss(s.evac.done)}` : `Clearing · ${mmss(s.evac.now)} · ${fmt(s.n)} left`) : jumping ? 'Working out this moment…' : s.part + (behind > .5 && speed > 10 ? ' · as fast as this device can' : ''));
    const sh = $('[data-show]'); sh.hidden = !s.shows.length || evacuating; if (s.shows.length) sh.textContent = 'On now: ' + s.shows.join(', ');
    s.by.forEach((n, k) => { const e = root.querySelector(`[data-by="${TYPES[k]}"]`); if (e) e.textContent = fmt(n); });
    const ev = $('[data-evac]'); ev.textContent = evacuating ? 'Bring everyone back' : 'Clear the building now';
    // rooms
    const rows = B.zones.map((z, i) => ({ z, n: s.zones[i], r: z.occ ? s.zones[i] / z.occ : 0 })).filter(r => r.z.occ && r.z.cat !== 'support').sort((a, b) => b.r - a.r || b.n - a.n).slice(0, 7);
    $('.fl-rooms').innerHTML = rows.map(({ z, n, r }) => `<button class="fl-room${r > 1 ? ' over' : ''}${current === z ? ' on' : ''}" data-room="${z.id}" title="${n} people, room load ${z.occ}">
      <span class="nm">${esc(z.name)}</span><span class="v">${r > 1 ? '<em>Over</em> ' : ''}${n}<small> / ${z.occ}</small></span><span class="tr"><i style="width:${Math.min(100, r * 100)}%"></i></span></button>`).join('');
    // touchpoints
    const T = s.tps.map((t, i) => ({ ...t, i })).filter(t => t.open || t.stops).sort((a, b) => b.people - a.people || b.now - a.now);
    $('.fl-tps tbody').innerHTML = T.slice(0, allTps ? 99 : 7).map(t => `<tr data-room="${C.touchpoints[t.i].z}"${t.open ? '' : ' class="shut"'}><td>${esc(t.name)}</td><td>${t.now}</td><td>${fmt(t.people)}</td><td>${t.people && t.secs ? mins(t.secs) : '–'}</td></tr>`).join('');
    $('.fl-links tbody').innerHTML = C.links.map((k, i) => `<tr><td>${esc(k.name)}</td><td>${s.links[i].q}</td><td>${s.links[i].worst}</td><td>${fmt(s.links[i].used)}</td></tr>`).join('');
    if (current) liveCard();
  }
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  /* ---------- timeline ---------- */
  const svg = $('.fl-chart svg'), H0 = C.hours.open, H1 = C.hours.close, X = h => (h - H0) / (H1 - H0) * 1000;
  let yMax = 400;
  function drawCurve() {
    yMax = Math.max(60, P.peak * 1.12, ...curve.map(p => p[1] * 1.05));
    const Y = n => 100 - n / yMax * 100, pts = curve.filter(p => p[0] <= H1), line = k => pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[k]).toFixed(1)}`).join(' L');
    const want = C.days[P.day].people.map(([h, f]) => `${X(h).toFixed(1)},${Y(f * P.peak).toFixed(1)}`).join(' L');
    svg.setAttribute('viewBox', '0 0 1000 100');
    svg.innerHTML = `<rect class="nt" x="${X(C.hours.turn)}" y="0" width="${1000 - X(C.hours.turn)}" height="100"/>
      ${C.days[P.day].shows.map(s => `<rect class="sh" x="${X(s.at)}" y="0" width="${Math.max(2, s.mins / 60 / (H1 - H0) * 1000)}" height="100"><title>${esc(s.name)}</title></rect>`).join('')}
      <path class="want" d="M${want}"/>
      ${pts.length > 1 ? `<path class="ar" d="M${X(pts[0][0])},100 L${line(1)} L${X(pts[pts.length - 1][0])},100 Z"/><path class="ln" d="M${line(1)}"/>` : ''}
      <line class="hd" y1="0" y2="100"/><line class="hv" y1="0" y2="100" style="display:none"/>`;
    head();
  }
  function parts() {
    const p = C.days[P.day].parts;
    $('.fl-parts').innerHTML = p.map((q, i) => { const to = i + 1 < p.length ? p[i + 1].from : H1; return `<button data-at="${q.from}" style="left:${X(q.from) / 10}%;width:${(X(to) - X(q.from)) / 10}%" title="${esc(q.name)}, ${clock(q.from)} to ${clock(to)}"><b>${esc(q.name)}</b><span>${clock(q.from).replace(':00', '')}</span></button>`; }).join('');
  }
  function head() {
    const l = svg.querySelector('.hd'); if (!l) return; const x = X(Math.min(H1, time / 3600)); l.setAttribute('x1', x); l.setAttribute('x2', x);
    set('[data-clock]', clock(time / 3600)); if (night() !== (model.mode === 'night')) mode();
    const part = C.days[P.day].parts.reduce((a, q) => q.from <= time / 3600 ? q : a); $$('.fl-parts button').forEach(b => b.classList.toggle('on', +b.dataset.at === part.from));
  }
  const at = e => { const r = svg.getBoundingClientRect(); return H0 + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (H1 - H0); };
  let scrub = false;
  svg.addEventListener('pointerdown', e => { scrub = true; svg.setPointerCapture(e.pointerId); time = at(e) * 3600; jumping = true; head(); });
  svg.addEventListener('pointermove', e => {
    const h = at(e), tip = $('.fl-tip'), hv = svg.querySelector('.hv'); if (scrub) { time = h * 3600; head(); }
    const p = curve.length ? curve.reduce((a, q) => Math.abs(q[0] - h) < Math.abs(a[0] - h) ? q : a) : null, ok = p && Math.abs(p[0] - h) < .1;
    tip.hidden = false; tip.style.left = `clamp(80px, ${X(h) / 10}%, calc(100% - 80px))`; hv.style.display = ''; hv.setAttribute('x1', X(h)); hv.setAttribute('x2', X(h));
    tip.innerHTML = `<b>${clock(h)}</b>${ok ? `${fmt(p[1])} inside<br>${fmt(p[2])} ground, ${fmt(p[1] - p[2])} basement<br>${Math.round((1 - p[3]) * 100)}% with elbow room` : 'Still being worked out'}`;
  });
  svg.addEventListener('pointerleave', () => { $('.fl-tip').hidden = true; const h = svg.querySelector('.hv'); if (h) h.style.display = 'none'; });
  svg.addEventListener('pointerup', e => { if (scrub) { scrub = false; jump(at(e) * 3600); } });

  /* ---------- controls ---------- */
  function sync() {
    $('[data-p=peak]').value = P.peak; $('[data-p=stay]').value = P.stay; $('[data-o=peak]').textContent = `${fmt(P.peak)} of ${fmt(LOAD)}`; $('[data-o=stay]').textContent = P.stay === 1 ? 'Typical' : `${P.stay > 1 ? '+' : '−'}${Math.round(Math.abs(P.stay - 1) * 100)}%`;
    const on = (sel, f) => $$(sel).forEach(b => { const y = f(b); b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); });
    on('[data-size]', b => +b.dataset.size === P.peak); on('[data-day]', b => b.dataset.day === P.day); on('[data-layer]', b => b.dataset.layer === layer); on('[data-speed]', b => +b.dataset.speed === speed);
    $('[data-daynote]').textContent = C.days[P.day].note + '.';
    $('[data-play]').className = 'fl-play' + (playing ? ' is-on' : ''); $('[data-play]').setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('[data-evenmix]').hidden = !Object.values(P.mix).some(v => v !== 1);
  }
  function mix() {
    const here = inDay(), n = night() ? 1 : 0;
    $('.fl-mix').innerHTML = TYPES.filter(k => here.has(k)).map(k => `<div class="fl-g"><i style="background:${C.groups[k].color[n]}"></i><span>${esc(C.groups[k].name)}</span><b data-by="${k}">0</b>
      <input type="range" data-mix="${k}" min="0" max="3" step=".1" value="${P.mix[k] ?? 1}" aria-label="Share of ${esc(C.groups[k].name)}"></div>`).join('');
  }
  function mode() {
    const m = night() ? 'night' : 'day'; model.setMode(m); root.dataset.mode = m; model.setCalm(m === 'night' ? .3 : .42); legendKey = '';
    mix(); if (layer !== 'off') paintHeat(); legend(); if (current) card(current); opts.onMode && opts.onMode(m);
  }
  let floor = 'both', angle = 'axon';
  function view(ms = 1100) {
    if (angle === 'plan' && floor === 'both') floor = 'G';
    if (model.pov) model.exitPov();
    const v = { ...VIEW[floor] }; if (angle === 'plan') Object.assign(v, { azim: 0, elev: 89.95, zoom: floor === 'G' ? 1.12 : .98, tx: floor === 'G' ? 0 : -31, ty: 0, tz: floor === 'G' ? 22 : 18 });
    if (root.clientWidth < 900) { const k = root.clientWidth / 900; v.ty -= 95; v.zoom *= Math.max(.42, k); }      // phones: the model sits above the panels
    model.setOffset(root.clientWidth < 900 ? 0 : -.11);
    model.setLevelOnly(floor === 'G' ? 'G' : 'all'); model.to(v, ms); $$('[data-floor]').forEach(b => b.classList.toggle('on', b.dataset.floor === floor)); $$('[data-angle]').forEach(b => b.classList.toggle('on', b.dataset.angle === angle));
  }
  root.addEventListener('input', e => {
    const d = e.target.dataset; if (d.p) { P[d.p] = +e.target.value; changed(); }
    if (d.mix) { P.mix[d.mix] = +e.target.value; changed(); }
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button, tr[data-room]'); if (!b || !root.contains(b)) return; const d = b.dataset;
    if (d.size) { P.peak = +d.size; changed(); }
    else if (d.day) { P.day = d.day; P.mix = {}; parts(); mix(); changed(); }
    else if (d.layer) { layer = d.layer; lastHeat = null; if (layer === 'off') paintHeat(); scale = null; legend(); sync(); }
    else if (d.speed) { speed = +d.speed; playing = true; behind = 0; sync(); }
    else if ('play' in d) { playing = !playing; if (playing && time >= H1 * 3600 && !stats.n) jump(H0 * 3600); sync(); }
    else if (d.at) jump(+d.at * 3600 + 60);
    else if (d.floor) { floor = d.floor; if (floor === 'both') angle = 'axon'; view(); }
    else if (d.angle) { angle = d.angle; view(); }
    else if ('evenmix' in d) { P.mix = {}; mix(); changed(); }
    else if ('alltp' in d) { allTps = !allTps; b.textContent = allTps ? 'Show fewer' : 'Show all'; ui(); }
    else if ('evac' in d) { if (evacuating) jump(time); else { evacuating = true; live.post({ k: 'evac' }); playing = true; if (speed > 60) speed = 10; sync(); } }
    else if ('exit' in d) model.exitPov();
    else if (d.z) { const z = d.z; if (z === 'fit') view(700); else model.to({ zoom: Math.max(.45, Math.min(9, model.state.zoom * (z === 'in' ? 1.35 : 1 / 1.35))) }, 350); }
    else if (d.enter) model.enterPov(d.enter);
    else if (d.room) { const z = B.zones.find(z => z.id === d.room); if (floor !== 'both' && floor !== z.level) { floor = z.level; view(); } model.select(z.id); }
    else if ('close' in d) model.select(null);
  });

  /* ---------- a room, live ---------- */
  model.on('pick', z => { current = z; card(z); });
  function card(z) {
    const el = $('.xp-card'); if (!z || z.id === 'B9') { el.hidden = true; current = null; return; }
    el.hidden = false; el.innerHTML = `<button class="x" data-close aria-label="Close">×</button>
      <div class="caps k"><i style="background:${model.zoneColor(z)}"></i>${z.id} · ${z.level === 'G' ? 'Ground' : 'Basement'}</div><h3>${esc(z.name)}</h3>
      <dl class="m"><div><dt data-c="now">0</dt><dd>Now</dd></div><div><dt data-c="peak">0</dt><dd>Peak today</dd></div><div><dt>${z.occ || '–'}</dt><dd>Room load</dd></div></dl>
      <p class="fl-use">${esc(night() ? z.night : z.day)}</p><table class="fl-tps"><thead><tr><th>Stop</th><th>Now</th><th>Today</th><th>Stay</th></tr></thead><tbody data-c="tps"></tbody></table>
      <button class="enter" data-enter="${z.id}">Stand in the crowd <span>→</span></button>`;
    if (stats) liveCard();
  }
  function liveCard() {
    const i = ZID.indexOf(current.id), el = $('.xp-card'); if (el.hidden) return;
    el.querySelector('[data-c=now]').textContent = stats.zones[i]; el.querySelector('[data-c=peak]').textContent = stats.peaks[i];
    const T = stats.tps.filter((t, k) => C.touchpoints[k].z === current.id && t.open);
    el.querySelector('[data-c=tps]').innerHTML = T.map(t => `<tr><td>${esc(t.name)}</td><td>${t.now}</td><td>${fmt(t.people)}</td><td>${t.people && t.secs ? mins(t.secs) : '–'}</td></tr>`).join('') || '<tr><td colspan="4">No stops here at this hour</td></tr>';
  }

  /* ---------- eye level ---------- */
  model.on('pov', p => {
    root.classList.toggle('pov', !!p); document.body.classList.toggle('xp-pov', !!p); $('.xp-hud').hidden = !p; model.setLevelOnly(!p && floor === 'G' ? 'G' : 'all'); if (!p) return;
    speed = 1; sync();
    $('[data-h-k]').textContent = `${p.zone.id} · ${p.zone.level === 'G' ? 'Ground' : 'Basement'}`; $('[data-h-n]').textContent = p.zone.name; $('[data-h-u]').textContent = night() ? p.zone.night : p.zone.day;
  });

  if (!embedded) addEventListener('keydown', e => {
    if (e.target.closest('input') || model.pov) return;
    if (e.key === ' ') { e.preventDefault(); playing = !playing; sync(); } else if (e.key === 'Escape') model.select(null);
  });

  const pause = model.pause;
  model.pause = p => { active = !p; pause(p); };
  parts(); sync(); mode(); drawCurve(); view(0);
  return { model, jump: h => jump(h * 3600), set(p) { Object.assign(P, p); parts(); mix(); changed(); }, setLayer(l) { $(`[data-layer=${l}]`).click(); }, setSpeed(v) { speed = v; sync(); }, play(p) { playing = p; sync(); },
    get state() { return { time, playing, speed, layer, jumping, curveAt, dayDone, stats, behind }; } };
}
