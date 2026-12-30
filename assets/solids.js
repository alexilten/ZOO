/* ------------------------------------------------------------------
   The building as solids: one list, built from window.BLDG, that the
   three.js model draws and every export writes. Add physical geometry
   here and it appears in the Explorer and in all the files.

   Units are feet, z up, same axes as building.js.

   A loop is a closed list of segments, each exact (no facets):
     { t: 'L', a: [x, y], b: [x, y] }                    a line
     { t: 'A', c: [x, y], rx, ry, a0, a1 }               an arc of a circle or an axis-aligned ellipse,
                                                         radians, at most half a turn, a1 < a0 runs clockwise
   A part is one of
     { kind: 'prism', outer: loop, holes: [loop], z0, z1, xf? }   outer runs counter-clockwise, holes clockwise.
         xf, when given, is a right-handed unit frame { o, x, y, z }: the loop is drawn in (x, y) and extruded
         along z, so a local point (u, v, w) sits at o + u x + v y + w z. Without it the prism stands upright.
     { kind: 'dome', c, r, h, z0 }                           half an ellipsoid, a surface with no thickness
     { kind: 'room', loop, z0, zone, pieces }                a room outline at floor level; pieces when its floor has a step
     { kind: 'curve', pts: [[x, y, z], ...], label }         a drawn line
   and carries level ('B' | 'G' | 'U'), layer (a key of LAYERS) and name.
   window.BLDG_DETAIL (assets/detail.js, generated from the detailed model) adds trim, casework, lighting,
   services and site parts, and the Rotunda's barrel vault, in the same form.
------------------------------------------------------------------- */
import { ShapeUtils, Vector2 } from '../vendor/three.module.min.js';
import { buildFacade } from './facade.js';

/* color: used by every format. aia: layer name in the CAD drawings. ifc: class in the BIM file. */
export const LAYERS = {
  slab:     { name: 'Slabs',            color: '#c9ced1', aia: 'S-SLAB',      ifc: 'IFCSLAB' },
  exterior: { name: 'Exterior walls',   color: '#8d9499', aia: 'A-WALL-EXTR', ifc: 'IFCWALL' },
  wall:     { name: 'Partitions',       color: '#e4e7e9', aia: 'A-WALL-PRTN', ifc: 'IFCWALL' },
  column:   { name: 'Columns',          color: '#5d656b', aia: 'S-COLS',      ifc: 'IFCCOLUMN' },
  glass:    { name: 'Glazing',          color: '#3ea3c6', aia: 'A-GLAZ',      ifc: 'IFCPLATE', alpha: .3 },
  shaft:    { name: 'Shafts',           color: '#a7adb1', aia: 'A-WALL-SHFT', ifc: 'IFCBUILDINGELEMENTPROXY' },
  stair:    { name: 'Stairs',           color: '#d9c7ae', aia: 'A-FLOR-STRS', ifc: 'IFCSTAIR' },
  rail:     { name: 'Railings',         color: '#b7a58c', aia: 'A-FLOR-HRAL', ifc: 'IFCRAILING' },
  vault:    { name: 'Vault',            color: '#efe7da', aia: 'A-CLNG',      ifc: 'IFCCOVERING', alpha: .6 },
  street:   { name: 'Street',           color: '#dfe3e5', aia: 'C-SITE',      ifc: 'IFCSLAB' },
  mass:     { name: 'Massing',          color: '#e9eced', aia: 'A-MASS',      ifc: 'IFCBUILDINGELEMENTPROXY', alpha: .25 },
  bays:     { name: 'Window bays',      color: '#9aa4a9', aia: 'A-ELEV' },
  trim:     { name: 'Trim and mouldings', color: '#f6f3ee', aia: 'A-WALL-TRIM', ifc: 'IFCCOVERING' },
  casework: { name: 'Casework',         color: '#2b2b2d', aia: 'A-FURN-CASE', ifc: 'IFCFURNITURE' },
  lighting: { name: 'Lighting',         color: '#f2c66d', aia: 'E-LITE',      ifc: 'IFCLIGHTFIXTURE' },
  services: { name: 'Services',         color: '#9aa7ae', aia: 'M-DUCT',      ifc: 'IFCBUILDINGELEMENTPROXY' },
  site:     { name: 'Site furnishings', color: '#7f9a6a', aia: 'L-SITE',      ifc: 'IFCGEOGRAPHICELEMENT' },
  room:     { name: 'Rooms',            color: '#ef5a2f', aia: 'A-AREA',      ifc: 'IFCSPACE' },
  grid:     { name: 'Column grid',      color: '#ef5a2f', aia: 'S-GRID' }
};
export const LEVEL_NAMES = { B: 'Basement', G: 'Ground', U: 'Floors above' };

