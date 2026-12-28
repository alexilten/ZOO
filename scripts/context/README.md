# The surrounding city

Builds `assets/context-data.js`: every building within about 1,350 ft of 256 Grant, with the ground, streets, crossings and trees.

    pip install pyarrow fsspec aiohttp shapely laspy lazrs pyproj numpy scipy pillow
    mkdir -p work
    node -e "global.window={};require('../../assets/building.js');require('fs').writeFileSync('work/ground.json',JSON.stringify(window.BLDG.ground))"
    python3 fetch_overture.py    # footprints, streets, trees
    python3 fetch_lidar.py       # about 27 million points
    python3 site_frame.py        # turns the scan into the model's axes
    python3 build_context.py     # writes assets/context-data.js

- Footprints, streets and names: Overture Maps, release 2026-12-16.0, © OpenStreetMap contributors (ODbL).
- Heights, setbacks, ground and trees: USGS 3DEP lidar, CA_SanFrancisco_1_B23 (public domain).
- **Orientation.** The White House building stands on the south-east corner of Sutter and Grant, so the model's "plan north" points roughly true south (170.8° clockwise from true north). `site_frame.py` places the city to match the model.
- **Height datum.** Model 0 is taken as 61.0 ft NAVD88, the pavement at the Grant and Sutter corner. The ground is held level over the model's basement and blends to the real grade within 45 ft.
- The rest of the White House building is drawn at the model's 85 ft roof. The scan puts that roof about 98 ft above the corner.
- Window patterns are drawn, not surveyed.
