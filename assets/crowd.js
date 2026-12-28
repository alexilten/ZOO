/* ------------------------------------------------------------------
   The crowd engine. No DOM, no three.js: it runs in a worker, on the
   page, or in Node for the checks in tests/.

   Three layers, the structure the professional tools share:
     plan    each party picks its next touchpoint by weighing pull, interest,
             novelty, crowding and walking time (a multinomial choice),
             and leaves when its visit is used up
     route   a distance field per destination (fast marching), slower along
             walls and through viewing areas; between floors, the link
             with the shortest walk plus wait
     move    the collision-free speed model (Tordeux, Chraibi, Seyfried 2016):
             speed from the gap ahead, direction bent away from neighbours

   Units: feet and seconds. Density is people per square metre.
------------------------------------------------------------------- */
(function (root) {
  const M = 3.28084, DEG = Math.PI / 180, SQM = 10.7639;
  const WALK = 1, STOP = 2, LINK = 3, WAIT = 4;            // agent states
  const MAX = 2400, HC = 2;                                // most agents, heat cell in feet
  const PER = { gap: 1.15, time: .78, push: 5, reach: .33 }; // body 0.35 m, time gap, repulsion strength and range 0.1 m
  const SIGMA2 = 2 * HC * HC / SQM, SELF = 1 / (2 * Math.PI * SIGMA2);   // the smoothing kernel's own peak

  /* ---------- grid + fast marching ---------- */
  function inside(px, py, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const segDist = (x, y, a) => {
    const dx = a[2] - a[0], dy = a[3] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
  };

  // travel time from the seed cells; cost = seconds per foot (0 = blocked)
  function march(w, h, cost, seeds) {
    const D = new Float32Array(w * h).fill(Infinity), done = new Uint8Array(w * h);
    let hk = new Float64Array(4096), hv = new Int32Array(4096), n = 0;
    const push = (k, v) => {
      if (n === hk.length) { const a = new Float64Array(n * 2), b = new Int32Array(n * 2); a.set(hk); b.set(hv); hk = a; hv = b; }
      let i = n++;
      while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
      hk[i] = k; hv[i] = v;
    };
    const pop = () => {
      const v = hv[0], k = hk[--n], u = hv[n]; let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
      hk[i] = k; hv[i] = u; return v;
    };
    seeds.forEach(s => { D[s] = 0; push(0, s); });
    while (n) {
      const c = pop(); if (done[c]) continue; done[c] = 1;
      const cx = c % w, cy = (c / w) | 0;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0) - (k === 1), ny = cy + (k === 2) - (k === 3);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx; if (done[q] || !cost[q]) continue;
        const a = Math.min(nx > 0 ? D[q - 1] : Infinity, nx < w - 1 ? D[q + 1] : Infinity);
        const b = Math.min(ny > 0 ? D[q - w] : Infinity, ny < h - 1 ? D[q + w] : Infinity);
        const f = cost[q], lo = Math.min(a, b), hi = Math.max(a, b);
        const v = hi - lo >= f ? lo + f : (a + b + Math.sqrt(2 * f * f - (a - b) * (a - b))) / 2;
        if (v < D[q]) { D[q] = v; push(v, q); }
      }
    }
    return D;
  }

  /* One floor as a one-foot grid. */
  class Floor {
    constructor({ outline, areas, walls = [], boxes = [], ovals = [], zones = [], from }) {
      const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]);
      this.ox = Math.floor(Math.min(...xs)) - 2; this.oy = Math.floor(Math.min(...ys)) - 2;
      const w = this.w = Math.ceil(Math.max(...xs)) + 2 - this.ox, h = this.h = Math.ceil(Math.max(...ys)) + 2 - this.oy;
      this.steps = new Uint8Array(w * h);                  // 1 on a short flight of steps
      this.walk = new Uint8Array(w * h); this.zone = new Uint8Array(w * h).fill(255);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = this.ox + i + .5, y = this.oy + j + .5, c = j * w + i;
        const z = zones.findIndex(z => inside(x, y, z.poly)); if (z >= 0) this.zone[c] = zones[z].i;
        if (!inside(x, y, outline) || (areas && !areas.some(a => inside(x, y, a)))) continue;
        if (walls.some(a => segDist(x, y, a) < .62 + ((a[4] || .8) - .8) / 2)) continue;   // a[4]: thickness, when given
        if (boxes.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3])) continue;
        if (ovals.some(o => ((x - o[0]) / o[2]) ** 2 + ((y - o[1]) / o[3]) ** 2 < 1)) continue;
        this.walk[c] = 1;
      }
      const ones = new Float32Array(w * h).fill(1), where = f => { const s = []; for (let c = 0; c < w * h; c++) if (f(c)) s.push(c); return s; };
      this.sdf = march(w, h, ones, where(c => !this.walk[c]));
      // slivers under about 3 ft, mostly tracing gaps at wall ends, are not a way through
      const open = march(w, h, ones, where(c => this.sdf[c] >= 1.9));
      for (let c = 0; c < w * h; c++) if (open[c] > 1.9) this.walk[c] = 0;
      if (from) {                                           // drop pockets nobody can reach
        const reach = march(w, h, Float32Array.from(this.walk), [this.cell(from[0], from[1])]);
        for (let c = 0; c < w * h; c++) if (!isFinite(reach[c])) this.walk[c] = 0;
      }
      this.sdf = march(w, h, ones, where(c => !this.walk[c]));
      this.busy = new Float32Array(w * h);                 // extra cost through viewing areas
    }
    cell(x, y) { const i = Math.floor(x - this.ox), j = Math.floor(y - this.oy); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
    clear(x, y) { const c = this.cell(x, y); return c < 0 ? 0 : this.sdf[c]; }
    // bilinear wall distance, and its gradient into G
    wall(x, y, G) {
      const w = this.w, fx = Math.max(0, Math.min(w - 1.001, x - this.ox - .5)), fy = Math.max(0, Math.min(this.h - 1.001, y - this.oy - .5));
      const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, c = j * w + i, S = this.sdf;
      const a = S[c], b = S[c + 1], d = S[c + w], e = S[c + w + 1];
      G[0] = (b - a) * (1 - v) + (e - d) * v; G[1] = (d - a) * (1 - u) + (e - b) * u;
      return (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + e * u) * v;
    }
    sees(x0, y0, x1, y1, trim = 0) {
      const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d - trim);
      for (let k = 1; k < n; k++) { const c = this.cell(x0 + (x1 - x0) * k / d, y0 + (y1 - y0) * k / d); if (c < 0 || !this.walk[c]) return false; }
      return true;
    }
    field(points) {
      const { w, h } = this, cost = new Float32Array(w * h);
      for (let c = 0; c < w * h; c++) if (this.walk[c]) cost[c] = 1 + 1.6 * Math.max(0, 1 - this.sdf[c] / 3.2) + this.busy[c];
      const seeds = points.map(p => this.nearest(p[0], p[1]));
      const D = march(w, h, cost, seeds), X = new Int8Array(w * h), Y = new Int8Array(w * h);
      for (let c = 0; c < w * h; c++) {
        if (!isFinite(D[c])) continue;
        const l = D[c - 1], r = D[c + 1], d = D[c - w], u = D[c + w], m = D[c];
        // downhill: central difference where both sides are open, otherwise the open lower side
        const slope = (lo, hi) => isFinite(lo) && isFinite(hi) ? (lo - hi) / 2 : isFinite(lo) && lo < m ? lo - m : isFinite(hi) && hi < m ? m - hi : 0;
        const gx = slope(l, r), gy = slope(d, u);
        const n = Math.hypot(gx, gy) || 1;
        X[c] = Math.round(gx / n * 120); Y[c] = Math.round(gy / n * 120);
      }
      return { D, X, Y };
    }
    nearest(x, y) {
      let c = this.cell(x, y); if (c >= 0 && this.walk[c]) return c;
      let best = 0, bd = Infinity;
      for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const q = this.cell(x + i, y + j); if (q >= 0 && this.walk[q] && i * i + j * j < bd) { bd = i * i + j * j; best = q; } }
      return best;
    }
  }
  // direction from a field, blended over four cells
  function steer(F, f, x, y, out) {
    const w = F.w, fx = x - F.ox - .5, fy = y - F.oy - .5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, c = j * w + i;
    if (i < 0 || j < 0 || i >= w - 1 || j >= F.h - 1) { out[0] = out[1] = 0; return; }
    const a = (1 - u) * (1 - v), b = u * (1 - v), d = (1 - u) * v, e = u * v;
    let gx = f.X[c] * a + f.X[c + 1] * b + f.X[c + w] * d + f.X[c + w + 1] * e, gy = f.Y[c] * a + f.Y[c + 1] * b + f.Y[c + w] * d + f.Y[c + w + 1] * e;
    const n = Math.hypot(gx, gy) || 1; out[0] = gx / n; out[1] = gy / n;
  }

  /* The building as the engine sees it. */
  function buildWorld(B, C) {
    const zi = new Map(B.zones.map((z, i) => [z.id, i])), V = B.voids;
    const zones = L => B.zones.filter(z => z.level === L).map(z => ({ poly: z.poly, i: zi.get(z.id) }));
    const cols = L => B.columns[L].map(([x, y]) => [x - 1.4, y - 1.4, x + 1.4, y + 1.4]);
    // the short flights down to the lower floor: slower underfoot, and nobody steps on or off their open sides
    const flights = B.lower ? B.lower.steps : [], run = 4 * 11 / 12;
    const cheeks = flights.flatMap((f, i) => [f.a, f.b].filter(p => !flights.some((g, j) => j !== i && [g.a, g.b].some(q => q[0] === p[0] && q[1] === p[1])))
      .map(p => [...p, p[0] + f.down[0] * (run + (f.off || 0) + .5), p[1] + f.down[1] * (run + (f.off || 0) + .5)]));
    const lifts = B.shafts.map(s => [s.x0, s.y0, s.x1, s.y1]);
    const st2 = [V.stair2.x0, V.stair2.y0 - .3, V.stair2.x1, V.stair2.y1 + .3], cl = V.clearing, oval = [V.oval.cx, V.oval.cy, V.oval.rx + .4, V.oval.ry + .4];
    const world = {
      B, C, zoneIds: B.zones.map(z => z.id), occ: B.zones.map(z => z.occ),
      floors: {
        G: new Floor({ outline: B.ground, walls: [...B.walls.G, ...cheeks], boxes: [...cols('G'), ...lifts, st2, [cl.x0 - .3, cl.y0, cl.x1 + .3, cl.y1 + .3]], ovals: [oval], zones: zones('G'), from: [62, 22] }),
        // visitors keep to the public rooms: back of house is out of bounds
        B: new Floor({ outline: B.basement, areas: B.zones.filter(z => z.level === 'B' && z.id !== 'B9').map(z => z.poly), walls: B.walls.B, boxes: [...cols('B'), ...lifts, st2], ovals: [oval], zones: zones('B'), from: [62, 16] })
      },
      doors: B.entries.map(e => ({ id: e.id, at: e.at, half: e.id === 'E1' ? 7.5 : 3.8, dir: e.id === 'E1' ? [1, 0] : e.id === 'E3' ? [0, 1] : [.7071, .7071], in: e.id === 'E1' ? [0, 1] : e.id === 'E3' ? [-1, 0] : [-.7071, .7071] })),
      links: C.links
    };
    const G = world.floors.G;
    if (flights.length) for (let c = 0; c < G.walk.length; c++) { const h = B.stepAt('G', G.ox + c % G.w + .5, G.oy + (c / G.w | 0) + .5); G.steps[c] = h < 0 && h > B.lower.dz + .01 ? 1 : 0; }
    return world;
  }

  // where you are on a stair or lift: u = 0 at the top, 1 at the bottom
  function onLink(k, V, u, side, out) {
    if (k.kind === 'oval') {
      const ang = -20 - 348 * u, r = .72 + side * .13;
      out[0] = V.oval.cx + V.oval.rx * r * Math.cos(ang * DEG); out[1] = V.oval.cy + V.oval.ry * r * Math.sin(ang * DEG);
      out[2] = -15 * Math.max(0, Math.min(1, (-50 - ang) / 312));
    } else if (k.kind === 'flight') {
      out[0] = k.top[0] + (k.bottom[0] - k.top[0]) * u; out[1] = k.top[1] + side * 1.4;
      out[2] = -15 * Math.max(0, Math.min(1, (V.stair2.x1 - out[0]) / (V.stair2.x1 - V.stair2.x0)));
    } else { out[0] = k.top[0] + side * 2; out[1] = k.top[1] + 6; out[2] = -15 * u; }
  }

  /* ---------------------------------------------------------------
     The simulation
  --------------------------------------------------------------- */
  class Sim {
    constructor(world, opts = {}) {
      this.world = world; this.seed = opts.seed || 11;
      const f = () => new Float32Array(MAX), b = () => new Uint8Array(MAX), n = () => new Int32Array(MAX);
      this.a = { x: f(), y: f(), z: f(), px: f(), py: f(), pz: f(), hx: f(), hy: f(), v0: f(), sx: f(), sy: f(), u: f(), t0: new Float64Array(MAX), mx: f(), my: f(),
        lv: b(), st: b(), ty: b(), goal: new Int16Array(MAX), via: new Int8Array(MAX), dir: new Int8Array(MAX), stuck: b(), see: b(), born: f(), gid: n(), slot: new Int16Array(MAX), size: f(), tight: b() };
      this.free = []; for (let i = MAX - 1; i >= 0; i--) this.free.push(i);
      this.hi = 0; this.parties = new Map(); this.nextParty = 1;
      this.types = Object.keys(world.C.groups);
      this.G = world.floors.G; this.Bf = world.floors.B; this.fl = [this.G, this.Bf];
      this.p = { day: 'weekday', peak: 350, stay: 1, mix: null, ...(opts.params || {}) };
      this.t = (opts.hour || world.C.hours.open) * 3600; this.n = 0; this.arrived = 0; this.left = 0; this.sumStay = 0;
      this.inflow = 0; this.evac = null; this.nextSample = 0; this.nextPlan = 0;
      this.links = world.links.map(k => ({ gate: [0, 0], queue: [0, 0], next: 0, at: 0, worst: 0, used: 0 }));
      this.zoneNow = new Uint16Array(world.zoneIds.length); this.zonePeak = new Uint16Array(world.zoneIds.length);
      this.tight = 0;
      this.setupTouchpoints(); this.setupHeat(); this.fields = new Map();
      this.hash = this.fl.map(F => ({ w: Math.ceil(F.w / 6) + 1, h: Math.ceil(F.h / 6) + 1 }));
      this.hash.forEach(H => { H.head = new Int32Array(H.w * H.h); }); this.nxt = new Int32Array(MAX);
    }
    rnd() { let t = this.seed = (this.seed + 0x6D2B79F5) | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    gauss() { return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd()); }
    pick(list) { let s = 0; for (const [, w] of list) s += w; let r = this.rnd() * s; for (const [v, w] of list) if ((r -= w) <= 0) return v; return list[list.length - 1][0]; }

    /* ---------- set-up ---------- */
    setupTouchpoints() {
      const { B, C } = this.world;
      this.tps = C.touchpoints.map((T, i) => {
        const L = B.zones.find(z => z.id === T.z).level, lv = L === 'B' ? 1 : 0, F = this.world.floors[L], slots = [];
        const big = Math.max(T.cap, (T.day && T.day.cap) || 0, (T.night && T.night.cap) || 0);
        if (T.seats) {
          const s = C.tables.seat;
          for (const y of C.tables.rows) for (const x of C.tables.cols) {
            if (F.clear(x, y) < 3.2) continue;
            for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) slots.push([x + dx, y + dy, x, y]);
          }
        } else if (T.line) {                                // a rail, a run of cases, a window: rows along a line
          const [x0, y0, x1, y1] = T.line, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.floor(len / 2.5)), cx = Math.cos(T.face * DEG), cy = Math.sin(T.face * DEG);
          for (let r = T.r[0], row = 0; r <= T.r[1]; r += 2.7, row++) for (let k = 0; k <= n; k++) {
            const f = Math.min(1, (k + (row % 2) * .5) / n), fx = x0 + (x1 - x0) * f, fy = y0 + (y1 - y0) * f, x = fx + cx * r, y = fy + cy * r;
            if (F.clear(x, y) > 1.3 && F.sees(x, y, fx, fy, 3.4)) slots.push([x, y, fx, fy]);
          }
        } else {
          for (let r = T.r[0]; r <= T.r[1] && slots.length < big * 1.25; r += 2.7) {
            const n = Math.max(1, Math.floor(2 * T.spread * DEG * r / 2.7));
            for (let k = 0; k <= n; k++) {
              const a = (T.face - T.spread + 2 * T.spread * (k + (slots.length % 2) * .3) / n) * DEG, j = Math.sin(k * 7.3 + r) * .35;
              const x = T.at[0] + (r + j) * Math.cos(a), y = T.at[1] + (r + j) * Math.sin(a);
              if (F.clear(x, y) > 1.3 && F.sees(x, y, T.at[0], T.at[1], 3.4)) slots.push([x, y, T.at[0], T.at[1]]);
            }
          }
        }
        // people prefer not to cut through a viewing area
        slots.forEach(([x, y]) => { for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) { const c = F.cell(x + q, y + r); if (c >= 0) F.busy[c] = Math.max(F.busy[c], .8); } });
        let ax = 0, ay = 0; slots.forEach(s => { ax += s[0]; ay += s[1]; }); ax /= slots.length || 1; ay /= slots.length || 1;
        let anchor = slots[0] || T.at, bd = Infinity;
        slots.forEach(s => { const d = Math.hypot(s[0] - ax, s[1] - ay); if (d < bd) { bd = d; anchor = s; } });
        return { i, T, lv, slots, taken: new Uint8Array(slots.length), used: 0, now: 0, anchor, stops: 0, secs: 0, people: 0, zone: F.zone[F.cell(anchor[0], anchor[1])] };
      });
      this.byId = Object.fromEntries(this.tps.map(t => [t.T.id, t]));
    }
    setupHeat() {
      this.heat = this.fl.map(F => {
        const w = Math.ceil(F.w / HC), h = Math.ceil(F.h / HC), n = w * h, mask = new Float32Array(n);
        for (let j = 0; j < F.h; j++) for (let i = 0; i < F.w; i++) if (F.walk[j * F.w + i]) mask[(j >> 1) * w + (i >> 1)] += 1 / (HC * HC);
        const H = { w, h, mask, raw: new Float32Array(n), tmp: new Float32Array(n), now: new Float32Array(n), inst: new Float32Array(n), dwell: new Float32Array(n), walk: new Float32Array(n), peak: new Float32Array(n) };
        // stairs count as floor for the mask: nobody stands there, so no correction is needed
        const m = Float32Array.from(mask); blur(m, H.tmp, w, h); H.norm = m; return H;
      });
    }
    field(goal) {            // 0.. touchpoints, 200.. doors, 300.. link tops, 400.. link bottoms
      let f = this.fields.get(goal); if (f) return f;
      const W = this.world;
      if (goal < 200) { const t = this.tps[goal]; f = this.fl[t.lv].field([t.anchor]); f.lv = t.lv; }
      else if (goal < 300) { const d = W.doors[goal - 200], pts = []; for (let s = -d.half; s <= d.half; s += 1) pts.push([d.at[0] + d.dir[0] * s + d.in[0] * 1.6, d.at[1] + d.dir[1] * s + d.in[1] * 1.6]); f = this.G.field(pts); f.lv = 0; }
      else if (goal < 400) { f = this.G.field([W.links[goal - 300].top]); f.lv = 0; }
      else { f = this.Bf.field([W.links[goal - 400].bottom]); f.lv = 1; }
      this.fields.set(goal, f); return f;
    }
    dist(goal, x, y) { const f = this.field(goal), F = this.fl[f.lv]; const D = f.D[F.nearest(x, y)]; return D; }

    /* ---------- the clock ---------- */
    get hour() { return this.t / 3600; }
    get day() { return this.world.C.days[this.p.day]; }
    part(h = this.hour) { const P = this.day.parts; let k = 0; while (k + 1 < P.length && P[k + 1].from <= h) k++; return P[k]; }
    show(h = this.hour) { return this.day.shows.filter(s => h >= s.at && h < s.at + s.mins / 60); }
    target(h = this.hour) {
      const c = this.day.people; if (h <= c[0][0]) return 0;
      for (let i = 1; i < c.length; i++) if (h <= c[i][0]) { const [a, b] = [c[i - 1], c[i]]; return this.p.peak * (b[1] === a[1] ? a[1] : a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0])); }
      return 0;
    }
    tpNow(t) {               // a touchpoint's values for the current half of the day, or null when closed
      const T = t.T, o = this.hour >= this.world.C.hours.turn ? T.night : T.day;
      return o === false ? null : o ? (t.merged && t.mergedFor === o ? t.merged : (t.mergedFor = o, t.merged = { ...T, ...o })) : T;
    }

    /* ---------- people in, people out ---------- */
    addParty(type, door) {
      const C = this.world.C.groups[type], A = this.a, size = Math.min(this.pick(C.size), this.free.length); if (!size) return null;
      const at = door || this.pick(Object.entries(C.doors)), d = this.world.doors.find(d => d.id === at);
      const stay = Math.max(6, C.stay[0] + C.stay[1] * this.gauss()) * 60 * this.p.stay;
      const g = { id: this.nextParty++, type, m: [], end: this.t + stay, goal: -1, until: 0, seen: [], plan: (C.plan || []).slice(), leaving: false, lift: this.rnd() < C.lift, here: 0, extra: null };
      const speed = (C.speed[0] + C.speed[1] * this.gauss()) * M;
      for (let k = 0; k < size; k++) {
        const i = this.free.pop(); if (i >= this.hi) this.hi = i + 1;
        const s = (this.rnd() * 2 - 1) * d.half, back = .8 + this.rnd() * 1.6;
        A.x[i] = A.px[i] = d.at[0] + d.dir[0] * s + d.in[0] * back; A.y[i] = A.py[i] = d.at[1] + d.dir[1] * s + d.in[1] * back; A.z[i] = A.pz[i] = 0;
        A.hx[i] = d.in[0]; A.hy[i] = d.in[1]; A.v0[i] = Math.max(1.8, speed * (.95 + .1 * this.rnd())); A.lv[i] = 0; A.st[i] = WALK;
        A.ty[i] = this.types.indexOf(type); A.via[i] = -1; A.stuck[i] = 0; A.see[i] = 0; A.t0[i] = this.t; A.gid[i] = g.id; A.slot[i] = -1; A.goal[i] = -1;
        A.mx[i] = A.x[i]; A.my[i] = A.y[i]; A.born[i] = 0; A.u[i] = 0; A.tight[i] = 0;
        A.size[i] = (type === 'school' && k > 0) || (type === 'family' && k > 1) ? .68 + .16 * this.rnd() : .93 + .14 * this.rnd();
        g.m.push(i); this.n++; this.arrived++;
      }
      this.parties.set(g.id, g); this.choose(g);
      return g;
    }
    remove(i) {
      const A = this.a, g = this.parties.get(A.gid[i]);
      this.release(i); this.sumStay += this.t - A.t0[i]; this.left++; this.n--; A.st[i] = 0; this.free.push(i);
      if (g) { g.m.splice(g.m.indexOf(i), 1); if (!g.m.length) this.parties.delete(g.id); }
      while (this.hi && !A.st[this.hi - 1]) this.hi--;
    }
    release(i) {
      const A = this.a; if (A.goal[i] >= 0 && A.goal[i] < 200) { const t = this.tps[A.goal[i]]; if (A.slot[i] >= 0) { t.taken[A.slot[i]] = 0; t.used--; } if (A.st[i] === STOP) t.now--; }
      A.slot[i] = -1;
    }

    /* ---------- plan: what next? ---------- */
    // seconds to reach a goal from here, including the best stair
    trip(lv, x, y, goal, v, lift, best) {
      const tl = goal < 200 ? this.tps[goal].lv : 0, F = this.fl[lv];
      if (tl === lv) return this.field(goal).D[F.nearest(x, y)] / v;
      let m = Infinity;
      this.world.links.forEach((k, q) => {
        if (lift !== (k.kind === 'lift')) return;
        if (this.evac && k.kind === 'lift') return;
        const down = lv === 0, a = this.field((down ? 300 : 400) + q).D[F.nearest(x, y)], out = down ? k.bottom : k.top;
        const s = this.links[q], wait = k.kind === 'lift' ? k.every + s.queue[lv] / k.cab * k.every * 2 : s.queue[lv] / (k.flow * (this.evac ? 1.8 : 1));
        const c = a / v + wait + k.secs + this.dist(goal, out[0], out[1]) / v;
        if (c < m) { m = c; if (best) best.link = q; }
      });
      return m;
    }
    choose(g) {
      const A = this.a, lead = g.m[0], C = this.world.C.groups[g.type], v = A.v0[lead], hr = this.hour;
      g.m.forEach(i => this.release(i)); g.here = 0; g.until = 0; g.extra = null;
      const lv = A.lv[lead], x = A.x[lead], y = A.y[lead];
      if (this.t >= g.end) g.leaving = true;
      if (g.leaving) {
        const shop = this.byId.shop;
        if (shop && !this.evac && !g.asked && !g.seen.includes(shop.i) && this.rnd() < C.shop && hr < 23.4 && shop.used + g.m.length < this.tpNow(shop).cap) { g.asked = true; return this.send(g, shop); }
        const w = this.world.doors.map((d, k) => [200 + k, Math.exp(-this.trip(lv, x, y, 200 + k, v, g.lift) / 25) + 1e-12]);
        return this.sendAll(g, this.pick(w));
      }
      const shows = this.show(), list = [], n = g.m.length;
      for (const t of this.tps) {
        const T = this.tpNow(t); if (!T || (T.only && !T.only.includes(g.type)) || (C.stayIn && !C.stayIn.includes(T.kind))) continue;
        const room = Math.min(T.cap, t.slots.length) - t.used; if (room < Math.min(n, 5)) continue;
        const want = g.plan[0] === T.id;
        let w = T.pull * (C.likes[T.kind] ?? 1);
        if (T.kind === 'dining' && !want) continue;
        if (T.kind === 'shop' && !C.stayIn) w *= .25;                                         // most shopping is on the way out
        if (T.meal) w *= hr >= T.meal[0] && hr <= T.meal[1] ? 1.6 : .35;
        for (const s of shows) if (s.tp === T.id) w *= s.pull;
        if (g.seen.includes(t.i)) w *= T.kind === 'bar' || T.kind === 'stage' || (hr >= 18 && t.T.id === 'ocean') ? .5 : .03;
        w *= 1 - .8 * (t.used / T.cap) ** 2;
        if (want) w *= 400;
        if (t.lv !== lv) w *= .1;                                                             // people finish a floor before changing it
        w *= Math.exp(-this.trip(lv, x, y, t.i, v, g.lift) / 50);
        if (w > 0 && isFinite(w)) list.push([t, w]);
      }
      if (g.plan.length) g.plan.shift();
      if (!list.length) return this.mingle(g);
      this.send(g, this.pick(list));
    }
    send(g, t) {
      const A = this.a, T = this.tpNow(t) || t.T; g.goal = t.i; g.seen.push(t.i);
      // stand together: first a free place, then the free places nearest to it
      const free = []; for (let k = 0; k < t.slots.length; k++) if (!t.taken[k]) free.push(k);
      const seed = t.slots[free[Math.floor(this.rnd() ** 1.5 * free.length)] ?? 0];
      free.sort((a, b) => Math.hypot(t.slots[a][0] - seed[0], t.slots[a][1] - seed[1]) - Math.hypot(t.slots[b][0] - seed[0], t.slots[b][1] - seed[1]));
      g.m.forEach((i, q) => {
        const k = free[q];
        if (k != null) { t.taken[k] = 1; t.used++; A.slot[i] = k; A.sx[i] = t.slots[k][0]; A.sy[i] = t.slots[k][1]; }
        else { const s = this.near(t); A.slot[i] = -1; A.sx[i] = s[0]; A.sy[i] = s[1]; }
        this.setOff(i, t.i, g.lift);
      });
      const C = this.world.C.groups[g.type], tired = Math.max(.6, 1 - Math.max(0, (this.t - A.t0[g.m[0]]) / 60 - 30) * .006);   // interest fades after half an hour
      g.hold = T.hold * (T.seats ? 1 : C.linger * tired) * Math.exp((T.seats ? .2 : .55) * this.gauss());
    }
    near(t) {                // an open spot close to a touchpoint
      const F = this.fl[t.lv];
      for (let k = 0; k < 30; k++) { const a = this.rnd() * 6.283, r = 5 + this.rnd() * 16, x = t.anchor[0] + r * Math.cos(a), y = t.anchor[1] + r * Math.sin(a); if (F.clear(x, y) > 1.6 && F.sees(t.anchor[0], t.anchor[1], x, y)) return [x, y]; }
      return t.anchor;
    }
    mingle(g) {              // everything is full: stand and talk somewhere with space
      const open = this.tps.filter(t => { const T = this.tpNow(t); const C = this.world.C.groups[g.type]; return T && !T.seats && T.kind !== 'wc' && (!C.stayIn || C.stayIn.includes(T.kind)); });
      const cap = t => this.world.occ[t.zone] || 40;
      const t = this.pick(open.map(t => [t, Math.exp(-this.trip(this.a.lv[g.m[0]], this.a.x[g.m[0]], this.a.y[g.m[0]], t.i, 4, g.lift) / 60) * Math.max(.02, 1 - this.zoneNow[t.zone] / cap(t)) + 1e-9]));
      g.goal = t.i; const s = this.near(t);
      g.m.forEach((i, q) => { const a = q * 2.4, x = s[0] + 2.2 * Math.cos(a) * (q > 0), y = s[1] + 2.2 * Math.sin(a) * (q > 0), ok = this.fl[t.lv].clear(x, y) > 1.3; this.a.sx[i] = ok ? x : s[0]; this.a.sy[i] = ok ? y : s[1]; this.setOff(i, t.i, g.lift); });
      g.hold = 120 * Math.exp(.5 * this.gauss());
    }
    sendAll(g, goal) { g.goal = goal; g.m.forEach(i => this.setOff(i, goal, g.lift)); }
    setOff(i, goal, lift) {
      const A = this.a; A.goal[i] = goal; A.stuck[i] = 0;
      if (A.st[i] === LINK) return;                      // on a stair: routed again on landing
      A.see[i] = 0; A.via[i] = -1; A.st[i] = WALK; this.route(i, lift);
    }
    route(i, lift) {
      const A = this.a, goal = A.goal[i], tl = goal < 200 ? this.tps[goal].lv : 0;
      if (tl === A.lv[i]) { A.via[i] = -1; return; }
      const b = { link: 0 }; this.trip(A.lv[i], A.x[i], A.y[i], goal, A.v0[i], lift, b); A.via[i] = b.link;
    }

    /* ---------- once a second: arrivals, choices, lifts ---------- */
    plan(dt) {
      const h = this.hour, C = this.world.C;
      if (!this.evac && h < C.hours.close - .4) {
        // feed the doors so the number inside follows the day's curve
        const want = this.target(h + .06), gap = want - this.n;
        if (gap > 0) this.inflow += Math.min(gap / 200, 4) * dt; else this.inflow = Math.min(this.inflow, 0);
        const mix = this.part().mix;
        while (this.inflow > 0 && this.n < want) {
          const list = Object.entries(mix).map(([k, w]) => [k, w * (this.p.mix && this.p.mix[k] != null ? this.p.mix[k] : 1) / meanSize(C.groups[k])]).filter(e => e[1] > 0);
          if (!list.length) { this.inflow = 0; break; }
          const g = this.addParty(this.pick(list)); if (!g) break; this.inflow -= g.m.length;
        }
        // turned down, or the curve is falling: some parties wrap up early
        if (this.n > this.target() * 1.08 + 8) { const over = (this.n - this.target()) / Math.max(1, this.n); for (const g of this.parties.values()) if (!g.leaving && this.rnd() < over * dt / 150) { g.end = this.t; if (g.until) g.until = Math.min(g.until, this.t + 30); } }
      }
      const shutting = h >= C.hours.close - .4, shows = this.show();
      for (const g of [...this.parties.values()]) {
        if (shutting && !g.leaving) { g.end = this.t; if (this.rnd() < dt / 260) { g.leaving = true; this.choose(g); continue; } }
        if (g.goal >= 200 || !g.until || this.t < g.until) continue;
        const t = this.tps[g.goal], s = shows.find(s => s.tp === t.T.id && s.keep !== false);
        if (s && !g.leaving && this.tpNow(t)) { g.until = (s.at + s.mins / 60) * 3600 + this.rnd() * 50; continue; }   // stay for the end of a show
        this.choose(g);
      }
      this.world.links.forEach((k, q) => {
        const s = this.links[q]; if (k.kind !== 'lift' || this.t < s.next) return;
        s.next = this.t + k.every; let n = 0;
        for (let i = 0; i < this.hi && n < k.cab; i++) if (this.a.st[i] === WAIT && this.a.via[i] === q && this.a.lv[i] === s.at) { this.board(i, q, (n++ % 3) - 1); }
        s.at = 1 - s.at;
      });
    }
    board(i, q, side) { const A = this.a; this.links[q].used++; A.st[i] = LINK; A.dir[i] = A.lv[i] === 0 ? 1 : -1; A.u[i] = A.lv[i] === 0 ? 0 : 1; A.via[i] = q; A.see[i] = side + 1; A.stuck[i] = 0; }

    /* ---------- move ---------- */
    step(dt) {
      const A = this.a, W = this.world, V = W.B && W.B.voids, hi = this.hi, S = this.scratch || (this.scratch = { g: [0, 0], d: [0, 0], o: [0, 0, 0], nx: new Float32Array(64), ny: new Float32Array(64), nd: new Float32Array(64), nl: new Float32Array(64) });
      this.t += dt; this.tick = (this.tick | 0) + 1;
      A.px.set(A.x.subarray(0, hi)); A.py.set(A.y.subarray(0, hi)); A.pz.set(A.z.subarray(0, hi));
      if (this.t >= this.nextPlan) { this.plan(1); this.nextPlan = this.t + 1; }
      // neighbour lists
      for (let l = 0; l < 2; l++) this.hash[l].head.fill(-1);
      for (let i = 0; i < hi; i++) { if (A.st[i] !== WALK && A.st[i] !== STOP && A.st[i] !== WAIT) continue; const F = this.fl[A.lv[i]], H = this.hash[A.lv[i]], c = ((A.y[i] - F.oy) / 6 | 0) * H.w + ((A.x[i] - F.ox) / 6 | 0); this.nxt[i] = H.head[c]; H.head[c] = i; }
      const check = this.t >= (this.nextCheck || 0); if (check) this.nextCheck = this.t + 2;
      const queue = this.links.map(() => [0, 0]);

      for (let i = 0; i < hi; i++) {
        const st = A.st[i]; if (!st) continue;
        A.born[i] = Math.min(1, A.born[i] + dt * 2);
        if (st === LINK) {
          const k = W.links[A.via[i]]; A.u[i] += A.dir[i] * dt / k.secs * (A.dir[i] < 0 && k.kind !== 'lift' ? .88 : 1);
          if (A.u[i] >= 1 || A.u[i] <= 0) {
            const down = A.dir[i] > 0, e = down ? k.bottom : k.top; A.lv[i] = down ? 1 : 0; A.z[i] = down ? -15 : 0;
            A.x[i] = e[0] + (this.rnd() - .5); A.y[i] = e[1] + (this.rnd() - .5) * 1.5; A.st[i] = WALK; A.via[i] = -1; A.see[i] = 0; A.mx[i] = A.x[i]; A.my[i] = A.y[i];
            const g = this.parties.get(A.gid[i]); this.route(i, g && g.lift);
          } else { onLink(k, V, A.u[i], k.kind === 'lift' ? A.see[i] - 1 : A.dir[i], S.o); const dx = S.o[0] - A.x[i], dy = S.o[1] - A.y[i], n = Math.hypot(dx, dy) || 1; if (k.kind !== 'lift') { A.hx[i] = dx / n; A.hy[i] = dy / n; } A.x[i] = S.o[0]; A.y[i] = S.o[1]; A.z[i] = S.o[2]; }
          continue;
        }
        if (st !== WALK && st !== WAIT) continue;
        const lv = A.lv[i], F = this.fl[lv], x = A.x[i], y = A.y[i], via = A.via[i], goal = A.goal[i];

        /* where to */
        let ex, ey, slow = 1;
        if (via >= 0) {
          const k = W.links[via], e = lv === 0 ? k.top : k.bottom, dx = e[0] - x, dy = e[1] - y, d = Math.hypot(dx, dy);
          if (d < 14) queue[via][lv]++;
          if (k.kind === 'lift') { if (d < 7) A.st[i] = WAIT; if (d < 2.5) { slow = 0; } }
          else if (d < 2.6) {
            const L = this.links[via], side = lv === 0 ? 0 : 1, both = this.evac ? 1.8 : 1;
            if (this.t >= L.gate[side]) { L.gate[side] = Math.max(L.gate[side], this.t - dt) + 1 / (k.flow * both); this.board(i, via, 0); continue; }
          }
          if (d < 5) { ex = dx / (d || 1); ey = dy / (d || 1); } else { steer(F, this.field((lv ? 400 : 300) + via), x, y, S.d); ex = S.d[0]; ey = S.d[1]; }
        } else if (goal >= 200) {
          const D = W.doors[goal - 200], ox = x - D.at[0], oy = y - D.at[1], depth = ox * D.in[0] + oy * D.in[1], along = Math.abs(ox * D.dir[0] + oy * D.dir[1]);
          if (depth < 2 && along < D.half + 1) { this.remove(i); continue; }
          steer(F, this.field(goal), x, y, S.d); ex = S.d[0]; ey = S.d[1];
        } else if (goal >= 0) {
          const dx = A.sx[i] - x, dy = A.sy[i] - y, d = Math.hypot(dx, dy);
          if (d < .7 || (d < 9 && A.stuck[i] > 2)) { this.arrive(i); continue; }
          if (d < 45 && ((this.tick + i) % 6 === 0 || !A.see[i])) A.see[i] = F.sees(x, y, A.sx[i], A.sy[i]) ? 1 : 0;
          if (A.see[i]) { ex = dx / d; ey = dy / d; if (d < 4) slow = .35 + .65 * d / 4; } else { steer(F, this.field(goal), x, y, S.d); ex = S.d[0]; ey = S.d[1]; }
        } else continue;
        if (F.steps[F.cell(x, y)]) slow *= .6;

        /* who is near */
        const H = this.hash[lv], cx = (x - F.ox) / 6 | 0, cy = (y - F.oy) / 6 | 0, squeeze = A.stuck[i] ? Math.max(.45, 1 - .2 * A.stuck[i]) : 1;
        let n = 0, rx = 0, ry = 0;
        for (let q = cy - 1; q <= cy + 1; q++) for (let p = cx - 1; p <= cx + 1; p++) {
          if (q < 0 || p < 0 || p >= H.w || q >= H.h) continue;
          for (let j = H.head[q * H.w + p]; j >= 0; j = this.nxt[j]) {
            if (j === i) continue;
            const dx = A.x[j] - x, dy = A.y[j] - y, d2 = dx * dx + dy * dy; if (d2 > 42 || n > 62) continue;
            const d = Math.sqrt(d2) || .01, ux = dx / d, uy = dy / d, still = A.st[j] === STOP, l = PER.gap * squeeze * (still ? .92 : 1), ahead = ux * ex + uy * ey;
            const w = PER.push * Math.exp((l - d) / (still ? .55 : PER.reach + .2)) * (ahead < 0 ? .35 : 1);
            rx -= ux * w; ry -= uy * w;
            // pass oncoming walkers and standing people on the right
            if (ahead > .5 && d < 6.5 && (still || A.hx[j] * ex + A.hy[j] * ey < -.2)) { const s = ux * ey - uy * ex, k = .5 * (1 - d / 6.5) * (still ? (s >= 0 ? -1 : 1) : 1); rx += ey * k; ry -= ex * k; }
            S.nx[n] = ux; S.ny[n] = uy; S.nd[n] = d; S.nl[n++] = l;
          }
        }
        const wd = F.wall(x, y, S.g), gw = Math.hypot(S.g[0], S.g[1]) || 1;
        if (wd < 3) { const w = 2.2 * Math.exp((.7 - wd) / .5); rx += S.g[0] / gw * w; ry += S.g[1] / gw * w; }
        let fx = ex + rx, fy = ey + ry; const m = Math.hypot(fx, fy) || 1; fx /= m; fy /= m;
        // turn smoothly
        const turn = Math.min(1, dt / .28); let hx = A.hx[i] + (fx - A.hx[i]) * turn, hy = A.hy[i] + (fy - A.hy[i]) * turn; const hm = Math.hypot(hx, hy); if (hm > .05) { hx /= hm; hy /= hm; } else { hx = fx; hy = fy; }
        // speed from the gap ahead
        let gap = 99; for (let k = 0; k < n; k++) { const c = S.nx[k] * hx + S.ny[k] * hy; if (c <= 0) continue; const side = Math.abs(S.nx[k] * hy - S.ny[k] * hx) * S.nd[k]; if (side < S.nl[k]) gap = Math.min(gap, S.nd[k] - S.nl[k]); }
        const v = Math.min(A.v0[i] * slow, Math.max(0, gap / Math.max(PER.time, dt)));
        let nx = x + hx * v * dt, ny = y + hy * v * dt;
        const nd = F.wall(nx, ny, S.g); if (nd < .8) { const g = Math.hypot(S.g[0], S.g[1]); if (g > .01) { nx += S.g[0] / g * (.8 - nd); ny += S.g[1] / g * (.8 - nd); } }
        const c = F.cell(nx, ny); if (c >= 0 && F.walk[c]) { A.x[i] = nx; A.y[i] = ny; } else if (!F.walk[F.cell(x, y)]) { const q = F.nearest(x, y); A.x[i] = F.ox + q % F.w + .5; A.y[i] = F.oy + (q / F.w | 0) + .5; }
        A.hx[i] = hx; A.hy[i] = hy;
        if (check) {
          const moved = Math.hypot(A.x[i] - A.mx[i], A.y[i] - A.my[i]); A.mx[i] = A.x[i]; A.my[i] = A.y[i];
          const queueing = via >= 0 && Math.hypot(x - (lv ? W.links[via].bottom : W.links[via].top)[0], y - (lv ? W.links[via].bottom : W.links[via].top)[1]) < 25;
          if (moved < 1.2 && !(queueing && A.stuck[i] >= 1) && slow) A.stuck[i] = Math.min(20, A.stuck[i] + 1); else if (A.stuck[i]) A.stuck[i]--;
        }
      }
      this.links.forEach((s, q) => { s.queue = queue[q]; if (queue[q][0] + queue[q][1] > s.worst) s.worst = queue[q][0] + queue[q][1]; });
      if (this.t >= this.nextSample) { const d = this.sampleEvery || 1; this.sample(d); this.nextSample = this.t + d; }
      if (this.evac && !this.n && !this.evac.done) this.evac.done = this.t - this.evac.t0;
    }
    arrive(i) {
      const A = this.a, g = this.parties.get(A.gid[i]), t = this.tps[A.goal[i]];
      A.st[i] = STOP; A.stuck[i] = 0; t.now++; t.people++;
      const s = A.slot[i] >= 0 ? t.slots[A.slot[i]] : t.T.at, dx = (s.length > 2 ? s[2] : s[0]) - A.x[i], dy = (s.length > 2 ? s[3] : s[1]) - A.y[i], n = Math.hypot(dx, dy) || 1;
      A.hx[i] = dx / n; A.hy[i] = dy / n;
      if (g && !g.until) { g.until = this.t + g.hold; t.stops++; }
    }
    clearOut() {             // everyone out by the nearest way, lifts off
      this.evac = { t0: this.t, from: this.n, done: 0 };
      const A = this.a;
      for (const g of [...this.parties.values()]) { g.leaving = true; g.end = this.t; g.lift = false; g.goal = 200; g.m.forEach(i => {
        this.release(i); if (A.st[i] !== LINK) A.st[i] = WALK;
        let b = 200, m = Infinity; this.world.doors.forEach((d, k) => { const c = this.trip(A.lv[i], A.x[i], A.y[i], 200 + k, A.v0[i], false); if (c < m) { m = c; b = 200 + k; } });
        this.setOff(i, b, false); if (A.st[i] === LINK && A.dir[i] > 0) { A.dir[i] = -1; }
      }); }
    }

    /* ---------- measure ---------- */
    sample(dt) {
      const A = this.a; this.zoneNow.fill(0); let tight = 0;
      for (const H of this.heat) H.raw.fill(0);
      for (let i = 0; i < this.hi; i++) {
        const st = A.st[i]; if (!st || st === LINK) continue;
        const F = this.fl[A.lv[i]], H = this.heat[A.lv[i]], fx = (A.x[i] - F.ox) / HC - .5, fy = (A.y[i] - F.oy) / HC - .5, a = Math.floor(fx), b = Math.floor(fy), u = fx - a, v = fy - b, c = b * H.w + a;
        if (a < 0 || b < 0 || a >= H.w - 1 || b >= H.h - 1) continue;
        H.raw[c] += (1 - u) * (1 - v); H.raw[c + 1] += u * (1 - v); H.raw[c + H.w] += (1 - u) * v; H.raw[c + H.w + 1] += u * v;
        if (st === WALK) H.walk[c] += Math.min(1, (A.v0[i] * dt) / HC);
        const z = F.zone[F.cell(A.x[i], A.y[i])]; if (z < 255) this.zoneNow[z]++;
        if (st === STOP) this.tps[A.goal[i]].secs += dt;
      }
      const k = 1 - Math.exp(-dt / 12);
      for (const H of this.heat) {
        blur(H.raw, H.tmp, H.w, H.h);
        const s = SQM / (HC * HC);
        for (let c = 0; c < H.raw.length; c++) {
          const d = H.mask[c] > .2 ? H.raw[c] / Math.max(.35, H.norm[c]) * s : 0;
          H.inst[c] = d; H.now[c] += (d - H.now[c]) * k; H.dwell[c] += d * dt / 60; if (H.now[c] > H.peak[c]) H.peak[c] = H.now[c];
        }
      }
      // Fruin levels: a walker is tight past LOS C on walkways (24 sf), a standing person past LOS C in queues (7 sf)
      for (let i = 0; i < this.hi; i++) {
        const st = A.st[i]; if (!st || st === LINK) continue;
        const F = this.fl[A.lv[i]], H = this.heat[A.lv[i]], c = ((A.y[i] - F.oy) / HC | 0) * H.w + ((A.x[i] - F.ox) / HC | 0), d = Math.max(0, (H.inst[c] || 0) - SELF);
        A.tight[i] = d > (st === WALK ? SQM / 24 : SQM / 7) ? 1 : 0; tight += A.tight[i];
      }
      this.tight = this.n ? tight / this.n : 0;
      for (let z = 0; z < this.zoneNow.length; z++) if (this.zoneNow[z] > this.zonePeak[z]) this.zonePeak[z] = this.zoneNow[z];
    }

    /* ---------- save and restore, for jumping along the day ---------- */
    save() {
      const a = {}; for (const k in this.a) a[k] = this.a[k].slice(0, this.hi);
      return { t: this.t, seed: this.seed, hi: this.hi, n: this.n, arrived: this.arrived, left: this.left, sumStay: this.sumStay, inflow: this.inflow, nextParty: this.nextParty, tick: this.tick, nextSample: this.nextSample, nextPlan: this.nextPlan, nextCheck: this.nextCheck, free: this.free.slice(), a,
        parties: JSON.stringify([...this.parties.values()]), tps: this.tps.map(t => ({ taken: t.taken.slice(), used: t.used, now: t.now, stops: t.stops, secs: t.secs, people: t.people })),
        links: JSON.parse(JSON.stringify(this.links)), zonePeak: this.zonePeak.slice(), zoneNow: this.zoneNow.slice(), tight: this.tight,
        heat: this.heat.map(H => ({ now: H.now.slice(), dwell: H.dwell.slice(), walk: H.walk.slice(), peak: H.peak.slice() })) };
    }
    load(s) {
      for (const k in this.a) this.a[k].fill(0), this.a[k].set(s.a[k]);
      this.hi = s.hi; this.free = s.free.slice();
      Object.assign(this, { t: s.t, seed: s.seed, n: s.n, arrived: s.arrived, left: s.left, sumStay: s.sumStay, inflow: s.inflow, nextParty: s.nextParty, evac: null, tight: s.tight, tick: s.tick, nextSample: s.nextSample, nextPlan: s.nextPlan, nextCheck: s.nextCheck });
      this.parties = new Map(JSON.parse(s.parties).map(g => [g.id, g]));
      this.tps.forEach((t, k) => { const q = s.tps[k]; t.taken.set(q.taken); Object.assign(t, { used: q.used, now: q.now, stops: q.stops, secs: q.secs, people: q.people }); });
      this.links = JSON.parse(JSON.stringify(s.links)); this.zonePeak.set(s.zonePeak); this.zoneNow.set(s.zoneNow);
      this.heat.forEach((H, k) => { for (const q of ['now', 'dwell', 'walk', 'peak']) H[q].set(s.heat[k][q]); });
    }
    clearHeat() { for (const H of this.heat) for (const q of ['dwell', 'walk', 'peak']) H[q].fill(0); }
  }
  const meanSize = g => { let s = 0, n = 0; for (const [v, w] of g.size) { s += v * w; n += w; } return s / n; };
  // three passes of a 3-cell box: close to a gaussian of 0.86 m
  function blur(a, t, w, h) {
    for (let p = 0; p < 3; p++) {
      for (let j = 0; j < h; j++) for (let i = 0, c = j * w; i < w; i++, c++) t[c] = (a[c] + (i ? a[c - 1] : 0) + (i < w - 1 ? a[c + 1] : 0)) / 3;
      for (let j = 0; j < h; j++) for (let i = 0, c = j * w; i < w; i++, c++) a[c] = (t[c] + (j ? t[c - w] : 0) + (j < h - 1 ? t[c + w] : 0)) / 3;
    }
  }

  const api = { Sim, Floor, buildWorld, march, WALK, STOP, LINK, WAIT, HC, MAX };
  root.CrowdEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
