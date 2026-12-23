# Ward 13: Project Handoff

**Read this fully before doing anything.** It replaces the earlier planning-only handoff. Items marked **[Decided]** are settled by the project owner. **[Verified]** means it was seen working or checked. **[Assumption]** means recommended but not confirmed. **[Open]** still needs an answer.

Last updated: 2026-12-20 (end of the session that built the stage 1 and stage 2 prototypes).

---

## 1. What this is

**Ward 13** is a horror open-world exploration game set on a fog-covered, faithful replica of the DRGMC college campus (Dr. Rajendra Gode Medical College & Hospital, Amravati) at night. It is a web 3D game (Three.js) packaged as an **Android APK**, shared **with friends only** (not on the Play Store). An unseen presence hunts the player; it is never fully visible and is shown through sound, flickering light and the world changing.

## 2. Working arrangement [Decided]

- **Smit (owner)** is the artist: imagines, tests on devices, pastes prompts.
- **Claude (planner)** is the brain: plans, organises, writes the AI Studio prompts, guides setup and deploy.
- **Google AI Studio** is the builder: it writes the code from prompts, and syncs to GitHub.
- **Two friends** only take tasks delegated by the owner.
- The owner has **no prior coding background** and works from phone/tablet. Explain steps simply and give exact tap-by-tap instructions.
- **Budget: free only.** Do not suggest paid tools, paid domains or paid assets.
- Prompts for AI Studio are written as **one larger batch per round**, not many tiny fixes. Every prompt ends with: "list every file you changed and anything you were unsure about." When asking AI Studio to clean up code, say to remove redundant code **only if it is sure** it is redundant.

## 3. Settled design decisions [Decided]

**Setting and tone**
- Real campus, layout faithful to reality (built from a satellite screenshot and photos the owner supplies).
- Dense fog everywhere; fog is also the main performance tool.
- Mostly dread, with rare well-earned jump scares. Dark stylised low-poly look. No near-realistic graphics.
- Sound from free CC0 libraries. Title font IM Fell English SC, UI font Special Elite (bundled locally via `@fontsource`, not loaded from Google).
- Content rules: story, clues and Easter eggs are fictional and tied to places and objects. **No real people's names or real incidents.** Scares stay fun for a friend group: no gore, nothing mocking real people.

**Two modes in one world**

| | Free roam | Story mode |
|---|---|---|
| Objectives/timer | None | Yes, night timer |
| Presence | Active but less often and unpredictable | More aggressive |
| If caught | Wake at a safe spot, no penalty | Lose progress items |
| Reward | Hidden Easter eggs at locations | Clues, tasks, ending |

- Story mode has a day/night cycle (day calm, night horror), is endless with rising difficulty.
- Player tools: flashlight with limited battery, phone camera (photograph clues), map/compass.
- Story tasks: collect items and keys, restore generators and lights (light pushes fog and the presence back), unlock gates and doors, repair hospital equipment, find clues revealing a hidden mystery with an ending, survive until dawn.

## 4. Tech stack (verified from the repo on 2026-12-20)

