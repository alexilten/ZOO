/* A plain zip of { name: Uint8Array }, stored without compression. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = d => { let c = ~0; for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

export function zip(files, date = new Date()) {
  const time = date.getHours() << 11 | date.getMinutes() << 5 | date.getSeconds() >> 1;
  const day = (date.getFullYear() - 1980) << 9 | (date.getMonth() + 1) << 5 | date.getDate();
  const chunks = [], central = []; let at = 0;
  const put = (list, fields) => {
    const b = new Uint8Array(fields.reduce((n, [size]) => n + size, 0)), v = new DataView(b.buffer); let o = 0;
    for (const [size, x] of fields) { if (size === 2) v.setUint16(o, x, true); else v.setUint32(o, x, true); o += size; }
    list.push(b); return b.length;
  };
  for (const [name, d] of Object.entries(files)) {
    const n = new TextEncoder().encode(name), common = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, day], [4, crc32(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
    put(central, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]); central.push(n);
    at += put(chunks, [[4, 0x04034b50], ...common]) + n.length + d.length; chunks.push(n, d);
  }
  const size = central.reduce((n, c) => n + c.length, 0), count = Object.keys(files).length;
  put(central, [[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, at], [2, 0]]);
  const all = [...chunks, ...central], out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let o = 0; for (const c of all) { out.set(c, o); o += c.length; }
  return out;
}
