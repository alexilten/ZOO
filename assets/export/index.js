/* ------------------------------------------------------------------
   Exports. Every format is written in the browser from assets/solids.js,
   so a file always matches the model on screen.
     exportModel('3dm', { above: false }) -> { name, blob }
------------------------------------------------------------------- */
import { buildSolids } from '../solids.js';
import { write3dm } from './rhino.js';
import { writeStep } from './step.js';
import { writeIfc } from './ifc.js';
import { planOf } from './plan.js';
import { writePlan, writeDxf3d } from './dxf.js';
import { planToDwg, modelToDwg } from './dwg.js';
import { writePdf } from './pdf.js';
import { writeFbx, writeGlb, writeObj, writeStl } from './mesh.js';
import { zip } from './zip.js';

export const FORMATS = [
  { k: '3dm',      group: '3D model', name: 'Rhino', use: 'Editable NURBS solids, Rhino 7 and later' },
  { k: 'step',     group: '3D model', name: 'STEP',  use: 'True solids: AutoCAD, Fusion, SolidWorks' },
  { k: 'ifc',      group: '3D model', name: 'IFC',   use: 'Revit and Archicad: walls, slabs, rooms' },
  { k: 'dwg',      group: '3D model', name: 'DWG',   use: 'AutoCAD 2018 and later, 3D faces' },
  { k: 'dxf',      group: '3D model', name: 'DXF',   use: 'Every CAD program, 3D meshes' },
  { k: 'fbx',      group: '3D model', name: 'FBX',   use: '3ds Max, Maya, Cinema 4D, Unreal, Unity' },
  { k: 'obj',      group: '3D model', name: 'OBJ',   use: 'Any 3D program, with materials' },
  { k: 'glb',      group: '3D model', name: 'GLB',   use: 'Web, Blender, AR viewers' },
  { k: 'stl',      group: '3D model', name: 'STL',   use: '3D printing, millimeters at full size' },
  { k: 'plan-dwg', group: 'Floor plans', name: 'DWG', use: 'Layered plans at real size' },
  { k: 'plan-dxf', group: 'Floor plans', name: 'DXF', use: 'The same plans for any CAD program' },
  { k: 'plan-pdf', group: 'Floor plans', name: 'PDF', use: '36 × 24 sheets at 1/8″ = 1′-0″' }
];
const BASE = '256-grant';
const NOTE = '256 Grant Avenue, traced from the SD set. Dimensions approximate, field verify.';

async function files(k, B, parts, opts) {
  const info = { title: '256 Grant', note: NOTE, date: opts.date || new Date(), bearingY: B.geo && B.geo.bearingY };
  if (k === '3dm') return { [`${BASE}.3dm`]: await write3dm(parts, B, info, opts.rhino) };
  if (k === 'step') return { [`${BASE}.step`]: writeStep(parts, info) };
  if (k === 'ifc') return { [`${BASE}.ifc`]: writeIfc(parts, B, info) };
  if (k === 'dxf') return { [`${BASE}-3d.dxf`]: writeDxf3d(parts) };
  if (k === 'dwg') return { [`${BASE}-3d.dwg`]: await modelToDwg(parts) };
  if (k === 'plan-pdf') return { [`${BASE}-plans.pdf`]: writePdf(['G', 'B'].map(l => planOf(parts, B, l)), info) };
  if (k === 'plan-dxf' || k === 'plan-dwg') {
    const out = {}, ext = k.slice(5);
    for (const [l, name] of [['G', 'ground'], ['B', 'basement']]) { const p = planOf(parts, B, l); out[`${BASE}-plan-${name}.${ext}`] = ext === 'dxf' ? writePlan(p) : await planToDwg(p); }
    return out;
  }
  if (k === 'stl') return { [`${BASE}.stl`]: writeStl(parts, info) };
  if (k === 'fbx') return { [`${BASE}.fbx`]: writeFbx(parts, B, info) };
  if (k === 'glb') return { [`${BASE}.glb`]: writeGlb(parts, B, info) };
  if (k === 'obj') return writeObj(parts, B, info, BASE);
  throw new Error(`Unknown export format: ${k}`);
}
const bytes = x => typeof x === 'string' ? new TextEncoder().encode(x) : x;

/** k: a format key, or 'all'. above: include the floors above the ground floor. rhino: a loader, for use outside a browser. */
export async function exportModel(k, opts = {}) {
  const B = opts.building || window.BLDG, parts = buildSolids(B).filter(p => opts.above || p.level !== 'U');
  const keys = k === 'all' ? FORMATS.map(f => f.k) : [k], out = {};
  for (const key of keys) Object.assign(out, await files(key, B, parts, opts));
  const names = Object.keys(out);
  for (const n of names) out[n] = bytes(out[n]);
  if (names.length === 1) return { name: names[0], data: out[names[0]] };
  return { name: `${BASE}${k === 'all' ? '-all-formats' : '-' + k}.zip`, data: zip(out, opts.date) };
}
