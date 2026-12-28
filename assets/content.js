/* ------------------------------------------------------------------
   Site content. Edit this file to add, reorder or swap pages.

   Page types
     image      { type:'image', title, src }                 a drawing sheet, contained in 16:9
     photo      { type:'photo', title, src, cap, fit }       a picture, full bleed (fit:'contain' to letterbox)
     video      { type:'video', title, src, poster, cap }    loops while on screen
     statement  { type:'statement', title, kicker, body, cols:[[head, text]] }
     app        { type:'app', title, app }                   the live Explorer; app:'crowd' opens it with the crowd on
     grid       { type:'grid', title, kicker, body, items:[{src, poster?, t, room}] }   a contact sheet; click to enlarge
     placeholder{ type:'placeholder', title, brief }         page still to be made
------------------------------------------------------------------- */
/* Round 4 renders (December 2026). night / day: the two versions of a view. */
const R4 = [
  ['Sutter and Grant at dusk', 'Street', 'sutter-grant', 0, 'Wet street, uplit facade, animals in the windows, guests arriving at the canopy.'],
  ['The Corner Window', 'G14', 'corner-window', 1, 'An okapi drinks at a brass-rimmed pool behind the curved glass.'],
  ['The Rotunda', 'G3', 'rotunda', 1, 'Under the lit vault: a string quartet and a flying owl after dark, a rhino on the wall by day.'],
  ['Encounter rooms', 'G4 · G6 · G7 · G9', 'encounter', 0, 'A whale wall framed in plaster, with lit fennec and pangolin cases.'],
  ['Stair 2', 'G5', 'stair-2', 0, 'A double-height night forest and a giant owl above the stair down.'],
  ['The Clearing', 'G8', 'clearing', 0, 'The whale wall rises about 34 feet through the new opening.'],
  ['The Shoreline', 'B1', 'shoreline', 0, 'A DJ by the oval stair, with spider crab and sea dragon walls.'],
  ['Open Ocean', 'B2', 'open-ocean', 1, 'Two whale walls over a polished stone floor.'],
  ['West Hall, the theater restaurant', 'G1', 'west-hall', 0, 'Dinner inside a curved musk ox tundra wall.'],
  ['Gallery 6 at night', 'G13', 'gallery-6', 0, 'Big cats in tall lit frames down the long gallery.'],
  ['Grant Hall, the flagship store', 'G11', 'grant-hall', 1, 'Oak fixtures, low tables of plush animals, apparel on the walls.']
].map(([title, room, f, day, note]) => ({ title, room, note, night: `media/r4/r4-${f}-night.jpg`, day: day ? `media/r4/r4-${f}-day.jpg` : null }));

