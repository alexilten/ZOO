/* ------------------------------------------------------------------
   The city around 256 Grant: ground, streets, trees and neighbours,
   from context-data.js. Loaded only when the Explorer's "Surrounding
   city" switch is first turned on.
     - buildings rise when the layer comes on and sink when it goes
     - whatever stands between the camera and the site drops to an outline
     - the level cut lowers the city too; section cuts slice through it
     - windows are drawn, not surveyed
------------------------------------------------------------------- */
import * as THREE from 'three';
import D from './context-data.js?v=1';

const THEME = {
  day:   { ground: '#eef1f2', road: '#dde2e4', line: '#ffffff', park: '#dfe8dc', rail: '#c3cbcf', wall: '#ffffff', edge: '#7d888e', edgeA: .5, poche: '#b4bdc1', tree: '#c9d5c4', win: '#a9b8bf', winA: .3, lit: 0 },
  night: { ground: '#1a1816', road: '#100f0e', line: '#3b3630', park: '#1c211a', rail: '#38322c', wall: '#2a2622', edge: '#a08d78', edgeA: .3, poche: '#6b5c4d', tree: '#2c3328', win: '#141210', winA: .75, lit: 1 }
};

export function createCity({ CX, CY, W, planes, hole, corner, outline, height = 85, renderer, sun }) {
  const group = new THREE.Group();
  const [RX0, RY0, RX1, RY1] = D.rect, N = D.b.length;
  const front = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e6);        // clears the foreground in elevations
  const clip = [...planes, front];

  /* one texel per building: 1 = standing, 0 = lowered to an outline */
  const vis = new Float32Array(N).fill(1), goal = new Float32Array(N).fill(1);
  const tex = new THREE.DataTexture(vis, N, 1, THREE.RedFormat, THREE.FloatType); tex.needsUpdate = true;
  const U = { uVis: { value: tex }, uCut: { value: 2000 }, uGrow: { value: 0 }, uWin: { value: new THREE.Color() }, uWinA: { value: 0 }, uLit: { value: 0 }, uBg: { value: new THREE.Color() }, uHaze: { value: 0 } };

  const VERT = `
    float cityOn = texelFetch(uVis, ivec2(int(aB + .5), 0), 0).r;
    float cityH = min(transformed.y - aG, uCut);`;
  const HEAD = 'attribute float aB; attribute float aG; uniform sampler2D uVis; uniform float uCut, uGrow; varying float vOn; varying float vCityD;\n';
  function patch(m, kind) {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      const f = kind === 'line' ? 'uGrow' : 'uGrow * cityOn';
      sh.vertexShader = HEAD + (kind === 'wall' ? 'attribute float aU; varying vec3 vFac;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${VERT}
        ${kind === 'wall' ? 'vFac = vec3(aU, transformed.y - aG, aB);' : ''}
        transformed.y = aG + (cityH > 0. ? cityH * ${f} : cityH); vOn = cityOn; vCityD = distance(transformed, cameraPosition);`);
      sh.fragmentShader = 'varying float vOn; varying float vCityD; uniform float uGrow, uHaze, uWinA, uLit; uniform vec3 uWin, uBg;\n' + (kind === 'wall' ? 'varying vec3 vFac;\n' : '') + sh.fragmentShader
        .replace('void main() {', `${kind === 'wall' ? 'float ch(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' : ''}void main() {\n${kind === 'line' ? '' : 'if (vOn * uGrow < .02) discard;'}`)
        .replace('#include <opaque_fragment>', `
          ${kind === 'wall' ? `if (vFac.x >= 0.) {
            vec2 q = vec2(vFac.x / 9., vFac.y / 12.5), w = fwidth(q), g = fract(q), id = floor(q);
            vec2 a = smoothstep(vec2(.22, .24) - w, vec2(.22, .24) + w, g) * (1. - smoothstep(vec2(.78, .8) - w, vec2(.78, .8) + w, g));
            float k = a.x * a.y, far = smoothstep(.25, .7, max(w.x, w.y));
            float r = ch(vec3(id, floor(vFac.z + .5))), on = step(.66, r) * uLit;
            k = mix(k, .31, far) * uWinA;
            outgoingLight = mix(outgoingLight, uWin, k);
            outgoingLight += vec3(1., .66, .34) * mix(on * a.x * a.y * (.25 + .5 * fract(r * 57.)), .05 * uLit, far);
          }` : ''}
          ${kind === 'line' ? 'diffuseColor.a *= mix(.3, 1., vOn) * uGrow; outgoingLight = diffuseColor.rgb;' : ''}
          outgoingLight = mix(outgoingLight, uBg, uHaze * smoothstep(250., 1500., vCityD));
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'city-' + kind;
    return m;
  }
  // for things that never drop to an outline: trees, and the site's own shadow
  function always(m) {
    const base = m.onBeforeCompile;
    m.onBeforeCompile = sh => { base(sh); sh.vertexShader = sh.vertexShader.replace('texelFetch(uVis, ivec2(int(aB + .5), 0), 0).r', '1.'); };
    m.customProgramCacheKey = () => 'city-always';
    return m;
  }
  const M = {
    wall: patch(new THREE.MeshLambertMaterial({ clippingPlanes: clip, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), 'wall'),
    poche: patch(new THREE.MeshBasicMaterial({ clippingPlanes: clip, side: THREE.BackSide }), 'solid'),
    edge: patch(new THREE.LineBasicMaterial({ clippingPlanes: clip, transparent: true }), 'line'),
    ground: patch(new THREE.MeshLambertMaterial({ clippingPlanes: clip }), 'flat'),
    side: new THREE.MeshLambertMaterial({ clippingPlanes: clip }),
    gPoche: new THREE.MeshBasicMaterial({ clippingPlanes: clip, side: THREE.BackSide }),
    tree: patch(new THREE.MeshLambertMaterial({ clippingPlanes: clip }), 'solid')
  };
  const geo = (o) => { const g = new THREE.BufferGeometry(); for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], k === 'position' || k === 'normal' ? 3 : k === 'uv' ? 2 : 1)); return g; };

  /* ground ------------------------------------------------------- */
  const { xs, ys } = D, nx = xs.length, ny = ys.length, hz = (i, j) => D.z[j * nx + i] / 10;
  const find = (a, v) => { let i = 0; while (i < a.length - 2 && a[i + 1] <= v) i++; return i; };
  const groundAt = (x, y) => {
    const i = find(xs, x), j = find(ys, y), u = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), v = Math.min(1, Math.max(0, (y - ys[j]) / (ys[j + 1] - ys[j])));
    return (hz(i, j) * (1 - u) + hz(i + 1, j) * u) * (1 - v) + (hz(i, j + 1) * (1 - u) + hz(i + 1, j + 1) * u) * v;
  };
  const [HX0, HY0, HX1, HY1] = hole, BOT = -80, PIT = -16.02;
  {
    const P = [], uv = [], S = [];
    const v = (x, y, z) => { P.push(x - CX, z, -(y - CY)); uv.push((x - RX0) / (RX1 - RX0), (y - RY0) / (RY1 - RY0)); };
    const s = (x, y, z) => S.push(x - CX, z, -(y - CY));
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const x0 = xs[i], x1 = xs[i + 1], y0 = ys[j], y1 = ys[j + 1];
      if (x0 >= HX0 && x1 <= HX1 && y0 >= HY0 && y1 <= HY1) continue;
      const a = hz(i, j), b = hz(i + 1, j), c = hz(i + 1, j + 1), d = hz(i, j + 1);
      v(x0, y0, a); v(x1, y0, b); v(x1, y1, c); v(x0, y0, a); v(x1, y1, c); v(x0, y1, d);
    }
    corner.forEach(([x, y]) => v(x, y, -.2));                             // the pavement at the chamfered basement corner
    const quad = (a, b, za, zb, bot) => { s(...a, bot); s(...b, bot); s(...b, zb); s(...a, bot); s(...b, zb); s(...a, za); };
    for (let i = 0; i < nx - 1; i++) {
      quad([xs[i], ys[0]], [xs[i + 1], ys[0]], hz(i, 0), hz(i + 1, 0), BOT);
      quad([xs[i + 1], ys[ny - 1]], [xs[i], ys[ny - 1]], hz(i + 1, ny - 1), hz(i, ny - 1), BOT);
    }
    for (let j = 0; j < ny - 1; j++) {
      quad([xs[0], ys[j + 1]], [xs[0], ys[j]], hz(0, j + 1), hz(0, j), BOT);
      quad([xs[nx - 1], ys[j]], [xs[nx - 1], ys[j + 1]], hz(nx - 1, j), hz(nx - 1, j + 1), BOT);
    }
    // the pit the basement sits in, so a section through the ground reads as solid earth
    quad([HX1, HY0], [HX0, HY0], -.2, -.2, PIT); quad([HX0, HY1], [HX1, HY1], -.2, -.2, PIT);
    quad([HX0, HY0], [HX0, HY1], -.2, -.2, PIT); quad([HX1, HY1], [HX1, HY0], -.2, -.2, PIT);
    s(HX0, HY0, PIT); s(HX1, HY0, PIT); s(HX1, HY1, PIT); s(HX0, HY0, PIT); s(HX1, HY1, PIT); s(HX0, HY1, PIT);
    s(RX0, RY0, BOT); s(RX1, RY1, BOT); s(RX1, RY0, BOT); s(RX0, RY0, BOT); s(RX0, RY1, BOT); s(RX1, RY1, BOT);
    // ground vertices borrow the building attributes: always standing, never lowered
    const top = geo({ position: P, uv }); top.computeVertexNormals();
    const side = geo({ position: S }); side.computeVertexNormals();
    const all = geo({ position: [...P, ...S] });
    M.ground.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying float vCityD;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCityD = distance(transformed, cameraPosition);');
      sh.fragmentShader = 'varying float vCityD; uniform float uHaze; uniform vec3 uBg;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uBg, uHaze * smoothstep(250., 1500., vCityD));\n#include <opaque_fragment>');
    };
    const land = new THREE.Mesh(top, M.ground); land.receiveShadow = true;
    group.add(land, new THREE.Mesh(side, M.side));
    const gp = new THREE.Mesh(all, M.gPoche); gp.userData.poche = true; group.add(gp);
  }

  /* cut earth: a fill along each active cut, from the ground's profile down to the base */
  const caps = [0, 1, 2].map(i => {
    const n = 130, g = new THREE.BufferGeometry(), ix = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let k = 0; k < n - 1; k++) ix.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, clippingPlanes: clip.filter((_, k) => k !== i) }));
    m.frustumCulled = false; m.visible = false; group.add(m);
    return { m, n };
  });
  function cap(i, on, x, y, dx, dy) {              // a line through (x, y) heading (dx, dy)
    const { m, n } = caps[i]; m.visible = on; if (!on) return;
    let t0 = -1e9, t1 = 1e9;
    for (const [p, d, lo, hi] of [[x, dx, RX0, RX1], [y, dy, RY0, RY1]]) if (Math.abs(d) > 1e-6) { const a = (lo - p) / d, b = (hi - p) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t1 <= t0) { m.visible = false; return; }
    const inPit = t => { const X = x + dx * t, Y = y + dy * t; return X > HX0 && X < HX1 && Y > HY0 && Y < HY1; };
    const ts = Array.from({ length: n - 4 }, (_, k) => t0 + (t1 - t0) * k / (n - 5));
    // square shoulders where the line enters and leaves the basement
    const edges = [];
    for (const [p, d, lo, hi] of [[x, dx, HX0, HX1], [y, dy, HY0, HY1]]) if (Math.abs(d) > 1e-6) for (const v of [lo, hi]) { const t = (v - p) / d; if (t > t0 && t < t1 && inPit(t - .05) !== inPit(t + .05)) edges.push(t - .02, t + .02); }
    while (edges.length < 4) edges.push(t1);
    ts.push(...edges.slice(0, 4)); ts.sort((a, b) => a - b);
    const A = m.geometry.attributes.position;
    ts.forEach((t, k) => { const X = x + dx * t, Y = y + dy * t, h = inPit(t) ? PIT : groundAt(X, Y); A.setXYZ(2 * k, X - CX, h, -(Y - CY)); A.setXYZ(2 * k + 1, X - CX, BOT, -(Y - CY)); });
    A.needsUpdate = true;
  }

  /* streets, crossings, cable car tracks, parks: drawn once per theme onto the ground */
  const maps = {}, small = Math.min(innerWidth, innerHeight) < 600;
  function streetMap(k) {
    if (maps[k]) return maps[k];
    const t = THEME[k], px = small ? 2048 : 4096, c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), sc = px / (RX1 - RX0), X = v => (v / 2 - RX0) * sc, Y = v => (v / 2 - RY0) * sc;
    const path = a => { g.beginPath(); for (let i = 0; i < a.length; i += 2) g[i ? 'lineTo' : 'moveTo'](X(a[i]), Y(a[i + 1])); };
    g.fillStyle = t.ground; g.fillRect(0, 0, px, px);
    g.fillStyle = t.park; D.parks.forEach(r => { path(r[0]); g.fill(); });
    g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = t.road;
    D.roads.forEach(([w, a]) => { path(a); g.lineWidth = w * sc; g.stroke(); });
    g.lineCap = 'butt'; g.strokeStyle = t.line; g.lineWidth = 9 * sc; g.setLineDash([2 * sc, 2.6 * sc]);
    D.cross.forEach(a => { path(a); g.stroke(); });
    g.setLineDash([]); g.strokeStyle = t.rail; g.lineWidth = 1 * sc;
    D.rail.forEach(a => { path(a); g.stroke(); });
    const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.flipY = false; m.anisotropy = 8;
    return maps[k] = m;
  }

  /* buildings ---------------------------------------------------- */
  const info = [];
  {
    const P = [], NN = [], B = [], G = [], F = [], E = [], EB = [], EG = [];
    D.b.forEach((b, bi) => {
      let z0 = b.g - 14, pts = [];                                       // foundations run below the slope
      b.t.forEach(([z1, ...polys], ti) => {
        polys.forEach(rings => {
          const R = rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 2, r[i + 1] / 2)); return o; });
          if (!ti) pts.push(...R[0].map(p => [p.x, p.y]));
          R.forEach((ring, ri) => {
            if (THREE.ShapeUtils.area(ring) < 0 === (ri === 0)) ring.reverse();   // outer ring counter-clockwise in plan
            const n = ring.length; let u = 0;
            for (let i = 0; i < n; i++) {
              const a = ring[i], c = ring[(i + 1) % n], p = ring[(i + n - 1) % n], L = a.distanceTo(c) || 1, nX = (c.y - a.y) / L, nY = -(c.x - a.x) / L;
              for (const [q, z, uu] of [[a, z0, u], [c, z0, u + L], [c, z1, u + L], [a, z0, u], [c, z1, u + L], [a, z1, u]]) { P.push(q.x - CX, z, -(q.y - CY)); NN.push(nX, 0, -nY); B.push(bi); G.push(b.g); F.push(uu); }
              u += L;
              const ln = (x0, y0, h0, x1, y1, h1) => { E.push(x0 - CX, h0, -(y0 - CY), x1 - CX, h1, -(y1 - CY)); EB.push(bi, bi); EG.push(b.g, b.g); };
              ln(a.x, a.y, z1, c.x, c.y, z1);
              const t = (a.x - p.x) * (c.y - a.y) - (a.y - p.y) * (c.x - a.x), l2 = a.distanceTo(p) * L;
              if (Math.abs(t) > .42 * l2) ln(a.x, a.y, Math.max(z0, b.g), a.x, a.y, z1);
            }
          });
          const flat = R.flat();
          for (const [a, c, d] of THREE.ShapeUtils.triangulateShape(R[0], R.slice(1))) {
            for (const i of [a, c, d]) { P.push(flat[i].x - CX, z1, -(flat[i].y - CY)); NN.push(0, 1, 0); B.push(bi); G.push(b.g); F.push(-1); }
          }
        });
        z0 = z1;
      });
      info.push({ pts, top: z0, g: b.g });
    });
    const solid = geo({ position: P, normal: NN, aB: B, aG: G, aU: F });
    const depth = patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'solid');
    const mesh = new THREE.Mesh(solid, M.wall), cap = new THREE.Mesh(solid, M.poche); cap.userData.poche = true;
    const lines = new THREE.LineSegments(geo({ position: E, aB: EB, aG: EG }), M.edge);
    mesh.frustumCulled = cap.frustumCulled = lines.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth;
    group.add(mesh, cap, lines);
    // the site's own building throws a shadow too, without being drawn here
    const sh = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x - CX, y - CY))), { depth: height, bevelEnabled: false }); sh.rotateX(-Math.PI / 2);
    const n = sh.attributes.position.count; sh.setAttribute('aB', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); sh.setAttribute('aG', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
    const ghost = new THREE.Mesh(sh, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    ghost.castShadow = true; ghost.customDepthMaterial = always(patch(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), 'solid')); group.add(ghost);
  }

  /* trees: crown and trunk, sized from the scan */
  {
    const crown = new THREE.IcosahedronGeometry(1, 1), n = D.trees.length;
    const P = [], NN = [], B = [], G = [], p = crown.attributes.position, q = crown.attributes.normal;
    const cyl = new THREE.CylinderGeometry(.5, .7, 1, 5).toNonIndexed(), cp = cyl.attributes.position, cn = cyl.attributes.normal;
    D.trees.forEach(([x, y, h, r]) => {
      const g = groundAt(x, y), hh = Math.min(r * 1.15, h * .42), c = W(x, y, g + h - hh);
      for (let i = 0; i < p.count; i++) { P.push(c.x + p.getX(i) * r, c.y + p.getY(i) * hh, c.z + p.getZ(i) * r); NN.push(q.getX(i), q.getY(i), q.getZ(i)); B.push(0); G.push(g); }
      for (let i = 0; i < cp.count; i++) { P.push(c.x + cp.getX(i), g + (cp.getY(i) + .5) * (h - hh), c.z + cp.getZ(i)); NN.push(cn.getX(i), cn.getY(i), cn.getZ(i)); B.push(0); G.push(g); }
    });
    // trees do not follow a building's texel
    const m = new THREE.Mesh(geo({ position: P, normal: NN, aB: B, aG: G }), always(M.tree)); m.castShadow = true; m.customDepthMaterial = always(patch(new THREE.MeshDepthMaterial(), 'solid')); m.frustumCulled = false; group.add(m);
  }

  /* who stands between the camera and the site ------------------- */
  const SITE = [[0, 0], [216, 0], [216, 111], [0, 111]];
  function sightlines(S, pov) {
    const az = S.azim * Math.PI / 180, ax = Math.sin(az), ay = -Math.cos(az), tan = Math.tan(Math.max(0, S.elev) * Math.PI / 180);
    const span = pts => { let a0 = 1e9, a1 = -1e9, l0 = 1e9, l1 = -1e9; for (const [x, y] of pts) { const a = x * ax + y * ay, l = x * ay - y * ax; a0 = Math.min(a0, a); a1 = Math.max(a1, a); l0 = Math.min(l0, l); l1 = Math.max(l1, l); } return [a0, a1, l0, l1]; };
    const s = span(SITE), mid = (s[0] + s[1]) / 2;
    info.forEach((b, i) => {
      let v = 1;
      if (!pov && S.elev < 85) {
        const q = span(b.pts), run = Math.max(0, q[0] - s[1]);
        if (q[1] > mid && q[0] > s[0] + 6 && q[3] > s[2] + 4 && q[2] < s[3] - 4 && Math.min(b.top, b.g + U.uCut.value) > run * tan + 4) v = 0;
      }
      goal[i] = v;
    });
    // near level views: slice the foreground away at the middle of the street
    const low = !pov && S.elev < 14;
    front.normal.set(-ax, 0, ay); front.constant = low ? s[1] + 38 - (CX * ax + CY * ay) : 1e6;
    return low;
  }

  /* one shadow map, redrawn only when the city or the cut changes; nothing outside this layer takes a shadow */
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  Object.assign(sun.shadow.camera, { left: -2000, right: 2000, top: 1950, bottom: -1950, near: 200, far: 6000 }); sun.shadow.camera.updateProjectionMatrix();
  const sm = Math.min(small ? 2048 : 4096, renderer.capabilities.maxTextureSize); sun.shadow.mapSize.set(sm, sm); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1.2; sun.shadow.radius = 2;
  let lastCut = null;

  let on = 0, target = 0, poche = false, apart = false;
  const shown = () => { group.visible = on > .004 && !apart; sun.castShadow = group.visible; renderer.shadowMap.needsUpdate = true; };
  return {
    group, groundAt, labels: D.labels,
    show(v) { target = v ? 1 : 0; },
    get on() { return target > 0; },
    sunMoved() { renderer.shadowMap.needsUpdate = true; },
    standing: i => i == null || goal[i] > 0,
    theme(mode, bg) {
      const t = THEME[mode];
      M.wall.color.set(t.wall); M.edge.color.set(t.edge); M.edge.opacity = t.edgeA; M.poche.color.set(t.poche); M.gPoche.color.set(t.poche); caps.forEach(c => c.m.material.color.set(t.poche)); M.side.color.set(t.ground); M.tree.color.set(t.tree);
      M.ground.map = streetMap(mode); M.ground.needsUpdate = true;
      U.uWin.value.set(t.win); U.uWinA.value = t.winA; U.uLit.value = t.lit; U.uBg.value.set(bg);
    },
    /* called whenever the pose changes */
    pose(S, pov) {
      const t = Math.max(0, (S.cutZ - 82) / 8);
      U.uCut.value = pov || S.cutZ >= 90 ? 2000 : Math.max(1, S.cutZ) + t * t * 700;
      if (lastCut !== U.uCut.value) { lastCut = U.uCut.value; renderer.shadowMap.needsUpdate = true; }
      U.uHaze.value = pov ? 1 : 0;
      const low = sightlines(S, pov);
      poche = S.xOn > .5 || S.yOn > .5 || low;
      group.children.forEach(o => { if (o.userData.poche) o.visible = poche; });
      cap(0, S.xOn > .5, S.cutX, 0, 0, 1);
      cap(1, S.yOn > .5, 0, S.cutY, 1, 0);
      const f = front.normal, k = front.constant;                         // plane: f.x (x - CX) - f.z (y - CY) + k = 0
      cap(2, low, CX - f.x * k, CY + f.z * k, f.z, f.x);
      apart = S.explode > .03 && !pov; shown();                          // the exploded model needs the air
    },
    /* one animation step; true while something is still moving */
    step(dt) {
      let moving = false;
      if (on !== target) { on += Math.sign(target - on) * Math.min(Math.abs(target - on), dt / .9); moving = true; shown(); }
      U.uGrow.value = 1 - Math.pow(1 - on, 3);
      for (let i = 0; i < N; i++) if (vis[i] !== goal[i]) { const d = goal[i] - vis[i]; vis[i] = Math.abs(d) < .01 ? goal[i] : vis[i] + d * Math.min(1, dt * 9); moving = true; }
      if (moving) tex.needsUpdate = renderer.shadowMap.needsUpdate = true;
      return moving;
    }
  };
}
