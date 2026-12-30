/* ------------------------------------------------------------------
   The 256 Grant model: one three.js scene built from window.BLDG.
   Used twice: pinned behind "The building" pages, and live in the
   Explorer. Everything the UI can change lives in one state object,
   so any page can tween the model to a pose.
------------------------------------------------------------------- */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { createPhotoLayer } from './photo-layer.js?v=9';
import { buildSolids, triangles } from './solids.js?v=9';

const B = window.BLDG;
const CX = 108, CY = 56;                       // plan centre, feet
const W = (x, y, z = 0) => new THREE.Vector3(x - CX, z, -(y - CY));
const D2R = Math.PI / 180;

const THEMES = {
  day: {
    bg: '#ffffff', wall: '#f1f3f4', wallUp: '#ffffff', slab: '#ffffff', ctx: '#f5f7f8', poche: '#1d1d1f',
    edge: '#1d1d1f', edgeA: .55, faint: '#b9c2c6', glass: '#3ea3c6', glassA: .14, zoneA: .42, zoneHi: .78,
    hemi: ['#ffffff', '#dfe5e8', 2.4], sun: 1.5, orb: '#ef5a2f', upper: '#ffffff', upperEdge: '#9aa4a9', label: 'light'
  },
  night: {
    bg: '#0e0d0c', wall: '#2b2723', wallUp: '#1a1816', slab: '#1d1b19', ctx: '#151413', poche: '#e9b787',
    edge: '#e8d9c4', edgeA: .42, faint: '#5b534b', glass: '#7fd0ff', glassA: .16, zoneA: .55, zoneHi: .9,
    hemi: ['#ffe2c2', '#2a2520', 1.4], sun: .7, orb: '#ffb27a', upper: '#24211e', upperEdge: '#6d645a', label: 'dark'
  }
};

export const DEFAULT = {
  cutZ: 90, cutX: 117, cutY: 47.3, xOn: 0, yOn: 0, xFlip: 0, yFlip: 0,
  explode: 0, upper: .9, azim: 42, elev: 30, zoom: 1, tx: 0, ty: 0, tz: 0
};

