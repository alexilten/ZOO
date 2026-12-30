/* ------------------------------------------------------------------
   The street fronts on Sutter and Grant, as exact solids.

   Everything is laid out along the street face: s runs from the west end
   of Sutter (s = x), round the corner, and north up Grant; d is the
   distance out from the face line (the ground outline), v is height.
   Long horizontal pieces (cornices, glass, sills) follow the curved
   corner exactly; short upright pieces (piers, mullions, modillions)
   are straight boxes set square to the face.

   Sources: the render model's facade (the earlier axon), Alex's site photos
   of the corner canopy and the Sutter arch, the USGS scan for the roof.
   Measured from the square-on photo of the Sutter arch, scaled by the people
   in it (about 34 px to the foot at the face): storefront head 19'-2", transom
   14'-2", ground cornice 19'-2" to 22'-11", arch 18' clear springing at 22'-8",
   piers either side of it equal, lunette 15' wide springing at 21', doors 17'-7",
   gate 8' to the rails, lanterns 14' either side of the arch. The corner canopy
   sits at about 11' (corner photo). Good to a foot or so; field verify.
   Heights above the ground cornice are fitted to the 98 ft roof and are
   not measured: field verify.
------------------------------------------------------------------- */
const L = (a, b) => ({ t: 'L', a, b });
const on = (s, a) => [s.c[0] + s.rx * Math.cos(a), s.c[1] + s.ry * Math.sin(a)];
const first = s => s.t === 'L' ? s.a : on(s, s.a0);
const last = s => s.t === 'L' ? s.b : on(s, s.a1);
const back = loop => loop.map(s => s.t === 'L' ? L(s.b, s.a) : { ...s, a0: s.a1, a1: s.a0 }).reverse();
const ring = pts => pts.map((p, i) => L(p, pts[(i + 1) % pts.length]));
const rect = (u0, v0, u1, v1) => ring([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
const hole = (u0, v0, u1, v1) => back(rect(u0, v0, u1, v1));
const arc = (c, r, a0, a1) => ({ t: 'A', c, rx: r, ry: r, a0, a1 });
const circle = (c, r) => [arc(c, r, 0, Math.PI), arc(c, r, Math.PI, 2 * Math.PI)];
const ngon = (c, r, n, a = 0) => ring(Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(a + i * 2 * Math.PI / n), c[1] + r * Math.sin(a + i * 2 * Math.PI / n)]));

