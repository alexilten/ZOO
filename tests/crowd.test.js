/* Checks on the crowd engine. Run: node tests/crowd.test.js (all), or one part: lab, weekday, weekend, dj, event, clear
   1  free walking speed      2  flow through a door      3  speed falls with density
   4  every touchpoint can be reached from every door      5  a full day adds up       6  jumping restores the same day */
globalThis.window = globalThis;
const A = __dirname + '/../assets/';
require(A + 'building.js'); require(A + 'crowd-data.js');
const E = require(A + 'crowd.js'), M = 3.28084, M2 = 10.7639;
let failed = 0;
const only = process.argv[2], part = k => !only || only === k;
const check = (name, ok, got) => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}: ${got}`); if (!ok) failed++; };

// a bare hall for the lab tests: L x W feet, optional wall with a door gap at x = at
function lab(L, W, gap, at) {
  const outline = [[0, 0], [L, 0], [L, W], [0, W]], walls = gap ? [[at, 0, at, W / 2 - gap / 2 - .62], [at, W / 2 + gap / 2 + .62, at, W]] : [];
  const F = new E.Floor({ outline, walls, zones: [] });
  const C = { ...CROWD, touchpoints: [], groups: { x: { size: [[1, 1]], speed: [1.34, 0], stay: [600, 0], likes: {}, doors: { D: 1 } } }, days: { x: { people: [[0, 0], [24, 0]], parts: [{ from: 0, mix: {} }], shows: [] } } };
  const s = new E.Sim({ B: BLDG, C, zoneIds: [], occ: [], floors: { G: F, B: F }, links: [], doors: [{ id: 'D', at: [L, W / 2], half: W / 2, dir: [0, 1], in: [-1, 0] }] }, { params: { day: 'x', peak: 0 } });
  s.plan = () => {}; s.choose = () => {};
  s.put = (x, y, v = 1.34 * M) => { const g = s.addParty('x', 'D'), i = g.m[0]; s.a.x[i] = s.a.px[i] = x; s.a.y[i] = s.a.py[i] = y; s.a.hx[i] = 1; s.a.hy[i] = 0; s.a.v0[i] = v; s.setOff(i, 200, false); return i; };
  return s;
}

if (part('lab')) {
{ const s = lab(160, 12), i = s.put(10, 6); for (let k = 0; k < 200; k++) s.step(.1); const v = (s.a.x[i] - 10) / 20 / M; check('Free walking speed, 1.34 m/s wanted', Math.abs(v - 1.34) < .05, v.toFixed(2) + ' m/s'); }

for (const w of [1.0, 1.2, 2.0]) for (const dt of [.1, .25]) {
  const s = lab(80, 36, w * M, 50); for (let x = 12; x < 48; x += 2.1) for (let y = 3; y < 34; y += 2.1) s.put(x, y);
  const n0 = s.n, inRoom = () => { let c = 0; for (let i = 0; i < s.hi; i++) if (s.a.st[i] && s.a.x[i] < 50.5) c++; return c; };
  let t1 = 0, t2 = 0; while (s.t < 9 * 3600 + 400) { s.step(dt); const out = n0 - inRoom(); if (!t1 && out >= n0 * .15) t1 = [s.t, out]; if (out >= n0 * .8) { t2 = [s.t, out]; break; } }
  const J = t2 ? (t2[1] - t1[1]) / (t2[0] - t1[0]) / w : 0;
  check(`Door ${w.toFixed(1)} m, step ${dt} s, people per metre per second`, J > 1.2 && J < 2.4, J.toFixed(2));
}

{ // wrap a corridor round and read speed and density in its middle
  const rows = [];
  for (const rho of [.3, .8, 1.5, 2.5, 3.5]) {
    const L = 160, W = 12, s = lab(L, W), n = Math.round(rho * L * W / M2); for (let k = 0; k < n; k++) s.put(2 + (k + .5) / n * (L - 6), 1.6 + ((k * 7.13) % 1) * (W - 3.2) + ((k * 3) % 5) * (W - 3.2) / 5 * .9);
    let sv = 0, m = 0, sd = 0, q = 0;
    for (let k = 0; k < 500; k++) { s.step(.1); for (let i = 0; i < s.hi; i++) if (s.a.x[i] > L - 5) { s.a.x[i] -= L - 8; s.a.px[i] = s.a.x[i]; }
      if (k > 200) { let c = 0; for (let i = 0; i < s.hi; i++) if (s.a.x[i] > 50 && s.a.x[i] < 110) { c++; sv += (s.a.x[i] - s.a.px[i]) / .1 / M; m++; } sd += c / (60 * W / M2); q++; } }
    const v = sv / m, d = sd / q, weid = 1.34 * (1 - Math.exp(-1.913 * (1 / d - 1 / 5.4))); rows.push([d, v]);
    console.log(`      ${d.toFixed(2)} people/m²: ${v.toFixed(2)} m/s (Weidmann ${weid.toFixed(2)})`);
  }
  check('Speed falls as density rises', rows.every((r, i) => !i || r[1] < rows[i - 1][1] + .02) && rows[4][1] < .7 * rows[0][1], rows.map(r => r[1].toFixed(2)).join(' > '));
}
}

const world = E.buildWorld(BLDG, CROWD);
if (part('lab')) {   // the lower floor: its steps are the only way down, and nobody drops off an edge
  const s = new E.Sim(world, { params: { day: 'weekend', peak: 600 }, hour: 12 }); let jump = 0, below = 0;
  while (s.hour < 12.6) { s.step(.25); for (let i = 0; i < s.hi; i++) { if (s.a.st[i] !== E.WALK || s.a.lv[i] || s.a.born[i] < 1) continue;
    if (s.a.pz[i] > -.5) { const h = BLDG.stepAt('G', s.a.x[i], s.a.y[i]); jump = Math.max(jump, Math.abs(h - BLDG.stepAt('G', s.a.px[i], s.a.py[i]))); if (h < -2.9) below++; } } }
  check('People take the steps to the lower floor', below > 0 && jump < 1.8, `largest change underfoot ${jump.toFixed(2)} ft in a quarter second`);
}
if (part('lab')) { const s = new E.Sim(world), bad = [];
  for (const t of s.tps) { const cap = Math.max(t.T.cap, (t.T.night && t.T.night.cap) || 0); if (t.slots.length < cap && !t.T.seats) bad.push(`${t.T.id} has ${t.slots.length} places for ${cap}`);
    const from = t.lv ? CROWD.links.map(k => k.bottom) : world.doors.map(d => d.at); for (const p of from) if (!isFinite(s.dist(t.i, ...p))) bad.push(t.T.id + ' unreachable'); }
  check('Touchpoints reachable, with room for their capacity', !bad.length, bad.join(', ') || s.tps.length + ' touchpoints'); }

for (const [day, peak] of [['weekday', 350], ['weekend', 900], ['dj', 600], ['event', 1343]]) {
  if (!part(day)) continue;
  const s = new E.Sim(world, { params: { day, peak } }); s.sampleEvery = 2;
  let snap = null, top = 0, err = 0, k = 0, bad = 0, end = 0;
  while (s.hour < 24.5 && !(s.hour > 24.05 && !s.n)) {
    s.step(.25); top = Math.max(top, s.n);
    if (s.tick % 2400 === 0) { if (s.hour > 10 && s.hour < 23) { err += Math.abs(s.n - s.target()) / peak; k++; }
      for (let i = 0; i < s.hi; i++) if (s.a.st[i] && !(s.a.x[i] > -64 && s.a.x[i] < 218 && s.a.y[i] > -15 && s.a.y[i] < 138)) bad++;
      for (const t of s.tps) { let c = 0; t.taken.forEach(v => c += v); if (c !== t.used || t.used < 0 || t.now < 0) bad++; } }
    if (day === 'weekday' && !snap && s.hour >= 15) snap = s.save();
    if (snap && !end && s.hour >= 16) end = [s.n, s.arrived];
  }
  check(`${CROWD.days[day].name}, peak ${peak}`, !bad && s.arrived - s.left === s.n && s.n === 0 && err / k < .06, `${s.arrived} visitors, most inside ${top}, off the curve by ${(err / k * 100).toFixed(1)}%, ${s.n} left at the end, ${bad} faults`);
  if (s.n) for (let i = 0; i < s.hi; i++) if (s.a.st[i]) console.log('      still inside:', s.a.st[i], s.a.lv[i], s.a.x[i].toFixed(1), s.a.y[i].toFixed(1), 'goal', s.a.goal[i], 'via', s.a.via[i]);
  if (snap) { const r = new E.Sim(world, { params: { day, peak } }); r.sampleEvery = 2; r.load(snap); while (r.hour < 16) r.step(.25); check('Restoring 3 pm gives the same 4 pm', r.n === end[0] && r.arrived === end[1], `${r.n} inside / ${end[0]}, ${r.arrived} arrived / ${end[1]}`); }
}
if (part('clear')) { const s = new E.Sim(world, { params: { day: 'event', peak: 1343 }, hour: 18.5 }); s.sampleEvery = 2; while (s.hour < 21) s.step(.25); const n = s.n; s.clearOut(); while (s.n && s.t < 21.9 * 3600) s.step(.25); check('Clear-out empties the building', !s.n, `${n} people in ${(s.evac.done / 60).toFixed(1)} min`); }
process.exit(failed ? 1 : 0);
