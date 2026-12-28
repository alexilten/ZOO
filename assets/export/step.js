/* STEP (AP214). Each part is a boundary-representation solid with exact planes, cylinders and elliptical
   walls, named, colored and layered. Units: millimeters. */
import { LAYERS, LEVEL_NAMES, start, place, turn } from '../solids.js';

const MM = 304.8;
const num = v => { const s = String(+v.toFixed(7)); return /[.e]/.test(s) ? s.replace('e', 'E').replace(/^(-?\d+)E/, '$1.E') : s + '.'; };
const str = s => `'${s.replace(/'/g, "''")}'`;

export function writeStep(parts, info) {
  const lines = [], cache = new Map();
  const put = text => { lines.push(text); return '#' + lines.length; };
  const once = text => { if (!cache.has(text)) cache.set(text, put(text)); return cache.get(text); };   // geometry shared between parts
  const pt = (x, y, z) => once(`CARTESIAN_POINT('',(${num(x * MM)},${num(y * MM)},${num(z * MM)}))`);
  const dir = (x, y, z) => once(`DIRECTION('',(${num(x)},${num(y)},${num(z)}))`);
  const frame = (o, axis, ref) => once(`AXIS2_PLACEMENT_3D('',${o},${axis},${ref})`);
  const vec = d => once(`VECTOR('',${d},1.)`);
  const X = dir(1, 0, 0), Z = dir(0, 0, 1), DOWN = dir(0, 0, -1);
  const vertex = p => put(`VERTEX_POINT('',${p})`);
  const edge = (a, b, c, fwd = true) => put(`EDGE_CURVE('',${a},${b},${c},${fwd ? '.T.' : '.F.'})`);
  const face = (loops, surface, fwd = true) => put(`ADVANCED_FACE('',(${loops.map((l, i) => {
    const e = l.map(([id, f]) => put(`ORIENTED_EDGE('',*,*,${id},${f ? '.T.' : '.F.'})`));
    return put(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${put(`EDGE_LOOP('',(${e}))`)},.T.)`);
  })}),${surface},${fwd ? '.T.' : '.F.'})`);

  // A part's own frame: its points and directions carried into the building (upright parts pass through)
  const frameOf = xf => ({ pt: (x, y, z) => pt(...place(xf, [x, y, z])), dir: (x, y, z) => dir(...turn(xf, [x, y, z])) });
  const UPRIGHT = frameOf(null);

  // An axis-aligned ellipse as an entity: STEP wants the longer axis first
  function conic(s, z, F = UPRIGHT) {
    const o = F.pt(s.c[0], s.c[1], z), Zf = F.dir(0, 0, 1);
    if (Math.abs(s.rx - s.ry) < 1e-9) return once(`CIRCLE('',${frame(o, Zf, F.dir(1, 0, 0))},${num(s.rx * MM)})`);
    const wide = s.rx > s.ry;
    return once(`ELLIPSE('',${frame(o, Zf, wide ? F.dir(1, 0, 0) : F.dir(0, 1, 0))},${num(Math.max(s.rx, s.ry) * MM)},${num(Math.min(s.rx, s.ry) * MM)})`);
  }

  function prism(p) {
    const faces = [], top = [], bottom = [], F = frameOf(p.xf), pt = F.pt, dir = F.dir, Z = dir(0, 0, 1), X = dir(1, 0, 0), DOWN = dir(0, 0, -1);
    for (const loop of [p.outer, ...p.holes]) {
      const n = loop.length, P = loop.map(start), lo = P.map(q => vertex(pt(...q, p.z0))), hi = P.map(q => vertex(pt(...q, p.z1)));
      const conicF = (s, z) => conic(s, z, F);
      const curve = (s, i, z) => {
        if (s.t === 'A') return conicF(s, z);
        const q = P[(i + 1) % n], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]);
        return once(`LINE('',${pt(...P[i], z)},${vec(dir((q[0] - P[i][0]) / l, (q[1] - P[i][1]) / l, 0))})`);
      };
      const ccw = s => s.t === 'L' || s.a1 > s.a0;
      const eb = loop.map((s, i) => edge(lo[i], lo[(i + 1) % n], curve(s, i, p.z0), ccw(s))), et = loop.map((s, i) => edge(hi[i], hi[(i + 1) % n], curve(s, i, p.z1), ccw(s)));
      const ev = P.map((q, i) => edge(lo[i], hi[i], once(`LINE('',${pt(...q, p.z0)},${vec(Z)})`)));
      loop.forEach((s, i) => {
        const j = (i + 1) % n, o = pt(...P[i], p.z0); let surface;
        if (s.t === 'L') { const q = P[j], l = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); surface = put(`PLANE('',${frame(o, dir((q[1] - P[i][1]) / l, -(q[0] - P[i][0]) / l, 0), Z)})`); }
        else if (Math.abs(s.rx - s.ry) < 1e-9) surface = put(`CYLINDRICAL_SURFACE('',${frame(pt(...s.c, p.z0), Z, X)},${num(s.rx * MM)})`);
        else surface = put(`SURFACE_OF_LINEAR_EXTRUSION('',${conicF(s, p.z0)},${vec(Z)})`);
        faces.push(face([[[eb[i], 1], [ev[j], 1], [et[i], 0], [ev[i], 0]]], surface, ccw(s)));
      });
      top.push(et.map(e => [e, 1])); bottom.push(eb.map(e => [e, 0]).reverse());
    }
    faces.push(face(top, put(`PLANE('',${frame(pt(0, 0, p.z1), Z, X)})`)), face(bottom, put(`PLANE('',${frame(pt(0, 0, p.z0), DOWN, X)})`)));
    return put(`MANIFOLD_SOLID_BREP(${str(p.name)},${put(`CLOSED_SHELL('',(${faces}))`)})`);
  }

  // Half an ellipsoid as a surface of revolution, in two halves that meet at the crown
  function dome(p) {
    const [x, y] = p.c, o = pt(x, y, p.z0), a = vertex(pt(x + p.r, y, p.z0)), b = vertex(pt(x - p.r, y, p.z0)), t = vertex(pt(x, y, p.z0 + p.h));
    const rim = once(`CIRCLE('',${frame(o, Z, X)},${num(p.r * MM)})`);
    const arch = (ref, axis) => once(`ELLIPSE('',${frame(o, axis, ref)},${num(p.r * MM)},${num(p.h * MM)})`);
    const east = arch(X, dir(0, -1, 0)), west = arch(dir(-1, 0, 0), dir(0, 1, 0));                       // each climbs from the rim to the crown
    const ea = edge(a, t, east), eb = edge(b, t, west), r0 = edge(a, b, rim), r1 = edge(b, a, rim);
    // the profile stops at the crown, so the surface does too: a quarter ellipse as an exact rational spline
    const cv = [pt(x + p.r, y, p.z0), pt(x + p.r, y, p.z0 + p.h), pt(x, y, p.z0 + p.h)];
    const profile = put(`(BOUNDED_CURVE() B_SPLINE_CURVE(2,(${cv}),.UNSPECIFIED.,.F.,.F.) B_SPLINE_CURVE_WITH_KNOTS((3,3),(0.,1.),.UNSPECIFIED.) CURVE() GEOMETRIC_REPRESENTATION_ITEM() RATIONAL_B_SPLINE_CURVE((1.,${num(Math.SQRT1_2)},1.)) REPRESENTATION_ITEM(''))`);
    const s = put(`SURFACE_OF_REVOLUTION('',${profile},${put(`AXIS1_PLACEMENT('',${o},${Z})`)})`);
    const shell = put(`OPEN_SHELL('',(${face([[[r0, 1], [eb, 1], [ea, 0]]], s)},${face([[[r1, 1], [ea, 1], [eb, 0]]], s)}))`);
    return put(`SHELL_BASED_SURFACE_MODEL(${str(p.name)},(${shell}))`);
  }

  const app = put(`APPLICATION_CONTEXT('automotive design')`);
  put(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
  const product = put(`PRODUCT(${str(info.title)},${str(info.title)},${str(info.note)},(${put(`PRODUCT_CONTEXT('',${app},'mechanical')`)}))`);
  put(`PRODUCT_RELATED_PRODUCT_CATEGORY('part','',(${product}))`);
  const def = put(`PRODUCT_DEFINITION('design','',${put(`PRODUCT_DEFINITION_FORMATION('','',${product})`)},${put(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`)})`);
  const shape = put(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
  const mm = put('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))'), rad = put('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))'), sr = put('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())');
  const tol = put(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-3),${mm},'distance_accuracy_value','')`);
  const ctx = put(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${tol})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr})) REPRESENTATION_CONTEXT('Context','3D'))`);

  const solids = [], surfaces = [], styled = [], byLayer = {}, style = {};
  for (const p of parts) {
    if (p.kind !== 'prism' && p.kind !== 'dome') continue;
    const id = p.kind === 'prism' ? prism(p) : dome(p); (p.kind === 'prism' ? solids : surfaces).push(id);
    if (!style[p.layer]) {
      const c = LAYERS[p.layer].color, ch = i => num(parseInt(c.slice(i, i + 2), 16) / 255);
      const fill = put(`FILL_AREA_STYLE('',(${put(`FILL_AREA_STYLE_COLOUR('',${put(`COLOUR_RGB('',${ch(1)},${ch(3)},${ch(5)})`)})`)}))`);
      style[p.layer] = put(`PRESENTATION_STYLE_ASSIGNMENT((${put(`SURFACE_STYLE_USAGE(.BOTH.,${put(`SURFACE_SIDE_STYLE('',(${put(`SURFACE_STYLE_FILL_AREA(${fill})`)}))`)})`)}))`);
    }
    styled.push(put(`STYLED_ITEM('color',(${style[p.layer]}),${id})`));
    (byLayer[`${LEVEL_NAMES[p.level]} ${LAYERS[p.layer].name}`] ||= []).push(id);
  }
  const origin = frame(pt(0, 0, 0), Z, X), rep = put(`ADVANCED_BREP_SHAPE_REPRESENTATION('',(${[origin, ...solids]}),${ctx})`);
  put(`SHAPE_DEFINITION_REPRESENTATION(${shape},${rep})`);
  if (surfaces.length) {
    const s = put(`MANIFOLD_SURFACE_SHAPE_REPRESENTATION('',(${[origin, ...surfaces]}),${ctx})`);
    put(`SHAPE_REPRESENTATION_RELATIONSHIP('','',${rep},${s})`);
  }
  put(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(${styled}),${ctx})`);
  Object.entries(byLayer).forEach(([n, ids]) => put(`PRESENTATION_LAYER_ASSIGNMENT(${str(n)},'',(${ids}))`));

  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((${str(info.note)}),'2;1');\nFILE_NAME('256-grant.step','${info.date.toISOString().slice(0, 19)}',(''),(''),'','NUZOO Explorer','');\n`
    + `FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));\nENDSEC;\nDATA;\n${lines.map((l, i) => `#${i + 1}=${l};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
