/* Mesh formats: FBX (binary 7.4, centimeters), GLB and OBJ (meters), all y up, with one named object per part
   under Level / Layer, smooth normals on curved walls, and texture coordinates in real meters.
   STL for 3D printing. */
import { LAYERS, LEVEL_NAMES, faces, triangles } from '../solids.js';

const M = .3048;
const yUp = ([x, y, z], k = 1) => [x * k, z * k, -y * k];
const solidParts = parts => parts.filter(p => p.kind !== 'curve').map(p => p.kind === 'room' ? { ...p, z0: p.z0 + .08, ...(p.pieces && { pieces: p.pieces.map(q => ({ ...q, z0: q.z0 + .08 })) }) } : p);   // room colors sit just above the slab
const look = (p, B) => p.kind === 'room'
  ? { name: `Room ${B.cats[p.zone.cat].name}`, color: B.cats[p.zone.cat].color, alpha: 1 }
  : { name: LAYERS[p.layer].name, color: LAYERS[p.layer].color, alpha: LAYERS[p.layer].alpha || 1 };
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

/* ---------- OBJ ---------- */
export function writeObj(parts, B, info, base) {
  const out = [`# ${info.note}`, '# Units: meters, y up', `mtllib ${base}.mtl`], mats = new Map(); let nv = 0;
  const f6 = a => a.map(v => +v.toFixed(6)).join(' ');
  for (const p of solidParts(parts)) {
    const m = look(p, B), id = m.name.replace(/\W+/g, '_'); mats.set(id, m);
    out.push(`o ${p.name.replace(/\s+/g, '_')}`, `g ${LEVEL_NAMES[p.level].replace(/ /g, '_')} ${LAYERS[p.layer].name.replace(/ /g, '_')}`, `usemtl ${id}`);
    const list = faces(p);
    for (const f of list) f.p.forEach((v, i) => out.push(`v ${f6(yUp(v, M))}`, `vt ${f6(f.uv[i].map(x => x * M))}`, `vn ${f6(yUp(f.n[i]))}`));
    for (const f of list) { out.push('f ' + f.p.map((_, i) => { const k = nv + i + 1; return `${k}/${k}/${k}`; }).join(' ')); nv += f.p.length; }
  }
  const mtl = [...mats].map(([id, m]) => `newmtl ${id}\nKd ${f6(rgb(m.color))}\nKa 0 0 0\nKs 0 0 0\nd ${m.alpha}\nillum 1\n`).join('\n');
  return { [`${base}.obj`]: out.join('\n') + '\n', [`${base}.mtl`]: mtl };
}

/* ---------- STL: millimeters, z up ---------- */
export function writeStl(parts, info) {
  const t = parts.filter(p => p.kind === 'prism').flatMap(p => triangles(p)), out = new Uint8Array(84 + t.length * 50), v = new DataView(out.buffer);
  out.set(new TextEncoder().encode(`${info.title}, millimeters`)); v.setUint32(80, t.length, true);
  t.forEach(({ p: [a, b, c] }, i) => {
    const u = b.map((x, k) => x - a[k]), w = c.map((x, k) => x - a[k]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...m) || 1;
    [...m.map(x => x / l), ...[a, b, c].flat().map(x => x * 304.8)].forEach((x, k) => v.setFloat32(84 + i * 50 + k * 4, x, true));
  });
  return out;
}