/* ---------- loops ---------- */
const L = (a, b) => ({ t: 'L', a, b });
const on = (s, a) => [s.c[0] + s.rx * Math.cos(a), s.c[1] + s.ry * Math.sin(a)];
export const start = s => s.t === 'L' ? s.a : on(s, s.a0);
export const end = s => s.t === 'L' ? s.b : on(s, s.a1);
export const reverse = loop => loop.map(s => s.t === 'L' ? L(s.b, s.a) : { ...s, a0: s.a1, a1: s.a0 }).reverse();
/** Where a part's local point lands in the building. */
export const place = (xf, [u, v, w]) => xf ? [0, 1, 2].map(k => xf.o[k] + u * xf.x[k] + v * xf.y[k] + w * xf.z[k]) : [u, v, w];
export const turn = (xf, [u, v, w]) => xf ? [0, 1, 2].map(k => u * xf.x[k] + v * xf.y[k] + w * xf.z[k]) : [u, v, w];
const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
const rect = (x0, y0, x1, y1) => polyLoop([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const polyLoop = pts => pts.map((p, i) => L(p, pts[(i + 1) % pts.length]));
function arcs(c, rx, ry, a0, a1) {                       // split so no piece is longer than half a turn
  const n = Math.ceil(Math.abs(a1 - a0) / Math.PI - 1e-9);
  return Array.from({ length: n }, (_, i) => ({ t: 'A', c, rx, ry, a0: a0 + (a1 - a0) * i / n, a1: a0 + (a1 - a0) * (i + 1) / n }));
}

/** Signed area of a loop, exact. */
export function area(loop) {
  return loop.reduce((sum, s) => {
    const p = start(s), q = end(s);
    if (s.t === 'L') return sum + (p[0] * q[1] - q[0] * p[1]) / 2;
    return sum + (s.rx * s.ry * (s.a1 - s.a0) + s.c[0] * (q[1] - p[1]) - s.c[1] * (q[0] - p[0])) / 2;
  }, 0);
}

/** Points along a loop, with the outward normal and distance on each side of every point. */
export function sample(loop, step = Math.PI / 36) {
  let d = 0;
  return loop.map(s => {
    const p = start(s), q = end(s);
    if (s.t === 'L') {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
      const out = [{ p, n, d }, { p: q, n, d: d + len }]; d += len; return out;
    }
    const k = Math.max(1, Math.ceil(Math.abs(s.a1 - s.a0) / step - 1e-9)), sg = Math.sign(s.a1 - s.a0), out = [];
    for (let i = 0; i <= k; i++) {
      const a = s.a0 + (s.a1 - s.a0) * i / k, pt = on(s, a), nx = Math.cos(a) / s.rx, ny = Math.sin(a) / s.ry, m = Math.hypot(nx, ny) * sg;
      if (i) d += Math.hypot(pt[0] - out[i - 1].p[0], pt[1] - out[i - 1].p[1]);
      out.push({ p: pt, n: [nx / m, ny / m], d });
    }
    return out;
  });
}
export const points = (loop, step) => sample(loop, step).flatMap(s => s.slice(0, -1).map(q => q.p));

/** The segment from p to q: an arc when both lie on the rounded corner. */
function segment(p, q, corner) {
  const onArc = v => corner && Math.abs(Math.hypot(v[0] - corner.cx, v[1] - corner.cy) - corner.r) < 1e-6;
  const ang = v => Math.atan2(v[1] - corner.cy, v[0] - corner.cx);
  return onArc(p) && onArc(q) ? { t: 'A', c: [corner.cx, corner.cy], rx: corner.r, ry: corner.r, a0: ang(p), a1: ang(q) } : L(p, q);
}
/** A polygon as a loop. Runs of vertices that lie on the rounded corner become one true arc. */
export function polygon(poly, corner) {
  const out = [];
  poly.forEach((p, i) => {
    const s = segment(p, poly[(i + 1) % poly.length], corner), last = out[out.length - 1];
    if (s.t === 'A' && last && last.t === 'A') last.a1 = s.a1; else out.push(s);
  });
  return out;
}

const dirAt = (s, atEnd) => {
  if (s.t === 'L') { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); return [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l]; }
  const a = atEnd ? s.a1 : s.a0, g = Math.sign(s.a1 - s.a0); return [-Math.sin(a) * g, Math.cos(a) * g];
};
// where the line h to the left of a path passes a joint, mitred when the path turns there
function joint(p, d0, d1, h) {
  const n0 = [-d0[1], d0[0]], n1 = [-d1[1], d1[0]], k = 1 + n0[0] * n1[0] + n0[1] * n1[1];
  return [p[0] + h * (n0[0] + n1[0]) / k, p[1] + h * (n0[1] + n1[1]) / k];
}
const shift = (s, a, b, h) => s.t === 'L' ? L(a, b) : { ...s, rx: s.rx - h * Math.sign(s.a1 - s.a0), ry: s.ry - h * Math.sign(s.a1 - s.a0) };
/** A loop moved h feet inward. */
export const inset = (loop, h) => loop.map((s, i) => {
  const n = loop.length, a = loop[(i + n - 1) % n], b = loop[(i + 1) % n];
  return shift(s, joint(start(s), dirAt(a, true), dirAt(s), h), joint(end(s), dirAt(s, true), dirAt(b), h), h);
});
/** The outline of a wall of thickness t centred on a segment, mitred to its neighbours. */
function strip(s, t, prev, next) {
  const h = t / 2, d0 = dirAt(s), d1 = dirAt(s, true), a = prev ? dirAt(prev, true) : d0, b = next ? dirAt(next) : d1;
  const r0 = joint(start(s), a, d0, -h), r1 = joint(end(s), d1, b, -h), l0 = joint(start(s), a, d0, h), l1 = joint(end(s), d1, b, h);
  return [shift(s, r0, r1, -h), L(r1, l1), ...reverse([shift(s, l0, l1, h)]), L(l0, r0)];
}

/* ---------- the building ---------- */
export function buildSolids(B) {
  const parts = [], V = B.voids, Lv = B.levels, D2R = Math.PI / 180;
  const prism = (level, layer, name, outer, z0, z1, holes = [], more = {}) =>
    parts.push({ kind: 'prism', level, layer, name, outer, holes: holes.map(h => area(h) > 0 ? reverse(h) : h), z0, z1, ...more });
  const box = (level, layer, name, x0, y0, x1, y1, z0, z1, more) => prism(level, layer, name, rect(x0, y0, x1, y1), z0, z1, [], more);

  const ground = polygon(B.ground, B.corner), basement = polygon(B.basement);
  const o = V.oval, oval = arcs([o.cx, o.cy], o.rx, o.ry, 0, 2 * Math.PI);
  const openings = [rect(V.clearing.x0, V.clearing.y0, V.clearing.x1, V.clearing.y1), rect(V.stair2.x0, V.stair2.y0, V.stair2.x1, V.stair2.y1), oval];
  const shafts = B.shafts.map(s => rect(s.x0, s.y0, s.x1, s.y1));

  // Partitions: walls that share an end point meet in a mitre
  const partitions = (level, z0, z1) => {
    const ws = B.walls[level].map(w => L([w[0], w[1]], [w[2], w[3]]));
    const mate = (s, p) => { const m = ws.filter(w => w !== s && (same(w.a, p) || same(w.b, p))); return m.length === 1 ? m[0] : null; };
    ws.forEach((s, i) => {
      let a = mate(s, s.a), b = mate(s, s.b);
      if (a && !same(a.b, s.a)) a = L(a.b, a.a);
      if (b && !same(b.a, s.b)) b = L(b.b, b.a);
      const lowHere = level === 'G' && inLow(...mid(s));
      prism(level, 'wall', `Partition ${level}${i + 1}`, strip(s, B.walls[level][i][4] || .8, a, b), lowHere ? z0 + dz : z0, z1);
    });
  };
  const columns = (level, z0, z1) => B.columns[level].forEach(([x, y], i) => box(level, 'column', `Column ${level}${i + 1}`, x - 1.33, y - 1.33, x + 1.33, y + 1.33,
    level === 'G' && [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(([u, v]) => inLow(x + u, y + v)) ? z0 + dz : z0, z1));

  // Basement
  prism('B', 'slab', 'Basement slab', basement, -16, -15);
  basement.forEach((s, i) => prism('B', 'exterior', `Basement wall ${i + 1}`,
    strip(s, 2, basement[(i + basement.length - 1) % basement.length], basement[(i + 1) % basement.length]), -15, -1.5));
  partitions('B', -15, -3.5);
  columns('B', -15, -1.5);
  shafts.forEach((s, i) => prism('B', 'shaft', `Shaft ${i + 1}, basement`, s, -15, 0));

  // Ground. The lower floor (Grant Hall and its galleries, B.lower) has its own slab, and walls, columns and shafts
  // there start from it
  const lo = B.lower, dz = lo ? lo.dz : 0, inLow = (x, y) => !!lo && B.floorAt('G', x, y) < Lv.G.ff;
  const mid = s => [(start(s)[0] + end(s)[0]) / 2, (start(s)[1] + end(s)[1]) / 2];
  const centre = l => { const q = points(l); return [0, 1].map(k => (Math.min(...q.map(v => v[k])) + Math.max(...q.map(v => v[k]))) / 2); };
  const lowShafts = shafts.filter(l => inLow(...centre(l)));
  prism('G', 'slab', 'Ground slab', lo ? polygon(lo.raised, B.corner) : ground, -1.5, 0, [...openings, ...shafts.filter(l => !lowShafts.includes(l))]);
  if (lo) {
    const low = polygon(lo.poly);
    prism('G', 'slab', 'Lower floor slab', low, dz - 1, dz, lowShafts);
    // a plinth under the outside walls of the lower floor, up to the street
    const onOutline = ([x, y]) => B.ground.some((a, i) => { const b = B.ground[(i + 1) % B.ground.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return Math.abs((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l < 1e-6 && (x - a[0]) * (b[0] - x) + (y - a[1]) * (b[1] - y) >= -1e-9; });
    const edge = low.filter(s => onOutline(mid(s)));
    edge.forEach((s, i) => prism('G', 'exterior', `Lower floor plinth ${i + 1}`, strip(s, 2), dz, 0));
    // flights of four treads, 11" going, five even risers from the upper floor down to the lower
    const n = 5, rise = -dz / n, going = 11 / 12;
    lo.steps.forEach((f, j) => {
      const off = onOutline([(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2]) ? 1 : 0;      // an entry: the treads start inside the wall
      for (let k = 1; k < n; k++) {
        const d0 = off + (k - 1) * going, d1 = off + k * going, [dx, dy] = f.down;
        const q = [[f.a[0] + dx * d0, f.a[1] + dy * d0], [f.b[0] + dx * d0, f.b[1] + dy * d0], [f.b[0] + dx * d1, f.b[1] + dy * d1], [f.a[0] + dx * d1, f.a[1] + dy * d1]];
        const loop = polyLoop(area(polyLoop(q)) > 0 ? q : q.reverse());
        prism('G', 'stair', `Lower floor step ${j + 1}, tread ${k}`, loop, dz - 1, -k * rise);
      }
    });
  }
  prism('G', 'street', 'Street and sidewalk', basement, -1.5, -.2, [ground], { lid: true });
  // The street fronts on Sutter and Grant come from facade.js; the walls on the lot lines stay plain
  const K = B.corner, front = buildFacade(B), onFront = p => Math.abs(p[1] - (K.cy - K.r)) < 1e-6 || Math.abs(p[0] - (K.cx + K.r)) < 1e-6 ||
    Math.abs(Math.hypot(p[0] - K.cx, p[1] - K.cy) - K.r) < 1e-6 && p[0] >= K.cx;
  const runs = B.facade.map(f => ({ f, s: segment(f.a, f.b, B.corner) })), N = runs.length;
  let head = null;                                         // neighbouring header pieces round the corner join into one
  runs.forEach(({ f, s }, i) => {
    if (onFront(f.a) && onFront(f.b)) return;
    const prev = runs[(i + N - 1) % N].s, next = runs[(i + 1) % N].s, wall = (name, a, b) => prism('G', 'exterior', name, strip(s, 2, prev, next), a, b);
    if (f.t === 'solid') wall(`Exterior wall ${i + 1}`, 0, 21);
    else if (f.t === 'open') wall(`Header over ${f.entry}`, 13, 21);
    else {
      prism('G', 'glass', `Storefront ${i + 1}`, strip(s, .25), 0, 15.5);
      if (s.t === 'A') {
        if (head) head.s.a1 = s.a1; else head = { s: { ...s }, prev };
        if (next.t !== 'A') prism('G', 'exterior', 'Corner header', strip(head.s, 2, head.prev, next), 15.5, 21);
      } else wall(`Storefront header ${i + 1}`, 15.5, 21);
    }
  });
  partitions('G', 0, 14);
  columns('G', 0, 19.5);
  prism('G', 'slab', 'Level 2 slab', inset(ground, 1), 19.5, 21, shafts);
  shafts.forEach((s, i) => prism('G', 'shaft', `Shaft ${i + 1}, ground`, s, lowShafts.includes(s) ? dz : 0, 21));

  // The Clearing: glass rail
  openings[0].forEach((s, i, r) => prism('G', 'glass', `Clearing rail ${i + 1}`, strip(s, .2, r[(i + 3) % 4], r[(i + 1) % 4]), 0, 3.5));

  // Oval stair: balustrade, then a helical flight to the basement
  {
    const a0 = 36 * D2R, a1 = 333 * D2R, t = .175, c = [o.cx, o.cy];
    const out = arcs(c, o.rx + t, o.ry + t, a0, a1), inn = arcs(c, o.rx - t, o.ry - t, a1, a0);
    prism('G', 'rail', 'Oval balustrade', [...out, L(end(out[out.length - 1]), start(inn[0])), ...inn, L(end(inn[inn.length - 1]), start(out[0]))], 0, 3.5);
    for (let i = 0; i < 22; i++) {
      const b1 = (-60 - i * 14) * D2R, b0 = b1 - 15 * D2R, z = -1.5 - i * (13.5 / 22);
      const [oa] = arcs(c, o.rx * .98, o.ry * .98, b0, b1), [ia] = arcs(c, o.rx * .45, o.ry * .45, b1, b0);
      prism('B', 'stair', `Oval stair tread ${i + 1}`, [oa, L(end(oa), start(ia)), ia, L(end(ia), start(oa))], z, z + .6);
    }
  }
  // Stair 2: straight flight, east to west
  for (let i = 0; i < 18; i++) {
    const s = V.stair2, x1 = s.x1 - i * ((s.x1 - s.x0) / 18);
    box('B', 'stair', `Stair 2 tread ${i + 1}`, x1 - 1.25, s.y0, x1, s.y1, -1.5 - (i + 1) * .75, -1.5 - i * .75 - .1);
  }
  // Rotunda vault: a barrel vault from the detailed model; the old dome stands in when that is not loaded
  const detail = B.detail || globalThis.BLDG_DETAIL;
  if (!detail || !detail.parts.some(p => p.layer === 'vault')) parts.push({ kind: 'dome', level: 'G', layer: 'vault', name: 'Rotunda vault', c: [o.cx, o.cy], r: 16.5, h: 7.5, z0: 12 });
  if (detail) for (const d of detail.parts) parts.push({ kind: 'prism', holes: [], ...d, detail: d.layer !== 'vault' });
  if (lo) underLower();

  /** Under the lower floor the basement ceiling is lower too. Beams drop with the slab, columns and light drops stop at
      it, and ducts, trays and sprinklers end at its edge: where they run below it is not known. Field verify. */
  function underLower() {
    const under = dz - 1, drop = under + 1.5, set = lo.poly;
    // where a line along x (k = 0) or y (k = 1) at c is inside the lower floor
    const spans = (k, c) => {
      const t = [];
      set.forEach((a, i) => { const b = set[(i + 1) % set.length]; if (a[1 - k] > c !== b[1 - k] > c) t.push(a[k] + (c - a[1 - k]) / (b[1 - k] - a[1 - k]) * (b[k] - a[k])); });
      t.sort((x, y) => x - y); return t.flatMap((v, i) => i % 2 ? [] : [[v, t[i + 1]]]);
    };
    const out = [];
    for (const p of parts) {
      if (p.level !== 'B' || p.kind !== 'prism' || !['column', 'services', 'trim'].includes(p.layer)) { out.push(p); continue; }
      const f = p.xf, q = points(p.outer), r = [0, 1].map(k => [Math.min(...q.map(v => v[k])), Math.max(...q.map(v => v[k]))]);
      let k, box2, top, sign = 1;                        // run axis, its extent in plan, top height
      if (!f) { box2 = r; top = p.z1; k = r[0][1] - r[0][0] > r[1][1] - r[1][0] ? 0 : 1; }
      else {
        k = Math.abs(f.z[0]) > .5 ? 0 : 1; sign = Math.sign(f.z[k]);
        if (Math.abs(f.z[k]) < .999 || f.y[2] < .999 || f.x[1 - k] < .999) { out.push(p); continue; }
        const run = [p.z0, p.z1].map(w => f.o[k] + sign * w).sort((x, y) => x - y), side = r[0].map(u => f.o[1 - k] + u);
        box2 = k ? [side, run] : [run, side]; top = f.o[2] + r[1][1];
      }
      const [a, b] = box2[k], c = (box2[1 - k][0] + box2[1 - k][1]) / 2;
      const hit = top > under ? spans(k, c).map(([u, v]) => [Math.max(u, a), Math.min(v, b)]).filter(([u, v]) => v - u > .01) : [];
      if (!hit.length) { out.push(p); continue; }
      if (!f && b - a < 3) {                             // an upright piece: under the slab, or gone
        if ((a + b) / 2 <= hit[0][0] || (a + b) / 2 >= hit[0][1]) out.push(p); else if (p.z0 < under - .5) out.push({ ...p, z1: under });
        continue;
      }
      const cut = (u, v, name, more = {}) => {
        if (v - u < .05) return;
        if (f) { const w = [u, v].map(t => sign * (t - f.o[k])).sort((x, y) => x - y); out.push({ ...p, name, z0: w[0], z1: w[1] }); }
        else out.push({ ...p, name, outer: k ? rect(r[0][0], u, r[0][1], v) : rect(u, r[1][0], v, r[1][1]), ...more });
      };
      let at = a;
      for (const [u, v] of hit) {
        cut(at, u, p.name); at = v;
        if (/beam/i.test(p.name)) cut(u, v, `${p.name}, lowered`, { z0: p.z0 + drop, z1: p.z1 + drop });
      }
      cut(at, b, at === a ? p.name : `${p.name}, far side`);
    }
    parts.splice(0, parts.length, ...out);
  }

  // The White House above
  // floor plates and massing stop behind the street walls
  const behind = polygon(B.ground.map(([x, y]) => Math.abs(Math.hypot(x - K.cx, y - K.cy) - K.r) < 1e-6 && x >= K.cx
    ? [K.cx + (x - K.cx) * (K.r - 1.6) / K.r, K.cy + (y - K.cy) * (K.r - 1.6) / K.r]
    : [Math.abs(x - (K.cx + K.r)) < 1e-6 ? x - 1.6 : x, Math.abs(y - (K.cy - K.r)) < 1e-6 ? y + 1.6 : y]), { ...K, r: K.r - 1.6 });
  [Lv.L3, Lv.L4, Lv.L5, Lv.R].forEach(v => prism('U', 'slab', `${v.name} plate`, behind, v.ff - 1.2, v.ff, shafts));
  shafts.forEach((s, i) => prism('U', 'shaft', `Shaft ${i + 1}, above`, s, 21, Lv.R.ff));
  prism('U', 'mass', 'Upper floors massing', behind, 21, Lv.R.ff);
  parts.push(...front.parts);

  // Rooms and the ground floor column grid
  B.zones.forEach(z => parts.push({ kind: 'room', level: z.level, layer: 'room', name: `${z.id} ${z.name}`, loop: polygon(z.poly, B.corner), z0: B.floorsOf ? B.floorsOf(z)[0].ff : Lv[z.level].ff, zone: z,
    ...(B.floorsOf && B.floorsOf(z).length > 1 && { pieces: B.floorsOf(z).map(q => ({ loop: polygon(q.poly, B.corner), z0: q.ff })) }) }));      // a room on two floor levels
  const g = B.grid;
  Object.entries(g.x).forEach(([k, x]) => parts.push({ kind: 'curve', level: 'G', layer: 'grid', name: `Grid ${k}`, label: k, pts: [[x, -12, 0], [x, 120, 0]] }));
  Object.entries(g.y).forEach(([k, y]) => parts.push({ kind: 'curve', level: 'G', layer: 'grid', name: `Grid ${k}`, label: k, pts: [[-12, y, 0], [228, y, 0]] }));
  return parts;
}

/* ---------- meshes ---------- */
/** Faces of a part: [{ p: [[x, y, z]...], n: [[x, y, z]...], uv: [[u, v]...] }], triangles on the caps and quads on the sides.
    uv is in feet, measured along the surface. */
export function faces(part, step) {
  const out = [];
  if (part.kind === 'dome') {
    const nu = 48, nv = 12, { c, r, h, z0 } = part;
    const at = (i, j) => {
      const a = (i % nu) / nu * 2 * Math.PI, b = j / nv * Math.PI / 2, x = Math.cos(a) * Math.cos(b), y = Math.sin(a) * Math.cos(b), z = Math.sin(b), m = Math.hypot(x / r, y / r, z / h);
      return { p: j === nv ? [c[0], c[1], z0 + h] : [c[0] + r * x, c[1] + r * y, z0 + h * z], n: j === nv ? [0, 0, 1] : [x / r / m, y / r / m, z / h / m], uv: [i / nu * 2 * Math.PI * r, b * r] };
    };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = j === nv - 1 ? [at(i, j), at(i + 1, j), at(i, nv)] : [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      out.push({ p: q.map(v => v.p), n: q.map(v => v.n), uv: q.map(v => v.uv) });
    }
    return out;
  }
  if (part.kind === 'room') return (part.pieces || [part]).flatMap(q => cap([q.loop], q.z0, 1, step));
  if (part.kind !== 'prism') return out;
  const { z0, z1, xf } = part, loops = [part.outer, ...part.holes];
  out.push(...cap(loops, z1, 1, step), ...cap(loops, z0, -1, step));
  for (const loop of loops) for (const s of sample(loop, step)) for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1], na = [...a.n, 0], nb = [...b.n, 0];
    out.push({ p: [[...a.p, z0], [...b.p, z0], [...b.p, z1], [...a.p, z1]], n: [na, nb, nb, na], uv: [[a.d, z0], [b.d, z0], [b.d, z1], [a.d, z1]] });
  }
  return xf ? out.map(f => ({ ...f, p: f.p.map(v => place(xf, v)), n: f.n.map(v => turn(xf, v)) })) : out;
}
function cap(loops, z, up, step) {
  const pts = loops.map(l => points(l, step).map(p => new Vector2(p[0], p[1]))), all = pts.flat();
  return ShapeUtils.triangulateShape(pts[0], pts.slice(1)).map(t => {
    const q = (up > 0 ? t : [...t].reverse()).map(i => all[i]);
    return { p: q.map(v => [v.x, v.y, z]), n: q.map(() => [0, 0, up]), uv: q.map(v => [v.x, v.y]) };
  });
}
/** The same faces as plain triangles. */
export const triangles = (part, step) => faces(part, step).flatMap(f => f.p.length === 3 ? [f] :
  [[0, 1, 2], [0, 2, 3]].map(k => ({ p: k.map(i => f.p[i]), n: k.map(i => f.n[i]), uv: k.map(i => f.uv[i]) })));
