/* Checks on the solids and the exports. Run: node tests/export.test.js */
globalThis.window = globalThis;
require('../assets/building.js'); require('../assets/detail.js');
let failed = 0;
const check = (name, ok, got = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${got === '' ? '' : ': ' + got}`); if (!ok) failed++; };

(async () => {
  const S = await import('../assets/solids.js'), X = await import('../assets/export/index.js');
  const parts = S.buildSolids(BLDG), prisms = parts.filter(p => p.kind === 'prism');
  const volume = p => [p.outer, ...p.holes].reduce((t, l) => t + S.area(l), 0) * (p.z1 - p.z0);
  const gaps = prisms.flatMap(p => [p.outer, ...p.holes].flatMap(l => l.filter((s, i) => Math.hypot(...S.end(s).map((v, k) => v - S.start(l[(i + 1) % l.length])[k])) > 1e-9).map(() => p.name)));
  check('Every outline closes', !gaps.length, gaps.join(', '));
  check('Every solid has volume and faces out', prisms.every(p => p.z1 > p.z0 && S.area(p.outer) > 0 && p.holes.every(h => S.area(h) < 0)), `${prisms.length} solids`);
  const meshed = p => S.triangles(p, Math.PI / 360).reduce((t, { p: [a, b, c] }) => t + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0);
  const off = prisms.filter(p => Math.abs(meshed(p) / volume(p) - 1) > 1e-3);
  check('Meshes enclose the same volume as the solids', !off.length, off.map(p => p.name).join(', '));
  check('Names are unique on each level', new Set(prisms.map(p => p.level + p.name)).size === prisms.length);

  // in a browser the library fetches its own wasm; here it is read from disk
  const wasm = require('fs').readFileSync(__dirname + '/../vendor/rhino3dm/rhino3dm.wasm'), lib = (await import('../vendor/rhino3dm/rhino3dm.module.min.js')).default;
  const rhino = () => lib({ wasmBinary: wasm });
  const out = {};
  for (const { k } of X.FORMATS) try { out[k] = await X.exportModel(k, { above: true, rhino }); check(`${k} writes`, out[k].data.length > 1000, out[k].name); } catch (e) { check(`${k} writes`, false, String(e.message).slice(0, 200)); }

  const R = await rhino(), doc = R.File3dm.fromByteArray(out['3dm'].data);
  let solid = 0, invalid = 0;
  for (const o of doc.objects) { const g = o.geometry; if (!g.isValid) invalid++; if (g instanceof R.Brep && g.isSolid) solid++; }
  check('Rhino reads back every solid, closed and valid', solid === prisms.length && !invalid, `${solid} closed, ${invalid} invalid`);
  check('Rhino file is in feet', doc.settings.modelUnitSystem === R.UnitSystem.Feet);
  const step = new TextDecoder().decode(out.step.data);
  check('STEP holds every solid', step.split('MANIFOLD_SOLID_BREP(').length - 1 === prisms.length);
  process.exitCode = failed ? 1 : 0;
})();