- **Three.js 0.174**, plain JavaScript modules in `src/`, built with **Vite 8**. React and Tailwind are installed (AI Studio default template) but the game itself does not use React.
- **Capacitor 9** (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`). `capacitor.config.ts`: appId `com.ward13.game`, appName `Ward 13`, webDir `dist`. Vite `base` is `./`.
- Fonts: `@fontsource/im-fell-english-sc`, `@fontsource/special-elite`.
- Package manager in the repo: **bun** (`bun.lock`). Cloudflare builds with bun.
- Current source files: `src/main.js` (renderer, loop, quality), `src/world.js`, `src/player.js`, `src/flashlight.js`, `src/ui.js` (HUD, debug panel, title screen), `src/index.css`.
- Unused extras from the AI Studio template: `express`, `@google/genai`, `dotenv`, etc. The package is still named `react-example`. [Open] Clean up only if sure it is safe.
- No Gemini API key is needed by the game.

## 5. Repository, hosting, builds

- **GitHub:** `smit-png/Ward-13`, branch `main`. Currently **public** (made public so the planner could read it; can be set back to private).
- **AI Studio** project is titled "Night Fog & Flashlight Benchmark" and syncs to `main` through its GitHub button (commit messages look like `feat(mobile): ...`).
- **Cloudflare Workers Builds** (Workers & Pages, Worker name `play`) deploys from `main` on every push using the auto-detected settings (bun build, `npx wrangler deploy`). There is no wrangler config file in the repo. Live site: **play.ward13.workers.dev** (account workers.dev subdomain was changed to `ward13`). [Verified: build passes]
- **APK build:** `.github/workflows/build-apk.yml`, created by hand on GitHub (AI Studio does not manage it, so **check it still exists after every sync**). It runs on every push to `main` and manually via Actions > Build APK > Run workflow. Steps: Node **24** (Capacitor 9 requires Node 24+), Java 21, `npm install --legacy-peer-deps`, `npm run build`, `npx cap add android` if missing, force landscape orientation with a `sed` edit to `AndroidManifest.xml`, `npx cap sync android`, `./gradlew assembleDebug`, upload `app-debug.apk` as artifact `ward13-apk`. [Verified: run passes in about 1 minute]
- **Why `--legacy-peer-deps`:** plain `npm install` fails with an ERESOLVE conflict (repo pins `esbuild ^0.25`, Vite 8 wants 0.27 or 0.28). Reproduced locally. Bun does not have this problem. Do not switch the workflow back to plain `npm install` without fixing the pins.
- **Getting the APK:** Actions tab > latest Build APK run > Artifacts > `ward13-apk` > unzip > install `app-debug.apk` (allow unknown sources).
- The `android/` folder is **not** committed; CI generates it every build. It is a debug-signed APK, fine for sideloading to friends.

## 6. Test results so far

| Test | Result |
|---|---|
| Stage 1 benchmark in AI Studio preview on OnePlus Pad 2 (8 GB) | About 46-76 FPS depending on view; worst case 39 FPS staring at a large lit wall at DPR 1.5 |
| Same scene on `workers.dev` on the tablet | 72-76 FPS live, about 87-112 averaged |
| APK on owner's phone (120 Hz display) | Constant 60 FPS. [Open] Unknown whether this is a graphics limit or a cap: owner was asked to test DPR 0.5, Chrome vs APK, and refresh-rate/battery-saver settings |
| Friends' tablets | Not yet tested. Owner chose not to wait for them [Decided]. Collect FPS/model/heat reports later |

Weakest device target is not yet known. Keep Auto Quality (drops DPR when FPS stays under 30 for 3 s) and the debug panel (gear button, top-left) in every build.

## 7. Build order and status

| Stage | Goal | Status |
|---|---|---|
| 0 | Planning and design decisions | Done |
| 1 | Fog + flashlight performance scene | **Done** (tablet and phone) |
| 2 | Package as APK via cloud build | **Done** (APK works on phone) |
| 3 | Real campus layout | **In progress** (layout from OSM data, 16 buildings, day + foggy night switch) |
| 4 | Day/night cycle, camera tool, map/compass, battery pickups | **Phone v1 in progress** |
| 5 | Tasks: generators, gates, hospital repairs, collectibles | Not started |
| 6 | The presence: behaviour, scares, caught logic, free-roam vs story rules | Not started |
| 7 | Story, clues, Easter eggs, audio pass | Not started |

**Last prompt issued to AI Studio (status unknown, verify in the repo before assuming):** a restructure batch that (1) moves code into `src/core`, `src/world`, `src/player`, `src/ui`; (2) makes the world data-driven via `src/world/campusData.js` (buildings, lamps, trees, paths, placeholder zones); (3) replaces hand-made collision with **Rapier** (`@dimforge/rapier3d-compat`, kinematic character controller, colliders generated from the buildings list); (4) adds a GLB-model placement helper with box fallback; (5) retunes fog (default 0.075, fog colour equals background, no horizon band, darker bases); (6) sets the page title to "Ward 13"; (7) creates `docs/ASSETS.md`. If `src/world/campusData.js` does not exist, that batch has not been applied yet.

## 8. Open items

- **Campus input from owner [Open]:** a top-down satellite screenshot (north up) plus a ruler screenshot for scale, 1-2 photos of each main building (hospital, hostel, academic block, canteen, main gate, other landmarks), and the names the students use for each. Needed before stage 3.
- **Easter egg ideas [Open]:** owner will supply locations with inside jokes, odd corners, legends (places and objects only).
- **Team split and PR workflow [Open]:** `CONTRIBUTING.md` and `AGENTS.md` were drafted but are **not yet in the repo**. Friends currently only take delegated tasks, so a light workflow is enough.
- **Phone FPS cap [Open]:** see section 6.
- **Repo visibility:** public for now; can be set back to private.
- Ground and flashlight are visible but the scene is still primitive boxes. Buildings are placeholders until stage 3.

## 9. Free libraries and assets chosen (all free; record each in `docs/ASSETS.md`)

**Use now**
- **Rapier** (`@dimforge/rapier3d-compat`): player collision and movement. Its kinematic character controller slides along obstacles, handles slopes and climbs small steps. Compat build bundles the WASM inside the JS. [Assumption: works in Vite and the APK; untested]
- **Three.js `GLTFLoader`**: placing GLB models.
- **`nipplejs` (`0.10.2`, MIT)**: dynamic left-half touch joystick for mobile movement.

**Use later, when the feature arrives**
- `recast-navigation-js` (`recast-navigation` + `@recast-navigation/three`): navmesh and crowd pathfinding for the presence (stage 6).
- `howler.js` or Three `PositionalAudio`: sound (stage 7).
- `postprocessing` (pmndrs): vignette or film grain, only if performance allows.
- PS1-style look, optional: `playshader-one` (Three.js shader) or the vertex-snapping approach from open-source Three.js PS1 games. Costs performance; test first.

**Models (CC0, no credit required)**
- Kenney: Graveyard Kit, City Kit (Roads, Commercial, Suburban, Industrial), Retro Medieval Kit.
- Kay Lousberg: KayKit Halloween Bits.
- Quaternius: LowPoly Bundle (250+ models), Buildings, Furniture, Universal Animation Library, Fantasy Props MegaKit. Rigged characters and animations are already available from an earlier project.

**Textures and sky:** Poly Haven (CC0 textures, HDRIs, models). Use 1K textures on phones.

**Sound (verify each pack's licence page before using):** liminal-space-dev "53 Free Horror SFX" (CC0), duxmusic "Silent Horror Bundle" (CC0), Phlegmlee "Horror Sound Pack" (CC0). Freesound filtered to CC0 is another source. Some other itch.io packs are paid or use other licences.

**Open-source reference games to study (check licence before copying code):** georgewaraw/seiri (PS1-style horror FPS), R3DHULK/shadow-corridor (flashlight, battery, sanity), Fabio-Moraes/game-fps-joystick (mobile joystick, Three.js + Vite). One horror game found says "all rights reserved": inspiration only.

Mixamo is **not** CC0. Check its licence before any use in a shared APK.

## 10. Performance rules for every change

- Target Android phones and tablets. Keep draw calls, shadows and texture sizes low; fog distance is a performance tool.
- Real-time shadows only from the flashlight, and only if it holds up on the weakest tested device. Use instancing for repeated props. Merge static geometry where possible. Cap DPR at 1.5.
- Keep the debug panel and Auto Quality.
- Never remove an existing feature to fix a bug without saying so.

## 11. What the next agent should do first

1. Read this file and `AGENTS.md`. Confirm with the owner that nothing has changed.
2. Check the repo state: does `src/world/campusData.js` exist (restructure batch applied)? Does `.github/workflows/build-apk.yml` still exist? Do both the Cloudflare check and Build APK check pass on the latest commit?
3. If the restructure batch is applied, have the owner test the new APK for collision feel (walls should not stick or let the player clip through).
4. Ask the owner for the campus screenshot, ruler screenshot, photos and building names. Do not invent a campus layout.
5. For stage 3, turn the screenshot into coordinates in `campusData.js`, then replace boxes with GLB models from the free kits, one building per round.
6. Record decisions and problems in the session log below.

## 12. Session log (append new entries at the bottom)

- **2026-12-20:** Stage 0 decisions finalised. Stage 1 fog + flashlight scene built in AI Studio and tested on tablet. Pushed to GitHub (`smit-png/Ward-13`), deployed on Cloudflare Workers (`play.ward13.workers.dev`). Game named **Ward 13**. Capacitor added, horror fonts and title screen added. APK workflow written by hand; first run exposed two bugs (npm peer-dependency error and Capacitor 9 needing Node 24), both fixed. APK installed and ran on owner's phone at 60 FPS. Restructure + Rapier batch issued, status unverified. Next: campus map and photos from the owner.
- **2026-12-20 (Stage 3 + Stage 4 Phone v1):** Replaced placeholder world with the OSM DRGMC campus (`src/world/campusData.js`, `src/world/environment.js`, `src/world/world.js`), added Day / Foggy Night switch, labels, fast travel, position copy, visibility markers, and instanced props. Added Phone v1 (`src/ui/phone.js`), game clock (`src/core/gameClock.js`), shared glow/signal state (`src/player/phoneState.js`), placeholder clues (`src/data/clues.js`), placeholder messages (`src/data/messages.js`), `signalSpots: []` in `src/world/campusData.js`, emergency torch mode in `src/player/flashlight.js`, and Phone/Clock controls in `src/ui/ui.js`.
- **2026-12-20 (Phone v1 layout & proportions fix):** Rebuilt `src/ui/phone.js`, `src/index.css`, `src/ui/ui.js`, and `src/main.js` photo capture to render a bottom-right 9:19.5 smartphone (capped at 40% screen width, sliding up/down, 3% bezel, 12%/9% corner radii, side buttons, top-edge magnify toggle, punch-hole camera, sans-serif >=11px UI, 4-column SVG home grid, top-left back arrow, bottom home-gesture pill, portrait 3:4 camera crop 360x480 + gallery thumbnails, full-area portrait map canvas, persistent 60%-100% Phone size slider, and icon-only HUD phone toggle).
- **2026-12-20 (Touch controls + nipplejs):** Replaced the hand-made static joystick in `src/ui/ui.js` with `nipplejs@0.10.2` (MIT) in `src/core/input.js` (`mode: 'dynamic'` on left half, pointerId-tracked right-half touch look, radial dead-zone scaling, focus/orientation/cancel resets, zero per-frame object allocations). Added persisted `Look sensitivity`, `Move stick size`, and `Stick dead zone` debug sliders.
- **2026-12-20 (World-building foundation upgrade):** Added `src/world/config.js` (`EYE_HEIGHT = 1.6`, `FLOOR_HEIGHT = 3.0`, `PALETTE`, `LOOK`, `BUDGET`, `QUALITY_PRESETS`), `src/world/dataLoader.js` (`public/data/buildings.json`, `public/data/props.json`, optional `public/data/campus.geojson`), `src/world/buildings.js` (per-building merged walls, wings, plinths, floor bands, flat/gabled/hipped roofs, instanced recessed windows, doors, roof tanks), `src/world/trees.js` (4 species × 2 variants, 60 m chunked streaming within 2 chunks / dispose > 3 chunks), `src/world/ground.js` (staggered Y layers: grass, dirt, kerb, road, footpath, stream), `src/world/props.js` (rule-placed instanced props + off-by-default lamp story lights), `src/world/README.md`, and toggleable debug overlay (FPS, draw calls, triangles) + world density quality selector in `src/ui/ui.js`.
- **2026-12-20 (Building floor counts & Nursing College colour):** Updated `public/data/buildings.json` with exact floor counts (`college` 5, `hospital` 7, `central_canteen` 1, `pulse_cafe` 4, `apex_house` 5, `meridien_house` 5, `engineering_college` 6, `dental_college` 3, `nursing_college` 4, `ayurvedic_college` 5, `pharmacy_college_1` 4, `pharmacy_college_2` 4) and set `nursing_college` wall colour to pink (`#d88fa2`) in `public/data/buildings.json` and `src/world/config.js`.
- **2026-12-20 (Z-fighting & frame-drop fixes):** Rebuilt building windows (0.06 m dark glass / 0.09 m frame), doors, mitered plinths/bands/parapets (>= 0.05 m protrusion) and wing offsets in `src/world/buildings.js` with zero coplanar quads and `polygonOffset (-1, -1)` on window & trim materials; separated ground layers by >= 0.03 m each in `src/world/ground.js`; set camera `near = 0.3`, `far = 400`, flashlight `shadow.normalBias = 0.03`, pre-compiled scene with `renderer.compile(scene, camera)`, stopped shader recompiles on Day/Night switches, turned labels OFF by default (50 m / max 6 / 10 Hz when enabled), enlarged debug overlay font, and updated Auto Quality to step down DPR by 0.25 then world density when FPS < 50 for 2 s.
- **2026-12-20 (Circular minimap, phone redesign, phone block page):** Added top-right 2D canvas circular minimap (`src/ui/minimap.js`, `22vmin`, ~120 m radius, offscreen static layer pre-rendered once and rotated with player heading + `"N"` marker at 15 Hz, plus debug `Minimap` toggle in `src/ui/ui.js`). Redesigned `src/ui/phone.js` & `src/index.css` to a clean dark Android 9:14 frame (max 62% screen height), 3×3 grid with ~64 px icons (`Camera`, `Gallery`, `Clues`, `Messages`, `Clock`, `Torch` + 3 empty slots), removing the `Map` app, cracked screen overlay, scanlines, and glitch effects. Split `src/main.js` into a lightweight boot gate (`src/phoneBlock.js` + lazy `src/game.js`) so phones (`touch` + short screen `< 600` CSS px) and `/mob` show the horror block page (`Ward 13` + `"Best played on a tablet or desktop."`, fog backdrop + `./images/ward13-screenshot.jpg` when present) without downloading Three.js or Rapier (`?play=1` skips and saves bypass in `sessionStorage`).
- **2026-12-20 (Minimap refinement):** Sized minimap to `clamp(110px, 14vmin, 150px)` at top right with DPR-matched canvas scaling (`width/height = CSS * DPR`), seam-free ground/building fill+stroke polygons (ground → roads/footpaths → buildings), smooth circular clip with a 4 px cold metallic layered bezel + inner shadow + rotating `"N"` ring notch + player heading view cone, and 15 Hz upright non-overlapping building labels (up to 5 nearest within radius, edge-faded, `Minimap labels` toggle in `src/ui/ui.js`).
- **2026-12-20 (Standalone FX assets & `/fx` test page):** Added `src/fx/OrbFX.js` (GPU-morphed particle swarm across `swirl`/`bloom`/`disc`/`dissolve` with 3 quality tiers 800/1500/2500, curved filament `LineSegments`, additive glow sprite, fog influence control, distance pause helper, `<= 3` draw calls), `src/fx/ScopeFX.js` (procedural vintage benchtop CRT oscilloscope with merged body + separate `ScopeScreen` mesh, 256/512 `CanvasTexture` XY vector display with phosphor persistence, 4 morphing patterns `snowflake`/`tiled`/`figure`/`waves`, noise distortion, power/distance gating, `onHum` hook, `<= 3` draw calls), and `src/fx/fxTest.js` routed at `/fx` (plus `#/fx` / `?fx=1` fallback) in `src/main.js` with `OrbitControls` and live controls/telemetry. Existing gameplay, world, fog, flashlight, phone, and minimap were left untouched.
- **2026-12-21 (Data-driven world foundation, chunk streaming, LOD, cached GLB loader & stats overlay):** Consolidated all 23 buildings, 248 trees, and 239 props (each with `id`, `type`, `position`, `rotation`, `scale`, `floors`, `chunkId`) plus 16 named campus chunks into `public/data/world.json` loaded by `src/world/dataLoader.js` (synthesizing rotated rectangular footprints automatically when new buildings omit `footprint`). Added `src/world/assetLoader.js` (`GLTFLoader` + offline `DRACOLoader` in `public/libs/draco/` + `MeshoptDecoder`, in-memory model caching/prefetch, and placeholder box fallback when a GLB in `public/assets/models/` is missing), replacing `src/world/buildingModels.js`. Added `src/world/chunkManager.js` with look-ahead background loading (1 chunk/frame beyond 48 m), 2-tier LOD (`LOD 0` merged buildings + trims + instanced details vs `LOD 1` merged low-poly building silhouettes), per-chunk static merging & `InstancedMesh` batches with `boundingBox`/`boundingSphere` frustum culling, and clean disposal of far chunks while retaining upfront Rapier colliders. Extended `src/ui/ui.js` stats overlay and debug panel (`src/game.js`) to display active chunks (`Chk active/total`) alongside FPS, draw calls, and triangles. Verified phone UI (no map, 3×3 clean dark Android grid) and `/mob` horror landing page (`./images/ward13-screenshot.jpg` in `public/images/`) remain intact.
- **2026-12-22 (Visual Phase 1 — Fix the Base):** Removed film grain and noise post-processing (`src/visuals/postProcess.js`, `src/world/config.js`; post-processing disabled for Phase 1 so native ACES tone mapping + MSAA run directly). Tuned night height-based exponential fog (`fogDensity: 0.025`, `nightHeightDensity: 0.022`, squared-exponential ground mist in `src/visuals/materials.js`, fog colour `0x162432` matched to sky horizon). Cleaned up `src/visuals/atmosphere.js` sky to a pure navy-to-blue-grey gradient with `#include <tonemapping_fragment>` + `#include <colorspace_fragment>` horizon match, added ~80 round 1–2 px horizon-culled `THREE.Points` stars, and sharpened the moon disc + faint halo. Rebalanced night directional moonlight vs ambient/hemisphere fill for roof/wall/ground shade separation, fixed the flashlight volumetric cone forward orientation (`rotateX(-Math.PI / 2)` + `BackSide`) and ~25 m soft-edge warm throw in `src/player/flashlight.js`, and merged per-chunk structural props (`src/world/props.js`) + tuned chunk streaming/LOD radii (`src/world/chunkManager.js`) to stay well under 80 draw calls.
- **2026-12-22 (Visual Pass — Semi-Realistic Horror Hero Zone & Selective Bloom):** Added persistent Gear-panel `"Fog: On/Off"` toggle (`localStorage` `"ward13.fogEnabled"`) clearing scene fog, height fog, mist sprites, flashlight beam, and lamp cones (`src/world/environment.js`, `src/ui/ui.js`, `src/player/flashlight.js`, `src/visuals/atmosphere.js`, `src/visuals/dressing.js`, `src/visuals/heroAtmosphere.js`). Disabled window and streetlamp flickering (`windowFlickerRatio = 0`, `lampFlickerRate = 0`, `windowLitRatio = 0.04` via per-instance `aW13WinSeed`), switched building bays to `BAY_SPACING = 4.5` (bays on walls >= 9 m, single central column on each part's two shortest outer walls), and added 8 m LOD hysteresis (`src/world/buildings.js`, `src/world/chunkManager.js`). Retuned night atmosphere (`0x10181c` fog/horizon, `fogDensity 0.030`, `nightHeightDensity 0.035`, `hemiIntensity 0.35`, `exposure 1.05`, warm `0xffb25c` lamps, `PCFSoft` 1024 flashlight shadows at `intensity 34`, `penumbra 0.85`). Added seeded 512px PBR textures (`src/visuals/proceduralTextures.js`), Hero Zone wall-base vertex AO, grime, and window rain streaks (`src/visuals/buildings.js`, `src/visuals/materials.js`), 4-level instanced fractal trees with `alphaTest: 0.5` crossed leaf clusters and >30 m billboards plus 25 m-fading grass/ferns/shrubs (`src/visuals/heroFoliage.js`), 3 low-roughness flow-rippled Hero Zone puddles with small PMREM envMap, slow ground mist, and additive lamp cones (`src/visuals/heroAtmosphere.js`), and enabled selective post-ACES bloom (`threshold 0.85`, `strength 0.35`, vignette `0.35`, desaturation `0.15`, off on Low quality, zero grain/CA) in `src/visuals/postProcess.js` and `src/world/config.js`.
- **2026-12-22 (Indian Broadleaf Trees via `@dgreenheck/ez-tree@1.1.0`):** Installed and pinned `@dgreenheck/ez-tree` (`1.1.0`, MIT) in `package.json` and `docs/ASSETS.md`. Deleted all old conical/low-poly tree geometry (`src/world/trees.js`) and Hero Zone fractal tree geometry (`src/visuals/heroFoliage.js`, keeping Hero grass/ferns/shrubs intact). Added unified global `InstancedMesh` tree renderer (`createCampusTrees` in `src/world/trees.js`, wired in `src/world/world.js`, muted dark green foliage remaps in `src/visuals/materials.js`) for 3 species starting from Oak/Ash presets: **Neem** (`8–10 m`, `7,152` hi / `1,456` mid tris), **Peepal** (`10–12 m`, `7,272` hi / `1,456` mid tris, heart-shaped leaves), and **Gulmohar** (`7–9 m`, `7,152` hi / `1,456` mid tris, wide flat umbrella crown, green only), with `2–3 m` bare trunks, wide crowns (`width >= height`), `0–30 m` / `30–70 m` / `> 70 m` projected orthographic billboards, all 257 tree positions preserved, and `<= 15` main + `<= 3` shadow tree draw calls (`13` active main draw calls / `50,924` tree tris at the Hospital door).
- **2026-12-22 (Lighting, Fog & Colour Grading Pass):** Retuned Day to a clear dim overcast afternoon (`0x9aa3a8` fog/horizon, `exposure 1.15`, `hemiIntensity 1.4`, `hemiGround 0x5a5648`, `sun 1.6` at `0xfff0dc`, `dayHeightDensity 0.006`, lightened ground/road tints so asphalt/soil/grass/leaves separate cleanly with zero white wall-base mist band). Retuned Night to near-black with clear shapes (`0x070b0e` fog/horizon, `fogDensity 0.016`, `nightHeightDensity 0.010`, `driftOpacityNight 0.025`, `hemiIntensity 0.35`, `moonlight 0.5`, flashlight `intensity 45` / `penumbra 0.85` / `distance 30`, `beamOpacityNight 0.04` with above-ground cone dissolve so no polygons clip the floor). Fixed triple orange-red multiplication on lamp halos (`0xffb25c`, smaller `1.85` / softer `0.20`), balanced post-bloom chroma in `src/visuals/postProcess.js` so lamps never tint red or lift blacks, set `shadowTealTint [0.000, 0.004, 0.008]`, and added a fixed 4-light shadowless `PointLight` pool (`src/world/props.js`, updated via `src/visuals/dressing.js`) for warm amber ground pools under nearby lamps with zero added draw calls or shadows.
- **2026-12-22 (Tree Leaf Shading & Day Ground Fix):** Fixed black leaf angles across all tree LODs and billboards (`src/world/trees.js`, `src/visuals/materials.js`): preserved `THREE.DoubleSide` normals without Three.js's back-face `-1` flip (`doubleSideNoFlip`), bent `hi`/`mid` leaf and `2x2` billboard vertex normals outward from each crown's centre with a `0.35 * spanY` upward bias so crowns shade smoothly as rounded masses, calibrated billboard leaf tones + `bbMat.color` (`0xffffff`) to match `hi`/`mid` post-remap leaf albedo, and added `0.25` Day / `0.04` Night leaf-texture soft fill (`leafFill`) so the darkest Day side stays green and Night leaves never glow. Tuned Day-only ground colours (`src/world/config.js`, `src/world/environment.js`) so open ground reads as muted olive-brown `0x5a5a45` (`groundTintBoost: 2.59`) and manicured grass areas (`ground_lawns`) sit at matching olive-green brightness (`0x545d44` * `1.36`) instead of washed-out pale grey or near-black, adding zero draw calls and leaving tree shapes/positions, fog, and Night untouched.
- **2026-12-22 (Dev Server Dynamic Import Fix):** Added the dynamically imported 3D/physics/tree/input packages (`three`, `three/addons/*`, `@dimforge/rapier3d-compat`, `@dgreenheck/ez-tree`, `nipplejs`) to `optimizeDeps.include` in `vite.config.ts` and restarted the dev server so Vite pre-bundles them at startup instead of re-optimizing mid-request during `import('./game.js')` while HMR is disabled.
- **2026-12-23 (Terrain Pass — Canal, Bridge, Concrete Roads & Bare Dirt):** Rebuilt the campus stream in `src/world/ground.js` into a sunken canal (`6 m` bed at `y = -2.5`, `11 m` top at `y = 0`, sloped earth banks, dark still water at `y = -2.1`, `240` instanced bank reeds in 1 draw call), cut the `11 m` channel cleanly out of `ground_terrain_base` (`ShapeGeometry` hole) and overlapping `stp_yard_dirt` (`subtractCanalFromPolygon`), and replaced the flat Rapier slab with a terrain+canal `trimesh` plus invisible edge barriers open only at the bridge. Built the `7 m × 16 m` flat concrete bridge at `y = 0` aligned with `hostel_walk` (`-43.23, 146.34`) with solid `0.9 m` high × `0.25 m` thick side walls and matching Rapier colliders, tapering `hostel_walk` approaches cleanly down to `y = 0` at the bridge ends. Updated `public/data/world.json` and `src/world/ground.js` so `hostel_walk` is `7 m`, `service_1`–`service_5` are `6.5 m`, `main_road` stays `8 m`, all roads + `hostel_walk` use cracked pale concrete `#8A877F` with zero raised kerbs, and moved `2` trees + `57` props off the widened roads/canal edges. Replaced grass textures, grass tufts (`src/visuals/heroFoliage.js`), and Day/Night green ground tints (`src/world/config.js`, `src/visuals/materials.js`, `src/visuals/dressing.js`) with stony brown dirt `#55452F` (base terrain) and bare packed dirt `#5A4A33` (Main & Secondary Ground), keeping trees, ferns, shrubs, and hedges intact (`9` ground draw calls, `1,742` ground tris).
- **2026-12-23 (Tree Thinning Pass — 90 Campus Trees):** Replaced the `248` trees in `public/data/world.json` with `90` spaced Indian broadleaf trees (`36` Neem, `21` Peepal, `33` Gulmohar; heights `3.0–6.92 m`, random Y rotations): `6` spaced along Main Ground outer edge (`0` inside), `5` along Secondary Ground outer edge (`0` inside), `6` in front of Central Canteen, `16` in `4` canal-bank clusters of `4` with long gaps, `26` young trees (`3.0–4.46 m`) on one side only of roads `>= 18 m` apart, and `31` in sparse boundary clusters—all `>= 3 m` clear of roads, bridge, canal banks, building walls, and entrances. Removed the `9` auto-generated Hero Zone trees in `src/world/trees.js` and widened its scale clamp to `[0.25, 1.15]` so `3–7 m` heights from `world.json` render accurately while keeping instancing intact. Emptied legacy `export const trees = []` in `src/world/campusData.js` (no live file imports trees from it, and no tree colliders exist anywhere in the codebase).
- **2026-12-23 (Night Lighting Pass):** Tuned Night lighting only (`src/world/config.js`, `src/world/props.js`, `src/visuals/materials.js`, `src/visuals/dressing.js`, `src/visuals/heroAtmosphere.js`): set Night hemisphere fill (`#2A3550` sky, `#141210` ground, intensity `0.35`) and Night sky `#06080D`; selected a fixed deterministic 1 in 3 (`27 / 82`, `isWorkingLampId`) cold `#DCE8FF` streetlamps with per-instance `aW13LampLit` hood masking, `7 m` instanced radial ground pools (`ward13_lamp_pools`), steady glow sprites (`ward13_lamp_halos`), and `3` pre-allocated fading `SpotLight`s (`range 22 m`, `60°` angle, `penumbra 0.6`, slot `0` shadow-caster only at Night, `6 m` hysteresis, zero runtime add/remove and zero flicker); set flashlight colour to `#F2F0E8` (`penumbra 0.85`); updated Night lit windows (`windowLitRatio: 0.125`, ~1 in 8) to steady emissive-only `#E8F0FF`. Fog, textures, models, terrain, trees, Day mode, controls, and UI were left untouched.
- **2026-12-23 (Cinematic Depth, Tree Borders & Calmer Surfaces):** Tuned cinematic fog and post-processing (`src/world/config.js`, `src/visuals/postProcess.js`): Night exponential fog `#111720` (`fogDensity: 0.018`) with `< 2 m` ground haze (`nightHeightDensity: 0.026`, `heightFalloff: 0.85`, `driftOpacityNight: 0.030`), Day fog `#9AA1A6` (`fogDensity: 0.006`), Gear-panel `"Fog: On/Off"` toggle preserved, selective ACES bloom on lamps/windows (`threshold: 0.85`, `strength: 0.5`), vignette `0.25`, subtle `0.04` film grain, `-15%` saturation, and cool shadow lift `[0.002, 0.007, 0.015]`. Replaced `public/data/world.json` trees with `398` fixed-seed border trees (`4.17–6.81 m`) lining both sides of campus roads (`service_1`–`service_5`, excluding `main_road`) and footpaths (`10 ± 1.5 m` spacing, `1.5 m` off edges) plus `main_ground` and `secondary_ground` boundaries (`8 m` spacing, middles open) with gaps at entrances, junctions, bridge, canal, and buildings, rendered with instanced 3-variant `@dgreenheck/ez-tree` canopies (`neem`/`peepal`/`gulmohar`) at `0–35 m` / `35–90 m` / `> 90 m` billboard LODs (`src/world/trees.js`). Cut ground, road, and wall texture contrast by 60%, removed drawn cracks, seams, and repeating dots in favour of broad soft periodic colour variation (`src/visuals/proceduralTextures.js`, `src/visuals/materials.js`, `src/world/ground.js`), increased world-space tiling to `>= 12.5 m` (`scale <= 0.08`), and enabled mipmaps + `anisotropy: 4` across terrain, materials, trees, and hero foliage (`src/visuals/heroFoliage.js`).
