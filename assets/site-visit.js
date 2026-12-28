/* ------------------------------------------------------------------
   The site visit of December 23, 2026, as data.

   Photos and design notes come from Travis's Site Atlas (December 27, 2026).
   Positions are ours: worked out by matching the doors, arches and stairs in
   each photo to building.js. Approximate, not surveyed.

   photos: at = [x, y] in building feet, north = compass heading of the
   middle of the panorama, look = the direction it opens on.
   match: strong  the atlas and the plan agree
          placed  openings in the photo line up with the plan
          likely  best reading, needs a second look
          room    we know the area, not the spot
   atlas: the rooms the atlas listed as candidates.
   hi: width of the larger file in media/site/<hi>/, once it exists.
   Files are made by tools/site-photos.py. This site is public: photos that
   show people from the visit are left out.
------------------------------------------------------------------- */
window.VISIT = {
  date: 'December 23, 2026',
  base: 'media/site/',
  width: 2048,
  hi: 4096,
  eye: 5.8,
  taken: 41,
  match: {
    strong: 'Strong match', placed: 'Matched to the plan', likely: 'Likely room, please check', room: 'Area known, spot not placed'
  },
  photos: [
    { id: '009', time: '11:22 am', rooms: ["G1"], at: [11, 27], north: 95, look: 98, match: 'placed', atlas: ["G14", "G11", "G1"],
      see: "West end of the hall: timber floor and ceiling, the arch to the Rotunda, the 255 Sutter doors." },
    { id: '010', time: '11:23 am', rooms: ["G1"], at: [29, 23], north: 94, look: 94, match: 'placed', atlas: ["G14", "G11", "G1"],
      see: "Through the arch you can see the Rotunda and the rooms beyond it on one straight line." },
    { id: '011', time: '11:24 am', rooms: ["G3"], at: [62, 36], north: 269, look: 350, match: 'strong', atlas: ["G3"],
      see: "Upper landing of the oval stair, under the barrel vault. The reference for the sky ceiling." },
    { id: '012', time: '11:24 am', rooms: ["G3", "G2"], at: [61.5, 18.5], north: 258, look: 0, match: 'strong', atlas: ["G3"],
      see: "Just inside the Sutter doors, looking up the length of the vault." },
    { id: '013', time: '11:24 am', rooms: ["G7"], at: [90.5, 22.5], north: 97, look: 90, match: 'placed', atlas: ["G13", "G4", "G6", "G7", "G9"],
      see: "Dark bays and a deep niche on the Sutter side. One of the rooms to test for the white rhino." },
    { id: '014', time: '11:25 am', rooms: ["G8"], at: [116.5, 21], north: 97, look: 90, match: 'placed', atlas: ["G3", "G4", "G12"],
      see: "The Clearing today: a stone floor with dark recesses, no opening to the basement yet." },
    { id: '015', time: '11:26 am', rooms: ["G6"], at: [91.5, 45], north: 353, look: 270, match: 'placed', atlas: ["G13", "G4", "G6", "G7", "G9"],
      see: "Black bays between two arches: the Rotunda stair to the west, the Clearing to the east." },
    { id: '017', time: '11:27 am', rooms: ["G4"], at: [92, 63], north: 271, look: 300, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G13"],
      see: "White niches, a dark display wall and the round light fitting. The arch leads to the back of the Rotunda." },
    { id: '020', time: '11:29 am', rooms: ["G11"], at: [168, 97], north: 342, look: 90, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G12", "G13"],
      see: "West part of the hall, with the counter and the timber screens towards the Grant doors." },
    { id: '021', time: '11:29 am', rooms: ["G11"], at: [199, 97], north: 7, look: 90, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G12", "G13"],
      see: "The 256 Grant doors. Steps go up to the street and up again to the Corner Window, so this floor sits lower." },
    { id: '022', time: '11:29 am', rooms: ["G14"], at: [201, 45.5], north: 275, look: 270, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G12", "G13"],
      see: "Looks through the arch, down the steps and along the whole building to the Sutter side." },
    { id: '023', time: '11:30 am', rooms: ["G14"], at: [199, 16], north: 147, look: 135, match: 'placed', atlas: ["G2", "G14", "G3"],
      see: "The corner entry under the clock: patterned floor and curved ribbed walls." },
    { id: '024', time: '11:30 am', rooms: ["G13"], at: [168, 18], north: 183, look: 90, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G12", "G13"],
      see: "South end of the gallery. Steps go down to the lower part, towards Grant Hall." },
    { id: '026', time: '11:32 am', rooms: ["B2"], at: [110, 70], north: 254, look: 320, match: 'placed', atlas: ["G5", "B1"],
      see: "Foot of the second stair, with the green glass wall behind it." },
    { id: '027', time: '11:32 am', rooms: ["B2"], at: [89.5, 69], north: 93, look: 60, match: 'placed', atlas: ["G5", "B1"],
      see: "Looking at the second stair from the bay beside it." },
    { id: '029', time: '11:33 am', rooms: ["B4", "B5"], at: [19, 71.5], north: 281, look: 330, match: 'placed', atlas: ["G13", "G4", "G6", "G7", "G9"],
      see: "Charcoal gallery around two columns. Good for low light: night animals or cats." },
    { id: '030', time: '11:34 am', rooms: ["B4", "B5"], at: [19, 46], north: 84, look: 90, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "White gallery with openings on all sides. The oval stair is through the east opening." },
    { id: '031', time: '11:34 am', rooms: ["B5"], at: [5, 16.5], north: 11, look: 0, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "White niches, with the restrooms behind. Lines up with the charcoal gallery to the north." },
    { id: '032', time: '11:34 am', rooms: ["B4"], at: [30.5, 18.5], north: 355, look: 45, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "Corner bay: the oval stair hall to the east, the white gallery to the north." },
    { id: '033', time: '11:34 am', rooms: ["B1"], at: [67, 19], north: 353, look: 350, match: 'placed', atlas: ["G3", "G5", "B1"],
      see: "The oval stair arrives here, on a stone floor with full-height openings." },
    { id: '034', time: '11:35 am', rooms: ["B1"], at: [89.5, 19.5], north: 338, look: 330, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "East bay of the Shoreline, with a long counter on the Sutter side." },
    { id: '035', time: '11:35 am', rooms: ["B2"], at: [115.5, 18], north: 328, look: 0, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "Under the Clearing: this is where the new opening would come down." },
    { id: '036', time: '11:35 am', rooms: ["B9"], match: 'room', atlas: ["B2", "B3", "B4", "B5", "B6", "B7", "B9"],
      see: "Unfinished stock area with exposed ducts and columns. Position not worked out yet." },
    { id: '037', time: '11:36 am', rooms: ["B9"], match: 'room', atlas: ["B2", "B3", "B4", "B5", "B6", "B7", "B9"],
      see: "Unfinished corridor along the old outer wall. Position not worked out yet." },
    { id: '038', time: '11:36 am', rooms: ["B9"], match: 'room', atlas: ["B2", "B3", "B4", "B5", "B6", "B7", "B9"],
      see: "Unfinished area with heavy conduit and duct runs overhead. Position not worked out yet." },
    { id: '039', time: '11:37 am', rooms: ["B7"], at: [139, 50], north: 89, look: 90, match: 'likely', atlas: ["G15", "B8", "B9"],
      see: "Old fitting rooms with curved partitions. The west side of the basement has a similar curved wall, so check this one." },
    { id: '040', time: '11:37 am', rooms: ["B2"], at: [117, 16], north: 356, look: 0, match: 'placed', atlas: ["G4", "G6", "G7", "G9", "G10", "G12", "G13"],
      see: "Under the Clearing, taken straight below the round light fitting." },
  ],
  concepts: [
    { id: 'C01', src: 'media/concepts/c01.jpg', name: "Sky ceiling with large birds, from the landing", rooms: ["G3"], check: "Priority: compare to actual upper landing. Preserve arch and railing." },
    { id: 'C02', src: 'media/concepts/c02.jpg', name: "Sky ceiling, from below", rooms: ["G3", "B1"], check: "Alternate concept. Actual ceiling shape must be reconciled." },
    { id: 'C03', src: 'media/concepts/c03.jpg', name: "White rhino in a recess", rooms: ["G3", "G4", "G6", "G7", "G9"], check: "Test 1:1 adult white rhino and enclosure depth." },
    { id: 'C04', src: 'media/concepts/c04.jpg', name: "White rhino on an open stage", rooms: ["G3", "G4", "G6", "G7", "G9"], check: "Alternate layout. Verify physical vs rendered foreground." },
    { id: 'C05', src: 'media/concepts/c05.jpg', name: "White rhino up close", rooms: ["G3", "G4", "G6", "G7", "G9"], check: "Test viewing distance and aperture." },
    { id: 'C06', src: 'media/concepts/c06.jpg', name: "Wild cats gallery", rooms: ["G13"], check: "Candidate for Gallery 6. Confirm plan match." },
    { id: 'C07', src: 'media/concepts/c07.jpg', name: "Tiger portal, sculpted frame", rooms: ["G13", "G4", "G6", "G7", "G9"], check: "Alternative visual language, not geometry-verified." },
    { id: 'C08', src: 'media/concepts/c08.jpg', name: "Lion at the stair", rooms: ["G3", "G5", "B1"], check: "Review path and stair clearance before choosing site." },
    { id: 'C09', src: 'media/concepts/c09.jpg', name: "T. rex", rooms: ["B3", "B4", "B5", "G3"], check: "Concept only. Fit to actual height and width before assignment." },
    { id: 'C10', src: 'media/concepts/c10.jpg', name: "Elephant, large portal", rooms: ["G3", "G13", "G8"], check: "Check adult animal fit and sightlines." },
    { id: 'C11', src: 'media/concepts/c11.jpg', name: "Tiger in a classical frame", rooms: ["G13"], check: "Alternative to C06/C07." },
  ],
  // design direction and what to test, room by room
  rooms: {
    G1: { idea: "Day café and theater. After-dark plant-based dining, lectures, performances.", test: "Test independent access, seating turnover, sound isolation and pre/post-show crowd surges." },
    G2: { idea: "Timed ticketing, scan gates and welcome.", test: "Test arrival queue spillback and accessible bypass." },
    G3: { idea: "Seamless sky across the existing vaulted ceiling. Large birds flying overhead. Day wildlife. Evening quartet.", test: "Verify vault geometry, projection surface, lighting and stair clearance. Avoid gathering at rail." },
    G4: { idea: "Small or medium life-size animal encounter. Use existing niches.", test: "Verify viewing depth and doorway dwell." },
    G5: { idea: "Night forest or birds above stairs. Keep circulation clear.", test: "Test directional flow and queuing clear of stairs." },
    G6: { idea: "Musk ox. Explore other ungulates.", test: "Measure portal depth and pedestrian clearance." },
    G7: { idea: "Primate or okapi trial. Oversized subject only if actual scale fits.", test: "Test viewing congregation and alternate routes." },
    G8: { idea: "Proposed 34 ft 6 in vertical opening to Open Ocean. Whale encounter.", test: "Structural concept only. Engineer to verify slab opening, guardrails and load paths." },
    G9: { idea: "Small carnivore, birds or reptiles. Configure modular display.", test: "Measure recess widths, display depth and clear circulation." },
    G10: { idea: "Low stimulation, seating and optional wildlife ambience.", test: "Check accessibility, sound isolation and quiet use." },
    G11: { idea: "Natural materials, apparel and plush. Independent public entry where feasible.", test: "Test checkout queues, retail-only traffic and exit routing." },
    G12: { idea: "Small species, birds, reptiles and insects.", test: "Measure recesses and maintain accessible viewing." },
    G13: { idea: "Life-size cat portals integrated into the existing architecture.", test: "Check portal width and depth plus visitor separation." },
    G14: { idea: "Street-facing wildlife. Possible okapi and watering hole.", test: "Test daylight control, sightlines, frontage and queue overlap." },
    G15: { idea: "Guest services, wayfinding and amenities.", test: "Verify service capacity and accessibility." },
    B1: { idea: "Ocean portals at oval stair arrival. Night programming.", test: "Resolve staircase discharge and avoid stopping in travel path." },
    B2: { idea: "30-ft LED wall with whales and aquatic wildlife. DJ nights.", test: "Investigate crowd concentration, acoustic isolation, lighting and structural support." },
    B3: { idea: "Life-size prehistoric encounters. Select species based on clear dimensions.", test: "Check rigging, height and viewing distance." },
    B4: { idea: "T. rex or other large extinct species where height and length permit.", test: "Compare actual animal dimensions to physical volume." },
    B5: { idea: "Extinct megafauna. Woolly rhino or mammoth trial.", test: "Check portal aperture and technical space." },
    B6: { idea: "Macro-scale insects, soil organisms and micro habitats.", test: "Test throughput and sensory comfort." },
    B7: { idea: "Aquatic microcosm and mollusks. Interactive content.", test: "Test linger time, sound and accessible interaction." },
    B8: { idea: "Washrooms and mechanical/electrical/plumbing.", test: "Verify actual requirements, access and capacity with project team." },
    B9: { idea: "Storage, fabrication, staff and service. No public programming assumed.", test: "Field verify actual usable footprint and service access." },
  },
  priorities: [
    { room: 'G3', name: 'Sky over the Rotunda', text: 'A seamless sky on the existing vault, with large birds overhead. Keep the stair as it is.' },
    { room: 'G7', name: 'White rhino', text: 'Room not decided. Check which one fits a full-size adult: Encounter Rooms 2 and 3 are the ones to compare.' },
    { room: 'G13', name: 'Wild cats', text: 'Life-size cats in Gallery 6, in calm, neutral settings.' },
    { room: 'G8', name: 'The whale opening', text: 'Test the view from the Clearing down to Open Ocean. Structure, fire and access need review.' },
    { room: 'G1', name: 'West Hall, day and night', text: 'AMPHIMEZ: theater and café by day, restaurant after dark, with its own entrance.' }
  ],
  needs: [
    'Laser measurements, portal sizes and ceiling finishes',
    'Camera positions confirmed on site for all 41 photos',
    'Species size sheets for the life-size fit',
    'Timed entry, group sizes and the café and event schedule',
    'Structural, fire, access and services review'
  ]
};
