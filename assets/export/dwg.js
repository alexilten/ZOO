/* DWG, 2018 format, written with acad-ts (vendor/acad-ts, MIT). Units: inches, set in the file. */
import { bulges, cadModel } from './plan.js';

const IN = 12;
async function start(layers) {
  const A = await import('../../vendor/acad-ts/acad-ts.min.js'), doc = new A.CadDocument(A.ACadVersion.AC1032), L = {};
  doc.header.insUnits = 1; doc.header.measurementUnits = 0;
  for (const l of layers) { const x = new A.Layer(l.name); x.color = new A.Color(l.color); doc.layers.add(x); L[l.name] = x; }
  return {
    A, xyz: (x, y, z = 0) => new A.XYZ(x * IN, y * IN, z * IN),
    add(layer, e) { e.layer = L[layer]; doc.modelSpace.entities.add(e); },
    done: () => new Uint8Array(A.DwgWriter.writeToBuffer(doc))
  };
}

export async function planToDwg(plan) {
  const { A, xyz, add, done } = await start(plan.layers);
  for (const { loop, layer } of plan.loops) {
    const e = new A.LwPolyline(bulges(loop).map(({ p, bulge }) => { const v = new A.LwPolylineVertex(new A.XY(p[0] * IN, p[1] * IN)); v.bulge = bulge; return v; }));
    e.isClosed = true; add(layer, e);
  }
  for (const { a, b, layer } of plan.lines) { const e = new A.Line(); e.startPoint = xyz(a[0], a[1]); e.endPoint = xyz(b[0], b[1]); add(layer, e); }
  for (const t of plan.texts) {
    const e = new A.TextEntity(t.s); e.height = t.h * IN; e.insertPoint = xyz(t.x, t.y);
    e.horizontalAlignment = A.TextHorizontalAlignment.Center; e.alignmentPoint = xyz(t.x, t.y); add(t.layer, e);
  }
  return done();
}

export async function modelToDwg(parts) {
  const { layers, meshes, lines } = cadModel(parts), { A, xyz, add, done } = await start(layers);
  for (const { layer, verts, list } of meshes) {
    const P = verts.map(v => xyz(...v));
    for (const { ids, hidden: h } of list) {
      const e = new A.Face3D(), tri = ids.length === 3;
      [e.firstCorner, e.secondCorner, e.thirdCorner, e.fourthCorner] = [P[ids[0]], P[ids[1]], P[ids[2]], P[ids[tri ? 2 : 3]]];
      e.flags = (h[0] ? 1 : 0) | (h[1] ? 2 : 0) | (tri ? 4 | (h[2] ? 8 : 0) : (h[2] ? 4 : 0) | (h[3] ? 8 : 0));     // a triangle repeats its third corner
      add(layer, e);
    }
  }
  for (const { layer, a, b } of lines) { const e = new A.Line(); e.startPoint = xyz(...a); e.endPoint = xyz(...b); add(layer, e); }
  return done();
}
