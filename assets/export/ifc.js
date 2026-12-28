/* IFC4 for Revit, Archicad and other BIM tools. Walls, slabs, columns, glazing, stairs and rooms arrive as
   those kinds of element, on their storeys, with the room schedule attached. Units: feet. */
import { LAYERS, start, end, triangles, place as at3, turn } from '../solids.js';

const num = v => { const s = String(+v.toFixed(8)); return /[.e]/.test(s) ? s.replace('e', 'E').replace(/^(-?\d+)E/, '$1.E') : s + '.'; };
const str = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, u => `\\X2\\${[...u].flatMap(c => [...Array(c.length).keys()].map(i => c.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'))).join('')}\\X0\\`)}'`;
const CODE = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
// The same part always gets the same id, so a newer export updates an older one in place
function guid(key) {
  let out = '', h = 2166136261;
  for (let i = 0; i < 22; i++) {
    for (const c of key + '|' + i) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    h = Math.imul(h ^ h >>> 15, 2246822507) >>> 0;
    out += CODE[(h >>> 13) & (i ? 63 : 3)];
  }
  return `'${out}'`;
}
const KIND = { slab: '.FLOOR.', street: '.NOTDEFINED.', exterior: '.STANDARD.', wall: '.PARTITIONING.', column: '.COLUMN.', glass: '.CURTAIN_PANEL.', stair: '.NOTDEFINED.', rail: '.BALUSTRADE.', vault: '.CEILING.', shaft: '.NOTDEFINED.', mass: '.NOTDEFINED.',
  trim: '.MOLDING.', casework: '.NOTDEFINED.', lighting: '.NOTDEFINED.', services: '.NOTDEFINED.', site: '.NOTDEFINED.' };