/* ---------- GLB ---------- */
export function writeGlb(parts, B, info) {
  const g = { asset: { version: '2.0', generator: 'NUZOO Explorer', copyright: info.note }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: info.title, children: [] }], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{}] };
  const data = [], mats = {}, groups = {}; let at = 0;
  const node = (parent, n) => { g.nodes.push(n); (g.nodes[parent].children ||= []).push(g.nodes.length - 1); return g.nodes.length - 1; };
  const attr = (rows, size) => {
    const a = new Float32Array(rows.flat()), acc = { bufferView: g.bufferViews.length, componentType: 5126, count: rows.length, type: `VEC${size}` };
    if (size === 3) { acc.min = [0, 1, 2].map(i => rows.reduce((m, r) => Math.min(m, Math.fround(r[i])), Infinity)); acc.max = [0, 1, 2].map(i => rows.reduce((m, r) => Math.max(m, Math.fround(r[i])), -Infinity)); }
    g.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: a.byteLength, target: 34962 }); data.push(a); at += a.byteLength;
    g.accessors.push(acc); return g.accessors.length - 1;
  };
  const linear = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  for (const p of solidParts(parts)) {
    const m = look(p, B), open = p.kind !== 'prism';
    if (!(m.name in mats)) { mats[m.name] = g.materials.length; g.materials.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...rgb(m.color).map(linear), m.alpha], metallicFactor: 0, roughnessFactor: .8 }, ...(m.alpha < 1 && { alphaMode: 'BLEND' }), ...(open && { doubleSided: true }) }); }
    const lv = groups[p.level] ??= node(0, { name: LEVEL_NAMES[p.level] }), ly = groups[p.level + p.layer] ??= node(lv, { name: LAYERS[p.layer].name });
    const t = triangles(p), corner = f => t.flatMap(f);
    g.meshes.push({ name: p.name, primitives: [{ material: mats[m.name], attributes: { POSITION: attr(corner(f => f.p.map(v => yUp(v, M))), 3), NORMAL: attr(corner(f => f.n.map(v => yUp(v))), 3), TEXCOORD_0: attr(corner(f => f.uv.map(u => [u[0] * M, -u[1] * M])), 2) } }] });
    node(ly, { name: p.name, mesh: g.meshes.length - 1, ...(p.zone && { extras: { room: p.zone.id, area_sf: p.zone.area, ceiling: p.zone.ceil, occupants: p.zone.occ, day: p.zone.day, after_dark: p.zone.night } }) });
  }
  g.buffers[0].byteLength = at;
  let json = new TextEncoder().encode(JSON.stringify(g)); const pad = (4 - json.length % 4) % 4;
  const total = 12 + 8 + json.length + pad + 8 + at, out = new Uint8Array(total), v = new DataView(out.buffer);
  v.setUint32(0, 0x46546C67, true); v.setUint32(4, 2, true); v.setUint32(8, total, true);
  v.setUint32(12, json.length + pad, true); v.setUint32(16, 0x4E4F534A, true); out.set(json, 20); out.fill(32, 20 + json.length, 20 + json.length + pad);
  let o = 20 + json.length + pad; v.setUint32(o, at, true); v.setUint32(o + 4, 0x004E4942, true); o += 8;
  for (const a of data) { out.set(new Uint8Array(a.buffer), o); o += a.byteLength; }
  return out;
}

/* ---------- FBX ---------- */
// A node is [name, props, children]. Values are tagged so each is written with its FBX type.
const I = v => ({ t: 'I', v }), Lg = v => ({ t: 'L', v }), D = v => ({ t: 'D', v }), Sx = v => ({ t: 'S', v }), Raw = v => ({ t: 'R', v }), Ds = v => ({ t: 'd', v }), Is = v => ({ t: 'i', v });
const P = (name, type, sub, flags, ...v) => ['P', [Sx(name), Sx(type), Sx(sub), Sx(flags), ...v]];
const cls = (name, kind) => Sx(`${name}\x00\x01${kind}`);

