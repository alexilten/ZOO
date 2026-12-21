/* ------------------------------------------------------------------
   Site content. Edit this file to add, reorder or swap pages.

   Page types
     image      { type:'image', title, src }                 a drawing sheet, contained in 16:9
     photo      { type:'photo', title, src, cap, fit }       a picture, full bleed (fit:'contain' to letterbox)
     video      { type:'video', title, src, poster, cap }    loops while on screen
     statement  { type:'statement', title, kicker, body, cols:[[head, text]] }
     app        { type:'app', title }                        the live Explorer
     placeholder{ type:'placeholder', title, brief }         page still to be made
   A chapter with dark:true sits on black (After Dark).
------------------------------------------------------------------- */
window.SITE = {
  project: 'NUZOO',
  stage: '256 Grant Avenue · Schematic design',
  title: 'The Flagship',
  lede: 'A working site for the San Francisco flagship: the building as it stands, what NUZOO does inside it by day and after dark, and a live model to cut open and explore.',

  /* The building: pinned pages over one live model.
     Each step tweens the model to a pose (see assets/model.js for the keys). */
  building: {
    id: 'building',
    title: 'The building',
    sub: 'The flagship in six moves',
    note: 'Model traced from the SD set, December 2026. All dimensions ±, field verify.',
    steps: [
      { kicker: '256 Grant Avenue', title: 'Wildlife, on Grant.',
        body: 'Albert Pissis’s 1908 “White House” on the corner of Grant and Sutter: a steel frame clad in terra cotta, five storeys over a basement, with a curved corner window. NUZOO takes the bottom two floors.',
        facts: [['62,645 sf', 'Gross, two floors'], ['≈1,343', 'Occupants'], ['3', 'Entries']],
        pose: { azim: 40, elev: 26, zoom: .95, cutZ: 90, upper: .95, explode: 0, xOn: 0, yOn: 0, tx: 8, ty: 18, tz: 0 }, mode: 'day' },
      { kicker: 'The stack', title: 'Two floors of a landmark.',
        body: 'Ground and basement only. The floors above stay as they are. The basement runs further than the building: west under 255 Sutter and south under the sidewalk.',
        facts: [['21,259 sf', 'Ground, gross'], ['41,386 sf', 'Basement, gross'], ['L2 to L5', 'Not in scope']],
        pose: { azim: 40, elev: 22, zoom: .8, cutZ: 90, upper: .3, explode: .85, xOn: 0, yOn: 0, tx: 6, ty: 4, tz: 0 }, mode: 'day' },
      { kicker: 'The ground', title: 'Fifteen rooms around an oval stair.',
        body: 'A dense column grid, a grand oval stair in the Rotunda, four encounter rooms with LED walls, and the Corner Window wrapping the street. Three ways in: Sutter, the corner and Grant.',
        facts: [['20,376 sf', 'Net'], ['14′-0″', 'Gallery ceilings'], ['15', 'Rooms']],
        pose: { azim: 32, elev: 50, zoom: 1.05, cutZ: 7, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: 0, ty: 0, tz: 4 }, labels: true, mode: 'day' },
      { kicker: 'The basement', title: 'Below the street, an ocean.',
        body: 'The oval stair lands at the Shoreline. Open Ocean takes the 30-foot wall under the Clearing; Deep Time and the Microcosm rooms run west into 255 Sutter.',
        facts: [['3,923 sf', 'Open Ocean'], ['262', 'Its occupants'], ['11′-6″', 'Clear height']],
        pose: { azim: 32, elev: 50, zoom: .9, cutZ: -8, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: -20, ty: -15, tz: 6 }, labels: true, mode: 'day' },
      { kicker: 'The section', title: 'Cut it open.',
        body: 'One new hole ties the two floors together. The Clearing drops 34′-6″ from the Level 2 structure to the basement floor, so you look down from the galleries into the ocean.',
        facts: [['34′-6″', 'The Clearing'], ['25′-8″ × 48′-4″', 'Opening'], ['1', 'Slab cut']],
        pose: { azim: 62, elev: 18, zoom: 1.25, cutZ: 90, upper: .35, explode: 0, xOn: 1, cutX: 117, xFlip: 0, yOn: 0, tx: 0, ty: 10, tz: 0 }, mode: 'day' },
      { kicker: 'Day into night', title: 'After dark, the building turns.',
        body: 'NUZOO Day runs nine to six. After Dark runs six to midnight. The theater in West Hall becomes the restaurant, the Rotunda becomes a stage, and Open Ocean hosts the DJ.',
        facts: [['9–6', 'NUZOO Day'], ['6–12', 'After Dark'], ['1', 'Theater, two uses']],
        pose: { azim: 32, elev: 50, zoom: 1.05, cutZ: 7, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: 0, ty: 0, tz: 4 }, labels: true, mode: 'night' },
      { kicker: 'What follows', title: 'What we unpack.',
        body: 'The intent from Travis, the live model to cut and click through, the drawings, the Round 3 views and the retail idea.',
        pose: { azim: 40, elev: 26, zoom: .95, cutZ: 90, upper: .95, explode: 0, xOn: 0, yOn: 0, tx: 8, ty: 18, tz: 0 }, mode: 'day' }
    ]
  },

  chapters: [
    {
      id: 'after-dark', title: 'Day and After Dark', sub: 'Travis’s references, December 2026', dark: true,
      lede: 'One building, two programmes. By day a family museum of encounters; after six, a supper club and stage where the animals are the room. The theater is the restaurant’s immersive environment, and it entertains the café by day.',
      deliverable: 'Programme intent and mood',
      pages: [
        { type: 'statement', title: 'Two programmes, one building', kicker: 'The idea',
          body: 'The NUZOO theater is the immersive environment for the restaurant. Double savings: the same room entertains the café by day.',
          cols: [['NUZOO Day · 9 to 6', 'Encounters, galleries, the ocean below. The shop and café on Grant.'],
                 ['NUZOO After Dark · 6 to 12', 'Dinner inside the theater. Concerts under the Rotunda arch. DJ nights at Open Ocean.'],
                 ['Still open', 'Hours: 9–5 / 5–12, or 9–6 / 6–12. Where the kitchen goes. How the switch-over runs.']] },
        { type: 'photo', title: 'NUZOO After Dark on Grant', src: 'media/refs/after-dark-grant.jpg', cap: 'The corner at night: the windows are the sign.' },
        { type: 'photo', title: 'The theater as dining room', src: 'media/refs/mezz-01.jpg', cap: 'Dinner inside the encounter. West Hall.' },
        { type: 'video', title: 'Dining, arctic', src: 'media/motion/Amphimez01.mp4', poster: 'media/motion/Amphimez01.jpg', cap: 'The view moves; the room stays.' },
        { type: 'photo', title: 'The theater as dining room, ocean', src: 'media/refs/mezz-02.jpg', cap: 'Same room, a different world.' },
        { type: 'video', title: 'Dining, flocks', src: 'media/motion/Flocks_01.mp4', poster: 'media/motion/Flocks_01.jpg', cap: 'Savanna at dusk through the arches.' },
        { type: 'photo', title: 'Candlelit quartet with a gliding owl', src: 'media/refs/quartet-owl.jpg', cap: 'The Rotunda arch as a stage.' },
        { type: 'video', title: 'Harp and owl', src: 'media/motion/HarpOwl01.mp4', poster: 'media/motion/HarpOwl01.jpg', cap: 'Music and the animal share the light.' },
        { type: 'photo', title: 'Diagonal spotlight on cheetah and gazelle', src: 'media/refs/cheetah-spotlight.jpg', cap: 'Behaviour is truth: the hunt, under one spotlight.' },
        { type: 'video', title: 'The finale', src: 'media/motion/Fin_01.mp4', poster: 'media/motion/Fin_01.jpg', cap: 'The arch, the crowd, the kill.' },
        { type: 'photo', title: 'Nocturnal hunt in the Grant gallery', src: 'media/refs/hunt-gallery.jpg', cap: 'The long gallery after dark.', fit: 'contain' },
        { type: 'video', title: 'Hunt in the galleries', src: 'media/motion/Kill_01.mp4', poster: 'media/motion/Kill_01.jpg', cap: 'Big cats in the frames.' },
        { type: 'photo', title: 'Moonlit okapi and modular synth', src: 'media/refs/okapi-synth.jpg', cap: 'An encounter room as a listening room.', fit: 'contain' },
        { type: 'photo', title: 'Nocturnal DJ beneath the aquatic portals', src: 'media/refs/dj-aquatic.jpg', cap: 'Open Ocean after dark, at the foot of the stair.' }
      ]
    },
    {
      id: 'explore', title: 'Explore the building', sub: 'Live model: cut, click, compare',
      lede: 'The building as a live model. Cut it by level or by section, explode the floors, click any room for its numbers and its intent, and flip between Day and After Dark.',
      deliverable: 'Live model and room data',
      pages: [
        { type: 'app', title: 'The Explorer' },
        { type: 'statement', title: 'How to use the Explorer', kicker: 'Controls',
          body: 'Everything on the right changes the model live. Drag to orbit, pinch or use + and − to zoom.',
          cols: [['Cut', 'Level cut slides a plane down through the building. The chips jump to the roof, Level 2, the ground plan and the basement plan.'],
                 ['Sections', 'A-A runs east–west through the oval stair and the Clearing. B-B runs north–south. Drag the red lines on the key plan, or flip which way you look.'],
                 ['Rooms', 'Click a room in the model, on the key plan or in the list. The card shows area, ceiling, occupancy, what it does by day and after dark, and the views.']] }
      ]
    },
    {
      id: 'drawings', title: 'Drawings', sub: 'Schematic design set, issued for site walk',
      lede: 'Eleven sheets traced from the 2015 permit set and the Rhino model: plans, sections, elevations, structure, egress, the room schedule and the site-walk checklist.',
      deliverable: 'SD set, December 2026',
      pages: [
        ['Cover and index', 'sd-01'], ['Ground floor plan', 'sd-02'], ['Basement plan', 'sd-03'], ['Section A-A', 'sd-04'],
        ['Section B-B', 'sd-05'], ['Elevation 1 · Sutter Street', 'sd-06'], ['Elevation 2 · Grant Avenue', 'sd-07'],
        ['Structure · grid, spans, new openings', 'sd-08'], ['Egress and occupancy', 'sd-09'], ['Room schedule', 'sd-10'], ['Site walk · field verify', 'sd-11']
      ].map(([title, f]) => ({ type: 'image', title, src: `media/sd/${f}.jpg` }))
    },
    {
      id: 'views', title: 'The views', sub: 'Round 3: where the views are, and what they see',
      lede: 'Where each view stands on the plans, the exploded building and encounter walls, then the rooms themselves from the street to the ocean.',
      deliverable: 'Round 3 renders',
      pages: [
        ['Ground floor · where the views are', 'r3-02'], ['Basement · where the views are', 'r3-03'], ['Ground floor · zones', 'r3-04'],
        ['Exploded · the building', 'r3-05'], ['Exploded · the encounter wall', 'r3-06'], ['Exploded · the Open Ocean wall', 'r3-07'], ['The cast', 'r3-08'],
        ['Sutter and Grant', 'r3-09'], ['Sutter and Grant at dusk', 'r3-10'], ['The Corner Window', 'r3-11'], ['The Rotunda', 'r3-12'],
        ['Encounter rooms', 'r3-13'], ['The Corner Window, inside', 'r3-14'], ['Stair 2', 'r3-15'], ['The Shoreline', 'r3-16'],
        ['The Clearing', 'r3-17'], ['Open Ocean', 'r3-18']
      ].map(([title, f]) => ({ type: 'image', title, src: `media/r3/${f}.jpg` }))
    },
    {
      id: 'retail', title: 'Take the wild home', sub: 'The flagship store, apparel and stuffies',
      lede: 'The store is the tactile last stop of the visit. It starts at the Grant Avenue entry: oak fixtures, low tables that bring the animals close, apparel along the walls.',
      deliverable: 'Retail pitch',
      pages: [
        'The retail idea', 'Let the encounter come home', 'The Grant Avenue flagship', 'A store built around discovery', 'Wildlife, translated',
        'A wardrobe with a point of view', 'Pattern, materials and accessories', 'Wild animals, made to hug', 'Familiar faces, unexpected finds',
        'From pocket to floor size', 'The first collection'
      ].map((title, i) => ({ type: 'image', title, src: `media/retail/rp-${String(i + 1).padStart(2, '0')}.jpg` }))
    }
  ]
};
