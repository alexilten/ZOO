/* Rhino .3dm, written with McNeel's own openNURBS (vendor/rhino3dm). Units: feet.
   Every solid is a closed NURBS polysurface; curved walls and the oval stair are exact arcs, not facets. */
import { LAYERS, LEVEL_NAMES, start, end } from '../solids.js';

const load = async () => (await import('../../vendor/rhino3dm/rhino3dm.module.min.js')).default();
const rgb = hex => ({ r: parseInt(hex.slice(1, 3), 16), g: parseInt(hex.slice(3, 5), 16), b: parseInt(hex.slice(5, 7), 16), a: 255 });

export async function write3dm(parts, B, info, loader = load) {
  const R = await loader(), doc = new R.File3dm();
  const pt = (x, y, z = 0) => new R.Point3d(x, y, z);
  doc.settings.modelUnitSystem = R.UnitSystem.Feet;
  doc.settings.modelAbsoluteTolerance = .001;
  doc.settings.modelAngleToleranceDegrees = 1;
  doc.applicationName = 'NUZOO Explorer';
  doc.startSectionComments = info.note;

  // Quadratic rational curve through control points [x, y, z, weight], clamped, one span per pair
  function nurbs(cv) {
    const n = (cv.length - 1) / 2, c = new R.NurbsCurve(3, true, 3, cv.length);
    cv.forEach(([x, y, z, w], i) => c.points.setPoint(i, x * w, y * w, z * w, w));   // openNURBS takes weighted coordinates here
    for (let i = 0; i <= n; i++) { c.knots.set(2 * i, i); c.knots.set(2 * i + 1, i); }
    return c;
  }
  const curve = (loop, z = 0) => {
    const s0 = loop[0], whole = loop.every(s => s.t === 'A' && s.c[0] === s0.c[0] && s.c[1] === s0.c[1] && s.rx === s0.rx && s.ry === s0.ry) && s0.rx === s0.ry
      && Math.abs(Math.abs(loop.reduce((t, s) => t + s.a1 - s.a0, 0)) - 2 * Math.PI) < 1e-9;
    if (whole) {                                          // a whole circle (a pipe, a post): one closed curve, so no seams to misjudge
      const g = Math.sign(s0.a1 - s0.a0), w = Math.SQRT1_2;
      return nurbs(Array.from({ length: 9 }, (_, i) => {
        const a = s0.a0 + g * i * Math.PI / 4, k = i % 2 ? 1 / w : 1;
        return i === 8 ? [s0.c[0] + s0.rx * Math.cos(s0.a0), s0.c[1] + s0.ry * Math.sin(s0.a0), z, 1] : [s0.c[0] + s0.rx * k * Math.cos(a), s0.c[1] + s0.ry * k * Math.sin(a), z, i % 2 ? w : 1];
      }));
    }
    const pc = new R.PolyCurve();
    loop.forEach((s, j) => {
      if (s.t === 'L') { pc.append(new R.Line(pt(s.a[0], s.a[1], z), pt(s.b[0], s.b[1], z))); return; }
      const n = Math.ceil(Math.abs(s.a1 - s.a0) / (Math.PI / 2) - 1e-9), d = (s.a1 - s.a0) / n, w = Math.cos(d / 2);
      const from = end(loop.at(j - 1)), to = start(loop[(j + 1) % loop.length]);      // meet the neighbours exactly, to the last bit
      pc.append(nurbs(Array.from({ length: 2 * n + 1 }, (_, i) => {
        if (i === 0) return [...from, z, 1];
        if (i === 2 * n) return [...to, z, 1];
        const a = s.a0 + d * i / 2, k = i % 2 ? 1 / w : 1;
        return [s.c[0] + s.rx * k * Math.cos(a), s.c[1] + s.ry * k * Math.sin(a), z, i % 2 ? w : 1];
      })));
    });
    return pc;
  };

  // Layers: Basement, Ground, Floors above, each with its own sublayers
  const layers = {}, parents = {};
  function layer(level, key) {
    const id = level + key;
    if (id in layers) return layers[id];
    if (!parents[level]) parents[level] = doc.layers.findIndex(doc.layers.addLayer(LEVEL_NAMES[level], rgb('#1d1d1f'))).id;
    return layers[id] = doc.layers.addLayer(LAYERS[key].name, rgb(LAYERS[key].color), parents[level]);
  }
  function add(geometry, p, { color, text } = {}) {
    const a = new R.ObjectAttributes();
    a.layerIndex = layer(p.level, p.layer); a.name = p.name;
    if (color) { a.colorSource = R.ObjectColorSource.ColorFromObject; a.objectColor = rgb(color); }
    Object.entries(text || {}).forEach(([k, v]) => v !== '' && v != null && a.setUserString(k, String(v)));
    doc.objects.add(geometry, a);
  }

  for (const p of parts) {
    if (p.kind === 'prism') {
      // built upright, then moved into place (and into its own frame, when it has one). openNURBS misjudges small
      // round profiles that pass close to the plane's origin, so a part that fails is tried again about its own centre
      const ends = p.outer.map(start), mid = [0, 1].map(k => (Math.min(...ends.map(q => q[k])) + Math.max(...ends.map(q => q[k]))) / 2);
      const make = ([ox, oy]) => {
        const move = l => ox || oy ? l.map(s => s.t === 'L' ? { ...s, a: [s.a[0] - ox, s.a[1] - oy], b: [s.b[0] - ox, s.b[1] - oy] } : { ...s, c: [s.c[0] - ox, s.c[1] - oy] }) : l;
        const e = R.Extrusion.create(curve(move(p.outer)), R.Plane.createFromNormal(pt(0, 0, 0), new R.Vector3d(0, 0, 1)), p.z1 - p.z0, true);
        p.holes.forEach(h => { if (!e.addInnerProfile(curve(move(h)))) throw new Error(`Rhino export: opening failed in ${p.name}`); });
        const brep = e.toBrep(true);
        if (!brep) return brep;
        const t = new R.Transform(1), { o, x, y, z } = p.xf || { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
        [x, y, z].forEach((v, j) => v.forEach((c, i) => { t[`M${i}${j}`] = c; }));
        [0, 1, 2].forEach(i => { t[`M${i}3`] = o[i] + ox * x[i] + oy * y[i] + p.z0 * z[i]; });
        brep.transform(t);
        return brep;
      };
      let brep = make([0, 0]);
      if (!brep || !brep.isSolid || !brep.isValid) brep = make(mid);
      if (!brep || !brep.isSolid || !brep.isValid) throw new Error(`Rhino export: ${p.name} is not a closed solid`);
      add(brep, p);
    } else if (p.kind === 'dome') {
      const [x, y] = p.c, w = Math.SQRT1_2, top = p.z0 + p.h;
      const s = R.RevSurface.create(nurbs([[x + p.r, y, p.z0, 1], [x + p.r, y, top, w], [x, y, top, 1]]), new R.Line(pt(x, y, 0), pt(x, y, 1)));
      add(R.Brep.createFromRevSurface(s, false, false), p);
    } else if (p.kind === 'curve') {
      const pc = new R.PolyCurve();
      p.pts.slice(1).forEach((q, i) => pc.append(new R.Line(pt(...p.pts[i]), pt(...q))));
      add(pc, p);
      if (p.label) add(new R.TextDot(p.label, pt(...p.pts[0])), p);
    } else if (p.kind === 'room') {
      const z = p.zone, color = B.cats[z.cat].color;
      const text = { Room: z.id, Name: z.name, 'Net sf (schedule)': z.area, Ceiling: z.ceil, Occupants: z.occ, Program: B.cats[z.cat].name, Day: z.day, 'After Dark': z.night, Tech: z.tech, 'Field verify': z.verify };
      (p.pieces || [p]).forEach(q => add(curve(q.loop, q.z0), p, { color, text }));
      const xs = p.loop.map(s => s.t === 'L' ? s.a : [s.c[0] + s.rx * Math.cos(s.a0), s.c[1] + s.ry * Math.sin(s.a0)]);
      const at = z.eye ? z.eye.at : [0, 1].map(i => xs.reduce((t, q) => t + q[i], 0) / xs.length);
      add(new R.TextDot(`${z.id} ${z.name}`, pt(at[0], at[1], p.z0)), p, { color });
    }
  }
  const o = new R.File3dmWriteOptions(); o.version = 7;      // opens in Rhino 7 and later
  return doc.toByteArray(o);
}