export function writeFbx(parts, B, info) {
  const objects = [], links = []; let next = 1000000; const id = () => ++next;
  const mats = {}, groups = {}, count = { Model: 0, Geometry: 0, Material: 0, NodeAttribute: 0 };
  const link = (a, b) => links.push(['C', [Sx('OO'), Lg(a), Lg(b)]]);
  const model = (name, kind, parent) => { const k = id(); count.Model++; objects.push(['Model', [Lg(k), cls(name, 'Model'), Sx(kind)], [['Version', [I(232)]], ['Properties70', [], [P('InheritType', 'enum', '', '', I(1)), P('DefaultAttributeIndex', 'int', 'Integer', '', I(0))]], ['Shading', [{ t: 'C', v: 1 }]], ['Culling', [Sx('CullingOff')]]]]); link(k, parent); return k; };
  const group = (name, parent) => { const k = model(name, 'Null', parent), a = id(); count.NodeAttribute++; objects.push(['NodeAttribute', [Lg(a), cls(name, 'NodeAttribute'), Sx('Null')], [['TypeFlags', [Sx('Null')]]]]); link(a, k); return k; };
  const root = group(info.title, 0);
  for (const p of solidParts(parts)) {
    const m = look(p, B), lv = groups[p.level] ??= group(LEVEL_NAMES[p.level], root), ly = groups[p.level + p.layer] ??= group(`${LEVEL_NAMES[p.level]} ${LAYERS[p.layer].name}`, lv);
    if (!mats[m.name]) {
      const c = rgb(m.color).map(D), k = mats[m.name] = id(); count.Material++;
      objects.push(['Material', [Lg(k), cls(m.name, 'Material'), Sx('')], [['Version', [I(102)]], ['ShadingModel', [Sx('Lambert')]], ['MultiLayer', [I(0)]], ['Properties70', [], [
        P('DiffuseColor', 'Color', '', 'A', ...c), P('DiffuseFactor', 'Number', '', 'A', D(1)), P('TransparentColor', 'Color', '', 'A', D(1), D(1), D(1)), P('TransparencyFactor', 'Number', '', 'A', D(1 - m.alpha)), P('Opacity', 'double', 'Number', '', D(m.alpha))]]]]);
    }
    const verts = new Map(), xyz = [], index = [], normals = [], uv = [];
    for (const f of faces(p)) f.p.forEach((v, i) => {
      const q = yUp(v, 30.48), k = q.map(x => x.toFixed(5)).join();
      if (!verts.has(k)) { verts.set(k, verts.size); xyz.push(...q); }
      index.push(i === f.p.length - 1 ? ~verts.get(k) : verts.get(k)); normals.push(...yUp(f.n[i])); uv.push(...f.uv[i].map(x => x * M));
    });
    const k = model(p.name, 'Mesh', ly), geo = id(); count.Geometry++;
    objects.push(['Geometry', [Lg(geo), cls(p.name, 'Geometry'), Sx('Mesh')], [
      ['GeometryVersion', [I(124)]], ['Vertices', [Ds(xyz)]], ['PolygonVertexIndex', [Is(index)]],
      ['LayerElementNormal', [I(0)], [['Version', [I(101)]], ['Name', [Sx('')]], ['MappingInformationType', [Sx('ByPolygonVertex')]], ['ReferenceInformationType', [Sx('Direct')]], ['Normals', [Ds(normals)]]]],
      ['LayerElementUV', [I(0)], [['Version', [I(101)]], ['Name', [Sx('UVMap')]], ['MappingInformationType', [Sx('ByPolygonVertex')]], ['ReferenceInformationType', [Sx('IndexToDirect')]], ['UV', [Ds(uv)]], ['UVIndex', [Is(Array.from({ length: uv.length / 2 }, (_, i) => i))]]]],
      ['LayerElementMaterial', [I(0)], [['Version', [I(101)]], ['Name', [Sx('')]], ['MappingInformationType', [Sx('AllSame')]], ['ReferenceInformationType', [Sx('IndexToDirect')]], ['Materials', [Is([0])]]]],
      ['Layer', [I(0)], [['Version', [I(100)]], ...['Normal', 'Material', 'UV'].map(t => ['LayerElement', [], [['Type', [Sx(`LayerElement${t}`)]], ['TypedIndex', [I(0)]]]])]]]]);
    link(geo, k); link(mats[m.name], k);
  }
  const d = info.date, stamp = [['Version', d.getFullYear() && 1000], ['Year', d.getFullYear()], ['Month', d.getMonth() + 1], ['Day', d.getDate()], ['Hour', d.getHours()], ['Minute', d.getMinutes()], ['Second', d.getSeconds()], ['Millisecond', 0]];
  const doc = id(), total = Object.values(count).reduce((a, b) => a + b, 1);
  return encodeFbx([
    ['FBXHeaderExtension', [], [['FBXHeaderVersion', [I(1003)]], ['FBXVersion', [I(7400)]], ['EncryptionType', [I(0)]], ['CreationTimeStamp', [], stamp.map(([k, v]) => [k, [I(v)]])], ['Creator', [Sx('NUZOO Explorer')]],
      ['SceneInfo', [cls('GlobalInfo', 'SceneInfo'), Sx('UserData')], [['Type', [Sx('UserData')]], ['Version', [I(100)]], ['MetaData', [], [['Version', [I(100)]], ['Title', [Sx(info.title)]], ['Subject', [Sx('')]], ['Author', [Sx('')]], ['Keywords', [Sx('')]], ['Revision', [Sx('')]], ['Comment', [Sx(info.note)]]]]]]]],
    ['FileId', [Raw(FILE_ID)]], ['CreationTime', [Sx('1970-01-01 10:00:00:000')]], ['Creator', [Sx('NUZOO Explorer')]],
    ['GlobalSettings', [], [['Version', [I(1000)]], ['Properties70', [], [
      ...[['UpAxis', 1], ['UpAxisSign', 1], ['FrontAxis', 2], ['FrontAxisSign', 1], ['CoordAxis', 0], ['CoordAxisSign', 1], ['OriginalUpAxis', -1], ['OriginalUpAxisSign', 1]].map(([k, v]) => P(k, 'int', 'Integer', '', I(v))),
      P('UnitScaleFactor', 'double', 'Number', '', D(1)), P('OriginalUnitScaleFactor', 'double', 'Number', '', D(1))]]]],
    ['Documents', [], [['Count', [I(1)]], ['Document', [Lg(doc), Sx('Scene'), Sx('Scene')], [['RootNode', [Lg(0)]]]]]],
    ['References', []],
    ['Definitions', [], [['Version', [I(100)]], ['Count', [I(total)]], ['ObjectType', [Sx('GlobalSettings')], [['Count', [I(1)]]]], ...Object.entries(count).map(([k, n]) => ['ObjectType', [Sx(k)], [['Count', [I(n)]]]])]],
    ['Objects', [], objects], ['Connections', [], links]
  ]);
}

