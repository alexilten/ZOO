/* ------------------------------------------------------------------
   The site visit in the Explorer: photos and design notes on each room
   card, a browser for all of them, and the controls while you stand in
   a 360 photo. Data: site-visit.js. Photo sphere: photo-layer.js.
------------------------------------------------------------------- */
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountVisit({ root, model, base, openRoom }) {
  const V = window.VISIT, zones = window.BLDG.zones, $ = s => root.querySelector(s);
  const nameOf = id => (zones.find(z => z.id === id) || {}).name || id;
  const inRoom = id => V.photos.filter(p => p.rooms.includes(id));
  const conceptsFor = id => V.concepts.filter(c => c.rooms.includes(id));
  const thumb = p => `${base}${V.base}thumb/${p.id}.webp`;

  /* ---------- panel section ---------- */
  const sec = document.createElement('section');
  sec.className = 'xp-visitsec';
  sec.innerHTML = `<h4 class="caps">Site visit <small>Dec 23</small></h4>
    <div class="ctl"><div class="row"><label class="tog"><input type="checkbox" data-pins checked><i></i>360 photo points</label><small class="aside">Blue rings</small></div></div>
    <button class="open" data-visit-open="photos"><span>Photos, concepts and priorities</span><i>→</i></button>`;
  $('.xp-key').closest('section').after(sec);
  sec.querySelector('[data-pins]').addEventListener('change', e => { model.setPins(e.target.checked); root.classList.toggle('nopins', !e.target.checked); });

  /* ---------- room card ---------- */
  const photoBtn = p => `<button class="ph" data-photo="${p.id}" aria-label="Stand in photo ${p.id}"><img src="${thumb(p)}" alt="" loading="lazy"><em>360°</em></button>`;
  const conceptBtn = c => `<button class="ph" data-concept="${c.id}" aria-label="${esc(c.name)}"><img src="${base}${c.src}" alt="" loading="lazy"></button>`;
  function card(z) {
    const ph = inRoom(z.id), co = conceptsFor(z.id), n = V.rooms[z.id];
    return `<div class="visit">
      ${ph.length ? `<div class="caps">On site, December 23</div><div class="pstrip">${ph.map(photoBtn).join('')}</div>` : ''}
      ${n ? `<div class="notes"><p><span class="caps">Design direction</span>${esc(n.idea)}</p><p><span class="caps">To test</span>${esc(n.test)}</p></div>` : ''}
      ${co.length ? `<div class="caps">Concepts to consider here</div><div class="pstrip">${co.map(conceptBtn).join('')}</div>` : ''}
    </div>`;
  }

  /* ---------- key plan dots ---------- */
  const plan = L => V.photos.filter(p => p.at && p.rooms[0][0] === L).map(p =>
    `<circle data-photo="${p.id}" class="${model.photo && model.photo.id === p.id ? 'on' : ''}" cx="${p.at[0]}" cy="${111.3 - p.at[1]}" r="3.4"><title>Photo ${p.id}, ${esc(nameOf(p.rooms[0]))}</title></circle>`).join('');

  /* ---------- browser ---------- */
  const box = document.createElement('div');
  box.className = 'xp-visit'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Site visit');
  root.append(box);
  let tab = 'photos', back = null;
  const TABS = { photos: '360 photos', concepts: 'Concepts', priorities: 'Priorities' };
  const roomBtn = id => `<button class="rm" data-goto="${id}">${id} ${esc(nameOf(id))}</button>`;
  function body() {
    if (tab === 'photos') {
      const out = V.taken - V.photos.length;
      return `<p class="lead">${V.photos.length} of the ${V.taken} photos from the visit. The other ${out} show people, so they are not on this public site. Positions come from matching the photos to the plan, not from a survey.</p>
        <div class="grid">${V.photos.map(p => `<article><button class="pic" data-photo="${p.id}" aria-label="Stand in photo ${p.id}"><img src="${thumb(p)}" alt="" loading="lazy"><em>360°</em></button>
          <div class="caps">${p.id} · ${p.time}</div><h5>${p.rooms.map(nameOf).map(esc).join(' / ')}</h5><p>${esc(p.see)}</p><span class="mt ${p.match}">${esc(V.match[p.match])}</span></article>`).join('')}</div>`;
    }
    if (tab === 'concepts') return `<p class="lead">Concept images only. None has been checked against the real room sizes, and the rooms listed are candidates.</p>
      <div class="grid wide">${V.concepts.map(c => `<article><button class="pic" data-concept="${c.id}" aria-label="${esc(c.name)}"><img src="${base}${c.src}" alt="" loading="lazy"></button>
        <h5>${esc(c.name)}</h5><p>${esc(c.check)}</p><div class="rms">${c.rooms.map(roomBtn).join('')}</div></article>`).join('')}</div>`;
    return `<div class="two"><div><h5>Creative priorities</h5><ol>${V.priorities.map(p => `<li><b>${esc(p.name)}</b><p>${esc(p.text)}</p>${roomBtn(p.room)}</li>`).join('')}</ol></div>
      <div><h5>Still needed from the site team</h5><ul>${V.needs.map(n => `<li>${esc(n)}</li>`).join('')}</ul></div></div>`;
  }
  function draw() {
    box.innerHTML = `<header><div><div class="caps">256 Grant · ${esc(V.date)}</div><h3>Site visit</h3></div>
      <div class="seg">${Object.entries(TABS).map(([k, t]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>
      <button class="x" data-visit-close aria-label="Close">×</button></header><div class="bd">${body()}</div>`;
  }
  function open(t = 'photos') { tab = TABS[t] ? t : 'photos'; if (box.hidden) back = document.activeElement; draw(); box.hidden = false; box.querySelector('[data-tab].on').focus({ preventScroll: true }); }
  function close() { if (box.hidden) return; box.hidden = true; box.innerHTML = ''; if (back && back.isConnected) back.focus({ preventScroll: true }); }
  box.addEventListener('wheel', e => e.stopPropagation(), { passive: true });       // the page deck turns on wheel
  box.addEventListener('touchmove', e => e.stopPropagation(), { passive: true });
  addEventListener('keydown', e => {
    if (box.hidden) return;
    const lb = $('.xp-lightbox');
    if (e.key === 'Escape') { if (!lb.hidden) { lb.hidden = true; lb.innerHTML = ''; } else close(); }
    if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation();
  }, true);

  function showConcept(id) {
    const c = V.concepts.find(c => c.id === id), lb = $('.xp-lightbox');
    lb.hidden = false;
    lb.innerHTML = `<figure><img src="${base}${c.src}" alt="${esc(c.name)}"><figcaption>${esc(c.name)}. Concept only, not checked against the room.</figcaption></figure>`;
    lb.onclick = () => { lb.hidden = true; lb.innerHTML = ''; };
  }

  root.addEventListener('click', e => {
    const t = s => e.target.closest(s);
    let b;
    if ((b = t('[data-photo]'))) { close(); model.enterPhoto(b.dataset.photo); }
    else if ((b = t('[data-concept]'))) showConcept(b.dataset.concept);
    else if ((b = t('[data-visit-open]'))) open(b.dataset.visitOpen);
    else if (t('[data-visit-close]')) close();
    else if ((b = t('[data-tab]'))) { tab = b.dataset.tab; draw(); box.querySelector('[data-tab].on').focus({ preventScroll: true }); }
    else if ((b = t('[data-goto]'))) { close(); if (model.pov) model.exitPov(); openRoom(b.dataset.goto); }
  });

  /* ---------- controls while standing in a photo ---------- */
  const hud = $('.xp-hud'), hint = hud.querySelector('.hb span'), hint0 = hint.textContent;
  const bar = document.createElement('div');
  bar.className = 'pbar';
  bar.innerHTML = `<label><span>Model</span><input type="range" min="0" max="1" step=".01" value="1" data-blend aria-label="Fade between the model and the photo"><span>Photo</span></label>
    <div class="nav"><button data-step="-1" aria-label="Previous photo">←</button><output data-pos></output><button data-step="1" aria-label="Next photo">→</button></div>`;
  const here = document.createElement('button');
  here.className = 'here';
  hud.querySelector('.hb').before(bar, here);
  const blend = bar.querySelector('[data-blend]');
  blend.addEventListener('input', () => model.setPhotoBlend(+blend.value));
  bar.addEventListener('click', e => {
    const b = e.target.closest('[data-step]'); if (!b || !model.photo) return;
    const i = V.photos.findIndex(p => p.id === model.photo.id);
    model.enterPhoto(V.photos[(i + +b.dataset.step + V.photos.length) % V.photos.length].id);
  });
  function sync(p) {
    root.classList.toggle('inphoto', !!p);
    bar.hidden = !p;
    hint.textContent = p ? (p.at ? 'Drag to look around. Click a blue ring to walk to the next photo, or use the arrow keys. Esc to leave.' : 'Drag to look around. Esc to leave.') : hint0;
    root.querySelectorAll('.kphotos circle').forEach(c => c.classList.toggle('on', !!p && c.dataset.photo === p.id));
    if (!p) {
      const z = model.pov && model.pov.zone, list = z ? inRoom(z.id) : [];
      here.hidden = !list.length;
      if (list.length) { here.dataset.photo = list[0].id; here.textContent = list.length > 1 ? `See this room as it is today (${list.length} photos)` : 'See this room as it is today'; }
      return;
    }
    here.hidden = true;
    $('[data-h-k]').textContent = `Photo ${p.id} · December 23, ${p.time}`;
    $('[data-h-n]').textContent = p.rooms.map(nameOf).join(' / ');
    $('[data-h-u]').textContent = p.failed ? 'This photo did not load. Check your connection and try again.' : `${p.see} ${V.match[p.match]}.`;
    bar.querySelector('label').hidden = !p.at;
    // a photo without a position has no model to fade to
    const v = p.at ? +blend.value : 1; model.setPhotoBlend(v);
    bar.querySelector('[data-pos]').textContent = `${V.photos.findIndex(q => q.id === p.id) + 1} of ${V.photos.length}`;
  }
  model.on('photo', p => sync(p || null));
  model.on('pov', p => { if (p) sync(model.photo || null); else { blend.value = 1; root.classList.remove('inphoto'); } });

  return { card, plan, open };
}
