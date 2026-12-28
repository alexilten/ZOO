/* Vector floor plans as PDF: one 36 x 24 inch sheet per level at 1/8" = 1'-0". */
import { points } from '../solids.js';

const W = 2592, H = 1728, S = 9;                             // points; 1/8 inch per foot is 9 points
// Helvetica advance widths, characters 32 to 126, in thousandths
const AW = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const STYLE = {   // fill, stroke, line width, dash
  room: [null, '#ffffff', .5], slab: [null, '#8d9499', .75], open: ['#ffffff', '#5d656b', .75, '9 5'], stair: ['#ffffff', '#8d9499', .5], vault: [null, '#8d9499', .5, '9 5'],
  exterior: ['#1d1d1f', null], wall: ['#1d1d1f', null], column: ['#1d1d1f', null], shaft: ['#c9ced1', '#1d1d1f', .75], glass: ['#3ea3c6', '#3ea3c6', .5], rail: ['#5d656b', null],
  trim: ['#ffffff', '#5d656b', .25], casework: ['#5d656b', null], lighting: [null, '#c99a3a', .25], services: [null, '#8d9499', .25, '4 3'], site: ['#dfe7d6', '#7f9a6a', .25]
};
const ORDER = ['slab', 'room', 'open', 'site', 'stair', 'casework', 'rail', 'glass', 'vault', 'shaft', 'wall', 'trim', 'exterior', 'column', 'services', 'lighting'];
const f = v => +v.toFixed(3), esc = s => s.replace(/[\\()]/g, '\\$&');
const rgb = (c, tint = 0) => [1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return f(v + (1 - v) * tint); }).join(' ');

function page(plan, info) {
  const [x0, y0, x1, y1] = plan.box, ox = W / 2 - (x0 + x1) / 2 * S, oy = 150 + (H - 150) / 2 - (y0 + y1) / 2 * S, X = x => f(ox + x * S), Y = y => f(oy + y * S), o = [];
  const text = (s, x, y, size, font = 'F1', center) => { const w = [...s].reduce((t, c) => t + (AW[c.charCodeAt(0) - 32] || 556), 0) * size / 1000; o.push(`BT /${font} ${size} Tf ${f(x - (center ? w / 2 : 0))} ${f(y)} Td (${esc(s)}) Tj ET`); };
  for (const l of [...plan.loops].sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))) {
    const [fill, stroke, w = 1, dash] = l.key === 'room' ? [l.color, '#ffffff', .5] : STYLE[l.key];
    if (fill) o.push(`${rgb(fill, l.key === 'room' ? .78 : 0)} rg`);
    if (stroke) o.push(`${rgb(stroke)} RG ${w} w [${dash || ''}] 0 d`);
    points(l.loop, Math.PI / 90).forEach((p, i) => o.push(`${X(p[0])} ${Y(p[1])} ${i ? 'l' : 'm'}`));
    o.push(fill && stroke ? 'b' : fill ? 'h f' : 's');
  }
  o.push(`${rgb('#ef5a2f')} RG .5 w [18 4 3 4] 0 d`);
  for (const { a, b } of plan.lines) o.push(`${X(a[0])} ${Y(a[1])} m ${X(b[0])} ${Y(b[1])} l S`);
  o.push('[] 0 d 0.114 0.114 0.122 rg');
  for (const t of plan.texts) text(t.s, ox + t.x * S, oy + t.y * S, f(t.h * S * 1.15), 'F1', true);
  // Title strip, scale bar and north arrow
  o.push(`${rgb('#1d1d1f')} RG 1 w 48 120 m ${W - 48} 120 l S`);
  text(`${info.title}  ${plan.name} plan`, 48, 78, 26, 'F2');
  text(`1/8" = 1'-0" at 36 x 24.  ${info.note}  ${info.date.toISOString().slice(0, 10)}`, 48, 52, 12);
  const bx = W - 560; o.push('.75 w'); [0, 10, 20, 40].forEach((v, i, a) => { text(String(v), bx + v * S, 88, 10, 'F1', true); if (i) o.push(`${bx + a[i - 1] * S} 70 ${(v - a[i - 1]) * S} 9 re ${i % 2 ? 'B' : 'S'}`); });
  text('feet', bx + 40 * S + 14, 70, 10);
  const nx = W - 80; const nt = (info.bearingY || 0) * Math.PI / 180, nc = Math.cos(nt).toFixed(4), ns = Math.sin(nt).toFixed(4);   // true north, counted back from the sheet's up direction
  o.push(`q ${nc} ${ns} ${-ns} ${nc} ${nx} 87 cm 0 19 m -10 -19 l 0 -11 l 10 -19 l h f Q`); text('N', nx, 48, 14, 'F2', true);
  return o.join('\n');
}

export function writePdf(plans, info) {
  const objs = [null, null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'], kids = [];
  for (const p of plans) {
    const s = page(p, info); objs.push(`<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${objs.length} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`); kids.push(`${objs.length} 0 R`);
  }
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>'; objs[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const at = objs.map((b, i) => { const n = out.length; out += `${i + 1} 0 obj\n${b}\nendobj\n`; return n; }), x = out.length;      // all ASCII, so length is bytes
  return out + `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
}