window.SITE = {
  project: 'NUZOO',
  stage: '256 Grant Avenue · Schematic design',
  title: 'The Flagship',
  lede: 'The San Francisco flagship at 256 Grant: the building as it stands, a live model to cut open and walk through, the drawings, the views and the store.',

  /* The building: pinned pages over one live model.
     Each step tweens the model to a pose (see assets/model.js for the keys). */
  building: {
    id: 'building',
    title: 'The building',
    sub: 'The flagship in seven pages',
    note: 'Model traced from the SD set, December 2026. All dimensions ±, field verify.',
    steps: [
      { kicker: '256 Grant Avenue', title: 'Wildlife, on Grant.',
        body: 'Albert Pissis’s 1908 “White House” on the corner of Grant and Sutter: a steel frame clad in terra cotta, five stories over a basement, with a curved corner window. NUZOO takes the bottom two floors.',
        facts: [['62,645 sf', 'Gross, two floors'], ['≈1,343', 'Occupants'], ['3', 'Entries']],
        pose: { azim: 40, elev: 26, zoom: .95, cutZ: 90, upper: .95, explode: 0, xOn: 0, yOn: 0, tx: 8, ty: 18, tz: 0 }, mode: 'day' },
      { kicker: 'The stack', title: 'Two floors of a landmark.',
        body: 'NUZOO takes the ground floor and basement. The floors above stay as they are. The basement reaches past the building, east under 255 Sutter and north under the sidewalk.',
        facts: [['21,259 sf', 'Ground, gross'], ['41,386 sf', 'Basement, gross'], ['L2 to L5', 'Not in scope']],
        pose: { azim: 40, elev: 22, zoom: .8, cutZ: 90, upper: .3, explode: .85, xOn: 0, yOn: 0, tx: 6, ty: 4, tz: 0 }, mode: 'day' },
      { kicker: 'The ground', title: 'Fifteen rooms around an oval stair.',
        body: 'A dense column grid, the grand oval stair in the Rotunda, four encounter rooms with LED walls, and the Corner Window along the curved glass. Three entries: Sutter, the corner and Grant.',
        facts: [['20,376 sf', 'Net'], ['14′-0″', 'Gallery ceilings'], ['15', 'Rooms']],
        pose: { azim: 32, elev: 50, zoom: .9, cutZ: 7, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: 0, ty: 0, tz: 4 }, labels: true, mode: 'day' },
      { kicker: 'The basement', title: 'Below the street, an ocean.',
        body: 'The oval stair lands at the Shoreline. Open Ocean holds the 30-foot LED wall under the Clearing. Deep Time and the Microcosm rooms run east under 255 Sutter.',
        facts: [['3,923 sf', 'Open Ocean'], ['262', 'Its occupants'], ['11′-6″', 'Clear height']],
        pose: { azim: 32, elev: 50, zoom: .78, cutZ: -8, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: -14, ty: -15, tz: 6 }, labels: true, mode: 'day' },
      { kicker: 'The section', title: 'Cut it open.',
        body: 'One new opening ties the two floors together. The Clearing drops 34′-6″ from the Level 2 structure to the basement floor, so the galleries look straight down into the ocean.',
        facts: [['34′-6″', 'The Clearing'], ['25′-8″ × 48′-4″', 'Opening'], ['1', 'Slab cut']],
        pose: { azim: 62, elev: 18, zoom: 1.25, cutZ: 90, upper: .35, explode: 0, xOn: 1, cutX: 117, xFlip: 0, yOn: 0, tx: 0, ty: 10, tz: 0 }, mode: 'day' },
      { kicker: 'Day into night', title: 'After dark, the building turns.',
        body: 'NUZOO Day runs 9 to 6 and After Dark runs 6 to midnight. The theater in West Hall becomes the restaurant, the Rotunda becomes a stage, and Open Ocean hosts DJ nights.',
        facts: [['9–6', 'NUZOO Day'], ['6–12', 'After Dark'], ['1', 'Theater, two uses']],
        pose: { azim: 32, elev: 50, zoom: .9, cutZ: 7, upper: 0, explode: 0, xOn: 0, yOn: 0, tx: 0, ty: 0, tz: 4 }, labels: true, mode: 'night' },
      { kicker: 'Contents', title: 'What follows.',
        body: 'The live model to cut, click and walk through, then the drawings, the Round 3 views with Travis’s references, and the store.',
        pose: { azim: 40, elev: 26, zoom: .95, cutZ: 90, upper: .95, explode: 0, xOn: 0, yOn: 0, tx: 8, ty: 18, tz: 0 }, mode: 'day' }
    ]
  },

  chapters: [
    {
      id: 'explore', title: 'Explore the building', sub: 'Cut it, click it, walk through it',
      lede: 'The building as a live model. Cut it by level or section, pull the floors apart, open any room for its numbers and intent, step inside at eye level, and switch between Day and After Dark.',
      deliverable: 'Live model and room data',
      pages: [
        { type: 'app', title: 'The Explorer' },
        { type: 'statement', title: 'How to use the Explorer', kicker: 'Controls',
          body: 'The panel on the right drives the model. Drag to orbit, and pinch or use + and − to zoom.',
          cols: [['Cut', 'Level cut slides a plane down through the building. The chips jump to the roof, Level 2, the ground plan and the basement plan.'],
                 ['Sections', 'A-A runs east–west through the oval stair and the Clearing. B-B runs north–south. Drag the red lines on the key plan, or flip which way you look.'],
                 ['Rooms', 'Click a room in the model, on the key plan or in the list. The card shows area, ceiling, occupancy, what it does by day and after dark, and the views.']] }
      ]
    },
    {
      id: 'crowd', title: 'The crowd', sub: 'Who comes, where they stop, how the day flows',
      lede: 'A live simulation of people using 256 Grant, inside the same live model. Choose how many come, who they are and what kind of day it is, then watch the hours pass in timelapse, with heatmaps on the floors.',
      deliverable: 'Live simulation',
      pages: [
        { type: 'app', title: 'The live crowd', app: 'crowd' },
        { type: 'statement', title: 'How the crowd thinks', kicker: 'Method',
          body: 'Every person is simulated on their own, in the three layers professional crowd tools share: a plan, a route and a step.',
          cols: [['Plan', 'Each party weighs up the open touchpoints: how strong the pull is, what they like, what they have seen, how full it is and how far away. They stop, stay, tire after half an hour, and leave when their visit is done.'],
                 ['Route', 'People take the quickest way around walls and viewing areas. Between floors they choose the stair with the shortest walk plus wait. Step-free parties use the lift.'],
                 ['Step', 'Walking speed comes from the gap ahead, after Tordeux, Chraibi and Seyfried. In tests, doorways pass about 1.9 to 2.4 people per metre per second, and speed falls with density close to Weidmann’s curve.']] },
        { type: 'statement', title: 'What to trust, and what to test', kicker: 'Basis',
          body: 'The movement is checked against published measurements. What visitors want is our assumption until there is real visitor data.',
          cols: [['From the drawings', 'Walls, columns, stairs, doors and the load of each room come from the SD set. The full crowd is its 1,343 occupants. Lift 2 is left out because it lands in back of house in the basement.'],
                 ['Assumed', 'Group mixes, visit lengths, time at each stop, touchpoint positions, stair capacity and the day’s programme. They all live in one file, assets/crowd-data.js.'],
                 ['Reading the numbers', 'Elbow room means better than 24 sq ft each when walking, or 7 when standing: levels A to C on the US highway manual scales. Clear the building is a flow study, not a code egress analysis.']] }
      ]
    },
    {
      id: 'drawings', title: 'Drawings', sub: 'Schematic design set, issued for site walk',
      lede: 'Eleven sheets traced from the 2015 permit set and the Rhino model: plans, sections, elevations, structure, egress, the room schedule and the site walk checklist.',
      deliverable: 'SD set, December 2026',
      pages: [
        ['Cover and index', 'sd-01'], ['Ground floor plan', 'sd-02'], ['Basement plan', 'sd-03'], ['Section A-A', 'sd-04'],
        ['Section B-B', 'sd-05'], ['Elevation 1 · Sutter Street', 'sd-06'], ['Elevation 2 · Grant Avenue', 'sd-07'],
        ['Structure · grid, spans, new openings', 'sd-08'], ['Egress and occupancy', 'sd-09'], ['Room schedule', 'sd-10'], ['Site walk · field verify', 'sd-11']
      ].map(([title, f]) => ({ type: 'image', title, src: `media/sd/${f}.jpg` }))
    },
    {
      id: 'views', title: 'The views', sub: 'Round 4 renders, December 2026',
      lede: 'Where the views stand, the exploded building and encounter walls, then eleven rooms from the street down to the ocean, after dark and by day, with Travis’s references on one sheet.',
      deliverable: 'Round 4 renders',
      pages: [
        ['Ground floor · where the views are', 'r3-02'], ['Basement · where the views are', 'r3-03'], ['Ground floor · zones', 'r3-04'],
        ['Exploded · the building', 'r3-05'], ['Exploded · the encounter wall', 'r3-06'], ['Exploded · the Open Ocean wall', 'r3-07'], ['The cast', 'r3-08']
      ].map(([title, f]) => ({ type: 'image', title, src: `media/r3/${f}.jpg` })).concat(R4.map(v => ({ type: 'render', ...v })), [
        { type: 'grid', title: 'Day and After Dark', kicker: 'References from Travis, December 2026',
          body: 'NUZOO Day runs 9 to 6, After Dark 6 to 12. The theater in West Hall is the restaurant’s immersive room at night and entertains the café by day.',
          items: [
            { src: 'media/refs/after-dark-grant.jpg', t: 'After Dark on Grant', room: 'G14' },
            { src: 'media/refs/mezz-01.jpg', t: 'Theater dining, arctic', room: 'G1' },
            { src: 'media/motion/Amphimez01.mp4', poster: 'media/motion/Amphimez01.jpg', t: 'Theater dining, motion', room: 'G1' },
            { src: 'media/refs/mezz-02.jpg', t: 'Theater dining, ocean', room: 'G1' },
            { src: 'media/motion/Flocks_01.mp4', poster: 'media/motion/Flocks_01.jpg', t: 'Dining, flocks', room: 'G1' },
            { src: 'media/refs/quartet-owl.jpg', t: 'Quartet and owl', room: 'G3' },
            { src: 'media/motion/HarpOwl01.mp4', poster: 'media/motion/HarpOwl01.jpg', t: 'Harp and owl', room: 'G3' },
            { src: 'media/refs/cheetah-spotlight.jpg', t: 'Cheetah, spotlit', room: 'G3' },
            { src: 'media/motion/Fin_01.mp4', poster: 'media/motion/Fin_01.jpg', t: 'The finale', room: 'G3' },
            { src: 'media/refs/hunt-gallery.jpg', t: 'Hunt in the gallery', room: 'G13' },
            { src: 'media/motion/Kill_01.mp4', poster: 'media/motion/Kill_01.jpg', t: 'Big cats in the frames', room: 'G13' },
            { src: 'media/refs/okapi-synth.jpg', t: 'Okapi and synth', room: 'G7' },
            { src: 'media/refs/dj-aquatic.jpg', t: 'DJ, aquatic portals', room: 'B2' }
          ] }
      ])
    },
    {
      id: 'retail', title: 'Take the wild home', sub: 'The flagship store, apparel and stuffies',
      lede: 'The store is the last, tactile stop of the visit. It starts at the Grant Avenue entry with oak fixtures, low tables that bring the animals close, and apparel along the walls.',
      deliverable: 'Retail pitch',
      pages: [
        'The retail idea', 'Let the encounter come home', 'The Grant Avenue flagship', 'A store built around discovery', 'Wildlife, translated',
        'A wardrobe with a point of view', 'Pattern, materials and accessories', 'Wild animals, made to hug', 'Familiar faces, unexpected finds',
        'From pocket to floor size', 'The first collection'
      ].map((title, i) => ({ type: 'image', title, src: `media/retail/rp-${String(i + 1).padStart(2, '0')}.jpg` }))
    }
  ]
};
