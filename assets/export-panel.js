/* The Export panel in the Explorer. The writers load only when a file is asked for. */
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const size = n => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} KB`;

/** Hand a file to the browser, or to the claude.ai page that hosts the app, which only takes some types. */
async function save(name, data) {
  const host = window.claude;
  if (host && host.use) {
    const d = await host.use('downloads');
    if (!d) throw new Error('This page cannot save files here. Open the site in a browser.');
    if (!/\.(pdf|png|stl|zip)$/.test(name)) { const { zip } = await import('./export/zip.js'); data = zip({ [name]: data }); name = name.replace(/\.(\w+)$/, '-$1.zip'); }
    try { await d.save({ filename: name, data: new Blob([data]) }); } catch (e) { if (e.code === 'declined') return null; throw e; }
    return name;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  return name;
}

export function mountExport(root, model, button) {
  const el = document.createElement('aside');
  el.className = 'xp-export'; el.hidden = true; el.setAttribute('aria-label', 'Export');
  root.append(el);
  let busy = false, built = false;
  const status = (t, bad) => { const p = el.querySelector('.st'); p.textContent = t; p.classList.toggle('bad', !!bad); };

  async function build() {
    if (built) return; built = true;
    const { FORMATS } = await import('./export/index.js');
    const row = f => `<button data-f="${f.k}"><b>${esc(f.name)}</b><span>${esc(f.use)}</span></button>`;
    el.innerHTML = `<button class="x" aria-label="Close">×</button><h3>Export</h3>
      ${['3D model', 'Floor plans'].map(g => `<h4 class="caps">${g}</h4>${g === '3D model' ? '<label class="tog"><input type="checkbox" data-above><i></i>Include Level 2 to roof <small>as massing</small></label>' : ''}
        <div class="fm">${FORMATS.filter(f => f.group === g).map(row).join('')}</div>`).join('')}
      <h4 class="caps">Image</h4><div class="fm">${row({ k: 'png', name: 'PNG', use: 'The view on screen, 3840 pixels wide' })}</div>
      <button class="all" data-f="all">Everything in one zip</button>
      <p class="st" role="status">All files share one origin. The whole building is exported, not the current cut.</p>`;
    el.querySelector('.x').onclick = () => show(false);
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => run(b));
  }
  async function run(b) {
    if (busy) return;
    busy = true; el.classList.add('busy'); b.classList.add('on'); status('Preparing the file');
    try {
      const k = b.dataset.f; let name, data;
      if (k === 'png') { name = '256-grant-view.png'; data = new Uint8Array(await (await model.still()).arrayBuffer()); }
      else ({ name, data } = await (await import('./export/index.js')).exportModel(k, { above: el.querySelector('[data-above]').checked }));
      const saved = await save(name, data);
      status(saved ? `Saved ${saved}, ${size(data.length)}` : 'Nothing was saved.');
    } catch (e) { console.error(e); status(/^(This page|The image)/.test(e.message) ? e.message : 'The export did not finish. Reload the page and try again.', true); }
    busy = false; el.classList.remove('busy'); b.classList.remove('on');
  }
  async function show(on) {
    if (on) try { await build(); } catch (e) { built = false; console.error(e); return; }
    el.hidden = !on; button.setAttribute('aria-expanded', on);
  }
  button.addEventListener('click', () => show(el.hidden));
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) { e.stopPropagation(); show(false); button.focus(); } });
}
