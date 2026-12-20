# Ward 13 - Stage 3 spec: real campus layout, daylight start, foggy-night switch

Companion data file: `campus-osm-data.json` (buildings, grounds, roads, stream, gates, spawn). Use it exactly. Never invent, move or round any coordinate in it.

## Rules
Follow AGENTS.md and HANDOFF.md (they may be in the repo root or in docs/; use whichever exists, and if only a root copy exists, update that one). Free only. Smallest change that completes the task. No real people's names. Do not touch `.github/workflows/build-apk.yml`. No `android/` folder. Keep the debug panel and Auto Quality. Never remove an existing feature without saying so. Remove redundant code only if you are sure it is redundant.

## Step 0 - check state
Look at the existing files (campusData.js, world.js, buildingModels.js, collider, etc.). If the earlier restructure + Rapier batch is already applied, build on it. If something from it is missing, tell me and do the missing part first.

## Goal
Replace the placeholder world with the real campus from `campus-osm-data.json`. The game starts in DAYTIME so I can walk around and check the layout. Add a switch to FOGGY NIGHT so I can test fog and visibility. Trees, benches and lamps are simple placeholders that I will change later.

## Coordinates
Metres, 1 unit = 1 m. x = east, z = south (north is -z). Copy the JSON data into `src/world/campusData.js` (or load it from a JSON file in src/world). Keep it as plain editable data. No building name may be hard-coded elsewhere in the game.

## World build
1. Ground: one large flat plane (about 1000 x 800 m). Grass colour in day. Draw grounds, roads and the stream as flat meshes on top (tiny y offsets or polygonOffset to avoid z-fighting). Roads: use each road's `width`. Stream: blue strip, slightly below ground, no collision for now.
2. Buildings: extrude each footprint to floors x 3.5 m. Concave footprints must work (use Three.js ShapeUtils triangulation). Flat roofs. Simple flat colours per `kind` (hospital, hostel, academic, utility, other). No textures yet. Merge static geometry to keep draw calls low.
3. Collision (Rapier): fixed colliders from the footprints (triangle mesh or convex pieces). Concave buildings must not trap the player or let them clip through. Grounds and stream do not block. Soft world bounds from `worldBounds`.
4. Debug panel toggle "Show labels": the building name above each building (cheap sprites or HTML overlay). On by default in day mode.
5. Debug panel fast travel: dropdown listing every building, ground and gate; picking one teleports me next to it. Testing only.
6. Debug panel position button: shows my x,z and copies "x, z" to the clipboard.
7. Spawn: use `spawn` from the data file.
8. Gates: draw the two `gatesUnconfirmed` as small marker posts with the label "Gate (unconfirmed)".
9. `missingBuildings` stays as a TODO list in the data file. Do not create geometry for them.

## Day / foggy night switch
- Two presets in one file (for example `src/world/environment.js`) so values are easy to tune.
  - DAY (default at launch): light sky-blue background, hemisphere light plus one directional sun, no real-time shadows, gentle light haze fog far away, flashlight off but still toggleable.
  - FOGGY NIGHT: the existing night look from stages 1 and 2: dark background, fog colour equal to the background, density default 0.075, no horizon band, flashlight on and working.
- A visible small on-screen button (top-right) toggles Day / Foggy night, and the same option is in the debug panel. Switching is instant and does not reload the world.
- Debug panel sliders for both modes: fog density, fog colour brightness, flashlight strength (night), sun strength (day). Show the current values.
- Debug panel toggle "Visibility markers": thin tall poles every 10 m along `main_road`, off by default, to judge how far I can see in fog.
- Auto Quality and the FPS display keep working in both modes.

## Placeholder props (data-driven, easy to replace)
Arrays in campusData.js: trees, benches, lamps, bins, flagpole. Render each type with one InstancedMesh.
- Trees: low-poly trunk plus cone or ball canopy. About 150 trees from a seeded random function: a ring along the edges of both grounds, a few clusters near the Engineering College, a few single trees along the roads. None inside buildings or on roads. Budget: 300 trees maximum.
- A few benches, lamps and bins in sensible places (lamps along roads near the hospital and the engineering cluster), and a flagpole in front of the Engineering College.
- Lamps give no real light in day. At night they emit a faint glow only (no real-time point lights).
- Add short comments showing how to add or move a prop by editing the array only.
- Props have no collision for now.

## Performance
Mobile first. Merge static meshes, instance props, no real-time shadows in day mode, small textures, fog distance stays a performance tool. If draw calls go above about 150, report it.

## Docs
Update HANDOFF.md: stage 3 "in progress (layout from OSM data, 16 buildings, day + foggy night switch)", the coordinate convention, and a session log entry. Record any new library and licence in ASSETS.md (prefer adding none).

## When finished
List every file you changed and anything you were unsure about.