const hex = s => Uint8Array.from(s.match(/../g), h => parseInt(h, 16));
const FILE_ID = hex('28b32aebb624ccc2bfc8b02aa92bfcf1'), FOOT_ID = hex('fabcab09d0c8d466b176fb831cf7267e'), FOOT_END = hex('f85a8c6adef5d97eece90ce3758f290b');
function encodeFbx(nodes) {
  let buf = new Uint8Array(1 << 20), v = new DataView(buf.buffer), o = 0; const enc = new TextEncoder();
  const room = n => { if (o + n <= buf.length) return; const b = new Uint8Array(Math.max(buf.length * 2, o + n)); b.set(buf); buf = b; v = new DataView(b.buffer); };
  const raw = b => { room(b.length); buf.set(b, o); o += b.length; }, u32 = x => { room(4); v.setUint32(o, x, true); o += 4; }, u8 = x => { room(1); buf[o++] = x; };
  const prop = ({ t, v: x }) => {
    u8(t.charCodeAt(0)); room(8);
    if (t === 'I') { v.setInt32(o, x, true); o += 4; } else if (t === 'L') { v.setBigInt64(o, BigInt(x), true); o += 8; } else if (t === 'D') { v.setFloat64(o, x, true); o += 8; } else if (t === 'C') u8(x);
    else if (t === 'S' || t === 'R') { const b = t === 'S' ? enc.encode(x) : x; u32(b.length); raw(b); }
    else { const a = t === 'd' ? new Float64Array(x) : new Int32Array(x); u32(a.length); u32(0); u32(a.byteLength); raw(new Uint8Array(a.buffer)); }
  };
  const write = ([name, props, kids]) => {
    const head = o; u32(0); u32(props.length); u32(0); const n = enc.encode(name); u8(n.length); raw(n);
    const p0 = o; props.forEach(prop); v.setUint32(head + 8, o - p0, true);
    if (kids || !props.length) { (kids || []).forEach(write); raw(new Uint8Array(13)); }
    v.setUint32(head, o, true);
  };
  raw(enc.encode('Kaydara FBX Binary  \x00\x1a\x00')); u32(7400);
  nodes.forEach(write); raw(new Uint8Array(13));
  raw(FOOT_ID); u32(0); raw(new Uint8Array(16 - o % 16)); u32(7400); raw(new Uint8Array(120)); raw(FOOT_END);
  return buf.slice(0, o);
}
