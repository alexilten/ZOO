/* What the CAD and PDF writers draw: floor plans, and the model as faces with their hidden edges. Feet. */
import { LAYERS, points, faces } from '../solids.js';

const COLOR = { slab: 8, exterior: 7, wall: 7, column: 7, glass: 4, shaft: 8, stair: 30, rail: 30, vault: 9, street: 9, mass: 9, bays: 9, room: 1, grid: 1, trim: 8, casework: 250, lighting: 2, services: 140, site: 3 };   // AutoCAD color numbers
export const plain = s => s.replace(/′/g, "'").replace(/″/g, '"').replace(/·/g, '-').replace(/é/g, 'e').replace(/[^\x20-\x7e]/g, '');

/** A loop as CAD polyline vertices: circular arcs stay arcs (a bulge), ellipses become 3 degree chords, within 1/20 inch. */
export const bulges = loop => loop.flatMap(s => {
  if (s.t === 'L') return [{ p: s.a, bulge: 0 }];
  if (s.rx === s.ry) return [{ p: [s.c[0] + s.rx * Math.cos(s.a0), s.c[1] + s.ry * Math.sin(s.a0)], bulge: +Math.tan((s.a1 - s.a0) / 4).toFixed(12) }];
  return points([s], Math.PI / 60).map(p => ({ p, bulge: 0 }));
});

const inside = ([x, y], q) => q.reduce((c, a, i) => { const b = q[(i + 1) % q.length]; return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);

/** One level cut 4 feet above its floor. */
export function planOf(parts, B, level) {
  const cut = B.levels[level].ff + 4, layers = new Map(), loops = [], lines = [], texts = [];
  const on = (key, suffix = '', dash, color) => { const name = LAYERS[key].aia + suffix; layers.set(name, { name, color: color || COLOR[key], dash }); return name; };
  const loop = (l, layer, key, more) => loops.push({ loop: l, layer, key, ...more }), text = (s, x, y, h, layer) => texts.push({ s: plain(s), x, y, h, layer });
  const here = parts.filter(p => p.level === level), slabs = here.filter(p => p.layer === 'slab' && p.z0 < cut), slab = slabs[0];
  const mean = l => points(l).reduce((t, p, i, q) => [t[0] + p[0] / q.length, t[1] + p[1] / q.length], [0, 0]), shafts = here.filter(p => p.layer === 'shaft').map(p => mean(p.outer));
  const isShaft = h => shafts.some(s => Math.hypot(s[0] - mean(h)[0], s[1] - mean(h)[1]) < .1);
  slabs.forEach(s => loop(s.outer, on('slab'), 'slab'));
  slabs.flatMap(s => s.holes).filter(h => !isShaft(h)).forEach(h => loop(h, on('slab', '-OPEN', 'Dashed', 6), 'open'));
  for (const p of here.filter(p => p.kind === 'room')) {
    const z = p.zone, q = points(p.loop), mid = i => (Math.min(...q.map(v => v[i])) + Math.max(...q.map(v => v[i]))) / 2;
    const [x, y] = z.eye && inside(z.eye.at, q) ? z.eye.at : z.id === 'B9' ? [180, 122] : [mid(0), mid(1)], name = on('room', '-IDEN', undefined, 2);
    loop(p.loop, on('room'), 'room', { color: B.cats[z.cat].color });
    text(z.name, x, y + .4, 1, name); text(`${z.id}  ${z.area.toLocaleString('en-US')} SF`, x, y - 1.2, .75, name);
  }
  for (const p of parts) {
    if (p.xf) {                                          // parts in their own frame: the vault is drawn by its plan outline, the rest are overhead
      if (p.plan && p.level === level) loop(p.plan, on(p.layer, '', 'Dashed'), 'vault');
      continue;
    }
    if (p.layer === 'stair' && (level === 'B' || p.z1 > -7)) loop(p.outer, on('stair'), 'stair');      // from the ground, the upper half of each flight
    if (p.level !== level) continue;
    if (p.kind === 'prism' && p.z0 < cut && p.z1 > cut) [p.outer, ...p.holes].forEach(l => loop(l, on(p.layer), p.layer));
    else if (p.layer === 'rail' || p.name.startsWith('Clearing rail')) loop(p.outer, on(p.layer), p.layer);
    else if (p.kind === 'dome') loop([0, 1].map(i => ({ t: 'A', c: p.c, rx: p.r, ry: p.r, a0: i * Math.PI, a1: (i + 1) * Math.PI })), on('vault', '', 'Dashed'), 'vault');
    else if (p.layer === 'grid') {
      const [a, b] = p.pts, tag = on('grid', '-IDEN'); lines.push({ a, b, layer: on('grid', '', 'Center'), key: 'grid' });
      if (a[0] === b[0]) text(p.label, a[0], a[1] - 2.5, 1.5, tag); else text(p.label, a[0] - 2, a[1] - .75, 1.5, tag);
    }
  }
  const q = points(slab.outer), box = [Math.min(...q.map(v => v[0])), Math.min(...q.map(v => v[1])), Math.max(...q.map(v => v[0])), Math.max(...q.map(v => v[1]))];
  return { level, name: B.levels[level].name, layers: [...layers.values()], loops, lines, texts, box };
}

/** The model as welded faces. hidden marks edges inside a flat or smoothly curved surface, which CAD should not draw. */
export function cadModel(parts) {
  const layers = new Map(), meshes = [], lines = [], minus = (a, b) => a.map((x, i) => x - b[i]);
  for (const p of parts) {
    const layer = `${p.level}-${LAYERS[p.layer].aia}`; layers.set(layer, { name: layer, color: COLOR[p.layer] });
    if (p.kind === 'curve') { p.pts.slice(1).forEach((b, i) => lines.push({ layer, a: p.pts[i], b })); continue; }
    const index = new Map(), verts = [], edges = new Map(), key = (a, b) => a < b ? `${a},${b}` : `${b},${a}`;
    const list = faces(p, Math.PI / 24).map(f => {
      const ids = f.p.map(v => { const k = v.map(x => x.toFixed(7)).join(); if (!index.has(k)) { index.set(k, verts.length); verts.push(v); } return index.get(k); });
      const u = minus(f.p[1], f.p[0]), w = minus(f.p[2], f.p[0]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1;
      ids.forEach((id, i) => { const k = key(id, ids[(i + 1) % ids.length]); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(m.map(x => x / l)); });
      return { ids };
    });
    for (const f of list) f.hidden = f.ids.map((id, i) => { const [a, b] = edges.get(key(id, f.ids[(i + 1) % f.ids.length])); return !!b && a[0] * b[0] + a[1] * b[1] + a[2] * b[2] > .95; });
    meshes.push({ layer, verts, list });
  }
  return { layers: [...layers.values()], meshes, lines };
}