export function buildFacade(B) {
  const parts = [], count = {}, C = B.corner, R = C.r, PI = Math.PI;
  const ys = C.cy - R, xg = C.cx + R;                                      // the Sutter and Grant face lines
  const yEnd = Math.max(...B.ground.filter(p => Math.abs(p[0] - xg) < 1e-6).map(p => p[1]));
  const S0 = C.cx - 0, S1 = S0 + R * PI / 2, SEND = S1 + yEnd - C.cy;     // Sutter runs s = 0..S0 (x = s), the corner S0..S1, Grant S1..SEND
  const EPS = 1e-9;

  /* ---------- the street face ---------- */
  const phi = s => -PI / 2 + (s - S0) / R;
  function at(s) {
    if (s <= S0) return { p: [s, ys], t: [1, 0] };
    if (s >= S1) return { p: [xg, C.cy + s - S1], t: [0, 1] };
    const a = phi(s); return { p: [C.cx + R * Math.cos(a), C.cy + R * Math.sin(a)], t: [-Math.sin(a), Math.cos(a)] };
  }
  const out = (s, d) => { const { p, t } = at(s); return [p[0] + t[1] * d, p[1] - t[0] * d]; };
  const straight = (a, b) => b <= S0 + EPS || a >= S1 - EPS;
  // the face line from a to b, moved d outward, as exact segments
  function along(a, b, d) {
    const segs = [];
    if (a < S0 - EPS) segs.push(L([a, ys - d], [Math.min(b, S0), ys - d]));
    if (a < S1 - EPS && b > S0 + EPS) segs.push(arc([C.cx, C.cy], R + d, phi(Math.max(a, S0)), phi(Math.min(b, S1))));
    if (b > S1 + EPS) segs.push(L([xg + d, C.cy + Math.max(a, S1) - S1], [xg + d, C.cy + b - S1]));
    return segs;
  }
  // the frame of a straight stretch, or of a box set square to the face at s
  const frame = s => { const { p, t } = at(s); return { o: [p[0], p[1], 0], x: [t[0], t[1], 0], y: [0, 0, 1], z: [t[1], -t[0], 0] }; };

  /* ---------- making parts ---------- */
  const name = n => `Facade, ${n} ${count[n] = (count[n] || 0) + 1}`;
  const lvl = (v0, v1) => (v0 + v1) / 2 < 21 ? 'G' : 'U';
  const push = (layer, n, outer, z0, z1, more = {}) => parts.push({ kind: 'prism', level: more.level || 'G', layer, name: name(n), outer, holes: more.holes || [], z0, z1, detail: true, ...(more.xf && { xf: more.xf }) });
  // a horizontal run on the face: from s a to b, out d0..d1, up v0..v1
  const band = (layer, n, a, b, d0, d1, v0, v1, level = lvl(v0, v1)) => {
    if (b - a < 1e-6 || d1 - d0 < 1e-6 || v1 - v0 < 1e-6) return;
    const o = along(a, b, d1), i = back(along(a, b, d0));
    push(layer, n, [...o, L(last(o[o.length - 1]), first(i[0])), ...i, L(last(i[i.length - 1]), first(o[0]))], v0, v1, { level });
  };
  // an upright box square to the face, centred along it at s
  const block = (layer, n, s, u0, u1, v0, v1, d0, d1, holes = [], level = lvl(v0, v1)) =>
    push(layer, n, rect(u0, v0, u1, v1), d0, d1, { xf: frame(s), holes, level });
  // a flat panel on the face from a to b with rectangular openings [s0, v0, s1, v1]: one piece on a straight stretch,
  // on the corner cut into horizontal runs between the openings
  function panel(layer, n, a, b, v0, v1, d0, d1, ops = [], level = lvl(v0, v1)) {
    ops = ops.filter(o => o[2] > a && o[0] < b && o[3] > v0 && o[1] < v1);
    if (straight(a, b)) return push(layer, n, rect(0, v0, b - a, v1), d0, d1, { xf: frame(a), holes: ops.map(o => hole(o[0] - a, o[1], o[2] - a, o[3])), level });
    const zs = [...new Set([v0, v1, ...ops.flatMap(o => [o[1], o[3]]).filter(z => z > v0 && z < v1)])].sort((p, q) => p - q);
    let open = new Map();
    const flush = (keep, z) => { for (const [k, z0] of open) if (!keep.has(k)) { const [p, q] = k.split(',').map(Number); band(layer, n, p, q, d0, d1, z0, z, level); open.delete(k); } };
    zs.slice(0, -1).forEach((z0, i) => {
      const z1 = zs[i + 1], m = (z0 + z1) / 2, cut = ops.filter(o => o[1] < m && o[3] > m).map(o => [o[0], o[2]]).sort((p, q) => p[0] - q[0]);
      const runs = []; let x = a;
      for (const [p, q] of cut) { if (p > x) runs.push([x, p]); x = Math.max(x, q); }
      if (b > x) runs.push([x, b]);
      const keys = new Set(runs.map(r => r.join(',')));
      flush(keys, z0);
      keys.forEach(k => { if (!open.has(k)) open.set(k, z0); });
    });
    flush(new Set(), v1);
  }
  // teeth (dentils, modillions, balusters) of width w every pitch from a to b; a spine of height sh at the top or bottom joins them on straight stretches
  function teeth(layer, n, a, b, pitch, w, v0, v1, d0, d1, sh = 0, top = true) {
    const xs = []; for (let x = a + pitch / 2; x <= b - pitch / 2 + 1e-6; x += pitch) xs.push(x);
    const pieces = [[a, Math.min(b, S0)], [Math.max(a, S0), Math.min(b, S1)], [Math.max(a, S1), b]].filter(([p, q]) => q - p > 1e-6);
    for (const [p, q] of pieces) {
      const mine = xs.filter(x => x - w / 2 > p + 1e-6 && x + w / 2 < q - 1e-6);
      if (!mine.length) continue;
      if (sh > 0 && straight(p, q)) {                    // one comb
        const u = x => x - p, pts = [];
        if (top) {
          pts.push([0, v1], [0, v1 - sh]);
          mine.forEach(x => pts.push([u(x) - w / 2, v1 - sh], [u(x) - w / 2, v0], [u(x) + w / 2, v0], [u(x) + w / 2, v1 - sh]));
          pts.push([q - p, v1 - sh], [q - p, v1]);
        } else {
          pts.push([0, v0], [q - p, v0], [q - p, v0 + sh]);
          mine.slice().reverse().forEach(x => pts.push([u(x) + w / 2, v0 + sh], [u(x) + w / 2, v1], [u(x) - w / 2, v1], [u(x) - w / 2, v0 + sh]));
          pts.push([0, v0 + sh]);
        }
        push(layer, n, ring(pts), d0, d1, { xf: frame(p), level: lvl(v0, v1) });
      } else {
        mine.forEach(x => block(layer, n, x, -w / 2, w / 2, v0, v1, d0, d1));
        if (sh > 0) band(layer, n, p, q, d0, d1, top ? v1 - sh : v0, top ? v1 : v0 + sh);
      }
    }
  }
  // a stack of horizontal runs: [v0, v1, d1] from the wall plane out
  const tiers = (n, a, b, rows, d0 = -1.6, layer = 'trim') => rows.forEach(([v0, v1, d1]) => band(layer, n, a, b, d0, d1, v0, v1));

  /* ---------- the layout ---------- */
  const PW = 3.2, WALL = -1.6, GL = [-1.05, -1.0], FR = [-1.25, -0.85];
  const arcLen = S1 - S0, cornerOff = S0 - 181.11;
  // Piers: the Pissis building's grid on Sutter, two on the curve, its mirror and the Grant grid, the north end
  const main = [78.46, 104.33, 129.96, 155.84, S0 - cornerOff, S0 + arcLen / 3, S0 + arcLen * 2 / 3, S1 + cornerOff, S1 + 58.6 - C.cy, S1 + 83.6 - C.cy, SEND - PW / 2];
  const west = [PW / 2, 22.5, 45.13 - PW / 2];             // the West Hall building
  const ARCH = { x0: 45.13, x1: main[0] - PW / 2, a: 0, b: 0, c: 0, r: 9, spring: 22.7 };   // the 255 Sutter arch, entry E1: centred between equal piers (photo)
  ARCH.c = (ARCH.x0 + ARCH.x1) / 2; ARCH.a = ARCH.c - 9; ARCH.b = ARCH.c + 9;
  const bays = ps => ps.slice(0, -1).map((p, i) => [p, ps[i + 1]]);
  const canopyBay = [main[5], main[6]];
  // Heights: the ground storey and its cornice as photographed; above, the earlier facade fitted between the levels
  // Heights above the ground cornice: the earlier composition (drawn to an 85' roof) mapped onto the cornice lines in the
  // USGS laser scan: Level 2 cornice top 40'-8", main cornice top 79'-8", top cornice from about 96'-5" to the parapet at 101'-1"
  const zf = (() => {
    const k = [[21, 21], [42, 40.7], [75, 79.7], [84.2, 96.4], [88.2, 101.1]];
    return z => { for (let i = 1; i < k.length; i++) if (z <= k[i][0] || i === k.length - 1) { const [a, p] = k[i - 1], [b, q] = k[i]; return p + (z - a) * (q - p) / (b - a); } };
  })();
  const E2 = zf(42), ek = 3.8 / 7, e2 = o => E2 - o * ek;          // the Level 2 entablature, 3'-10" deep (scan: a 2'-6" ledge at 40'-8")
  const Lv = B.levels, TOP = zf(88.2), ATTIC = zf(84.2);
  const W2 = [23.5, 36.0], W3 = [zf(45), zf(54)], W4 = [zf(60), zf(68)], W5 = [zf(79.2), zf(83.4)];

  /* ---------- ground storey ---------- */
  // piers: granite base, a shaft with a sunk panel, a capital block under the cornice, a patera in the frieze
  const groundPier = (s, w = PW) => {
    block('casework', 'Pier base', s, -w / 2 - .15, w / 2 + .15, 0, 1.4, WALL, .75);
    block('exterior', 'Pier', s, -w / 2, w / 2, 1.4, 18.6, WALL, .45);
    block('trim', 'Pier panel', s, -w / 2, w / 2, 1.4, 18.6, .45, .6, [hole(-w / 2 + .45, 2.4, w / 2 - .45, 17.6)]);
    block('trim', 'Pier capital', s, -w / 2 - .1, w / 2 + .1, 18.6, 19.4, WALL, .75);
    const f = frame(s), c = [0, 20.87];
    push('trim', 'Patera', circle(c, .36), .35, .6, { xf: f }); push('trim', 'Patera boss', circle(c, .16), .6, .72, { xf: f });
  };
  [...west, ...main].forEach(s => groundPier(s));
  // storefronts: bronze bulkhead, glass, a frame with a transom
  const storefront = (a, b, v0 = 0, v1 = 19.2, transom = 14.2) => {
    const w = b - a, n = Math.max(2, Math.round(w / 6.5)), bar = .3, ops = [];
    if (v0 < 1.2) band('casework', 'Storefront bulkhead', a, b, -1.3, -.75, 0, 1.2);
    const g0 = Math.max(v0, 1.2);
    band('glass', 'Storefront glass', a, b, ...GL, g0, v1 - .05);
    for (let i = 0; i < n; i++) {
      const p = a + w * i / n + (i ? bar / 2 : bar), q = a + w * (i + 1) / n - (i < n - 1 ? bar / 2 : bar);
      if (transom > g0 + .5) ops.push([p, g0 + .25, q, transom - .18], [p, transom + .18, q, v1 - .25]); else ops.push([p, g0 + .25, q, v1 - .25]);
    }
    panel('casework', 'Storefront frame', a, b, g0, v1, ...FR, ops);
  };
  bays(west).forEach(([p, q]) => storefront(p + PW / 2, q - PW / 2));
  bays(main).forEach(([p, q]) => p === canopyBay[0] ? storefront(p + PW / 2, q - PW / 2, 10.4, 19.2, 14.2) : storefront(p + PW / 2, q - PW / 2));
  // the ground cornice (photo: an enriched band over the storefronts, a plain frieze with paterae, dentils, a corona); it is the arch's impost
  for (const [a, b] of [[0, ARCH.a], [ARCH.b, SEND]]) {
    tiers('Ground cornice', a, b, [[19.2, 19.9, .55], [19.9, 20.05, .62], [20.05, 20.45, .5], [20.45, 21.3, .35], [21.3, 21.65, .65], [21.65, 21.85, .9], [21.85, 22.55, 1.45], [22.55, 22.9, 1.25]]);
    teeth('trim', 'Egg and dart', a, b, .6, .34, 20.08, 20.42, .5, .6, .04, true);
    teeth('trim', 'Dentil', a, b, .45, .27, 21.3, 21.65, .65, .9, .05, true);
  }

  // The corner entry under the glass canopy: recessed on a chord between the corner piers (photo)
  {
    const [p, q] = canopyBay, pa = phi(p + PW / 2), pb = phi(q - PW / 2), pm = (pa + pb) / 2, h = R - 4, D = (pb - pa) / 2;
    const c = [C.cx, C.cy], P = (r, a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)], rb = h / Math.cos(D);
    const soffit = [arc(c, R + WALL, pa, pb), L(P(R + WALL, pb), P(rb, pb)), L(P(rb, pb), P(rb, pa)), L(P(rb, pa), P(R + WALL, pa))];
    push('exterior', 'Corner entry soffit', soffit, 9.6, 10.2);
    push('exterior', 'Corner entry floor', soffit.map(s => s), -.2, 0);
    [[p + PW / 2, 0, .6], [q - PW / 2, -.6, 0]].forEach(([s, u0, u1]) => block('exterior', 'Corner entry return', s, u0, u1, 0, 9.6, -(R - rb) - .3, WALL, [], 'G'));
    const t = [-Math.sin(pm), Math.cos(pm)], o = P(h, pm), xf = { o: [o[0], o[1], 0], x: [t[0], t[1], 0], y: [0, 0, 1], z: [t[1], -t[0], 0] }, hw = h * Math.tan(D) - .65;
    push('glass', 'Corner entry glass', rect(-hw, 0, hw, 9.0), -.05, 0, { xf });
    push('casework', 'Corner entry doors', rect(-hw, 0, hw, 9.0), -.2, .15, { xf, holes: [hole(-hw + .3, .4, -.15, 8.7), hole(.15, .4, hw - .3, 8.7)] });
    push('casework', 'Corner entry grille box', rect(-hw, 9.0, hw, 9.6), -.3, .5, { xf });
    [pa + .06, pb - .06].forEach(a => push('site', 'Corner entry planter', circle(P(rb + 1.2, a), 1.05), 0, 2.5));
    // the canopy: a straight glass roof on six tapered black steel fins, cantilevered 9' off the curve and wider than the bay (photo)
    const r0 = R - .8, r1 = R + 9, half = (R * Math.sin(D + PW / 2 / R)) + 4.2, top = 11.1, n = pm;
    const N = [Math.cos(n), Math.sin(n)], T = [-Math.sin(n), Math.cos(n)], Q = (u, r) => [c[0] + N[0] * r + T[0] * u, c[1] + N[1] * r + T[1] * u];
    const fin = u => ({ o: [...Q(u + .15, 0), 0], x: [N[0], N[1], 0], y: [0, 0, 1], z: [N[1], -N[0], 0] });
    for (let i = 0; i < 6; i++) { const u = -half + .35 + i * (2 * half - .7) / 5; push('casework', 'Canopy fin', ring([[r0, top - 1.25], [r1, top - .4], [r1, top], [r0, top]]), 0, .3, { xf: fin(u) }); }
    for (let i = 0; i < 5; i++) { const u0 = -half + i * 2 * half / 5 + .03, u1 = -half + (i + 1) * 2 * half / 5 - .03; push('glass', 'Canopy glass', ring([Q(u0, R + .3), Q(u0, r1), Q(u1, r1), Q(u1, R + .3)]), top, top + .1); }
    push('casework', 'Canopy fascia', ring([Q(-half, r1 - .2), Q(-half, r1), Q(half, r1), Q(half, r1 - .2)]), top - .55, top + .18);
  }

  // The Sutter arch (255 Sutter, entry E1; photo): panelled piers with lanterns, a moulded archivolt and keystone,
  // a coffered barrel soffit 4' deep, a stone lintel and a three-light lunette over bronze doors, an iron gate
  {
    const A = ARCH, X = { o: [0, ys, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] }, DEEP = -4, c = [A.c, A.spring];
    const sut = (layer, n, loop, d0, d1, holes = [], level) => push(layer, n, loop, d0, d1, { xf: X, holes, level: level || 'G' });
    [[A.x0, A.a], [A.b, A.x1]].forEach(([p, q]) => {
      sut('casework', 'Arch pier base', rect(p, 0, q, 1.4), DEEP, .55);
      sut('exterior', 'Arch pier', rect(p, 1.4, q, 19.2), DEEP, .3);
      sut('exterior', 'Arch reveal', rect(p, 19.2, q, A.spring), DEEP, WALL);
      sut('trim', 'Arch pier panel', rect(p + .4, 1.4, q - .4, 18.6), .3, .45, [hole(p + 1.0, 2.6, q - 1.0, 17.6)]);
      sut('trim', 'Arch pier capital', rect(p - .1, 18.6, q + .1, 19.2), DEEP, .75);
    });
    // above the impost: the front wall round the arch, with three windows on each floor
    const ops = [W3, W4, [W5[0] + 1.2, W5[1]]].flatMap(([v0, v1]) => [.25, .5, .75].map(k => { const x = A.x0 + (A.x1 - A.x0) * k; return [x - 2.4, v0, x + 2.4, v1]; }));
    const face = [L([A.x0, 21], [A.a, 21]), L([A.a, 21], [A.a, A.spring]), arc(c, A.r, PI, 0), L([A.b, A.spring], [A.b, 21]), L([A.b, 21], [A.x1, 21]), L([A.x1, 21], [A.x1, ATTIC]), L([A.x1, ATTIC], [A.x0, ATTIC]), L([A.x0, ATTIC], [A.x0, 21])];
    sut('exterior', 'Arch front wall', face, WALL, 0, ops.map(o => hole(...o)), 'U');
    windows(A.x0, A.x1, ops, 'U');
    const half = (r0, r1) => [L([A.c + r0, A.spring], [A.c + r1, A.spring]), arc(c, r1, 0, PI), L([A.c - r1, A.spring], [A.c - r0, A.spring]), arc(c, r0, PI, 0)];
    sut('exterior', 'Arch soffit', half(A.r, A.r + 2), DEEP, WALL, [], 'U');
    [[A.r, A.r + .5, .2], [A.r + .5, A.r + 1.2, .45], [A.r + 1.2, A.r + 1.8, .3]].forEach(([r0, r1, d]) => sut('trim', 'Archivolt', half(r0, r1), 0, d, [], 'U'));
    sut('trim', 'Keystone', ring([[A.c - .8, A.spring + A.r - .4], [A.c + .8, A.spring + A.r - .4], [A.c + 1.1, A.spring + A.r + 2.4], [A.c - 1.1, A.spring + A.r + 2.4]]), 0, .8, [], 'U');
    // coffers: three transverse ribs and four ribs along the barrel
    [-1.0, -2.2, -3.4].forEach(d => sut('trim', 'Soffit rib', half(A.r - .4, A.r), d - .25, d, [], 'U'));
    [36, 72, 108, 144].forEach(g => {
      const a = g * PI / 180, xf = { o: [A.c, ys, A.spring], x: [Math.cos(a), 0, Math.sin(a)], y: [-Math.sin(a), 0, Math.cos(a)], z: [0, -1, 0] };
      push('trim', 'Soffit rib', rect(A.r - .4, -.15, A.r, .15), DEEP + .4, -.4, { xf, level: 'U' });
    });
    // the back wall: doors, lintel, lunette
    const lr = 7.5, L0 = A.c - lr, L1 = A.c + lr, ls = 21.0, lc = [A.c, ls], DT = 17.6;
    const backWall = [L([A.a, 0], [L0, 0]), L([L0, 0], [L0, DT]), L([L0, DT], [L1, DT]), L([L1, DT], [L1, 0]), L([L1, 0], [A.b, 0]), L([A.b, 0], [A.b, A.spring]), arc(c, A.r, 0, PI), L([A.a, A.spring], [A.a, 0])];
    const lun = [arc(lc, lr, PI, 0), L([A.c + lr, ls], [A.c - lr, ls])];
    sut('exterior', 'Arch back wall', backWall, DEEP - .6, DEEP, [lun]);
    sut('trim', 'Arch lintel cornice', rect(A.a + .3, 20.45, A.b - .3, 21.0), DEEP, DEEP + .35);
    teeth('trim', 'Lintel dentil', A.a + .3, A.b - .3, .5, .28, 19.8, 20.35, -4.0, -3.72, 0);
    sut('glass', 'Lunette glass', back(lun), DEEP - .32, DEEP - .28);
    {
      const ri = lr - .3, vb = ls + .3, ab = Math.asin(.3 / ri), m = [2.72, 2.48], P = a => on({ c: lc, rx: ri, ry: ri }, a);
      const xa = a => Math.acos(a / ri), yAt = x => ls + Math.sqrt(ri * ri - x * x);
      const lights = [
        [arc(lc, ri, PI - ab, xa(-m[0])), L(P(xa(-m[0])), [A.c - m[0], vb]), L([A.c - m[0], vb], P(PI - ab))],
        [L([A.c - m[1], vb], [A.c - m[1], yAt(-m[1])]), arc(lc, ri, xa(-m[1]), xa(m[1])), L([A.c + m[1], yAt(m[1])], [A.c + m[1], vb]), L([A.c + m[1], vb], [A.c - m[1], vb])],
        [L([A.c + m[0], vb], [A.c + m[0], yAt(m[0])]), arc(lc, ri, xa(m[0]), ab), L(P(ab), [A.c + m[0], vb])]
      ];
      sut('casework', 'Lunette frame', back(lun), DEEP - .45, DEEP - .15, lights);
    }
    const dw = (L1 - L0) / 3, dops = [0, 1, 2].flatMap(i => [[L0 + dw * i + .3, .35, L0 + dw * (i + 1) - .3, 11.1], [L0 + dw * i + .3, 11.5, L0 + dw * (i + 1) - .3, DT - .3]]);
    sut('glass', 'Arch door glass', rect(L0, 0, L1, DT), DEEP - .32, DEEP - .28);
    sut('casework', 'Arch doors', rect(L0, 0, L1, DT), DEEP - .45, DEEP - .15, dops.map(o => hole(...o)));
    // the gate: pickets with spear heads between four rails, a stile at each end
    {
      const g0 = A.a + .1, g1 = A.b - .1, pitch = .55, n = Math.floor((g1 - g0 - .4) / pitch), pts = [[g0, 0], [g1, 0], [g1, 8.0]];
      const xs = Array.from({ length: n }, (_, i) => g0 + .2 + pitch * (i + .5) + ((g1 - g0 - .4) - n * pitch) / 2);
      xs.slice().reverse().forEach(x => pts.push([x + .12, 8.0], [x, 8.9], [x - .12, 8.0]));
      pts.push([g0, 8.0]);
      const posts = [[g0 + .1, .1], ...xs.map(x => [x, .05]), [g1 - .1, .1]], gaps = [];
      [[.4, 1.4], [1.65, 6.2], [6.45, 7.75]].forEach(([v0, v1]) => posts.slice(1).forEach(([x, h], i) => gaps.push(hole(posts[i][0] + posts[i][1], v0, x - h, v1))));
      sut('casework', 'Arch gate', ring(pts), -1.15, -1.05, gaps);
    }
    // lanterns on gooseneck arms from the piers
    for (const x of [A.c - 13.95, A.c + 13.95]) {
      const k = [x, ys - 2.2];
      sut('casework', 'Lantern arm', rect(x - .08, 18.05, x + .08, 18.3), .45, 2.35);
      sut('casework', 'Lantern arm', rect(x - .08, 17.6, x + .08, 18.05), 2.12, 2.28);
      push('casework', 'Lantern bottom', ngon(k, .45, 6), 13.4, 13.9);
      push('lighting', 'Lantern', ngon(k, 1.0, 6), 13.9, 16.6);
      push('casework', 'Lantern cap', ngon(k, 1.12, 6), 16.6, 16.85);
      push('casework', 'Lantern roof', ngon(k, .65, 6), 16.85, 17.4);
      push('casework', 'Lantern finial', ngon(k, .15, 6), 17.4, 17.6);
    }
    [A.a + 1.6, A.b - 1.6].forEach(x => push('site', 'Arch planter', circle([x, ys + 2.4], 1.15), 0, 2.4));
  }

  /* ---------- windows ---------- */
  function windows(a, b, ops, level) {
    for (const [p, v0, q, v1] of ops) {
      const w = q - p, n = w > 9 ? 3 : w > 4 ? 2 : 1, bar = .22, tr = v1 - v0 > 9 ? v1 - (v1 - v0) * .22 : 0, holes = [];
      band('glass', 'Window glass', p, q, ...GL, v0, v1, level);
      for (let i = 0; i < n; i++) {
        const x0 = p + w * i / n + (i ? bar / 2 : bar), x1 = p + w * (i + 1) / n - (i < n - 1 ? bar / 2 : bar);
        if (tr) holes.push([x0, v0 + bar, x1, tr - bar / 2], [x0, tr + bar / 2, x1, v1 - bar]); else holes.push([x0, v0 + bar, x1, v1 - bar]);
      }
      panel('casework', 'Window frame', p, q, v0, v1, -1.15, -.9, holes, level);
      band('trim', 'Window sill', p - .4, q + .4, WALL, .35, v0 - .45, v0, level);
      band('trim', 'Window head', p - .3, q + .3, WALL, .22, v1, v1 + .3, level);
    }
  }

  /* ---------- the floors above ---------- */
  // window openings, bay by bay
  const mainOps = [], westOps = [];
  bays(main).forEach(([p, q]) => {
    const w = q - p, s0 = p + PW / 2 + .5, s1 = q - PW / 2 - .5;
    mainOps.push([s0, W2[0], s1, W2[1]]);
    for (const c of [p + w * .3, p + w * .7]) { const ww = Math.min(5.4, w * .27); mainOps.push([c - ww / 2, W3[0], c + ww / 2, W3[1]], [c - ww / 2, W4[0], c + ww / 2, W4[1]]); }
    for (const c of [p + w * .22, p + w * .5, p + w * .78]) { const ww = Math.min(3.6, w * .17); mainOps.push([c - ww / 2, W5[0], c + ww / 2, W5[1]]); }
  });
  bays(west).forEach(([p, q]) => {
    westOps.push([p + PW / 2 + .5, W2[0], q - PW / 2 - .5, W2[1]]);
    for (const c of [p + (q - p) * .3, p + (q - p) * .7]) for (const W of [W3, W4, W5]) westOps.push([c - 2.6, W[0], c + 2.6, W[1]]);
  });
  // the wall plane: straight stretches in one piece each, the corner in runs
  [[0, ARCH.x0, westOps], [ARCH.x1, main[4], mainOps], [main[4], main[7], mainOps], [main[7], SEND, mainOps]].forEach(([a, b, ops]) =>
    panel('exterior', 'Wall', a, b, 21, ATTIC, WALL, 0, ops.filter(o => o[0] > a && o[2] < b), 'U'));
  windows(0, ARCH.x0, westOps, 'U');
  windows(ARCH.x1, SEND, mainOps, 'U');
  // upper piers: panelled through Level 2, a giant fluted order through Levels 3 and 4, plain piers in the attic
  [...west, ...main].forEach(s => {
    block('exterior', 'Pier, level 2', s, -PW / 2, PW / 2, 21, e2(7), 0, .45);
    block('trim', 'Pier panel', s, -PW / 2, PW / 2, 23.0, e2(7) - .6, .45, .6, [hole(-PW / 2 + .45, 24.0, PW / 2 - .45, e2(7) - 1.6)]);
  });
  main.forEach(s => {
    block('trim', 'Pilaster base', s, -1.6, 1.6, zf(42), zf(43.6), 0, .85);
    block('exterior', 'Pilaster', s, -1.3, 1.3, zf(43.6), zf(67.6), 0, .45);
    block('trim', 'Pilaster flutes', s, -1.3, 1.3, zf(43.6), zf(67.6), .45, .6, [-1, -.5, 0, .5, 1].map(u => hole(u - .14, zf(44.5), u + .14, zf(66.8))));
    block('trim', 'Pilaster capital', s, -1.55, 1.55, zf(67.6), zf(68.6), 0, .8);
    block('trim', 'Pilaster capital', s, -1.8, 1.8, zf(68.6), zf(69.4), 0, 1.0);
    block('exterior', 'Attic pier', s, -1.2, 1.2, zf(75), ATTIC, 0, .5);
  });
  west.forEach(s => block('exterior', 'Pier, upper', s, -PW / 2, PW / 2, zf(42), ATTIC, 0, .35));
  // spandrel panels between the Level 3 and 4 windows
  bays(main).forEach(([p, q]) => {
    const w = q - p;
    for (const c of [p + w * .3, p + w * .7]) {
      const ww = Math.min(5.4, w * .27), v0 = W3[1] + .9, v1 = W4[0] - .9;
      band('trim', 'Spandrel panel', c - ww / 2, c + ww / 2, 0, .18, v0, v1);
      band('trim', 'Spandrel panel', c - ww / 2 + .5, c + ww / 2 - .5, .18, .28, v0 + .5, v1 - .5);
    }
  });
  // the Level 2 entablature, the whole length; the main cornice over the order, with modillions; the attic balustrade; the top cornice
  tiers('Level 2 entablature', 0, SEND, [[e2(7), e2(6), .75], [e2(6), e2(4.4), .5], [e2(4.4), e2(2), .3], [e2(2), e2(1.4), .9], [e2(1.4), e2(.8), 1.5], [e2(.8), E2, 2.5]], 0);
  teeth('trim', 'Dentil', 0, SEND, .55, .32, e2(2), e2(1.4), .9, 1.25, .05, true);
  // the main cornice over West Hall and the Pissis building (scan: both carry a ledge at 79'-8" projecting about 3'-6"),
  // a sill course under the attic windows (scan: 85'-9"), and the arch building's own higher cornice (scan: 85'-4" to 87'-7")
  for (const [a, b] of [[0, ARCH.x0], [ARCH.x1, SEND]]) {
    tiers('Main cornice', a, b, [[zf(69.4), zf(70.6), .6], [zf(70.6), zf(72.6), .35], [zf(72.6), zf(73.3), 1.0], [zf(73.3), zf(74.1), 1.8], [zf(74.1), zf(75), 3.5]], 0);
    teeth('trim', 'Modillion', a, b, 2.2, .6, zf(72.9), zf(74.1), .8, 3.0, .05, true);
    tiers('Attic sill course', a, b, [[85.2, 85.8, 1.0]], 0);
  }
  tiers('Arch building cornice', ARCH.x0, ARCH.x1, [[84.2, 85.3, .8], [85.3, 86.2, 2.2], [86.2, 87.6, 3.2]], 0);
  teeth('trim', 'Modillion', ARCH.x0, ARCH.x1, 2.0, .55, 84.4, 85.3, .8, 2.2, .05, true);
  bays(main).forEach(([p, q]) => {
    const a = p + 1.6, b = q - 1.6, r0 = zf(75), r1 = r0 + .6, t1 = r0 + 3.4, t0 = t1 - .6;
    band('trim', 'Balustrade rail', a, b, .2, 1.4, r0, r1); band('trim', 'Balustrade rail', a, b, .2, 1.4, t0, t1);
    if (straight(a, b)) {
      const xs = []; for (let x = a + .7; x < b - .5; x += 1.05) xs.push(x);
      push('trim', 'Balusters', rect(0, r1, b - a, t0), .55, 1.05, { xf: frame(a), level: 'U', holes: xs.slice(1).map((x, i) => hole(xs[i] + .2 - a, r1 + .12, x - .2 - a, t0 - .12)) });
    } else teeth('trim', 'Baluster', a, b, 1.05, .4, r1, t0, .55, 1.05, 0);
  });
  tiers('Top cornice', 0, SEND, [[ATTIC, zf(85), .8], [zf(85), zf(85.8), 1.5], [zf(85.8), zf(86.4), .6], [zf(86.4), TOP, .3]], WALL);
  teeth('trim', 'Cornice block', 0, SEND, 1.6, .5, ATTIC + .1, zf(85), .8, 1.3, .05, true);

  // Rooftop penthouses, as the scan finds them (outlines to about 2', heights to the median of their roofs); field verify
  [[[19.5, 53.5, 49.5, 65.5], 104.0], [[75.5, 51.5, 107.5, 65.5], 106.5], [[75.5, 77.5, 107.5, 89.5], 106.0]].forEach(([[x0, y0, x1, y1], top]) => {
    push('exterior', 'Rooftop penthouse', rect(x0, y0, x1, y1), Lv.R.ff, top, { level: 'U' });
    push('trim', 'Penthouse coping', rect(x0 - .3, y0 - .3, x1 + .3, y1 + .3), top, top + .5, { level: 'U' });
  });
  return { parts, path: { S0, S1, SEND, ys, xg }, top: TOP };
}
