/* ------------------------------------------------------------------
   256 Grant Avenue / 255 Sutter Street: the building as data.

   Traced from the schematic design set (SD-101 ground, SD-102 basement,
   SD-201 section A-A, SD-601 room schedule). Units are feet.
     x  along Sutter Street toward Grant, 0 = the wall farthest from Grant (Grant face at 216')
     y  away from Sutter Street, 0 = Sutter Street wall line (111'-4" to the back wall)
     z  height, 0 = ground finish floor
   Everything here is ± and FIELD VERIFY, like the drawings it came from.
   Edit this file to move a wall, rename a room or change a program.
------------------------------------------------------------------- */
window.BLDG = (() => {
  // The building is on the south-east corner of Sutter and Grant, so y points about true south and x about true west.
  // The SD set draws y as "plan north", and names like West Hall come from it. Bearings are degrees clockwise from
  // true north, from the city street map and the USGS scan.
  const geo = { lat: 37.789, lon: -122.405, bearingY: 170.8, bearingX: 260.8 };
  const levels = {
    B:  { name: 'Basement', ff: -15, ceil: -3.5, clear: '11′-6″' },
    G:  { name: 'Ground',   ff: 0,   ceil: 14,   clear: '14′-0″', structure: 19.5 },
    L2: { name: 'Level 2',  ff: 21 },
    // Upper floors, from the USGS laser scan (December 2026): the Level 2 cornice tops out at 40'-8", the main cornice at
    // 79'-8", the roof deck at about 97' and the parapet at 101' above the Grant/Sutter pavement. Floors are set just
    // under the cornice lines, Level 4 halfway. Field verify.
    L3: { name: 'Level 3',  ff: 40.5 },
    L4: { name: 'Level 4',  ff: 60 },
    L5: { name: 'Level 5',  ff: 79.5 },
    R:  { name: 'Roof',     ff: 97, verify: 'Scanned: roof deck about 97 ft, parapet 101 ft above the corner pavement' }
  };

  // Ground floor outline, counter-clockwise from the Sutter/west corner
  const corner = { cx: 189, cy: 27, r: 27 };  // corner glazing, Sutter to Grant
  const arc = [];
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (i / 12) * Math.PI / 2;
    arc.push([corner.cx + corner.r * Math.cos(a), corner.cy + corner.r * Math.sin(a)]);
  }
  const ground = [[0, 0], ...arc, [216, 111.3], [96.4, 111.3], [96.4, 91.5], [48.3, 91.5], [48.3, 83.5], [20.4, 83.5], [0, 49.5]];

  // Exterior wall runs with what fills them: solid, glass (storefront) or open (entry)
  const facade = [
    { a: [0, 0], b: [53, 0], t: 'solid' },
    { a: [53, 0], b: [71, 0], t: 'open', entry: 'E1' },
    { a: [71, 0], b: [80, 0], t: 'solid' },
    { a: [80, 0], b: [189, 0], t: 'glass' },
    ...arc.slice(0, -1).map((p, i) => ({ a: p, b: arc[i + 1], t: 'glass' })),
    { a: [216, 27], b: [216, 31], t: 'solid' },
    { a: [216, 31], b: [216, 90], t: 'glass' },
    { a: [216, 90], b: [216, 93], t: 'solid' },
    { a: [216, 93], b: [216, 101], t: 'open', entry: 'E3' },
    { a: [216, 101], b: [216, 111.3], t: 'solid' },
    { a: [216, 111.3], b: [96.4, 111.3], t: 'solid' },
    { a: [96.4, 111.3], b: [96.4, 91.5], t: 'solid' },
    { a: [96.4, 91.5], b: [48.3, 91.5], t: 'solid' },
    { a: [48.3, 91.5], b: [48.3, 83.5], t: 'solid' },
    { a: [48.3, 83.5], b: [20.4, 83.5], t: 'solid' },
    { a: [20.4, 83.5], b: [0, 49.5], t: 'solid' },
    { a: [0, 49.5], b: [0, 0], t: 'solid' }
  ];

  // Basement: 277'-2" x 149'-10", runs west under 255 Sutter and south under the sidewalk
  const basement = [[-62, -13.3], [202.3, -13.3], [216.5, 15.3], [216.5, 136.5], [-62, 136.5]];

  const grid = {
    x: { 1: 18.7, 2: 45.2, 3: 78.5, 4: 104.3, 5: 130, 6: 155.8, 7: 181.1 },
    y: { A: 10.25, B: 33.75, C: 57.9, D: 83.7 },
    by: { S: 0, B: 33.5, C: 58.8, D: 84.3, E: 109.3 }
  };

  const walls = {
    // [x0, y0, x1, y1, thickness]: from the detailed model's trace of SD-101 (1'-11" with finishes). Left out, as the design
    // removes them: the existing wall on the Clearing's north edge, which becomes its rail, the stub
    // beside its north-west corner, and the pier stubs across West Hall
    G: [
      [45.13, 66.79, 45.13, 83.63, 1.93], [45.13, 28.28, 45.13, 52.35, 1.93], [45.13, 10.23, 45.13, 16.25, 1.93], [78.46, 76.41, 78.46, 83.63, 1.93],
      [78.46, 53.55, 78.46, 64.38, 1.93], [78.46, 28.28, 78.46, 39.11, 1.93], [78.46, 10.23, 78.46, 16.25, 1.93], [45.13, 10.23, 52.95, 10.23, 1.93],
      [71, 10.23, 78.46, 10.23, 1.93], [78.46, 77.62, 104.33, 77.62, 1.93], [78.46, 58.6, 85.44, 58.6, 1.93], [149.22, 58.6, 162.45, 58.6, 1.93],
      [174.49, 58.6, 181.11, 58.6, 1.93], [78.46, 33.69, 85.44, 33.69, 1.93], [97.47, 33.69, 129.96, 33.69, 1.93], [104.33, 71.6, 104.33, 77.62, 1.93],
      [104.33, 52.35, 104.33, 58.6, 1.93], [104.33, 28.28, 104.33, 40.31, 1.93], [104.33, 3.01, 104.33, 16.25, 1.93], [129.96, 52.35, 129.96, 58.6, 1.93],
      [129.96, 3.01, 129.96, 40.31, 1.93], [155.84, 76.41, 155.84, 83.63, 1.93], [155.84, 58.6, 155.84, 64.38, 1.93], [155.84, 52.35, 155.84, 58.6, 1.93],
      [155.84, 3.01, 155.84, 40.31, 1.93], [181.11, 54.75, 181.11, 83.63, 1.93], [181.11, 33.69, 181.11, 41.52, 1.93], [129.96, 83.63, 137.18, 83.63, 1.93],
      [149.22, 83.63, 162.45, 83.63, 1.93], [174.49, 83.63, 187.73, 83.63, 1.93], [200.96, 83.63, 206.98, 83.63, 1.93], [155.84, 101.68, 155.84, 109.51, 1.93],
      [155.84, 83.63, 155.84, 89.65, 1.93], [181.11, 101.68, 181.11, 109.51, 1.93], [181.11, 83.63, 181.11, 89.65, 1.93], [129.96, 100.48, 129.96, 109.51, 1.93],
      [129.96, 83.63, 129.96, 88.45, 1.93]
    ],
    B: [
      [-8.5, 2.5, -8.5, 14], [-8.5, 26, -8.5, 64], [-8.5, 76, -8.5, 86.5],
      [-8.5, 0, 25, 0], [30, 0, 52, 0], [58, 0, 103.2, 0], [107, 0, 149.3, 0],
      [18, 109.3, 77.1, 109.3], [18, 109.3, 18, 102],
      [18, 10, 18, 20], [18, 40, 18, 52], [18, 74, 18, 95],
      [77.1, 12, 77.1, 17], [77.1, 35, 77.1, 45], [77.1, 58, 77.1, 65], [77.1, 80, 77.1, 85],
      [149.3, 0, 149.3, 38], [149.3, 48, 149.3, 84.3]
    ]
  };

  const columns = {
    G: [[45.2, 10.25], [78.5, 83.7], [104.3, 83.7],
        ...[78.5, 104.3, 130, 155.8, 181.1].flatMap(x => [[x, 33.75], [x, 57.9]]),
        [130, 83.7], [155.8, 83.7], [181.1, 83.7]],
    B: [...[18, 44.2, 77.1, 103.2, 129.1].flatMap(x => [[x, 0], [x, 33.5], [x, 58.8], [x, 84.3], [x, 109.3]]),
        [155.2, 33.5], [155.2, 58.8], [155.2, 109.3], [180.7, 105], [211, 105], [211, 58.8]]
  };

  // A lower floor, read from the 360 photos of December 23, not measured: Grant Hall, Gallery 5 and the north part of
  // Gallery 6 sit five steps (about 2'-11") below the rest of the ground floor. Steps go up to the Grant doors and up
  // again to the Corner Window (captures 021, 022, 024). Where the lower floor meets the upper one without a wall, a
  // flight of four treads makes up the difference; those at the west openings are assumed. Field verify.
  const lower = {
    dz: -2.92, verify: 'Floor level, five risers at about 7", read from photos',
    poly: [[155.8, 40.3], [181.1, 40.3], [181.1, 83.7], [216, 83.7], [216, 111.3], [155.8, 111.3]],
    raised: [[0, 0], ...arc, [216, 83.7], [181.1, 83.7], [181.1, 40.3], [155.8, 40.3], [155.8, 111.3], [96.4, 111.3], [96.4, 91.5], [48.3, 91.5], [48.3, 83.5], [20.4, 83.5], [0, 49.5]],
    // flights: [x0, y0, x1, y1] along the upper edge, and the way down into the lower floor
    steps: [
      { a: [155.8, 40.3], b: [181.1, 40.3], down: [0, 1] },      // inside Gallery 6 (capture 024)
      { a: [181.1, 40.3], b: [181.1, 54.75], down: [-1, 0] },    // through the arch from the Corner Window (capture 022)
      { a: [187.73, 83.7], b: [216, 83.7], down: [0, 1] },       // Corner Window to Grant Hall
      { a: [216, 93], b: [216, 101], down: [-1, 0], off: 1 },            // up to the Grant doors (capture 021)
      { a: [155.8, 40.3], b: [155.8, 52.35], down: [1, 0] },     // from Encounter Room 4, assumed
      { a: [155.8, 64.38], b: [155.8, 76.41], down: [1, 0] },    // assumed
      { a: [155.8, 89.65], b: [155.8, 101.68], down: [1, 0] }    // from Guest Services, assumed
    ],
    cuts: { G13: 40.3 }                                          // rooms split by the step: the y of the line
  };
  const within = ([x, y], q) => q.reduce((c, a, i) => { const b = q[(i + 1) % q.length]; return (a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0] ? !c : c; }, false);
  /** Floor height at a point of a level, with the lower floor. */
  const floorAt = (level, x, y) => levels[level].ff + (level === 'G' && within([x, y], lower.poly) ? lower.dz : 0);
  /** The same, with the treads where a flight meets the lower floor: the height under someone's feet. */
  const stepAt = (level, x, y) => {
    const f = floorAt(level, x, y);
    if (level !== 'G' || f === levels.G.ff) return f;
    const n = 5, going = 11 / 12;
    return lower.steps.reduce((h, { a, b, down, off = 0 }) => {
      const d = (x - a[0]) * down[0] + (y - a[1]) * down[1] - off, w = down[0] ? [y, a[1], b[1]] : [x, a[0], b[0]];
      return w[0] < w[1] || w[0] > w[2] || d >= (n - 1) * going ? h : Math.max(h, levels.G.ff + lower.dz * (d < 0 ? 0 : Math.floor(d / going) + 1) / n);
    }, f);
  };
  /** A room's floor as pieces, each flat: [{ poly, ff }]. */
  const floorsOf = z => {
    const y = z.level === 'G' && lower.cuts[z.id];
    if (y == null || y === false) { const c = z.poly.reduce((t, p) => [t[0] + p[0] / z.poly.length, t[1] + p[1] / z.poly.length], [0, 0]); return [{ poly: z.poly, ff: floorAt(z.level, ...c) }]; }
    const clip = keep => { const out = []; z.poly.forEach((p, i) => { const q = z.poly[(i + 1) % z.poly.length], pi = keep(p), qi = keep(q); if (pi) out.push(p); if (pi !== qi) { const t = (y - p[1]) / (q[1] - p[1]); out.push([p[0] + t * (q[0] - p[0]), y]); } }); return out; };
    return [{ poly: clip(p => p[1] <= y), ff: levels.G.ff }, { poly: clip(p => p[1] >= y), ff: levels.G.ff + lower.dz }];
  };

  // Openings through the ground slab
  const voids = {
    clearing: { x0: 104.3, x1: 130, y0: 9.6, y1: 57.9, z0: -15, z1: 19.5 },   // 25'-8" x 48'-4", 34'-6" tall
    oval:     { cx: 62, cy: 47, rx: 10.4, ry: 10.8 },                            // 20'-10" x 21'-7" stair well
    stair2:   { x0: 109, x1: 131, y0: 77, y1: 83 }                               // 21'-8" x 6'-0"
  };

  const shafts = [{ x0: 36.7, x1: 44.4, y0: 65, y1: 75 }, { x0: 172, x1: 180.5, y0: 60, y1: 72 }];

  const entries = [
    { id: 'E1', name: 'Sutter entry', at: [62, 0] },
    { id: 'E2', name: 'Corner entry', at: [202.8, 8.7] },
    { id: 'E3', name: 'Grant entry',  at: [216, 97] }
  ];

  const R = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

  /* Program families. Their colors are the legend everywhere on the site. */
  const cats = {
    arrival:   { name: 'Arrival',             color: '#8e989d' },
    encounter: { name: 'Encounter',           color: '#ef5a2f' },
    immersive: { name: 'Immersive',           color: '#3ea3c6' },
    gallery:   { name: 'Galleries',           color: '#c9a46c' },
    deeptime:  { name: 'Deep Time',           color: '#7a6fb0' },
    theater:   { name: 'Theater + dining',    color: '#c2477a' },
    retail:    { name: 'Shop + café',         color: '#4f9a78' },
    support:   { name: 'Support',             color: '#b9c2c6' }
  };

  /* Rooms, from the SD-601 schedule. day / night: what the room does in
     NUZOO Day and NUZOO After Dark (Travis, Dec 2026: the theater is the
     immersive room for the restaurant, and it entertains the café by day).
     refs: images that show the intent; r3: the Round 3 view of the room. */
  const zones = [
    { id: 'G1', name: 'West Hall', level: 'G', poly: [[0, 0], [45, 0], [45, 83.5], [20.4, 83.5], [0, 49.5]],
      area: 3426, ceil: '14′-0″', occ: 115, tech: '', verify: 'Floor level vs Sutter',
      cat: 'theater', day: 'The NUZOO theater, café seating inside the immersive room',
      night: 'The NUZOO theater becomes the restaurant: dinner inside the encounter',
      refs: ['media/refs/mezz-01.jpg', 'media/refs/mezz-02.jpg'], motion: ['Amphimez01', 'Flocks_01'] },
    { id: 'G2', name: 'Sutter Entry', level: 'G', poly: R(53, 0, 71, 9.6), eye: { at: [62, 4], look: 0 },
      area: 341, ceil: '14′-0″', occ: 12, tech: 'Portal media', cat: 'arrival',
      day: 'Daytime entry and ticket scan', night: 'After Dark arrival, host stand for the theater' },
    { id: 'G3', name: 'The Rotunda', level: 'G', poly: [[45.2, 9.6], [78.5, 9.6], [78.5, 83.5], [45.2, 83.5]], eye: { at: [62, 22], look: 0 },
      area: 2447, ceil: '15′ to 22′-6″ vault', occ: 82, tech: 'Niche vitrines, okapi + bird', verify: 'Vault crown height',
      cat: 'encounter', nightCat: 'theater', day: 'Niche vitrines around the oval stair',
      night: 'Candlelit stage under the arch: quartet, harp, a spotlit hunt',
      refs: ['media/refs/quartet-owl.jpg', 'media/refs/cheetah-spotlight.jpg'], motion: ['HarpOwl01', 'Fin_01'], r3: 'media/r3/r3-12.jpg' },
    { id: 'G4', name: 'Encounter Room 1', level: 'G', poly: R(78.5, 57.9, 104.3, 77.5),
      area: 492, ceil: '14′-0″', occ: 17, tech: 'LED wall', cat: 'encounter',
      day: 'Encounter: one animal, life size', night: 'Encounter, lit low', r3: 'media/r3/r3-13.jpg' },
    { id: 'G5', name: 'Stair Hall', level: 'G', poly: R(104.3, 57.9, 155.8, 83.7),
      area: 1289, ceil: '14′-0″', occ: 43, tech: 'Backlit wall, Stair 2', verify: 'Stair 2 opening',
      cat: 'arrival', day: 'Hinge between the encounter rooms, Stair 2 down to the ocean',
      night: 'Route down to Open Ocean', r3: 'media/r3/r3-15.jpg' },
    { id: 'G6', name: 'Encounter Room 2', level: 'G', poly: R(78.5, 33.75, 104.3, 57.9),
      area: 644, ceil: '14′-0″', occ: 22, tech: 'LED wall, musk ox', cat: 'encounter',
      day: 'Encounter: musk ox', night: 'Encounter, lit low', r3: 'media/r3/r3-13.jpg' },
    { id: 'G7', name: 'Encounter Room 3', level: 'G', poly: R(78.5, 9.6, 104.3, 33.75),
      area: 794, ceil: '14′-0″', occ: 27, tech: 'LED wall', cat: 'encounter',
      day: 'Encounter', night: 'Okapi and modular synth: a listening room',
      refs: ['media/refs/okapi-synth.jpg'] },
    { id: 'G8', name: 'The Clearing', level: 'G', poly: R(104.3, 9.6, 130, 57.9), eye: { at: [117, 61.5], look: 180 },
      area: 1240, ceil: '34′-6″ void', occ: 0, tech: 'View down to Open Ocean', verify: 'Slab + beams at 4/5',
      cat: 'immersive', day: 'A new hole in the floor: look down into the ocean',
      night: 'Light from the ocean rises through the building', r3: 'media/r3/r3-17.jpg' },
    { id: 'G9', name: 'Encounter Room 4', level: 'G', poly: R(130, 33.75, 155.8, 57.9),
      area: 644, ceil: '14′-0″', occ: 22, tech: 'LED wall', cat: 'encounter',
      day: 'Encounter', night: 'Encounter, lit low' },
    { id: 'G10', name: 'Quiet Room', level: 'G', poly: R(130, 0, 155.8, 33.75),
      area: 794, ceil: '14′-0″', occ: 27, tech: 'Low light, acoustic', cat: 'encounter',
      day: 'Low light, a place to sit', night: 'Lounge' },
    { id: 'G11', name: 'Grant Hall', level: 'G', poly: R(155.8, 83.7, 216, 111.3),
      area: 1993, ceil: '14′-0″', occ: 67, tech: 'Shop, café', cat: 'retail',
      day: 'The flagship store: apparel and stuffies, off the Grant entry', night: 'Bar and late shop',
      refs: ['media/retail/rp-03.jpg', 'media/retail/rp-04.jpg'] },
    { id: 'G12', name: 'Gallery 5', level: 'G', poly: R(155.8, 57.9, 181.1, 83.7),
      area: 633, ceil: '14′-0″', occ: 22, tech: 'Vitrines', cat: 'gallery',
      day: 'Vitrines', night: 'Night gallery' },
    { id: 'G13', name: 'Gallery 6', level: 'G', poly: R(155.8, 0, 181.1, 57.9),
      area: 1405, ceil: '14′-0″', occ: 47, tech: 'Reptile vitrines', cat: 'gallery',
      day: 'Reptile vitrines', night: 'The long gallery after dark: big cats in the frames',
      refs: ['media/refs/hunt-gallery.jpg'], motion: ['Kill_01'] },
    { id: 'G14', name: 'The Corner Window', level: 'G', eye: { at: [194, 52], look: 160 }, poly: [[181.1, 0], [189, 0], ...arc.slice(1, -1), [216, 27], [216, 83.7], [181.1, 83.7]],
      area: 2724, ceil: '14′-0″', occ: 91, tech: 'Window displays, rhino, fox', verify: 'Curved glass, sill',
      cat: 'gallery', day: 'The street sees the animals through the curved glass',
      night: 'NUZOO After Dark on Grant: the window is the sign',
      refs: ['media/refs/after-dark-grant.jpg'], r3: 'media/r3/r3-14.jpg' },
    { id: 'G15', name: 'Guest Services', level: 'G', poly: R(96.4, 83.7, 155.8, 111.3),
      area: 1510, ceil: '14′-0″', occ: 11, tech: 'WCs, coats, staff', cat: 'support',
      day: 'WCs, coats, staff', night: 'Coat check for the theater' },

    { id: 'B1', name: 'The Shoreline', level: 'B', poly: R(44.2, 0, 103.2, 33.5), eye: { at: [70, 14], look: 0 },
      area: 2463, ceil: '11′-6″', occ: 83, tech: 'Oculus, shoreline media', cat: 'immersive',
      day: 'Arrive at the foot of the oval stair: land meets water', night: 'Shoreline lounge', r3: 'media/r3/r3-16.jpg' },
    { id: 'B2', name: 'Open Ocean', level: 'B', eye: { at: [84, 62], look: 125 }, poly: [[44.2, 33.5], [103.2, 33.5], [103.2, 0], [129.1, 0], [129.1, 84.3], [44.2, 84.3]],
      area: 3923, ceil: '11′-6″', occ: 262, tech: '30′ LED wall, humpback', verify: 'Clear height to slab',
      cat: 'immersive', day: 'The humpback passes: the 30′ wall under the Clearing',
      night: 'DJ nights beneath the aquatic portals',
      refs: ['media/refs/dj-aquatic.jpg'], r3: 'media/r3/r3-18.jpg' },
    { id: 'B3', name: 'Deep Time I', level: 'B', poly: R(18, 84.3, 77.1, 109.3),
      area: 1440, ceil: '11′-6″', occ: 48, tech: 'Altered scale', cat: 'deeptime',
      day: 'Altered scale', night: 'Altered scale' },
    { id: 'B4', name: 'Deep Time II', level: 'B', poly: R(18, 0, 44.2, 84.3),
      area: 1961, ceil: '11′-6″', occ: 66, tech: 'Altered scale', cat: 'deeptime',
      day: 'Altered scale', night: 'Altered scale' },
    { id: 'B5', name: 'Deep Time III', level: 'B', poly: R(-8.5, 0, 18, 84.3),
      area: 2278, ceil: '11′-6″', occ: 76, tech: 'Fossil vault', cat: 'deeptime',
      day: 'Fossil vault', night: 'Fossil vault' },
    { id: 'B6', name: 'Microcosm', level: 'B', poly: R(-35, 0, -8.5, 84.3),
      area: 1761, ceil: '11′-6″', occ: 59, tech: 'Cabinets', cat: 'gallery',
      day: 'Cabinets of the very small', night: 'Cabinets' },
    { id: 'B7', name: 'Microcosm II', level: 'B', poly: R(129.1, 0, 149.3, 84.3),
      area: 1613, ceil: '11′-6″', occ: 54, tech: 'Quiet booths', cat: 'gallery',
      day: 'Quiet booths', night: 'Quiet booths' },
    { id: 'B8', name: 'Washrooms + MEP', level: 'B', poly: R(-35, -13.3, 202.3, 0),
      area: 2071, ceil: '11′-6″', occ: 14, tech: 'WCs, MEP', verify: 'Vault depth, damp', cat: 'support',
      day: 'WCs in the sidewalk vault', night: 'WCs' },
    { id: 'B9', name: 'Back of house', level: 'B',
      poly: [[149.3, 0], [202.3, 0], [216.5, 15.3], [216.5, 136.5], [-62, 136.5], [-62, -13.3], [-35, -13.3], [-35, 109.3], [149.3, 109.3]],
      area: 22638, ceil: '11′-6″', occ: 76, tech: 'Servers, plant, stock', verify: 'Plant room, risers', cat: 'support',
      day: 'Servers, plant, stock', night: 'Servers, plant, stock' }
  ];

  // Round 4 renders per room (after dark first, then day where it exists)
  const R4 = {'G1': 'west-hall', 'G3': 'rotunda', 'G4': 'encounter', 'G6': 'encounter', 'G7': 'encounter', 'G9': 'encounter', 'G5': 'stair-2', 'G8': 'clearing', 'G11': 'grant-hall', 'G13': 'gallery-6', 'G14': 'corner-window', 'B1': 'shoreline', 'B2': 'open-ocean'}, R4DAY = ['corner-window', 'rotunda', 'open-ocean', 'grant-hall'];
  zones.forEach(z => { const f = R4[z.id]; if (f) z.r4 = [`media/r4/r4-${f}-night.jpg`, ...(R4DAY.includes(f) ? [`media/r4/r4-${f}-day.jpg`] : [])]; });

  const totals = { groundNet: 20376, basementNet: 40148, groundGross: 21259, basementGross: 41386, occupants: 1343 };

  return { geo, levels, corner, ground, facade, basement, grid, walls, columns, voids, shafts, entries, cats, zones, totals, lower, floorAt, stepAt, floorsOf };
})();
