/* ------------------------------------------------------------------
   Site photos inside the model. Each 360 photo stands at the spot where
   it was taken, turned to match the building, so it can fade in and out
   over the model. model.js owns the camera; this file owns the photo
   sphere, its textures and the floor markers.
------------------------------------------------------------------- */
import * as THREE from 'three';

const D2R = Math.PI / 180, REACH = 48;

export function createPhotoLayer({ site, base, scene, groups, W, Lv, floorAt = (g) => Lv[g].ff, mat, maxTexture }) {
  const list = site.photos, byId = new Map(list.map(p => [p.id, p]));
  const levelOf = p => p.rooms[0][0];

  /* floor markers: a ring where the camera stood */
  const ringGeo = new THREE.RingGeometry(1.75, 2.5, 40).rotateX(-Math.PI / 2);
  const dotGeo = new THREE.CircleGeometry(1.75, 40).rotateX(-Math.PI / 2);
  const pins = [], byMesh = new Map();
  list.filter(p => p.at).forEach(p => {
    const g = levelOf(p), opt = { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 };
    const ring = new THREE.Mesh(ringGeo, mat(g, 'basic', { role: 'pin', ...opt }));
    const dot = new THREE.Mesh(dotGeo, mat(g, 'basic', { role: 'pinDot', ...opt }));
    const pin = { p, g, ring, dot };
    [ring, dot].forEach(m => { m.position.copy(W(p.at[0], p.at[1], floorAt(g, ...p.at) + .3)); m.renderOrder = 4; groups[g].add(m); byMesh.set(m, pin); });
    pins.push(pin);
  });

  /* the sphere */
  const geo = new THREE.SphereGeometry(60, 96, 64); geo.scale(-1, 1, 1);
  const ball = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  ball.renderOrder = 10; ball.visible = false; ball.frustumCulled = false; scene.add(ball);

  /* textures: small file first, then the large one if there is one */
  const loader = new THREE.TextureLoader(), cache = new Map();
  const fetchTex = url => {
    if (!cache.has(url)) {
      const job = loader.loadAsync(url).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; });
      job.catch(() => cache.delete(url));
      cache.set(url, job);
      while (cache.size > 6) {                     // forget the oldest, unless it is on screen
        const old = [...cache.keys()].find(k => k !== url && k !== shownUrl); if (!old) break;
        cache.get(old).then(t => t.dispose(), () => {}); cache.delete(old);
      }
    }
    return cache.get(url);
  };
  const url = (p, w) => `${base}${site.base}${w}/${p.id}.webp`;

  let shot = null, shownUrl = '', blend = 1, fade = 0, want = 0, on = true, moving = false;

  function near(pov) {                             // markers you could walk to from here
    return pins.filter(n => n.p !== shot && n.g === levelOf(shot) && shot.at && Math.hypot(n.p.at[0] - pov.x, n.p.at[1] - pov.y) < REACH);
  }
  function style() {
    const over = !!shot;
    const reach = over && shot.at && !moving ? new Set(near({ x: shot.at[0], y: shot.at[1] })) : null;
    pins.forEach(n => [n.ring, n.dot].forEach(m => {
      m.visible = on && (over ? !!reach && reach.has(n) : true);
      m.material.depthTest = !over; m.renderOrder = over ? 11 : 4;
    }));
  }

  return {
    get shot() { return shot; }, get blend() { return blend; }, get covers() { return !!shot && fade * blend > .5; },
    byId, pins, levelOf, meshes: () => pins.flatMap(n => n.ring.visible ? [n.ring, n.dot] : []), pinOf: m => byMesh.get(m),
    get on() { return on; }, setOn(v) { on = v; style(); },
    setBlend(v) { blend = v; },
    leave() { shot = null; want = 0; moving = false; style(); },
    move(p) { shot = p; want = 0; moving = true; style(); },         // fade out, walk in the model
    async arrive(p) {                                                  // then fade the next photo in
      const small = url(p, site.width);
      let t; try { t = await fetchTex(small); } catch { return false; }
      if (shot !== p) return true;
      const put = (tex, u) => { ball.material.map = tex; ball.material.needsUpdate = true; shownUrl = u; };
      put(t, small);
      const g = levelOf(p), at = p.at || [80, 122];
      ball.position.copy(W(at[0], at[1], (p.at ? floorAt(g, ...at) : Lv[g].ff) + site.eye));
      ball.rotation.y = -((p.north ?? 270) - 270) * D2R;             // the middle of a panorama faces x = -1, west
      moving = false; want = 1; style();
      if (site.hi > site.width && maxTexture >= site.hi) fetchTex(url(p, site.hi)).then(big => { if (shot === p) { put(big, url(p, site.hi)); want = 1; } }, () => {});
      return true;
    },
    preload(p) { fetchTex(url(p, site.width)).catch(() => {}); },
    // the marker closest to a direction, for walking with the keys
    toward(pov, yaw) {
      let best = null, score = 1e9;
      near(pov).forEach(n => {
        const dx = n.p.at[0] - pov.x, dy = n.p.at[1] - pov.y, d = Math.hypot(dx, dy);
        const off = Math.abs(((Math.atan2(dx, dy) / D2R - yaw) % 360 + 540) % 360 - 180);
        if (off < 50 && d + off * .6 < score) { score = d + off * .6; best = n.p; }
      });
      return best;
    },
    step(dt) {                                      // true while something is still changing
      const v = want > fade ? Math.min(want, fade + dt / .5) : Math.max(want, fade - dt / .28);
      const op = v * v * (3 - 2 * v) * blend, busy = v !== fade || op !== ball.material.opacity;
      fade = v; ball.material.opacity = op; ball.visible = op > .002;
      return busy;
    }
  };
}
