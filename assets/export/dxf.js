/* DXF for AutoCAD and anything that reads it. Written as R12, the version every CAD program opens.
   R12 carries no unit, so everything is in inches, the US architectural default. */
import { bulges, cadModel } from './plan.js';

const IN = 12, n = v => String(+(v * IN).toFixed(6));

function drawing(layers, entities, box) {
  const ltypes = [['CONTINUOUS', 'Solid', []], ['DASHED', '__ __ __', [12, -6]], ['CENTER', '____ _ ____', [24, -6, 6, -6]]];
  return [
    '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n9\n$INSBASE\n10\n0.0\n20\n0.0\n30\n0.0',
    `9\n$EXTMIN\n10\n${n(box[0])}\n20\n${n(box[1])}\n30\n0.0\n9\n$EXTMAX\n10\n${n(box[2])}\n20\n${n(box[3])}\n30\n0.0\n9\n$LTSCALE\n40\n1.0\n0\nENDSEC`,
    `0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLTYPE\n70\n${ltypes.length}`,
    ...ltypes.map(([name, d, p]) => `0\nLTYPE\n2\n${name}\n70\n0\n3\n${d}\n72\n65\n73\n${p.length}\n40\n${p.reduce((t, x) => t + Math.abs(x), 0)}.0${p.map(x => `\n49\n${x}.0`).join('')}`),
    `0\nENDTAB\n0\nTABLE\n2\nLAYER\n70\n${layers.length + 1}\n0\nLAYER\n2\n0\n70\n0\n62\n7\n6\nCONTINUOUS`,
    ...layers.map(l => `0\nLAYER\n2\n${l.name}\n70\n0\n62\n${l.color}\n6\n${l.dash || 'CONTINUOUS'}`),
    '0\nENDTAB\n0\nTABLE\n2\nSTYLE\n70\n1\n0\nSTYLE\n2\nSTANDARD\n70\n0\n40\n0.0\n41\n1.0\n50\n0.0\n71\n0\n42\n1.0\n3\ntxt\n4\n\n0\nENDTAB\n0\nENDSEC',
    '0\nSECTION\n2\nBLOCKS\n0\nENDSEC\n0\nSECTION\n2\nENTITIES', ...entities, '0\nENDSEC\n0\nEOF\n'
  ].join('\n');
}

/** A floor plan from plan.js: closed outlines, true arcs, room names and areas, the column grid. */
export function writePlan(plan) {
  const out = [];
  for (const { loop, layer } of plan.loops) {
    out.push(`0\nPOLYLINE\n8\n${layer}\n66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n1`);
    for (const { p, bulge } of bulges(loop)) out.push(`0\nVERTEX\n8\n${layer}\n10\n${n(p[0])}\n20\n${n(p[1])}\n30\n0.0\n42\n${bulge}`);
    out.push(`0\nSEQEND\n8\n${layer}`);
  }
  for (const { a, b, layer } of plan.lines) out.push(`0\nLINE\n8\n${layer}\n10\n${n(a[0])}\n20\n${n(a[1])}\n30\n0.0\n11\n${n(b[0])}\n21\n${n(b[1])}\n31\n0.0`);
  for (const t of plan.texts) out.push(`0\nTEXT\n8\n${t.layer}\n10\n${n(t.x)}\n20\n${n(t.y)}\n30\n0.0\n40\n${n(t.h)}\n1\n${t.s}\n72\n1\n11\n${n(t.x)}\n21\n${n(t.y)}\n31\n0.0`);
  return drawing(plan.layers.map(l => ({ ...l, dash: l.dash && l.dash.toUpperCase() })), out, plan.box);
}

/** The model as polyface meshes, one per part. Edges inside a flat or smoothly curved surface are hidden. */
export function writeDxf3d(parts) {
  const { layers, meshes, lines } = cadModel(parts), out = [], at = (code, v) => v.map((x, i) => `\n${code + i * 10}\n${n(x)}`).join('');
  for (const { layer, verts, list } of meshes) {
    out.push(`0\nPOLYLINE\n8\n${layer}\n66\n1\n10\n0.0\n20\n0.0\n30\n0.0\n70\n64\n71\n${verts.length}\n72\n${list.length}`);
    for (const v of verts) out.push(`0\nVERTEX\n8\n${layer}${at(10, v)}\n70\n192`);
    for (const { ids, hidden } of list) out.push(`0\nVERTEX\n8\n${layer}\n10\n0.0\n20\n0.0\n30\n0.0\n70\n128${ids.map((id, i) => `\n${71 + i}\n${hidden[i] ? -(id + 1) : id + 1}`).join('')}`);
    out.push(`0\nSEQEND\n8\n${layer}`);
  }
  for (const { layer, a, b } of lines) out.push(`0\nLINE\n8\n${layer}${at(10, a)}${at(11, b)}`);
  return drawing(layers, out, [-62, -14, 228, 137]);
}