export function createModel(host, opts = {}) {
  const S = { ...DEFAULT, ...(opts.state || {}) };
  let mode = opts.mode || 'day', colorBy = 'program', T = THEMES[mode];
  let offsetX = opts.offsetX || 0, labelsOn = !!opts.labels, levelOnly = 'all';
  let hovered = null, selected = null, dirty = true, tw = null;
  const listeners = { pick: [], hover: [], change: [], pov: [], povmove: [], turn: [], photo: [] };
  const emit = (k, v) => listeners[k].forEach(f => f(v));

  /* renderer, camera, controls ------------------------------------ */
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!opts.capture });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.localClippingEnabled = true;
  host.appendChild(renderer.domElement);
  renderer.domElement.className = 'gl';

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 4000);
  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = .12;
  controls.minZoom = .45; controls.maxZoom = 9; controls.zoomSpeed = 1.1;
  controls.screenSpacePanning = true;
  controls.enabled = opts.interactive !== false;
  controls.enableZoom = opts.zoom !== false;
  controls.addEventListener('change', () => { dirty = true; if (!tw) syncFromCamera(); });

  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight('#ffffff', 1);
  /* The real sun for an equinox day at this corner, by local clock hour. After dark, a soft light from the same side. */
  const BX = B.geo.bearingX * D2R, BY = B.geo.bearingY * D2R;
  let hour = 13, city = null;
  function placeSun() {
    const h = mode === 'night' ? 13 : Math.max(8.5, Math.min(18.5, hour));
    const solar = h + 7 + B.geo.lon / 15 - .125, H = (solar - 12) * 15 * D2R, lat = B.geo.lat * D2R;    // daylight time; the sun runs 7.5 minutes slow in March
    const e = -Math.sin(H), n = -Math.sin(lat) * Math.cos(H), up = Math.cos(lat) * Math.cos(H);           // east, north, up
    sun.position.set(e * Math.sin(BX) + n * Math.cos(BX), up, -(e * Math.sin(BY) + n * Math.cos(BY))).multiplyScalar(2800);
    if (city) city.sunMoved();
    dirty = true;
  }
  scene.add(hemi, sun);

  /* clipping: one z plane per level group (they explode apart), shared x/y planes */
  const pX = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const pY = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const groups = {}, zPlanes = {};
  for (const g of ['B', 'G', 'U']) {
    groups[g] = new THREE.Group(); scene.add(groups[g]);
    zPlanes[g] = new THREE.Plane(new THREE.Vector3(0, -1, 0), 999);
  }
  const planesFor = g => [zPlanes[g], pX, pY];

  /* material registry so a theme change can recolour everything */
  const mats = [];
  function mat(g, kind, extra = {}) {
    let m;
    const { role, ...rest } = extra;
    const base = { clippingPlanes: planesFor(g), ...rest };
    if (kind === 'line') m = new THREE.LineBasicMaterial({ transparent: true, ...base });
    else if (kind === 'basic') m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...base });
    else m = new THREE.MeshLambertMaterial({ ...base });
    m.userData.role = role || kind;
    mats.push(m);
    return m;
  }
  const M = {};
  for (const g of ['B', 'G', 'U']) {
    M[g] = {
      wall: mat(g, 'lambert', { role: 'wall', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      slab: mat(g, 'lambert', { role: 'slab', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      ctx:  mat(g, 'lambert', { role: 'ctx', transparent: true, opacity: .85 }),
      poche: mat(g, 'basic', { role: 'poche', side: THREE.BackSide, transparent: false, depthWrite: true }),
      edge: mat(g, 'line', { role: 'edge' }),
      faint: mat(g, 'line', { role: 'faint' }),
      glass: mat(g, 'basic', { role: 'glass', side: THREE.DoubleSide }),
      glassEdge: mat(g, 'line', { role: 'glassEdge' }),
      upper: mat(g, 'basic', { role: 'upper', side: THREE.DoubleSide }),
      upperEdge: mat(g, 'line', { role: 'upperEdge' }),
      trim: mat(g, 'lambert', { role: 'trim' }),
      casework: mat(g, 'lambert', { role: 'casework' }),
      lighting: mat(g, 'basic', { role: 'lighting', transparent: false, depthWrite: true }),
      services: mat(g, 'lambert', { role: 'services' }),
      site: mat(g, 'lambert', { role: 'site' }),
      rail: mat(g, 'lambert', { role: 'railing' })
    };
  }

  /* geometry helpers ---------------------------------------------- */
  const shapeOf = (poly, holes = []) => {
    const s = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x - CX, y - CY)));
    holes.forEach(h => s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x - CX, y - CY)))));
    return s;
  };
  const flat = geo => { geo.rotateX(-Math.PI / 2); return geo; };   // plan (x,y) -> world (x, -z)

  function solid(g, geo, m, { edges = true, poche = true, edgeMat } = {}) {
    const mesh = new THREE.Mesh(geo, m);
    groups[g].add(mesh);
    if (poche) groups[g].add(new THREE.Mesh(geo, M[g].poche));
    if (edges) groups[g].add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat || M[g].edge));
    return mesh;
  }
  const ellipse = (cx, cy, rx, ry, n = 48) => Array.from({ length: n }, (_, i) => {
    const a = i / n * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

  /* ---------------------------------------------------------------
     Build
  --------------------------------------------------------------- */
  const V = B.voids, Lv = B.levels;
  const clearingRect = [[V.clearing.x0, V.clearing.y0], [V.clearing.x1, V.clearing.y0], [V.clearing.x1, V.clearing.y1], [V.clearing.x0, V.clearing.y1]];
  const stair2Rect = [[V.stair2.x0, V.stair2.y0], [V.stair2.x1, V.stair2.y0], [V.stair2.x1, V.stair2.y1], [V.stair2.x0, V.stair2.y1]];
  const ovalPts = ellipse(V.oval.cx, V.oval.cy, V.oval.rx, V.oval.ry);
  const holes = [clearingRect, stair2Rect, ovalPts];

  // Everything physical comes from solids.js, the same list the exports write
  const lid = [];                                       // the street around the ground floor; the crowd view hides it to show the basement
  const vaultMat = mat('G', 'basic', { role: 'vault', side: THREE.DoubleSide }), bays = [];
  const detail = {};
  function geometryOf(p) {
    const t = triangles(p), geo = new THREE.BufferGeometry(), rows = k => new Float32Array(t.flatMap(f => f[k].flatMap(([x, y, z]) => k === 'p' ? [x - CX, z, CY - y] : [x, z, -y])));
    geo.setAttribute('position', new THREE.BufferAttribute(rows('p'), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(rows('n'), 3));
    return geo;
  }
  for (const p of buildSolids(B)) {
    const g = p.level;
    if (p.layer === 'bays') { for (const q of p.pts) bays.push(W(...q)); continue; }
    if (p.kind === 'dome') {
      const geo = geometryOf(p);
      groups[g].add(new THREE.Mesh(geo, vaultMat), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 8), M[g].glassEdge));
    }
    if (p.kind !== 'prism') continue;
    if (p.layer === 'vault') {                            // the barrel vault: drawn like the old dome, a light see-through shell
      const geo = geometryOf(p);
      groups[g].add(new THREE.Mesh(geo, vaultMat), new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), M[g].glassEdge));
      continue;
    }
    if (p.detail) {                                       // the detailed model's pieces, gathered by level and layer
      const k = g + p.layer; (detail[k] ||= { g, layer: p.layer, p: [], n: [] });
      for (const f of triangles(p)) for (let i = 0; i < 3; i++) { const [x, y, z] = f.p[i], [a, b, c] = f.n[i]; detail[k].p.push(x - CX, z, CY - y); detail[k].n.push(a, c, -b); }
      continue;
    }
    const from = groups[g].children.length, geo = geometryOf(p);
    if (g === 'U') solid(g, geo, M.U.upper, { poche: false, edgeMat: M.U.upperEdge });
    else if (p.layer === 'glass') solid(g, geo, M[g].glass, { poche: false, edgeMat: M[g].glassEdge });
    else solid(g, geo, p.layer === 'street' ? M[g].ctx : p.layer === 'slab' ? M[g].slab : M[g].wall, { poche: p.layer !== 'stair', edges: p.layer !== 'rail' });
    if (p.lid) lid.push(...groups[g].children.slice(from));
  }
  // The detailed model (assets/detail.js): one mesh per level and layer, so thousands of small pieces stay quick
  for (const d of Object.values(detail)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(d.n, 3));
    if (d.layer === 'glass') solid(d.g, geo, M[d.g].glass, { poche: false, edgeMat: M[d.g].glassEdge });
    else solid(d.g, geo, M[d.g][d.layer] || M[d.g].wall, { poche: d.g !== 'U' && ['trim', 'casework', 'exterior'].includes(d.layer), edges: d.layer === 'casework' || d.layer === 'exterior', edgeMat: M[d.g].faint });
  }
  groups.U.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(bays), M.U.upperEdge));

  // The Clearing's void, drawn as a tinted volume
  const C = V.clearing, voidGeo = new THREE.BoxGeometry(C.x1 - C.x0, C.z1 - C.z0, C.y1 - C.y0);
  { const c = W((C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2, (C.z0 + C.z1) / 2); voidGeo.translate(c.x, c.y, c.z); }
  const voidMat = mat('G', 'basic', { role: 'void', side: THREE.DoubleSide });
  groups.G.add(new THREE.Mesh(voidGeo, voidMat));
  groups.G.add(new THREE.LineSegments(new THREE.EdgesGeometry(voidGeo), M.G.glassEdge));

  const floorAt = (g, x, y) => B.floorAt ? B.floorAt(g, x, y) : Lv[g].ff;
  const stepAt = B.stepAt || floorAt;
  // each triangle laid on the floor under its middle, for flat shapes that cross onto the lower floor
  const onFloors = (geo, g, lift) => {
    const t = geo.index ? geo.toNonIndexed() : geo, P = t.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      const x = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3 + CX, y = CY - (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3, f = floorAt(g, x, y) + lift;
      for (let k = 0; k < 3; k++) P.setY(i + k, P.getY(i + k) + f);
    }
    return t;
  };

  /* zones: coloured floor tiles you can hover and click */
  const zoneMesh = new Map();
  const zoneByMesh = new Map();
  B.zones.forEach(z => {
    const g = z.level;
    const pieces = B.floorsOf ? B.floorsOf(z) : [{ poly: z.poly, ff: Lv[g].ff }], ff = pieces.find(q => inside(centroid(z.poly), q.poly))?.ff ?? pieces[0].ff;
    const hs = z.id === 'G8' ? [] : z.level === 'G' ? holes.filter(h => h !== clearingRect) : [];
    const geo = onFloors(flat(new THREE.ShapeGeometry(pieces.map(q => shapeOf(q.poly, hs.filter(h => inside(h[0], q.poly)))), 24)), g, .08);
    const m = mat(g, 'basic', { role: 'zone', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = 2;
    const outline = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pieces.flatMap(q => q.poly.flatMap((p, i) => [p, q.poly[(i + 1) % q.poly.length]].map(([x, y]) => W(x, y, q.ff + .12))))),
      mat(g, 'line', { role: 'zoneLine' }));
    groups[g].add(mesh, outline);
    const c = centroid(z.poly);
    const rec = { z, mesh, outline, c, g, ff };
    zoneMesh.set(z.id, rec); zoneByMesh.set(mesh, rec);
  });

  /* orbs: one per room, the door into its eye-level view */
  const orbGeo = new THREE.SphereGeometry(1.1, 24, 16), haloGeo = new THREE.SphereGeometry(2.3, 24, 16);
  const orbs = new Map(), orbByMesh = new Map();
  let orbsOn = !!opts.orbs;
  zoneMesh.forEach(r => {
    if (r.z.id === 'B9') return;
    const at = (r.z.eye && r.z.eye.at) || r.c;
    const p = W(at[0], at[1], r.ff + 4.6);
    const core = new THREE.Mesh(orbGeo, mat(r.g, 'basic', { role: 'orb', transparent: false, depthWrite: true }));
    const halo = new THREE.Mesh(haloGeo, mat(r.g, 'basic', { role: 'halo' }));
    core.position.copy(p); halo.position.copy(p); core.renderOrder = 3; halo.renderOrder = 3;
    core.visible = halo.visible = orbsOn;
    groups[r.g].add(core, halo);
    const o = { core, halo, rec: r, at };
    orbs.set(r.z.id, o); orbByMesh.set(core, o); orbByMesh.set(halo, o);
  });
  const orbMeshes = [...orbByMesh.keys()];

  /* site photos: floor markers, and the 360 photo that fades in over the model */
  const shots = opts.photos ? createPhotoLayer({ ...opts.photos, scene, groups, W, Lv, floorAt: (g, x, y) => B.floorAt ? B.floorAt(g, x, y) : Lv[g].ff, mat, maxTexture: renderer.capabilities.maxTextureSize }) : null;

  /* people: one figure per permitted occupant, revealed by the crowd slider */
  const people = {};
  {
    const geo = new THREE.CapsuleGeometry(.68, 3.1, 4, 10), headGeo = new THREE.SphereGeometry(.46, 14, 10);
    const pal = ['#2f3a44', '#6b7a86', '#b8bfc4', '#8a5a3c', '#3e4f63', '#c8643a', '#9aa39d', '#55606b', '#a8443a', '#e6dfd3', '#4b5d4f', '#7c6a8a'];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const per = { B: [], G: [] };
    const eyes = [...orbs.values()].map(o => [o.at[0], o.at[1], o.rec.g]);
    B.zones.forEach(z => {
      if (!z.occ || z.id === 'B9' || z.id === 'G8') return;
      const xs = z.poly.map(p => p[0]), ys = z.poly.map(p => p[1]);
      const x0 = Math.min(...xs) + 1.5, x1 = Math.max(...xs) - 1.5, y0 = Math.min(...ys) + 1.5, y1 = Math.max(...ys) - 1.5;
      for (let i = 0, tries = 0; i < z.occ && tries < z.occ * 60; tries++) {
        const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
        if (!inside([x, y], z.poly) || (z.level === 'G' && holes.some(h => inside([x, y], h)))) continue;
        if (eyes.some(([ex, ey, lv]) => lv === z.level && Math.hypot(x - ex, y - ey) < 6)) continue;
        per[z.level].push({ x, y, r: rnd(), c: pal[Math.floor(rnd() * pal.length)], s: .9 + rnd() * .18, ff: floorAt(z.level, x, y) });
        i++;
      }
    });
    for (const g of ['B', 'G']) {
      const list = per[g].sort((a, b) => a.r - b.r);
      const im = new THREE.InstancedMesh(geo, mat(g, 'lambert', { role: 'person' }), list.length);
      const hd = new THREE.InstancedMesh(headGeo, mat(g, 'lambert', { role: 'head' }), list.length);
      const o = new THREE.Object3D(), col = new THREE.Color();
      list.forEach((p, i) => {
        o.scale.setScalar(p.s);
        o.position.copy(W(p.x, p.y, p.ff + 2.23 * p.s)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.set(p.c));
        o.position.copy(W(p.x, p.y, p.ff + 5.05 * p.s)); o.updateMatrix(); hd.setMatrixAt(i, o.matrix);
      });
      for (const m of [im, hd]) { m.count = 0; m.visible = false; groups[g].add(m); }
      people[g] = { im, hd, rs: list.map(p => p.r) };
    }
  }
  let crowd = 0;
  function setCrowd(p) {
    crowd = p;
    for (const g in people) { const P = people[g]; let n = 0; while (n < P.rs.length && P.rs[n] < p) n++; P.im.count = P.hd.count = n; P.im.visible = P.hd.visible = n > 0; }
    dirty = true;
  }

  /* live crowd: one instanced body and head per person, positions fed by the simulation */
  let live = null, calm = 1;
  function setAgents(buf, n, stride, colorOf) {
    if (!live) {
      const body = new THREE.LatheGeometry([[0, -2.15], [.34, -2.15], [.37, -1.1], [.53, -.2], [.5, .5], [.7, 1.55], [.6, 1.95], [.2, 2.3], [0, 2.32]].map(([x, y]) => new THREE.Vector2(x, y)), 12), head = new THREE.SphereGeometry(.46, 12, 9), max = 2400; live = { o: new THREE.Object3D(), c: new THREE.Color() };
      body.scale(1, 1, .6);
      for (const g of ['B', 'G']) {
        const im = new THREE.InstancedMesh(body, mat(g, 'lambert', { role: 'person' }), max), hd = new THREE.InstancedMesh(head, mat(g, 'lambert', { role: 'head' }), max);
        im.setColorAt(0, live.c.set('#fff'));
        for (const m of [im, hd]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); groups[g].add(m); }
        im.instanceColor.setUsage(THREE.DynamicDrawUsage);
        hd.material.color.set(mode === 'day' ? '#d9c2ad' : '#8a7462'); live[g] = { im, hd };
      }
    }
    const { o, c } = live, k = { B: 0, G: 0 };
    for (let i = 0; i < n; i++) {
      const q = i * stride, g = buf[q + 8] || buf[q + 2] < -.5 ? 'B' : 'G', z = buf[q + 2] + (g === 'G' ? stepAt(g, buf[q], buf[q + 1]) - Lv.G.ff : 0), L = live[g], s = buf[q + 5];
      if (pov && Math.hypot(buf[q] - pov.x, buf[q + 1] - pov.y) < 3.2) continue;      // nobody inside the camera
      const j = k[g]++;
      o.scale.setScalar(s); o.rotation.y = Math.atan2(buf[q + 3], -buf[q + 4]);
      o.position.set(buf[q] - CX, z + 2.15 * s, -(buf[q + 1] - CY)); o.updateMatrix(); L.im.setMatrixAt(j, o.matrix);
      L.im.setColorAt(j, c.set(colorOf(buf[q + 6])));
      o.position.y = z + 4.95 * s; o.updateMatrix(); L.hd.setMatrixAt(j, o.matrix);
    }
    for (const g of ['B', 'G']) { const L = live[g]; L.im.count = L.hd.count = k[g]; L.im.instanceMatrix.needsUpdate = L.hd.instanceMatrix.needsUpdate = L.im.instanceColor.needsUpdate = true; }
    dirty = true;
  }

  /* heatmap: a value per two-foot cell, drawn on the floor as filled contour bands */
  const heat = {};
  function setHeat(level, h) {                      // h: null, or { w, h, v, ox, oy, cell, stops: [6 thresholds], colors: [6], low }
    let H = heat[level];
    if (!h) { if (H) { H.mesh.visible = false; dirty = true; } return; }
    if (!H) {
      const polys = level === 'G' ? [B.ground] : B.zones.filter(z => z.level === 'B' && z.id !== 'B9').map(z => z.poly);
      if (level === 'G' && B.lower) polys.splice(0, 1, B.lower.raised, B.lower.poly);          // upper and lower floors, each flat
      const shapes = polys.map(p => shapeOf(p, level === 'G' ? holes.filter(h => inside(h[0], p)) : [])), geo = onFloors(flat(new THREE.ShapeGeometry(shapes, 24)), level, .16), P = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + CX - h.ox) / (h.w * h.cell), (CY - P.getZ(i) - h.oy) / (h.h * h.cell));
      const tex = new THREE.DataTexture(new Float32Array(h.w * h.h), h.w, h.h, THREE.RedFormat, THREE.HalfFloatType);
      tex.image.data = new Uint16Array(h.w * h.h); tex.magFilter = tex.minFilter = THREE.LinearFilter;
      const u = { uStops: { value: new Float32Array(6) }, uCols: { value: Array.from({ length: 6 }, () => new THREE.Color()) }, uLow: { value: 0 } };
      const m = mat(level, 'basic', { role: 'heat', map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, u);
        sh.fragmentShader = 'uniform float uStops[6]; uniform vec3 uCols[6]; uniform float uLow;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
          float hv = texture2D(map, vMapUv).r, aa = fwidth(hv) * .7 + 1e-5; vec3 hc = uCols[0];
          for (int i = 0; i < 5; i++) hc = mix(hc, uCols[i + 1], smoothstep(uStops[i] - aa, uStops[i] + aa, hv));
          diffuseColor = vec4(hc, .94 * smoothstep(uLow - aa, uLow + aa, hv));`);
      };
      const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 2.5; groups[level].add(mesh);
      H = heat[level] = { mesh, tex, u };
    }
    const d = H.tex.image.data; for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(Math.min(6e4, h.v[i]));
    H.tex.needsUpdate = true; H.u.uStops.value.set(h.stops.map(x => Math.min(6e4, x))); h.colors.forEach((c, i) => H.u.uCols.value[i].set(c)); H.u.uLow.value = h.low;
    H.mesh.visible = true; dirty = true;
  }

  /* section plane indicators */
  const indMat = new THREE.MeshBasicMaterial({ color: '#ef5a2f', transparent: true, opacity: .035, side: THREE.DoubleSide, depthWrite: false });
  const indLine = new THREE.LineBasicMaterial({ color: '#ef5a2f', transparent: true, opacity: .9 });
  const mkInd = (w, h) => {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(w, h);
    g.add(new THREE.Mesh(geo, indMat), new THREE.LineSegments(new THREE.EdgesGeometry(geo), indLine));
    scene.add(g); return g;
  };
  const indX = mkInd(170, 105); indX.rotation.y = Math.PI / 2;      // plane of constant x
  const indY = mkInd(300, 105);                                      // plane of constant y

  /* labels layer (HTML, so type stays crisp) */
  const layer = document.createElement('div');
  layer.className = 'mlabels';
  host.appendChild(layer);
  const labels = [];
  B.zones.forEach(z => {
    const r = zoneMesh.get(z.id);
    const el = document.createElement('div');
    el.className = 'mlbl';
    el.innerHTML = `<b>${z.name}</b><span>${z.id} · ${z.area.toLocaleString()} sf</span>`;
    el.dataset.area = z.area;
    el.addEventListener('click', () => select(z.id, true));
    layer.appendChild(el);
    labels.push({ el, kind: 'zone', id: z.id, g: z.level, p: [r.c[0], r.c[1], r.ff + 1] });
  });
  B.entries.forEach(e => {
    const el = document.createElement('div'); el.className = 'mlbl entry'; el.innerHTML = `<i></i><b>${e.id}</b><span>${e.name}</span>`;
    layer.appendChild(el); labels.push({ el, kind: 'entry', g: 'G', p: [e.at[0], e.at[1], 1] });
  });
  [['Sutter Street', 100, -44, 0], ['Grant Avenue', 262, 56, 0]].forEach(([t, x, y, z]) => {
    const el = document.createElement('div'); el.className = 'mlbl street'; el.textContent = t;
    layer.appendChild(el); labels.push({ el, kind: 'street', g: 'G', p: [x, y, z] });
  });
  const levelTags = [['Basement', -15, 'B'], ['Ground', 0, 'G'], ['Level 2 to roof', 21, 'U']].map(([t, z, g]) => {
    const el = document.createElement('div'); el.className = 'mlbl level'; el.innerHTML = `<b>${t}</b>`;
    layer.appendChild(el); const L = { el, kind: 'level', g, p: [250, 150, z + (g === 'U' ? 30 : 6)] }; labels.push(L); return L;
  });

  /* ---------------------------------------------------------------
     State application
  --------------------------------------------------------------- */
  const OFF = () => ({ B: -S.explode * 34, G: 0, U: S.explode * 46 });
  function apply() {
    const off = OFF();
    for (const g of ['B', 'G', 'U']) {
      groups[g].position.y = off[g];
      zPlanes[g].constant = (S.cutZ >= 90 ? 1e4 : S.cutZ) + off[g];          // the top of the slider shows the whole building
    }
    const xC = S.cutX - CX, yC = -(S.cutY - CY);
    pX.normal.set(S.xFlip ? 1 : -1, 0, 0); pX.constant = S.xOn > .5 ? (S.xFlip ? -xC : xC) : 9999;
    pY.normal.set(0, 0, S.yFlip ? 1 : -1); pY.constant = S.yOn > .5 ? (S.yFlip ? -yC : yC) : 9999;
    // unflipped, A-A looks away from Sutter (true south) and B-B looks away from Grant (true east)
    indX.visible = S.xOn > .5; indX.position.set(xC, 20 + (off.U + off.B) / 2, 0);
    indY.visible = S.yOn > .5; indY.position.set(0, 20 + (off.U + off.B) / 2, yC);
    // seen square-on, a section plane is just a veil: hide it
    const az = S.azim * D2R, el = S.elev * D2R;
    const dx = Math.abs(Math.sin(az) * Math.cos(el)), dz = Math.abs(Math.cos(az) * Math.cos(el));
    indX.visible = indX.visible && dx < .9; indY.visible = indY.visible && dz < .9;
    const ua = Math.max(0, Math.min(1, S.upper));
    groups.U.visible = ua > .01 && levelOnly === 'all';
    M.U.upper.opacity = ua * (mode === 'day' ? .55 : .7);
    for (const m of [M.U.wall, M.U.trim, M.U.casework, M.U.lighting, M.U.site, M.U.faint]) {     // the street fronts above fade with the floors above
      const see = ua < .98 || m === M.U.faint;
      if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
      m.opacity = m === M.U.faint ? ua * .8 : see ? ua : 1; m.depthWrite = !see || m === M.U.faint;
    }
    M.U.upperEdge.opacity = ua * .55 + (city && city.on ? .25 : 0);
    groups.G.visible = levelOnly !== 'B';
    groups.B.visible = levelOnly !== 'G' || true;
    if (levelOnly === 'G') groups.B.visible = false;
    if (opts.lid === false) lid.forEach(o => o.visible = !!pov);
    placeCamera();
    if (city) city.pose(S, pov);
    dirty = true;
  }

  /* the surrounding city: an optional layer, fetched the first time it is asked for */
  let cityLoad = null, cityWant = false;
  function setCity(on) {
    cityWant = on;
    controls.minZoom = on ? .16 : .45;
    if (city) { city.show(on); paint(); return Promise.resolve(); }
    if (!on) return Promise.resolve();
    return cityLoad ||= import('./context.js?v=2').then(({ createCity }) => {
      const xs = B.basement.map(p => p[0]), ys = B.basement.map(p => p[1]);
      const hole = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      city = createCity({ CX, CY, W, planes: [pX, pY], hole, corner: [B.basement[1], [hole[2], hole[1]], B.basement[2]], outline: B.ground, height: Lv.R.ff, renderer, sun });
      scene.add(city.group);
      city.labels.forEach(([t, x, y, z, mark, b]) => {
        const el = document.createElement('div'); el.className = 'mlbl city' + (mark ? ' mark' : ''); el.textContent = t;
        layer.appendChild(el); labels.push({ el, kind: 'city', mark, b, g: 'G', p: [x, y, z] });
      });
      city.show(cityWant); paint();
    }).catch(e => { cityLoad = null; throw e; });
  }

  function placeCamera() {
    const target = new THREE.Vector3(S.tx, S.ty, S.tz);
    const el = Math.max(-89.9, Math.min(89.9, S.elev)) * D2R, az = S.azim * D2R;
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    cam.position.copy(target).addScaledVector(dir, 900);
    cam.up.set(0, 1, 0);
    if (S.elev > 89) cam.up.set(-Math.sin(az), 0, -Math.cos(az));
    cam.zoom = S.zoom;
    controls.target.copy(target);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
  }
  function syncFromCamera() {
    const d = cam.position.clone().sub(controls.target);
    S.elev = Math.asin(Math.max(-1, Math.min(1, d.y / d.length()))) / D2R;
    S.azim = Math.atan2(d.x, d.z) / D2R;
    S.zoom = cam.zoom; S.tx = controls.target.x; S.ty = controls.target.y; S.tz = controls.target.z;
    if (city) city.pose(S, pov);
    emit('change', S);
  }

  function resize() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    const fh = opts.frame || 230, fw = fh * w / h;
    cam.left = -fw / 2 - offsetX * fw; cam.right = fw / 2 - offsetX * fw;
    cam.top = fh / 2; cam.bottom = -fh / 2;
    cam.updateProjectionMatrix();
    pcam.aspect = w / h; pcam.updateProjectionMatrix();
    dirty = true;
  }

  /* themes and colouring ------------------------------------------ */
  const ramp = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
  const ceilFt = s => /void/.test(s) ? 34.5 : /22/.test(s) ? 22.5 : /11/.test(s) ? 11.5 : 14;
  function zoneColor(z) {
    if (colorBy === 'occupancy') {
      const d = z.occ / z.area * 1000;           // people per 1,000 sf
      return ramp(mode === 'day' ? '#f3e6df' : '#3a2a22', '#ef5a2f', d / 60);
    }
    if (colorBy === 'ceiling') return ramp(mode === 'day' ? '#e6f1f5' : '#1d2a30', '#2b6e9c', (ceilFt(z.ceil) - 10) / 24);
    const cat = mode === 'night' && z.nightCat ? z.nightCat : z.cat;
    return new THREE.Color(B.cats[cat].color);
  }
  function paint() {
    T = THEMES[mode];
    scene.background = new THREE.Color(T.bg);
    hemi.color.set(T.hemi[0]); hemi.groundColor.set(T.hemi[1]); hemi.intensity = T.hemi[2];
    sun.intensity = T.sun; placeSun();
    mats.forEach(m => {
      const r = m.userData.role;
      if (r === 'wall') m.color.set(T.wall);
      else if (r === 'slab') m.color.set(T.slab);
      else if (r === 'ctx') m.color.set(T.ctx);
      else if (r === 'poche') m.color.set(T.poche);
      else if (r === 'edge') { m.color.set(T.edge); m.opacity = T.edgeA; }
      else if (r === 'faint') { m.color.set(T.faint); m.opacity = .8; }
      else if (r === 'glass') { m.color.set(T.glass); m.opacity = T.glassA; }
      else if (r === 'glassEdge') { m.color.set(T.glass); m.opacity = .55; }
      else if (r === 'void') { m.color.set(T.glass); m.opacity = mode === 'day' ? .07 : .14; }
      else if (r === 'upper') m.color.set(T.upper);
      else if (r === 'upperEdge') m.color.set(city && city.on ? T.edge : T.upperEdge);     // a firmer outline once it has neighbours
      else if (r === 'orb') m.color.set(T.orb);
      else if (r === 'head') m.color.set(mode === 'day' ? '#d9c2ad' : '#8a7462');
      else if (r === 'trim') m.color.set(mode === 'day' ? '#fbfaf7' : '#3a3530');
      else if (r === 'casework') m.color.set(mode === 'day' ? '#2b2b2d' : '#141414');
      else if (r === 'lighting') m.color.set(mode === 'day' ? '#f2d9a6' : '#ffd79a');
      else if (r === 'services') m.color.set(mode === 'day' ? '#a9b3b8' : '#4a4f52');
      else if (r === 'site') m.color.set(mode === 'day' ? '#9fb58c' : '#33402c');
      else if (r === 'railing') m.color.set(mode === 'day' ? '#3b3d40' : '#8a8f93');
      else if (r === 'vault') { m.color.set(mode === 'day' ? '#f4f1ec' : '#3a332c'); m.opacity = .55; }
      else if (r === 'halo') { m.color.set(T.orb); m.opacity = .2; }
      else if (r === 'pin') { m.color.set(mode === 'day' ? '#2b6e9c' : '#7fd0ff'); m.opacity = 1; }
      else if (r === 'pinDot') { m.color.set('#ffffff'); m.opacity = .85; }
    });
    zoneMesh.forEach(r => {
      const col = zoneColor(r.z);
      const on = r === selected || r === hovered;
      r.mesh.material.color.copy(col);
      r.mesh.material.opacity = (on ? T.zoneHi : (selected ? T.zoneA * .55 : T.zoneA)) * (pov ? .18 : 1) * calm;
      r.outline.material.color.copy(r === selected ? new THREE.Color(mode === 'day' ? '#1d1d1f' : '#ffffff') : col);
      r.outline.material.opacity = r === selected ? 1 : .7;
    });
    if (city) city.theme(mode, T.bg);
    host.dataset.theme = T.label;
    apply();
  }

  /* picking ------------------------------------------------------- */
  const ray = new THREE.Raycaster();
  const occluders = [];
  scene.traverse(o => { if (o.isMesh && !zoneByMesh.has(o) && (o.material.userData.role === 'slab' || o.material.userData.role === 'wall')) occluders.push(o); });
  const zoneMeshes = [...zoneByMesh.keys()];
  const kept = p => {
    const off = OFF();
    for (const g of ['B', 'G', 'U']) { /* z plane checked per hit object */ }
    if (pX.distanceToPoint(p) < 0 || pY.distanceToPoint(p) < 0) return false;
    return true;
  };
  function pickAt(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, pov ? pcam : cam);
    if (shots && shots.shot) {                      // inside a photo only its markers can be clicked
      const h = ray.intersectObjects(shots.meshes(), false)[0];
      return h ? { pin: shots.pinOf(h.object).p, point: h.point } : null;
    }
    const hits = ray.intersectObjects([...zoneMeshes, ...occluders, ...(orbsOn ? orbMeshes : []), ...(shots ? shots.meshes() : [])], false);
    for (const h of hits) {
      if (!h.object.visible || !h.object.parent.visible) continue;
      const g = Object.keys(groups).find(k => groups[k] === h.object.parent);
      if (zPlanes[g] && zPlanes[g].distanceToPoint(h.point) < 0) continue;
      if (!kept(h.point)) continue;
      if (h.object.material.userData.role === 'ctx') continue;
      if (shots && shots.pinOf(h.object)) { const p = shots.pinOf(h.object).p; return { pin: p, rec: zoneMesh.get(p.rooms[0]), point: h.point }; }
      if (orbByMesh.has(h.object)) { const o = orbByMesh.get(h.object); return { orb: o, rec: o.rec, point: h.point }; }
      const rec = zoneByMesh.get(h.object);
      return rec ? { rec, point: h.point } : null;
    }
    return null;
  }
  function hover(rec) {
    if (rec === hovered) return;
    hovered = rec; paint(); emit('hover', rec ? rec.z : null);
    renderer.domElement.style.cursor = rec ? 'pointer' : '';
  }
  function select(id, fromUI) {
    const rec = id ? zoneMesh.get(id) : null;
    selected = rec || null; paint(); emit('pick', selected ? selected.z : null);
  }
  const cv = renderer.domElement;
  if (opts.interactive !== false) {
    let down = null, last = null;
    cv.addEventListener('pointermove', e => {
      if (pov && down && e.buttons) {
        pov.yaw -= (e.clientX - last[0]) * .22; pov.pitch = Math.max(-75, Math.min(75, pov.pitch + (e.clientY - last[1]) * .18));
        last = [e.clientX, e.clientY]; povTw = null; dirty = true; emit('povmove', pov); return;
      }
      if (e.buttons) return;
      const h = pickAt(e.clientX, e.clientY);
      if (pov) { cv.style.cursor = h ? (h.orb || h.pin ? 'pointer' : 'crosshair') : 'grab'; return; }
      hover(h ? h.rec : null);
      if (h && (h.orb || h.pin)) cv.style.cursor = 'pointer';
    });
    cv.addEventListener('pointerleave', () => { if (!pov) hover(null); });
    cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; last = down; if (pov) cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointerup', e => {
      const was = down; down = null;
      if (!was || Math.hypot(e.clientX - was[0], e.clientY - was[1]) > 5) return;
      const h = pickAt(e.clientX, e.clientY);
      if (h && h.pin) return enterPhoto(h.pin.id);
      if (pov) {
        if (!h) return;
        if (h.orb || levelAt(h.point.y) !== levelAt(pov.z)) return enterPov(h.rec.z.id);
        walkTo(h.point.x + CX, -h.point.z + CY);
        return;
      }
      if (h && h.orb) return enterPov(h.rec.z.id);
      select(h ? h.rec.z.id : null);
    });
    cv.addEventListener('wheel', e => {
      if (!pov) return;
      e.preventDefault(); e.stopPropagation();
      pov.fov = Math.max(30, Math.min(100, pov.fov + e.deltaY * .04)); dirty = true;
    }, { passive: false });
  }

  /* ---------------------------------------------------------------
     Eye level: step into a room, look around 360, walk room to room
  --------------------------------------------------------------- */
  const pcam = new THREE.PerspectiveCamera(70, 1, .3, 3000);
  let pov = null, povTw = null, saved = null;
  const keys = new Set(), EYE = 5.4;
  const levelAt = z => z < -1 ? 'B' : 'G';
  const yawTo = (x0, y0, x1, y1) => Math.atan2(x1 - x0, y1 - y0) / D2R;
  const walls = [];
  scene.traverse(o => { if (o.isMesh && ['wall', 'glass'].includes(o.material.userData.role)) walls.push(o); });
  const zoneAt = (x, y, g) => [...zoneMesh.values()].find(r => r.g === g && inside([x, y], r.z.poly));

  function openPov(at, z, yaw) {
    saved = { ...S }; tw = null;
    Object.assign(S, { cutZ: 90, xOn: 0, yOn: 0, explode: 0, upper: 0 });
    apply();
    controls.enabled = false;
    pov = { x: at[0], y: at[1], z, yaw, pitch: -2, fov: 72 };
  }
  const turn = (from, to) => from + (((to - from) % 360) + 540) % 360 - 180;
  function leavePhoto() {
    if (!shots || !shots.shot) return;
    shots.leave(); dirty = true; emit('photo', null);
  }
  /* step into a site photo; from another photo, walk there through the model */
  function enterPhoto(id) {
    const p = shots && shots.byId.get(id); if (!p) return;
    const r = zoneMesh.get(p.rooms[0]), at = p.at || [80, 122], z = (p.at ? floorAt(r.g, ...at) : r.ff) + opts.photos.site.eye;
    const look = p.look ?? 0, jump = !pov || !p.at || (shots.shot && !shots.shot.at);
    const keepYaw = shots.shot && shots.shot.at && p.at;
    keys.clear(); povTw = null;
    shots.preload(p); shots.move(p);
    const land = () => shots.arrive(p).then(ok => { dirty = true; if (shots.shot === p) emit('photo', { ...p, failed: !ok }); });
    if (!pov) openPov(at, z, look);
    else if (jump) Object.assign(pov, { x: at[0], y: at[1], z, yaw: look, pitch: -2 });
    else povTw = { from: { x: pov.x, y: pov.y, z: pov.z, yaw: pov.yaw }, to: { x: at[0], y: at[1], z, yaw: keepYaw ? pov.yaw : turn(pov.yaw, look) }, t0: performance.now(), ms: 1000, done: land };
    pov.zone = r.z; pov.g = r.g;
    selected = r; hovered = null; paint();
    cv.style.cursor = 'grab';
    emit('pov', pov); emit('povmove', pov); emit('photo', p);
    if (jump) land();
  }

  function enterPov(id) {
    const r = zoneMesh.get(id); if (!r) return;
    leavePhoto();
    const e = r.z.eye || {}, at = e.at || r.c, z = floorAt(r.g, ...at) + EYE;
    if (!pov) {
      openPov(at, z, e.look ?? yawTo(at[0], at[1], 108, 56));
    } else {
      let yaw = e.look ?? pov.yaw, d = yaw - pov.yaw; d = ((d % 360) + 540) % 360 - 180;
      povTw = { from: { x: pov.x, y: pov.y, z: pov.z, yaw: pov.yaw }, to: { x: at[0], y: at[1], z, yaw: pov.yaw + d }, t0: performance.now(), ms: 1200 };
    }
    pov.zone = r.z; pov.g = r.g;
    selected = r; hovered = null; paint();
    cv.style.cursor = 'grab';
    emit('pov', pov); emit('povmove', pov);
  }
  function exitPov() {
    if (!pov) return;
    leavePhoto();
    pov = null; povTw = null; keys.clear();
    Object.assign(S, saved || {}); apply(); paint();
    controls.enabled = opts.interactive !== false;
    cv.style.cursor = '';
    emit('pov', null);
  }
  function walkTo(x, y) {
    const g = levelAt(pov.z), outline = g === 'G' ? B.ground : B.basement;
    if (!inside([x, y], outline) || (g === 'G' && holes.some(h => inside([x, y], h)))) return;
    povTw = { from: { x: pov.x, y: pov.y, z: pov.z, yaw: pov.yaw }, to: { x, y, z: pov.z + stepAt(g, x, y) - stepAt(g, pov.x, pov.y), yaw: pov.yaw }, t0: performance.now(), ms: 900 };
  }
  function tryMove(dx, dy) {
    const g = levelAt(pov.z), ff = stepAt(g, pov.x, pov.y), nx = pov.x + dx, ny = pov.y + dy;
    const outline = g === 'G' ? B.ground : B.basement;
    if (!inside([nx, ny], outline) || (g === 'G' && holes.some(h => inside([nx, ny], h)))) return false;
    const from = W(pov.x, pov.y, ff + 3), dir = W(nx, ny, ff + 3).sub(from), len = dir.length();
    ray.set(from, dir.normalize()); ray.far = len + 1.2;
    const hit = ray.intersectObjects(walls.filter(m => m.parent === groups[g]), false)[0];
    ray.far = Infinity;
    if (hit) return false;
    pov.z += stepAt(g, nx, ny) - ff;                                    // down or up the steps to the lower floor
    pov.x = nx; pov.y = ny;
    return true;
  }
  function trackZone() {
    const r = zoneAt(pov.x, pov.y, levelAt(pov.z));
    if (r && r.z !== pov.zone) { pov.zone = r.z; pov.g = r.g; selected = r; paint(); emit('pov', pov); }
    emit('povmove', pov);
  }
  function povStep(now, dt) {
    if (povTw) {
      const t = Math.min(1, (now - povTw.t0) / povTw.ms), e = ease(t);
      for (const k of ['x', 'y', 'z', 'yaw']) pov[k] = povTw.from[k] + (povTw.to[k] - povTw.from[k]) * e;
      if (t >= 1) { const done = povTw.done; povTw = null; if (done) { done(); emit('povmove', pov); } else trackZone(); } else emit('povmove', pov);
      dirty = true;
    } else if (keys.size) {
      const k = c => keys.has(c);
      const f = (k('w') || k('arrowup') ? 1 : 0) - (k('s') || k('arrowdown') ? 1 : 0);
      const st = (k('d') ? 1 : 0) - (k('a') ? 1 : 0);
      const turn = (k('arrowright') || k('e') ? 1 : 0) - (k('arrowleft') || k('q') ? 1 : 0);
      pov.yaw += turn * 75 * dt;
      const y = pov.yaw * D2R, sp = (k('shift') ? 26 : 13) * dt;
      const dx = (Math.sin(y) * f + Math.cos(y) * st) * sp, dy = (Math.cos(y) * f - Math.sin(y) * st) * sp;
      if (dx || dy) { if (!tryMove(dx, dy)) { tryMove(dx, 0) || tryMove(0, dy); } }
      if (shots && shots.shot) emit('povmove', pov); else trackZone();
      dirty = true;
    }
    const y = pov.yaw * D2R, p = pov.pitch * D2R;
    pcam.position.copy(W(pov.x, pov.y, pov.z));
    pcam.lookAt(pcam.position.clone().add(new THREE.Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p))));
    if (pcam.fov !== pov.fov) { pcam.fov = pov.fov; pcam.updateProjectionMatrix(); }
  }
  const KEYS = ['w', 'a', 's', 'd', 'q', 'e', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  addEventListener('keydown', e => {
    if (!pov || (e.target.closest && e.target.closest('input, textarea'))) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { exitPov(); return; }
    if (!KEYS.includes(k)) return;
    e.preventDefault();
    if (shots && shots.shot) {                      // in a photo: turn in place, or walk to the next marker
      const step = { w: 0, arrowup: 0, s: 180, arrowdown: 180 }[k];
      if (step != null) { if (!e.repeat && !povTw) { const n = shots.toward(pov, pov.yaw + step); if (n) enterPhoto(n.id); } return; }
      keys.add({ a: 'q', d: 'e' }[k] || k);
    } else keys.add(k);
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'a') keys.delete('q'); if (k === 'd') keys.delete('e'); });
  addEventListener('blur', () => keys.clear());

  /* labels -------------------------------------------------------- */
  const tmp = new THREE.Vector3();
  function placeLabels() {
    const w = host.clientWidth, h = host.clientHeight, off = OFF();
    if (pov) return placePovLabels(w, h);
    labels.forEach(L => {
      let show = false;
      if (L.kind === 'zone') {
        const r = zoneMesh.get(L.id);
        const top = L.g === 'G' ? S.cutZ > 0 : (S.cutZ < 0 || S.explode > .3);
        show = (labelsOn || r === selected || r === hovered) && groups[L.g].visible && L.p[2] < S.cutZ && (top || r === selected || r === hovered);
        L.el.classList.toggle('sel', r === selected);
      } else if (L.kind === 'entry') show = labelsOn && groups.G.visible && S.cutZ > 0;
      else if (L.kind === 'street') show = opts.streets !== false && S.elev > 12;
      else if (L.kind === 'city') show = !!city && city.on && city.group.visible && S.elev > 12 && (!L.mark || (city.standing(L.b) && S.zoom < 1.1 && S.cutZ >= 90));
      else if (L.kind === 'level') show = S.explode > .35 && groups[L.g].visible && (L.g !== 'U' || S.upper > .05);
      if (show) {
        tmp.copy(W(L.p[0], L.p[1], L.p[2])); tmp.y += off[L.g] || 0;
        if (!['street', 'level', 'city'].includes(L.kind) && (pX.distanceToPoint(tmp) < 0 || pY.distanceToPoint(tmp) < 0)) show = false;
        tmp.project(cam);
        if (Math.abs(tmp.x) > 1.05 || Math.abs(tmp.y) > 1.05) show = false;
        L.sx = (tmp.x + 1) / 2 * w; L.sy = (1 - tmp.y) / 2 * h;
        L.el.style.transform = `translate(${L.sx}px, ${L.sy}px)`;
      }
      L.show = show;
    });
    declutter(w);
  }
  // keep labels off the text column and panels, and never on top of each other
  function declutter(w) {
    const safeL = (opts.safeLeft || 0) * w, safeR = w - (opts.safeRight || 0);
    const placed = [];
    const order = labels.filter(L => L.show).sort((a, b) => rank(b) - rank(a));
    for (const L of order) {
      if (L.kind !== 'street' && !(L.kind === 'city' && !opts.safeLeft && L.sx < safeR) && (L.sx < safeL || L.sx > safeR)) { L.show = false; continue; }
      const bw = L.bw || (L.bw = L.el.offsetWidth || 80), bh = L.bh || (L.bh = L.el.offsetHeight || 20);
      const r = [L.sx - bw / 2 - 3, L.sy - bh / 2 - 2, L.sx + bw / 2 + 3, L.sy + bh / 2 + 2];
      if (placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) { L.show = false; continue; }
      placed.push(r);
    }
    labels.forEach(L => L.el.classList.toggle('on', !!L.show));
  }
  const rank = L => L.kind === 'zone' ? (L.el.classList.contains('sel') ? 1e9 : +L.el.dataset.area) : L.kind === 'street' ? 2e9 : L.kind === 'city' ? (L.mark ? 1 : 2) : 1e8;

  function placePovLabels(w, h) {
    const g = levelAt(pov.z), eye = pcam.position;
    labels.forEach(L => {
      let show = false;
      if (L.kind === 'zone' && L.g === g && L.id !== pov.zone.id && orbs.get(L.id) && !(shots && shots.covers)) {
        const o = orbs.get(L.id);
        tmp.copy(W(o.at[0], o.at[1], floorAt(g, ...o.at) + 8));
        const d = tmp.distanceTo(eye);
        if (d < 150) {
          const dir = tmp.clone().sub(eye).normalize();
          ray.set(eye, dir); ray.far = d - 1;
          const hit = ray.intersectObjects(walls.filter(m => m.parent === groups[g]), false)[0];
          ray.far = Infinity;
          if (!hit) {
            tmp.project(pcam);
            show = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
            if (show) { L.sx = (tmp.x + 1) / 2 * w; L.sy = (1 - tmp.y) / 2 * h; L.el.style.transform = `translate(${L.sx}px, ${L.sy}px)`; }
          }
        }
      }
      L.el.classList.remove('sel');
      L.show = show;
    });
    declutter(w);
  }

  /* tweening ------------------------------------------------------ */
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function to(target, ms = 1100) {
    const from = { ...S }, keys = Object.keys(target).filter(k => k in S);
    if (target.azim != null) { let d = target.azim - from.azim; d = ((d + 540) % 360) - 180; target = { ...target, azim: from.azim + d }; }
    if (ms <= 0) { tw = null; keys.forEach(k => S[k] = target[k]); apply(); emit('change', S); return; }
    tw = { from, target, keys, t0: performance.now(), ms };
  }
  function step(now) {
    if (tw) {
      const t = Math.min(1, (now - tw.t0) / tw.ms), e = ease(t);
      tw.keys.forEach(k => S[k] = tw.from[k] + (tw.target[k] - tw.from[k]) * e);
      apply();
      if (t >= 1) { tw = null; emit('change', S); } else emit('turn');
    }
  }

  /* loop ---------------------------------------------------------- */
  let running = true, raf = 0, tPrev = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - tPrev) / 1000); tPrev = now;
    if (!running) return;
    step(now);
    if (pov) povStep(now, dt);
    else if (controls.enabled) controls.update();
    if (city && city.step(dt)) dirty = true;
    if (orbsOn) {
      const k = 1 + .16 * Math.sin(now / 380);
      const show = !(shots && shots.shot);           // inside a photo the floor rings lead the way instead
      orbs.forEach(o => {
        o.core.visible = o.halo.visible = show;
        o.halo.scale.setScalar(k * (pov && o.rec.z === pov.zone ? 0 : 1));
      });
      dirty = true;
    }
    if (shots && shots.step(dt)) dirty = true;
    if (dirty) { renderer.render(scene, pov ? pcam : cam); placeLabels(); dirty = false; }
  }
  new ResizeObserver(resize).observe(host);
  resize(); paint();
  raf = requestAnimationFrame(frame);

  return {
    state: S, three: { renderer, scene, cam, controls },
    set(p) { Object.assign(S, p); apply(); emit('change', S); },
    to, select, hover: id => hover(id ? zoneMesh.get(id) : null),
    setMode(m) { mode = m; paint(); },
    setHour(h) { hour = h; placeSun(); },
    /** Where true north points on screen, degrees clockwise from up. */
    get north() {
      const nx = Math.cos(BX), ny = Math.cos(BY), t = (pov ? pov.yaw : -S.azim) * D2R;     // north in model axes; the way the view looks
      return Math.atan2(nx * Math.cos(t) - ny * Math.sin(t), nx * Math.sin(t) + ny * Math.cos(t)) / D2R;
    },
    get mode() { return mode; },
    setColorBy(c) { colorBy = c; paint(); },
    setLabels(on) { labelsOn = on; dirty = true; },
    setLevelOnly(l) { levelOnly = l; apply(); },
    setOffset(x) { offsetX = x; resize(); },
    pause(p) { running = !p; if (!p) dirty = true; },
    render() { step(performance.now()); if (city) city.step(10); if (pov) povStep(performance.now(), 0); renderer.render(scene, pov ? pcam : cam); placeLabels(); },
    /** The view on screen as a PNG, long side in pixels. */
    async still(long = 3840) {
      const w = host.clientWidth || 1, h = host.clientHeight || 1, k = Math.min(long, renderer.capabilities.maxTextureSize) / Math.max(w, h), ratio = renderer.getPixelRatio();
      const orbs0 = orbsOn, shift = offsetX; if (orbs0) this.setOrbs(false);
      const pins0 = !!shots && shots.on; if (pins0) shots.setOn(false);   // no photo markers either
      offsetX = 0; resize();                              // no side panel in the picture, so center the model
      try {
        renderer.setPixelRatio(1); renderer.setSize(Math.round(w * k), Math.round(h * k), false);
        renderer.render(scene, pov ? pcam : cam);
        return await new Promise((ok, no) => renderer.domElement.toBlob(b => b ? ok(b) : no(new Error('The image is too large for this browser.')), 'image/png'));
      } finally { offsetX = shift; renderer.setPixelRatio(ratio); if (orbs0) this.setOrbs(true); if (pins0) shots.setOn(true); resize(); }
    },
    enterPov, exitPov, get pov() { return pov; },
    enterPhoto, get photo() { return shots && shots.shot; },
    setPhotoBlend(v) { if (shots) { shots.setBlend(v); dirty = true; } },
    setPins(on) { if (shots) { shots.setOn(on); dirty = true; } },
    look(yaw, pitch) { if (pov) { pov.yaw = yaw; pov.pitch = pitch ?? pov.pitch; dirty = true; } },
    setOrbs(on) { orbsOn = on; orbs.forEach(o => o.core.visible = o.halo.visible = on); dirty = true; },
    setAgents, setHeat, setCalm(k) { calm = k; paint(); },     // calm: fade the room colours behind the crowd
    setCity, get city() { return cityWant; },
    setCrowd, get crowd() { return crowd; },
    zoneColor: z => '#' + zoneColor(z).getHexString(),
    focus(id, ms = 1000, extra = {}) {
      const r = zoneMesh.get(id); if (!r) return;
      const p = W(r.c[0], r.c[1], r.ff);
      const ex = extra.explode ?? S.explode, off = { B: -ex * 34, G: 0, U: ex * 46 };
      to({ tx: p.x, ty: p.y + off[r.g], tz: p.z, zoom: Math.max(S.zoom, 1.7), ...extra }, ms);
    },
    on(k, f) { listeners[k].push(f); },
    resize
  };
}

/* geometry utilities */
function centroid(poly) {
  let a = 0, x = 0, y = 0;
  poly.forEach(([x0, y0], i) => {
    const [x1, y1] = poly[(i + 1) % poly.length], f = x0 * y1 - x1 * y0;
    a += f; x += (x0 + x1) * f; y += (y0 + y1) * f;
  });
  a /= 2; return [x / (6 * a), y / (6 * a)];
}
function inside([px, py], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export const VIEWS = {
  elevS:   { azim: 0, elev: 0, zoom: 1.35, tx: 0, ty: 34, tz: 0 },
  elevE:   { azim: 90, elev: 0, zoom: 1.6, tx: 0, ty: 34, tz: 0 },
  axon:    { azim: 42, elev: 30, zoom: 1, tx: 0, ty: 0, tz: 0 },
  plan:    { azim: 0, elev: 89.95, zoom: 1.05, tx: 0, ty: 0, tz: 0 },
  section: { azim: 0, elev: 0, zoom: 1.45, tx: 0, ty: 22, tz: 0 },
  long:    { azim: 90, elev: 0, zoom: 1.6, tx: 0, ty: 22, tz: 0 }
};
