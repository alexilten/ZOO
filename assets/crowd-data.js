/* ------------------------------------------------------------------
   The crowd as data: who comes, what they stop for, and how the day runs.
   Plan coordinates are feet, the same as building.js.

   Everything marked "assumption" is a design judgement to test, not survey
   data. Change a number here and the simulation, the day forecast and the
   dashboard all follow.
------------------------------------------------------------------- */
(typeof window !== 'undefined' ? window : self).CROWD = (() => {

  const hours = { open: 9, turn: 18, close: 24 };     // Day 9-6, After Dark 6-12, as elsewhere on the site

  /* Visitor groups.
       size   [[people, share]]    party size
       speed  free walking speed, metres per second [mean, spread]
       stay   minutes in the building [mean, spread]
       linger multiplier on time at each stop
       likes  pull of each kind of touchpoint (1 = neutral)
       plan   touchpoints this group comes for, visited first
       shop   chance of passing through the store on the way out
       lift   share of parties that need the step-free route
       doors  share using each entry                                    (assumptions) */
  const groups = {
    family:   { name: 'Families', color: ['#257de0', '#338ced'], size: [[2, .15], [3, .4], [4, .35], [5, .1]], speed: [1.0, .12], stay: [75, 18], linger: 1,
      likes: { encounter: 1.5, ocean: 1.4, vitrine: .6, deep: 1.1, window: .8, shop: 1.2, cafe: 1.2 }, shop: .65, lift: .14, doors: { E1: .6, E2: .15, E3: .25 } },
    tourist:  { name: 'Couples + tourists', color: ['#f47230', '#e76624'], size: [[1, .15], [2, .65], [3, .1], [4, .1]], speed: [1.25, .15], stay: [70, 20], linger: .9,
      likes: { encounter: 1.2, ocean: 1.5, vitrine: .8, deep: .9, window: 1.3, shop: 1, cafe: 1 }, shop: .55, lift: .04, doors: { E1: .45, E2: .3, E3: .25 } },
    school:   { name: 'School groups', color: ['#00b894', '#00a888'], size: [[10, .3], [12, .4], [15, .3]], speed: [1.1, .1], stay: [80, 8], linger: 1.1,
      likes: { encounter: 1.5, ocean: 1.6, vitrine: .9, deep: 1.6, window: .3, shop: .1, cafe: .1 }, shop: .1, lift: .02, doors: { E1: 1 } },
    member:   { name: 'Members + enthusiasts', color: ['#f2a600', '#d28e05'], size: [[1, .6], [2, .4]], speed: [1.2, .15], stay: [100, 25], linger: 1.7,
      likes: { encounter: 1, ocean: 1, vitrine: 1.6, deep: 1.5, window: .6, shop: .5, cafe: 1 }, shop: .3, lift: .05, doors: { E1: .7, E2: .15, E3: .15 } },
    diner:    { name: 'Theater diners', color: ['#ee7fac', '#e24d8b'], size: [[2, .6], [4, .32], [6, .08]], speed: [1.15, .12], stay: [125, 20], linger: 1,
      likes: { encounter: 1, ocean: 1.2, vitrine: .6, deep: .5, window: .8, stage: 1.8, bar: 1.1, shop: .4 }, plan: ['theater'], shop: .15, lift: .05, doors: { E1: .85, E2: .1, E3: .05 } },
    night:    { name: 'Night crowd', color: ['#6a4ce2', '#9887ef'], size: [[2, .4], [3, .25], [4, .2], [6, .15]], speed: [1.25, .15], stay: [110, 30], linger: 1.1,
      likes: { encounter: .8, ocean: 1.9, vitrine: .35, deep: .4, window: .6, stage: 1.3, bar: 1.8, lounge: 1.2, shop: .3 }, shop: .1, lift: .03, doors: { E1: .65, E2: .2, E3: .15 } },
    shopper:  { name: 'Shoppers', color: ['#008a17', '#0aac23'], size: [[1, .55], [2, .45]], speed: [1.3, .15], stay: [14, 5], linger: .8,
      likes: { shop: 3, window: 1, vitrine: .2, cafe: .2 }, plan: ['shop'], stayIn: ['shop', 'window'], shop: 0, lift: .03, doors: { E3: .85, E2: .15 } }
  };

  /* Touchpoints: what people stop for.
       at     the thing they look at; face: direction it faces, degrees, 0 = east, 90 = north
       r      nearest and farthest standing distance in feet; spread: half angle of the viewing arc
       line   instead of an arc: rows of places along a rail, a window or a run of cases [x0, y0, x1, y1]
       cap    most people it holds; hold: typical stop in seconds; pull: how strongly it attracts
       day / night: false = closed, or an object with values that change
     Positions are a first placement on the traced plan, to be moved as the exhibits are designed. (assumptions) */
  const T = (id, z, name, kind, at, face, o) => ({ id, z, name, kind, at, face, r: [4, 11], spread: 65, cap: 18, hold: 60, pull: 1, ...o });
  const touchpoints = [
    // ground
    T('theaterwall', 'G1', 'Theater wall', 'encounter', [1, 26], 0, { line: [1, 14, 1, 38], r: [4.5, 11], cap: 30, hold: 150, pull: 1.4, night: false }),
    T('cafe', 'G1', 'Theater café', 'cafe', [22, 40], 90, { seats: 'tables', cap: 56, hold: 1500, pull: .8, meal: [11.5, 14.5], night: false }),
    T('theater', 'G1', 'Dinner in the theater', 'dining', [22, 40], 90, { seats: 'tables', cap: 112, hold: 4500, pull: 3, only: ['diner'], day: false }),
    T('niche-w', 'G3', 'Rotunda niches, west', 'vitrine', [46, 18], 0, { line: [46, 12, 46, 25], r: [3.5, 7], cap: 10, hold: 45 }),
    T('niche-e', 'G3', 'Rotunda niches, east', 'vitrine', [77.6, 73], 180, { line: [77.6, 64, 77.6, 82], r: [3.5, 7], cap: 10, hold: 45, night: { pull: .5 } }),
    T('stage', 'G3', 'Rotunda stage', 'stage', [62, 82], -90, { line: [50, 82, 74, 82], r: [8, 22], cap: 60, hold: 420, pull: 2.4, day: false }),
    T('enc1', 'G4', 'Encounter 1', 'encounter', [91, 76.6], -90, { r: [6, 15], cap: 14, hold: 130, pull: 1.6 }),
    T('enc2', 'G6', 'Encounter 2, musk ox', 'encounter', [79.8, 36.6], 20, { r: [6, 16], spread: 55, cap: 18, hold: 130, pull: 1.6 }),
    T('enc3', 'G7', 'Encounter 3', 'encounter', [103, 32.6], 215, { r: [6, 16], spread: 55, cap: 20, hold: 130, pull: 1.6, night: { name: 'Okapi listening room', kind: 'lounge', hold: 540, pull: 1.4 } }),
    T('forest', 'G5', 'Stair Hall forest wall', 'encounter', [118, 76.5], -90, { line: [109, 76.5, 129, 76.5], r: [5, 10], cap: 18, hold: 75, pull: .9 }),
    T('clearing-n', 'G8', 'The Clearing, north rail', 'ocean', [117, 57], 90, { line: [106, 58, 128, 58], r: [2.2, 5], cap: 18, hold: 90, pull: 1.5 }),
    T('clearing-e', 'G8', 'The Clearing, east rail', 'ocean', [130, 45], 0, { line: [130, 38, 130, 55], r: [2.4, 5.2], cap: 14, hold: 80, pull: 1.1 }),
    T('enc4', 'G9', 'Encounter 4', 'encounter', [154.6, 53.6], 205, { r: [6, 16], spread: 50, cap: 18, hold: 130, pull: 1.5 }),
    T('quiet', 'G10', 'Quiet Room', 'lounge', [154.4, 18], 180, { r: [5, 17], cap: 26, hold: 260, pull: .6 }),
    T('shop', 'G11', 'The store', 'shop', [190, 105], -90, { r: [2, 22], spread: 88, cap: 56, hold: 420, pull: .7, night: { pull: .5 } }),
    T('gal5', 'G12', 'Gallery 5 vitrines', 'vitrine', [180, 79], 180, { r: [3.5, 12], cap: 12, hold: 45 }),
    T('gal6-s', 'G13', 'Gallery 6, south cases', 'vitrine', [156, 11], 0, { line: [156, 5, 156, 18], r: [4, 8], cap: 12, hold: 50 }),
    T('gal6-n', 'G13', 'Gallery 6, north cases', 'vitrine', [156, 28], 0, { line: [156, 21, 156, 34], r: [4, 8], cap: 12, hold: 50 }),
    T('window-s', 'G14', 'Corner Window, south', 'window', [215, 40], 180, { line: [215, 31, 215, 53], r: [4.5, 11], cap: 24, hold: 70, pull: 1.1 }),
    T('window-n', 'G14', 'Corner Window, north', 'window', [215, 70], 180, { line: [215, 58, 215, 82], r: [4.5, 11], cap: 24, hold: 70, pull: 1 }),
    T('wc-g', 'G15', 'Washrooms, ground', 'wc', [111, 110], -90, { line: [99, 110, 126, 110], r: [3, 9], cap: 24, hold: 170, pull: .28 }),
    // basement
    T('shore', 'B1', 'Shoreline media', 'ocean', [82, 1], 90, { line: [62, 1, 100, 1], r: [5, 11], cap: 32, hold: 110, pull: 1.3 }),
    T('tidepool', 'B1', 'Tide pool', 'encounter', [70, 21], -90, { r: [3.5, 10], spread: 125, cap: 20, hold: 90, pull: 1.1, night: false }),
    T('shorebar', 'B1', 'Shoreline bar', 'bar', [61, 22], -90, { line: [48, 24, 75, 24], r: [2.5, 14], cap: 48, hold: 900, pull: 1.3, day: false }),
    T('ocean', 'B2', 'Open Ocean wall', 'ocean', [117, 1.6], 90, { line: [106, 1.6, 128, 1.6], r: [11, 56], cap: 120, hold: 300, pull: 3, night: { name: 'Open Ocean floor', cap: 140, hold: 1100, pull: 3.4 } }),
    T('whale2', 'B2', 'Second whale wall', 'ocean', [78.4, 61.5], 0, { r: [6, 16], cap: 34, hold: 140, pull: 1.4 }),
    T('dt1-w', 'B3', 'Deep Time I, west', 'deep', [32, 108.2], -90, { r: [5, 12], cap: 18, hold: 80 }),
    T('dt1-e', 'B3', 'Deep Time I, east', 'deep', [61, 108.2], -90, { r: [5, 12], cap: 18, hold: 80 }),
    T('dt2-s', 'B4', 'Deep Time II, south', 'deep', [19, 46], 0, { r: [5, 12], cap: 18, hold: 80 }),
    T('dt2-n', 'B4', 'Deep Time II, north', 'deep', [19, 81], 0, { r: [5, 12], cap: 18, hold: 80 }),
    T('fossil', 'B5', 'Fossil vault', 'deep', [-7.4, 45], 0, { r: [6, 17], cap: 36, hold: 140, pull: 1.4 }),
    T('micro-s', 'B6', 'Microcosm, south cabinets', 'vitrine', [-34, 22], 0, { line: [-34, 10, -34, 34], r: [3.5, 7], cap: 16, hold: 55 }),
    T('micro-n', 'B6', 'Microcosm, north cabinets', 'vitrine', [-34, 62], 0, { line: [-34, 50, -34, 74], r: [3.5, 7], cap: 16, hold: 55 }),
    T('booth-s', 'B7', 'Microcosm II, south booths', 'vitrine', [148.2, 16], 180, { r: [3.5, 9], cap: 12, hold: 100 }),
    T('booth-n', 'B7', 'Microcosm II, north booths', 'vitrine', [148.2, 66], 180, { r: [3.5, 9], cap: 12, hold: 100 }),
    T('wc-b', 'B8', 'Washrooms, basement', 'wc', [55, -12], 90, { line: [32, -12.5, 78, -12.5], r: [2.5, 6], cap: 28, hold: 170, pull: .28 })
  ];

  // Café and restaurant tables in West Hall: four seats each
  const tables = { cols: [9, 19, 29, 38], rows: [6, 16, 26, 36, 46, 56, 66, 76], seat: 2.6 };

  /* Day types. people: share of the chosen peak, by clock hour. mix: who is arriving, by part of the day.
     parts: the programme, block by block (the timeline shows these). shows: timed moments that gather a crowd. */
  const whale = (from, to, every = .5) => { const a = []; for (let h = from; h <= to; h += every) a.push({ tp: 'ocean', at: h, mins: 7, pull: 5, name: 'Humpback pass' }); return a; };
  const sets = [19.25, 20.5, 21.75].map(h => ({ tp: 'stage', at: h, mins: 25, pull: 5, name: 'Quartet + owl' }));
  const days = {
    weekday: {
      name: 'Weekday', note: 'School groups in the morning, dinner and quartet after dark',
      people: [[9, 0], [9.75, .45], [11, .75], [12.5, .7], [14, .7], [15.5, .6], [17, .3], [18, .3], [19, .8], [20, 1], [21.5, .95], [22.75, .6], [23.6, .25], [24, 0]],
      parts: [
        { from: 9, name: 'School morning', mix: { school: 5, family: 1.5, tourist: 2, member: 1.5, shopper: .5 } },
        { from: 12, name: 'Café hours', mix: { family: 2, tourist: 4, member: 2, shopper: 1.5 } },
        { from: 15, name: 'Late afternoon', mix: { family: 2, tourist: 4, member: 1.5, shopper: 2.5 } },
        { from: 18, name: 'First seating', mix: { diner: 5, night: 2.5, tourist: 2, shopper: .5 } },
        { from: 20, name: 'Quartet nights', mix: { diner: 3, night: 5, tourist: 1.5 } },
        { from: 22, name: 'Late lounge', mix: { night: 8, diner: .5 } }],
      shows: [...whale(10, 17), ...sets]
    },
    weekend: {
      name: 'Weekend', note: 'Families all day, a full house by mid afternoon',
      people: [[9, 0], [10, .5], [11.5, .9], [13, .95], [14.5, 1], [16, .85], [17.25, .4], [18, .35], [19, .7], [20.5, .85], [22, .75], [23.25, .35], [24, 0]],
      parts: [
        { from: 9, name: 'Family morning', mix: { family: 6, tourist: 2, member: 1, shopper: .5 } },
        { from: 12, name: 'Café hours', mix: { family: 5, tourist: 3.5, member: .7, shopper: 1.2 } },
        { from: 15, name: 'Late afternoon', mix: { family: 3.5, tourist: 4, member: .7, shopper: 2 } },
        { from: 18, name: 'First seating', mix: { diner: 5, night: 2, tourist: 2.5, family: 1 } },
        { from: 20, name: 'Quartet nights', mix: { diner: 3, night: 5, tourist: 2 } },
        { from: 22, name: 'Late lounge', mix: { night: 8 } }],
      shows: [...whale(9.75, 17), ...sets]
    },
    dj: {
      name: 'DJ night', note: 'An ordinary day, then Open Ocean fills until midnight',
      people: [[9, 0], [10, .25], [12, .4], [15, .4], [17, .2], [18, .2], [19.25, .55], [20.5, .85], [21.5, 1], [23, 1], [23.6, .7], [24, 0]],
      parts: [
        { from: 9, name: 'Morning', mix: { family: 3, tourist: 4, member: 1.5, shopper: .5 } },
        { from: 12, name: 'Café hours', mix: { family: 3, tourist: 4, member: 1.5, shopper: 1.5 } },
        { from: 18, name: 'Dinner + warm-up', mix: { diner: 4, night: 5 } },
        { from: 20.5, name: 'DJ, Open Ocean', mix: { night: 10, diner: .5 } }],
      shows: [...whale(10, 17), { tp: 'ocean', at: 20.5, mins: 195, pull: 3, name: 'DJ set', keep: false }]
    },
    event: {
      name: 'Private event', note: 'Doors at 7, everyone at once, a reveal at 8:30',
      people: [[9, 0], [10, .15], [13, .25], [16, .15], [17, .02], [18.9, .02], [19.75, 1], [22.25, 1], [23, .5], [23.6, .1], [24, 0]],
      parts: [
        { from: 9, name: 'Short day', mix: { family: 3, tourist: 4, member: 2, shopper: 1 } },
        { from: 17, name: 'Turnover', mix: { tourist: 1 } },
        { from: 18.9, name: 'Arrivals', mix: { night: 7, member: 2, diner: 1.5 } },
        { from: 20.5, name: 'The reveal', mix: { night: 7, member: 2 } },
        { from: 21.25, name: 'Reception', mix: { night: 7 } }],
      shows: [...whale(10, 16), { tp: 'ocean', at: 20.5, mins: 30, pull: 14, name: 'The reveal' }]
    }
  };

  /* Crowd sizes: the most people in the building at once. 1,343 is the occupant load on sheet SD-501. */
  const presets = [
    { k: 'quiet', name: 'Quiet', n: 150 }, { k: 'steady', name: 'Steady', n: 350 }, { k: 'busy', name: 'Busy', n: 600 },
    { k: 'peak', name: 'Peak', n: 900 }, { k: 'full', name: 'Full', n: 1343 }
  ];

  /* The two stairs and the lift visitors use. flow: people per second in each direction.
     Lift 2 is left out: on the traced basement plan it lands in back of house. */
  const links = [
    { id: 'oval', name: 'Oval stair', kind: 'oval', top: [73.8, 43.6], bottom: [74.6, 46.6], secs: 27, flow: .6 },
    { id: 'stair2', name: 'Stair 2', kind: 'flight', top: [133, 80], bottom: [106.6, 80], secs: 14, flow: .65 },
    { id: 'lift1', name: 'Lift 1', kind: 'lift', top: [40.5, 62.6], bottom: [40.5, 62.6], secs: 14, cab: 8, every: 32 }
  ];

  /* Density bands, people per square metre: the same scale as the Jeddah Tower population model. */
  const bands = [[.25, '#dce9f8', 'quiet'], [.5, '#a9ccf0', 'comfortable'], [1, '#76abe8', 'busy'], [1.5, '#3f86dd', 'crowded'], [2, '#2a6cc4', 'packed'], [1e9, '#1b4a8a', 'congested']];

  return { hours, groups, touchpoints, tables, days, presets, links, bands };
})();
