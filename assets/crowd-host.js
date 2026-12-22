/* ------------------------------------------------------------------
   Runs the engine for the dashboard. Two roles, normally each in its own worker:
     live  the crowd on screen, stepped to match the playback speed
     day   the same day run ahead as fast as it will go: the timeline's curve,
           and a saved state every ten minutes so any time can be jumped to
------------------------------------------------------------------- */
(function (root) {
  const E = root.CrowdEngine, FIELDS = 9;
  let world = null;
  const getWorld = () => world || (world = E.buildWorld(root.BLDG, root.CROWD));

  class Live {
    constructor(post) { this.post = post; this.acc = 0; this.sim = new E.Sim(getWorld(), {}); this.lastHeat = 0; }
    on(m) {
      const s = this.sim;
      if (m.k === 'params') s.p = { ...s.p, ...m.p };
      else if (m.k === 'load') { s.load(m.state); s.p = { ...s.p, ...m.p }; this.acc = 0; this.ready = true; this.seq = m.seq; this.lastHeat = 0; }
      else if (m.k === 'evac') s.clearOut();
      else if (m.k === 'zero') { s.clearHeat(); this.lastHeat = 0; }
      else if (m.k === 'tick') this.tick(m);
    }
    tick(m) {
      const s = this.sim, dt = m.speed <= 10 ? .1 : .25, t0 = Date.now(), end = root.CROWD.hours.close * 3600 + 900;
      s.sampleEvery = m.speed > 60 ? 2 : 1;
      let ran = 0;
      if (this.ready) {
        this.acc += m.dt * m.speed;
        while (this.acc >= dt) {
          if (s.t >= end && !s.n) { this.acc = 0; break; }
          s.step(dt); this.acc -= dt; ran += dt;
          if (Date.now() - t0 > 45) { this.acc = Math.min(this.acc, dt); break; }
        }
      }
      const f = Math.max(0, Math.min(1, this.acc / dt)), A = s.a, buf = new Float32Array(s.n * FIELDS); let q = 0;
      for (let i = 0; i < s.hi && q < buf.length; i++) {
        if (!A.st[i]) continue;
        buf[q++] = A.px[i] + (A.x[i] - A.px[i]) * f; buf[q++] = A.py[i] + (A.y[i] - A.py[i]) * f; buf[q++] = A.pz[i] + (A.z[i] - A.pz[i]) * f;
        buf[q++] = A.hx[i]; buf[q++] = A.hy[i]; buf[q++] = A.size[i] * (.3 + .7 * A.born[i]); buf[q++] = A.ty[i]; buf[q++] = A.st[i]; buf[q++] = A.lv[i];
      }
      const out = { k: 'frame', ready: !!this.ready, seq: this.seq, ran, t: s.t, buf, stats: this.stats() }, tr = [buf.buffer];
      if (m.heat && m.heat !== 'off' && (Date.now() - this.lastHeat > 120 || m.heat !== this.layer)) {
        this.lastHeat = Date.now(); this.layer = m.heat;
        out.heat = { layer: m.heat, floors: s.heat.map(H => { const v = H[m.heat].slice(); tr.push(v.buffer); return { w: H.w, h: H.h, v }; }) };
      }
      this.post(out, tr);
    }
    stats() {
      const s = this.sim, by = new Array(s.types.length).fill(0); let g = 0, b = 0;
      for (let i = 0; i < s.hi; i++) if (s.a.st[i]) { by[s.a.ty[i]]++; if (s.a.lv[i]) b++; else g++; }
      return { n: s.n, g, b, by, arrived: s.arrived, left: s.left, stay: s.left ? s.sumStay / s.left / 60 : 0, tight: s.tight, part: s.part().name, shows: s.show().map(x => x.name),
        zones: Array.from(s.zoneNow), peaks: Array.from(s.zonePeak), evac: s.evac && { ...s.evac, now: s.t - s.evac.t0 },
        tps: s.tps.map(t => { const T = s.tpNow(t); return { open: !!T, name: (T || t.T).name, cap: Math.min((T || t.T).cap, t.slots.length), now: t.now, stops: t.stops, people: t.people, secs: t.people ? t.secs / t.people : 0 }; }),
        links: s.links.map(l => ({ q: l.queue[0] + l.queue[1], used: l.used, worst: l.worst })) };
    }
  }

  class Day {
    constructor(post) { this.post = post; this.run = 0; this.saves = []; this.wants = null; }
    on(m) {
      if (m.k === 'run') {
        this.run++; this.id = m.id; this.saves = []; this.wants = null;
        this.sim = new E.Sim(getWorld(), { params: m.p }); this.sim.sampleEvery = 2; this.row = []; this.keep();
        this.go(this.run);
      } else if (m.k === 'state') { this.wants = m.t; this.answer(); }
    }
    keep() { this.saves.push(this.sim.save()); }
    answer() {                                              // the state at a time: nearest save, then run the few minutes between
      if (this.wants == null || (!this.over && this.sim.t < this.wants)) return;
      const t = this.wants; this.wants = null;
      let b = this.saves[0]; for (const s of this.saves) if (s.t <= t) b = s;
      const x = this.jump || (this.jump = new E.Sim(getWorld(), {})); x.p = { ...this.sim.p }; x.load(b); x.sampleEvery = 2; while (x.t < t) x.step(.25);
      this.post({ k: 'state', id: this.id, state: x.save() });
    }
    go(run) {
      if (run !== this.run) return;
      const s = this.sim, t0 = Date.now(), end = root.CROWD.hours.close * 3600 + 900; this.over = false;
      while (Date.now() - t0 < 60 && s.t < end) {
        s.step(.25);
        if (s.tick % 480 === 0) {                           // every two minutes a point on the curve
          let g = 0; for (let i = 0; i < s.hi; i++) if (s.a.st[i] && !s.a.lv[i]) g++;
          this.row.push([+(s.t / 3600).toFixed(4), s.n, g, +s.tight.toFixed(3)]);
        }
        if (s.tick % 2400 === 0) { this.keep(); this.answer(); }
      }
      if (s.t >= end) this.over = true;
      this.answer();
      this.post({ k: 'curve', id: this.id, add: this.row, at: s.t, done: this.over, sum: this.over && { arrived: s.arrived, stay: s.left ? s.sumStay / s.left / 60 : 0, peaks: Array.from(s.zonePeak) } });
      this.row = [];
      if (!this.over) setTimeout(() => this.go(run), 0);
    }
  }
  root.CrowdHost = { Live, Day, FIELDS };
})(typeof window !== 'undefined' ? window : self);
