/* ------------------------------------------------------------------
   The live crowd in the Explorer. explorer.js fetches this file the first
   time the crowd is switched on; mountCrowd() fills the Live crowd panel,
   adds the timeline and draws people and heatmaps in the Explorer's model.
   The simulation runs in two workers (crowd-host.js): the crowd on screen,
   and the whole day run ahead. start() and stop() switch it on and off.
------------------------------------------------------------------- */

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

export function mountCrowd({ root, model, pane, embedded, setMode, clock: showClock, off, changed: tell }) {
  const S = model.state;
  pane.innerHTML = `
      <section class="fl-on"><div class="row"><label class="tog"><input type="checkbox" data-stop checked aria-label="Live crowd"><i></i>On</label>
        <div class="seg small" role="group" aria-label="Floors"><button data-floor="both">Both floors</button><button data-floor="G">Ground</button><button data-floor="B">Basement</button></div></div></section>

      <section class="xp-stats">
        <div><dt data-s="n">0</dt><dd>Inside now</dd></div>
        <div><dt data-s="arrived">0</dt><dd>Arrived today</dd></div>
        <div><dt data-s="stay">–</dt><dd>Average visit</dd></div>
        <div><dt data-s="ease">–</dt><dd>With elbow room</dd></div>
      </section>

      <section>
        <h4 class="caps">Crowd size</h4>
        <div class="chips wrap">${C.presets.map(p => `<button data-size="${p.n}">${p.name}</button>`).join('')}</div>
        <div class="ctl"><div class="row"><span>Most people at once</span><output data-fo="peak"></output></div>
          <input type="range" data-p="peak" min="50" max="${LOAD}" step="1" aria-label="Most people at once"></div>
        <div class="ctl"><div class="row"><span>Length of visit</span><output data-fo="stay"></output></div>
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
      </section>`;
  root.querySelector('.xp-panel').insertAdjacentHTML('afterend', `
    <section class="fl-time">
      <div class="fl-bar">
        <button class="fl-play" data-play aria-label="Pause"></button>
        <div class="fl-clock"><b data-clock>11:00 am</b><span data-part></span></div>
        <div class="fl-show" data-show hidden></div>
        <div class="seg small fl-speed" role="group" aria-label="Playback speed">${SPEEDS.map(([v, t]) => `<button data-speed="${v}">${t}</button>`).join('')}</div>
      </div>
      <div class="fl-chart"><svg preserveAspectRatio="none" role="img" aria-label="People inside through the day. Click to jump to a time."></svg><div class="fl-tip" hidden></div></div>
      <div class="fl-parts"></div>
    </section>`);

  const bar = root.querySelector('.fl-time'), $ = s => pane.querySelector(s) || bar.querySelector(s), $$ = s => [...pane.querySelectorAll(s), ...bar.querySelectorAll(s)];

  /* ---------- state ---------- */
  const P = { day: 'weekday', peak: 350, stay: 1, mix: {} };
  let time = 13 * 3600, speed = 10, playing = true, layer = 'now', on = false, paused = model.paused, pending = false, stats = null, allTps = false;
  let curve = [], curveAt = 0, dayDone = false, runId = 0, wantState = false, jumping = true, evacuating = false, live = null, dayHost = null, lastHeat = null, behind = 0, loadSeq = 0, jumpSeq = 0;
  const night = () => time >= C.hours.turn * 3600;
  const params = () => ({ day: P.day, peak: P.peak, stay: P.stay, mix: { ...P.mix } });
  const inDay = () => new Set(C.days[P.day].parts.flatMap(p => Object.keys(p.mix)));

  /* ---------- hosts ---------- */
  startHost('live', onLive).then(h => { live = h; live.post({ k: 'params', p: params() }); if (dayHost) runDay(); });
  startHost('day', onDay).then(h => { dayHost = h; if (live) runDay(); });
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
    if (m.k !== 'frame') return; pending = false; stats = m.stats; if (!on) return;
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
    if (!on || paused || !live) { tPrev = now; return; }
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
    s.by.forEach((n, k) => { const e = pane.querySelector(`[data-by="${TYPES[k]}"]`); if (e) e.textContent = fmt(n); });
    const ev = $('[data-evac]'); ev.textContent = evacuating ? 'Bring everyone back' : 'Clear the building now';
    // rooms
    const rows = B.zones.map((z, i) => ({ z, n: s.zones[i], r: z.occ ? s.zones[i] / z.occ : 0 })).filter(r => r.z.occ && r.z.cat !== 'support').sort((a, b) => b.r - a.r || b.n - a.n).slice(0, 7);
    $('.fl-rooms').innerHTML = rows.map(({ z, n, r }) => `<button class="fl-room${r > 1 ? ' over' : ''}${picked === z ? ' on' : ''}" data-room="${z.id}" title="${n} people, room load ${z.occ}">
      <span class="nm">${esc(z.name)}</span><span class="v">${r > 1 ? '<em>Over</em> ' : ''}${n}<small> / ${z.occ}</small></span><span class="tr"><i style="width:${Math.min(100, r * 100)}%"></i></span></button>`).join('');
    // touchpoints
    const T = s.tps.map((t, i) => ({ ...t, i })).filter(t => t.open || t.stops).sort((a, b) => b.people - a.people || b.now - a.now);
    $('.fl-tps tbody').innerHTML = T.slice(0, allTps ? 99 : 7).map(t => `<tr data-room="${C.touchpoints[t.i].z}"${t.open ? '' : ' class="shut"'}><td>${esc(t.name)}</td><td>${t.now}</td><td>${fmt(t.people)}</td><td>${t.people && t.secs ? mins(t.secs) : '–'}</td></tr>`).join('');
    $('.fl-links tbody').innerHTML = C.links.map((k, i) => `<tr><td>${esc(k.name)}</td><td>${s.links[i].q}</td><td>${s.links[i].worst}</td><td>${fmt(s.links[i].used)}</td></tr>`).join('');
    liveCard();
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
    if (!on) return;
    const l = svg.querySelector('.hd'); if (!l) return; const x = X(Math.min(H1, time / 3600)); l.setAttribute('x1', x); l.setAttribute('x2', x);
    set('[data-clock]', clock(time / 3600)); sun(); if (night() !== (model.mode === 'night')) mode();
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
    $('[data-p=peak]').value = P.peak; $('[data-p=stay]').value = P.stay; $('[data-fo=peak]').textContent = `${fmt(P.peak)} of ${fmt(LOAD)}`; $('[data-fo=stay]').textContent = P.stay === 1 ? 'Typical' : `${P.stay > 1 ? '+' : '−'}${Math.round(Math.abs(P.stay - 1) * 100)}%`;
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
    if (!on) return;
    const m = night() ? 'night' : 'day'; if (m !== model.mode) setMode(m); model.setCalm(m === 'night' ? .3 : .42); legendKey = '';
    mix(); if (layer !== 'off') paintHeat(); legend();
  }
  // the Explorer's clock and sun follow the crowd's day; with the city on, every quarter hour, because its shadows are drawn again
  let sunAt = 0;
  function sun() {
    const h = time / 3600; showClock(Math.min(24, Math.floor(h * 60) / 60));
    if (Math.abs(h - sunAt) < (model.city ? .25 : .05)) return; sunAt = h; model.setHour(h);
  }
  /* which floors are in view: both pulled apart, or one cut open */
  const floorNow = () => S.explode > .5 ? 'both' : S.xOn > .5 || S.yOn > .5 || S.cutZ > 20 ? '' : S.cutZ < 0 ? 'B' : 'G';
  function floors(which = floorNow() || 'both', ms = 1100, extra = {}) {
    if (model.pov) model.exitPov();
    const v = { ...VIEW[which] };
    if (root.clientWidth < 900) { v.ty -= 95; v.zoom *= Math.max(.42, root.clientWidth / 900); }      // phones: the model sits above the panels
    model.set({ xOn: 0, yOn: 0 }); model.to({ ...v, ...extra }, ms);
  }
  model.on('change', () => { if (on) { const f = floorNow(); $$('[data-floor]').forEach(b => { b.classList.toggle('on', b.dataset.floor === f); b.setAttribute('aria-pressed', b.dataset.floor === f); }); } });
  const each = (type, f) => [pane, bar].forEach(el => el.addEventListener(type, f));
  each('input', e => {
    const d = e.target.dataset; if (d.p) { P[d.p] = +e.target.value; changed(); }
    if (d.mix) { P.mix[d.mix] = +e.target.value; changed(); }
  });
  $('[data-stop]').addEventListener('change', e => { e.target.checked = true; off(); });
  each('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.size) { P.peak = +d.size; changed(); }
    else if (d.day) { P.day = d.day; P.mix = {}; parts(); mix(); changed(); }
    else if (d.layer) { layer = d.layer; lastHeat = null; if (layer === 'off') paintHeat(); scale = null; legend(); sync(); }
    else if (d.speed) { speed = +d.speed; playing = true; behind = 0; sync(); }
    else if ('play' in d) { playing = !playing; if (playing && time >= H1 * 3600 && !stats.n) jump(H0 * 3600); sync(); }
    else if (d.at) jump(+d.at * 3600 + 60);
    else if (d.floor) floors(d.floor);
    else if ('evenmix' in d) { P.mix = {}; mix(); changed(); }
    else if ('alltp' in d) { allTps = !allTps; b.textContent = allTps ? 'Show fewer' : 'Show all'; ui(); }
    else if ('evac' in d) { if (evacuating) jump(time); else { evacuating = true; live.post({ k: 'evac' }); playing = true; if (speed > 60) speed = 10; sync(); } }
  });

  /* ---------- a room, live: a block on the Explorer's room card ---------- */
  let picked = null;
  model.on('pick', z => { picked = z; });
  function card(z) {
    if (z.id === 'B9') return '';
    setTimeout(liveCard, 0);
    return `<div class="fl-card"><div class="caps">In this room now</div>
      <dl class="m"><div><dt data-c="now">–</dt><dd>People</dd></div><div><dt data-c="peak">–</dt><dd>Peak today</dd></div></dl>
      <table class="fl-tps"><thead><tr><th>Stop</th><th>Now</th><th>Today</th><th>Stay</th></tr></thead><tbody data-c="tps"></tbody></table></div>`;
  }
  function liveCard() {
    const el = root.querySelector('.xp-card .fl-card'); if (!el || !picked || !stats) return; const i = ZID.indexOf(picked.id);
    el.querySelector('[data-c=now]').textContent = stats.zones[i]; el.querySelector('[data-c=peak]').textContent = stats.peaks[i];
    const T = stats.tps.filter((t, k) => C.touchpoints[k].z === picked.id && t.open);
    el.querySelector('[data-c=tps]').innerHTML = T.map(t => `<tr><td>${esc(t.name)}</td><td>${t.now}</td><td>${fmt(t.people)}</td><td>${t.people && t.secs ? mins(t.secs) : '–'}</td></tr>`).join('') || '<tr><td colspan="4">No stops here at this hour</td></tr>';
  }

  /* ---------- eye level: real time, and the room orbs come back to walk by ---------- */
  let paceBack = 0;
  model.on('pov', p => {
    if (!on || !!p === !!paceBack) return;
    if (p) { paceBack = speed; speed = 1; } else { speed = paceBack; paceBack = 0; }
    if (hid.includes('[data-orbs]')) model.setOrbs(!!p); sync();
  });

  if (!embedded) addEventListener('keydown', e => {
    if (!on || e.key !== ' ' || e.target.closest('input, button')) return;
    e.preventDefault(); playing = !playing; sync();
  });

  const pause = model.pause;
  model.pause = p => { paused = p; pause(p); };

  /* ---------- on and off ---------- */
  let hid = [], back = null;
  const tick = (sel, v) => { const t = root.querySelector(sel); if (!t || t.checked === v) return false; t.checked = v; t.dispatchEvent(new Event('change')); return true; };
  /** p: { at: hour, day, peak, heat } */
  function start(p = {}) {
    const fresh = !on; on = true;
    if (p.day in C.days) { P.day = p.day; P.mix = {}; } if (p.peak) P.peak = Math.max(50, Math.min(LOAD, Math.round(p.peak)));
    if (LAYERS.some(l => l[0] === p.heat)) layer = p.heat;
    if (p.day || p.peak) changed();
    if (fresh) {
      root.classList.add('fl'); bar.hidden = false; model.setLive(true);
      hid = ['[data-orbs]', '[data-pins]'].filter(s => tick(s, false));               // markers off, so the crowd reads clearly
      if (model.pov) { paceBack = speed; speed = 1; if (hid.includes('[data-orbs]')) model.setOrbs(true); }
      else if (!floorNow()) { back = { ...S }; floors(model.city ? 'G' : 'both', 1100, model.city ? { zoom: S.zoom } : {}); }
    }
    playing = true; parts(); sync(); legendKey = ''; sunAt = 0; jump((p.at || time / 3600) * 3600); drawCurve(); tell();
  }
  function stop() {
    if (!on) return; on = false; evacuating = false;
    root.classList.remove('fl'); bar.hidden = true; model.setLive(false);
    if (paceBack) { speed = paceBack; paceBack = 0; }
    hid.forEach(s => tick(s, true)); hid = [];
    if (S.explode > 1 && !model.pov) { const b = back || { azim: 42, elev: 30, zoom: 1, cutZ: 7, upper: 0, explode: 0, tx: 0, ty: 0, tz: 0 }; const { xOn, yOn, xFlip, yFlip, cutX, cutY, ...v } = b; model.to(v, 900); }
    back = null; tell();
  }
  return { get on() { return on; }, start, stop, card, floors, jump: h => jump(h * 3600), scrub(h) { time = h * 3600; jumping = true; head(); },
    set(p) { Object.assign(P, p); parts(); mix(); changed(); }, setLayer(l) { $(`[data-layer=${l}]`).click(); }, setSpeed(v) { speed = v; sync(); }, play(p) { playing = p; sync(); },
    get state() { return { time, playing, speed, layer, jumping, curveAt, dayDone, stats, behind }; } };
}