export function writeIfc(parts, B, info) {
  const lines = [], put = t => { lines.push(t); return '#' + lines.length; };
  const p3 = (x, y, z) => put(`IFCCARTESIANPOINT((${num(x)},${num(y)},${num(z)}))`);
  const at = z => put(`IFCAXIS2PLACEMENT3D(${p3(0, 0, z)},$,$)`);
  const place = (parent, z) => put(`IFCLOCALPLACEMENT(${parent || '$'},${at(z)})`);

  const metre = put('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), m2 = put('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), m3 = put('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)');
  const unit = (type, name, dims, k, base) => put(`IFCCONVERSIONBASEDUNIT(${put(`IFCDIMENSIONALEXPONENTS(${dims},0,0,0,0,0,0)`)},.${type}.,'${name}',${put(`IFCMEASUREWITHUNIT(IFCRATIOMEASURE(${k}),${base})`)})`);
  const units = put(`IFCUNITASSIGNMENT((${[unit('LENGTHUNIT', 'FOOT', 1, .3048, metre), unit('AREAUNIT', 'SQUARE FOOT', 2, .09290304, m2), unit('VOLUMEUNIT', 'CUBIC FOOT', 3, .028316846592, m3), put('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)')]}))`);
  const north = B.geo ? put(`IFCDIRECTION((${num(Math.cos(B.geo.bearingX * Math.PI / 180))},${num(Math.cos(B.geo.bearingY * Math.PI / 180))}))`) : '$';
  const ctx = put(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,${at(0)},${north})`);
  const body = put(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const project = put(`IFCPROJECT(${guid('project')},$,${str(info.title)},${str(info.note)},$,$,$,(${ctx}),${units})`);
  const world = place(null, 0), sitePl = place(world, 0), bldgPl = place(sitePl, 0);
  const site = put(`IFCSITE(${guid('site')},$,'256 Grant Avenue',$,$,${sitePl},$,$,.ELEMENT.,$,$,$,$,$)`);
  const building = put(`IFCBUILDING(${guid('building')},$,'256 Grant Avenue / 255 Sutter Street',$,$,${bldgPl},$,$,.ELEMENT.,$,$,$)`);
  const group = (key, whole, items) => put(`IFCRELAGGREGATES(${guid(key)},$,$,$,${whole},(${items}))`);
  group('agg-project', project, [site]); group('agg-site', site, [building]);
  const base = { B: B.levels.B, G: B.levels.G, U: B.levels.L2 }, storeys = {};
  for (const k of ['B', 'G', 'U']) if (parts.some(p => p.level === k)) {
    const l = base[k], pl = place(bldgPl, l.ff);
    storeys[k] = { ff: l.ff, pl, id: put(`IFCBUILDINGSTOREY(${guid('storey' + k)},$,${str(l.name)},$,$,${pl},$,$,.ELEMENT.,${num(l.ff)})`), items: [], rooms: [] };
  }
  group('agg-building', building, Object.values(storeys).map(s => s.id));

  // A loop as lines and arcs. IFC arcs are circular, so an ellipse is a run of short ones through its own points
  function outline(loop) {
    const pts = [], segs = [], add = p => pts.push(`(${num(p[0])},${num(p[1])})`);
    add(start(loop[0]));
    loop.forEach((s, i) => {
      const last = i === loop.length - 1;
      const go = (q, mid, close) => { const a = pts.length; if (mid) add(mid); if (!close) add(q); const b = close ? 1 : pts.length; segs.push(mid ? `IFCARCINDEX((${a},${a + 1},${b}))` : `IFCLINEINDEX((${a},${b}))`); };
      if (s.t === 'L') return go(end(s), null, last);
      const n = s.rx === s.ry ? 1 : Math.ceil(Math.abs(s.a1 - s.a0) / (Math.PI / 12)), on = t => { const a = s.a0 + (s.a1 - s.a0) * t; return [s.c[0] + s.rx * Math.cos(a), s.c[1] + s.ry * Math.sin(a)]; };
      for (let k = 0; k < n; k++) go(on((k + 1) / n), on((k + .5) / n), last && k === n - 1);
    });
    return put(`IFCINDEXEDPOLYCURVE(${put(`IFCCARTESIANPOINTLIST2D((${pts}))`)},(${segs}),.F.)`);
  }
  const up = put('IFCDIRECTION((0.,0.,1.))');
  const d3 = v => put(`IFCDIRECTION((${v.map(num)}))`);
  // ff: the storey's height, which its placement already carries. A part's own frame sets where the profile sits and which way it runs.
  function extrude(outer, holes, z0, z1, xf, ff = 0) {
    const prof = holes.length ? put(`IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${outline(outer)},(${holes.map(outline)}))`) : put(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${outline(outer)})`);
    const base = xf ? (o => put(`IFCAXIS2PLACEMENT3D(${p3(o[0], o[1], o[2] - ff)},${d3(turn(xf, [0, 0, 1]))},${d3(turn(xf, [1, 0, 0]))})`))(at3(xf, [0, 0, z0])) : at(z0 - ff);
    return put(`IFCEXTRUDEDAREASOLID(${prof},${base},${up},${num(z1 - z0)})`);
  }
  const shape = (type, items) => put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${put(`IFCSHAPEREPRESENTATION(${body},'Body','${type}',(${items}))`)}))`);
  const styles = {};
  function paint(item, color, alpha = 1) {
    const k = color + alpha, ch = i => num(parseInt(color.slice(i, i + 2), 16) / 255);
    styles[k] ||= put(`IFCSURFACESTYLE($,.BOTH.,(${put(`IFCSURFACESTYLERENDERING(${put(`IFCCOLOURRGB($,${ch(1)},${ch(3)},${ch(5)})`)},${num(1 - alpha)},$,$,$,$,$,$,.NOTDEFINED.)`)}))`);
    put(`IFCSTYLEDITEM(${item},(${styles[k]}),$)`);
    return item;
  }
  function element(p, items, type) {
    const s = storeys[p.level], l = LAYERS[p.layer];
    s.items.push(put(`${l.ifc}(${guid(p.level + p.name)},$,${str(p.name)},$,${str(l.name)},${place(s.pl, 0)},${shape(type, items.map(i => paint(i, l.color, l.alpha)))},$,${KIND[p.layer]})`));
  }

  const flights = {};
  for (const p of parts) {
    const s = storeys[p.level];
    if (p.kind === 'prism') {
      const solid = extrude(p.outer, p.holes, p.z0, p.z1, p.xf, s.ff);
      if (p.layer === 'stair') { const name = p.name.replace(/ tread.*/, ''); (flights[name] ||= { p: { ...p, name }, items: [] }).items.push(solid); }
      else element(p, [solid], 'SweptSolid');
    } else if (p.kind === 'dome') {
      const keys = new Map(), idx = triangles(p).map(t => `(${t.p.map(v => { const k = `(${num(v[0])},${num(v[1])},${num(v[2] - s.ff)})`; if (!keys.has(k)) keys.set(k, keys.size + 1); return keys.get(k); })})`);
      element(p, [put(`IFCTRIANGULATEDFACESET(${put(`IFCCARTESIANPOINTLIST3D((${[...keys.keys()]}))`)},$,.F.,(${idx}),$)`)], 'Tessellation');
    } else if (p.kind === 'room') {
      const z = p.zone, l = B.levels[z.level], h = z.level === 'G' ? l.ceil : l.ceil - l.ff;
      const solid = paint(extrude(p.loop, [], z.level === 'G' ? p.z0 : 0, h), B.cats[z.cat].color, .3);
      const id = put(`IFCSPACE(${guid('room' + z.id)},$,${str(z.id)},${str(z.day)},${str(B.cats[z.cat].name)},${place(s.pl, 0)},${shape('SweptSolid', [solid])},${str(z.name)},.ELEMENT.,.INTERNAL.,$)`);
      s.rooms.push(id);
      const text = { Program: B.cats[z.cat].name, Ceiling: z.ceil, Day: z.day, 'After Dark': z.night, Tech: z.tech, 'Field verify': z.verify };
      const props = Object.entries(text).filter(([, v]) => v).map(([k, v]) => put(`IFCPROPERTYSINGLEVALUE(${str(k)},$,IFCTEXT(${str(v)}),$)`));
      props.push(put(`IFCPROPERTYSINGLEVALUE('Occupants',$,IFCINTEGER(${z.occ}),$)`));
      const qty = put(`IFCELEMENTQUANTITY(${guid('qty' + z.id)},$,'Qto_SpaceBaseQuantities',$,$,(${put(`IFCQUANTITYAREA('NetFloorArea','From the SD-601 room schedule',$,${num(z.area)},$)`)}))`);
      for (const [k, set] of [['pset', put(`IFCPROPERTYSET(${guid('pset' + z.id)},$,'NUZOO Room',$,(${props}))`)], ['qto', qty]]) put(`IFCRELDEFINESBYPROPERTIES(${guid('rel' + k + z.id)},$,$,$,(${id}),${set})`);
    }
  }
  Object.values(flights).forEach(f => element(f.p, f.items, 'SweptSolid'));
  for (const [k, s] of Object.entries(storeys)) {
    if (s.items.length) put(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid('in' + k)},$,$,$,(${s.items}),${s.id})`);
    if (s.rooms.length) group('rooms' + k, s.id, s.rooms);
  }
  return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]',${str(info.note)}),'2;1');\nFILE_NAME('256-grant.ifc','${info.date.toISOString().slice(0, 19)}',(''),(''),'','NUZOO Explorer','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n`
    + `${lines.map((l, i) => `#${i + 1}=${l};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
}
