# NUZOO · 256 Grant Avenue

Static site, no build step. Same engine and look as the Jeddah Tower Experience site: each page locks to a full-screen 16:9 frame; scroll, swipe or use the arrow keys to move one page at a time.

- **The building** (opening pages): text slides over one pinned, live 3D model of 256 Grant that moves to a new pose on each page.
- **Explore the building**: the live Explorer. Level cut, section A-A and B-B, explode, floors above, Day / After Dark with a clock, colour by programme, density or ceiling, a key plan with draggable cut lines, and click-to-open rooms with their schedule data and views. Also on its own at `explorer/` (keys 1–4 switch views, D / N switch day and night).
- **Site visit, December 23, 2026** (in the Explorer): blue rings on the floor open 360 photos taken at that spot, lined up with the model. Fade between model and photo, walk from photo to photo, and see the concept images, design notes and open questions for each room.
- **Export**, in the Explorer: Rhino (editable NURBS solids), STEP, IFC, DWG, DXF, FBX, OBJ, GLB and STL; floor plans as DWG, DXF and PDF; the view on screen as PNG. Files are written in the browser and share one origin (x east, y north, zero at the Sutter / west corner of the ground floor).
- **The crowd**: a live simulation of visitors. Crowd size, visit length, kind of day and visitor mix; timelapse from real time to 10 minutes a second; heatmaps (density now, peak, time spent, footfall); room loads, touchpoint counts, stair queues; clear the building; stand in the crowd at eye level. Also on its own at `crowd/`, with links such as `crowd/?day=dj&people=600&at=22&heat=dwell`.
- **Day and After Dark**, **Drawings**, **The views**, **Take the wild home**: picture, motion and sheet pages.

## Files

- `assets/building.js`: the building as data, traced from the SD set (outline, walls, columns, openings, every room with its schedule data, programme by day and after dark, and its images). Edit here to move a wall or rename a room.
- `assets/solids.js`: the building as exact solids (true arcs, mitred walls), made from that data. The 3D view and every export use this one list, so add physical geometry here.
- `assets/export/`: one writer per format. `assets/export-panel.js`: its menu.
- `tests/export.test.js`: export checks, `node tests/export.test.js`.
- `assets/model.js`: the three.js model drawn from those solids (clipping planes for the cuts, poché, labels, tweened poses).
- `assets/explorer.js`, `assets/explorer.css`: the dashboard.
- `assets/site-visit.js`: the site visit as data. Photos with their position and heading, concepts, room notes, priorities. Positions were worked out from the photos and the plan, not surveyed.
- `assets/photo-layer.js`: the photo sphere and floor rings inside the model. `assets/visit.js`, `assets/visit.css`: the site visit panels.
- `tools/site-photos.py`: prepares 360 photos for this public site. It leaves out photos with people, paints out small distant figures, covers the camera rig and writes the sizes in `media/site/`. Never commit photos that have not been through it.
- `assets/crowd-data.js`: the crowd as data. Visitor groups, touchpoints, day types, shows, stairs. Edit here to move a touchpoint or change the programme.
- `assets/crowd.js`: the simulation engine (choice, routing, collision-free speed model, density). `assets/crowd-host.js` and `crowd-worker.js` run it in the background. `assets/flow.js`, `assets/flow.css`: its dashboard.
- `tests/crowd.test.js`: engine checks, `node tests/crowd.test.js`.
- `assets/content.js`: chapters and pages, and the poses for the pinned building pages.
- `assets/site.js`, `assets/site.css`: deck navigation and layout.
- `vendor/`: three.js r187 (bundled) and OrbitControls; rhino3dm 9.2 (McNeel, MIT) and acad-ts 3.11 (MIT, bundled with esbuild), loaded only when a Rhino or DWG file is asked for.
- `media/`: SD sheets, Round 3 views, Travis's references and motion loops, retail pitch pages.

Deep links: `#after-dark` opens a chapter, `#views-4` opens its fourth page, `explorer/?room=G3&mode=night` opens a room, `explorer/?photo=011` opens a site photo, `explorer/?visit=photos` (or `concepts`, `priorities`) opens the site visit.

Run locally: `python3 -m http.server` in this folder. Deploy: GitHub Pages via `.github/workflows/pages.yml` (Settings → Pages → Source: GitHub Actions), or import into Vercel (preset "Other", no build command).

All dimensions are traced and approximate; field verify.
