# NUZOO · 256 Grant Avenue

Static site, no build step. Same engine and look as the Jeddah Tower Experience site: each page locks to a full-screen 16:9 frame; scroll, swipe or use the arrow keys to move one page at a time.

- **The building** (opening pages): text slides over one pinned, live 3D model of 256 Grant that moves to a new pose on each page.
- **Explore the building**: the live Explorer. Level cut, section A-A and B-B, explode, floors above, Day / After Dark with a clock, colour by programme, density or ceiling, a key plan with draggable cut lines, and click-to-open rooms with their schedule data and views. Also on its own at `explorer/` (keys 1–4 switch views, D / N switch day and night).
- **Day and After Dark**, **Drawings**, **The views**, **Take the wild home**: picture, motion and sheet pages.

## Files

- `assets/building.js`: the building as data, traced from the SD set (outline, walls, columns, openings, every room with its schedule data, programme by day and after dark, and its images). Edit here to move a wall or rename a room.
- `assets/model.js`: the three.js model built from that data (clipping planes for the cuts, poché, labels, tweened poses).
- `assets/explorer.js`, `assets/explorer.css`: the dashboard.
- `assets/content.js`: chapters and pages, and the poses for the pinned building pages.
- `assets/site.js`, `assets/site.css`: deck navigation and layout.
- `vendor/`: three.js r187 (bundled) and OrbitControls.
- `media/`: SD sheets, Round 3 views, Travis's references and motion loops, retail pitch pages.

Deep links: `#after-dark` opens a chapter, `#views-4` opens its fourth page, `explorer/?room=G3&mode=night` opens a room.

Run locally: `python3 -m http.server` in this folder. Deploy: GitHub Pages via `.github/workflows/pages.yml` (Settings → Pages → Source: GitHub Actions), or import into Vercel (preset "Other", no build command).

All dimensions are traced and approximate; field verify.
