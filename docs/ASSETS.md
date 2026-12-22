# Ward 13 — Assets & Libraries

Track every external library, font, and asset used in this project along with its source and licence. Add a new line to the appropriate section for every future addition.

## Libraries & Tooling

| Name | Version | Purpose | Licence |
| --- | --- | --- | --- |
| `three` | `0.174.0` | 3D rendering engine (`WebGLRenderer`, `FogExp2`, `InstancedMesh`, `LOD`, `GLTFLoader`) | MIT |
| `@dgreenheck/ez-tree` | `1.1.0` | Procedural deciduous broadleaf trees (Neem, Peepal, Gulmohar) & bundled bark/leaf textures | MIT |
| `DRACOLoader` + Draco decoders (`public/libs/draco/`) | `0.174.0` (Three.js bundle) | Offline WASM/JS decoder for Draco-compressed GLB models | Apache-2.0 |
| `MeshoptDecoder` (`three/addons/libs/meshopt_decoder.module.js`) | `0.174.0` (Three.js bundle) | Meshopt-compressed GLB geometry decoder | MIT |
| `@dimforge/rapier3d-compat` | `0.19.3` | 3D physics engine and kinematic character controller (inlined WASM) | Apache-2.0 |
| `nipplejs` | `0.10.2` | Dynamic left-half virtual touch joystick for movement | MIT |
| `@capacitor/core` | `^9.2.0` | Native mobile runtime bridge | MIT |
| `@capacitor/android` | `^9.2.0` | Android platform wrapper | MIT |
| `@capacitor/cli` | `^9.2.0` (dev) | Capacitor project CLI | MIT |
| `tailwindcss` / `@tailwindcss/vite` | `^4.3.3` | Utility CSS styling | MIT |
| `vite` | `^8.3.0` | Bundler and dev server | MIT |

## Fonts

| Name | Version | Purpose | Licence |
| --- | --- | --- | --- |
| `@fontsource/im-fell-english-sc` | `^5.3.1` | Title display font (`WARD 13`) bundled locally | OFL-1.1 |
| `@fontsource/special-elite` | `^5.3.1` | Title prompt and HUD font bundled locally | Apache-2.0 |

## Generated / Procedural Assets

| Asset | Location | Source | Licence |
| --- | --- | --- | --- |
| Grass ground noise texture (256px canvas) | `src/world/ground.js` | Procedurally generated in code | Project original |
| Road tarmac noise texture (256px canvas) | `src/world/ground.js` | Procedurally generated in code | Project original |
| Flashlight beam gradient (16×128 canvas) | `src/player/flashlight.js` | Procedurally generated in code | Project original |
| Unified world data, chunked buildings (LOD0+LOD1), trees, & props | `public/data/world.json`, `src/world/chunkManager.js`, `src/world/buildings.js`, `src/world/trees.js`, `src/world/props.js` | Procedurally generated Three.js geometry | Project original |
| Ground layers (grass, dirt, kerb, road, footpath) | `src/world/ground.js` | Procedurally generated Three.js geometry | Project original |
| Cached GLB loader (`assetLoader.js`) with fallback box | `src/world/assetLoader.js` | Project original + Three.js addons | Project original |
| Floating Orb particle swarm, filaments & radial glow sprite | `src/fx/OrbFX.js` | Procedurally generated Three.js geometry, GLSL shader & 128px canvas sprite | Project original |
| CRT Oscilloscope prop, taped label, teal glow & XY vector display | `src/fx/ScopeFX.js` | Procedurally generated Three.js geometry, GLSL shader & 256/512px canvas texture | Project original |
| Gear icon SVG | `src/ui/ui.js` | Inline Lucide-style settings gear SVG path | ISC (Lucide) |
| Seeded 512px PBR textures (color, normal, roughness: plaster, asphalt, soil, bark, concrete, window rain streaks) | `src/visuals/proceduralTextures.js`, `src/visuals/materials.js` | Procedurally generated in code | Project original |
| Campus & Hero Zone Indian broadleaf trees (`neem`, `peepal`, `gulmohar`: 0–30 m detail, 30–70 m mid LOD, >70 m projected 256px billboards) | `src/world/trees.js` | `@dgreenheck/ez-tree@1.1.0` + Project original billboard baker | MIT / Project original |
| Hero Zone alpha-cut grass tufts, ferns, and shrubs (256px canvas) | `src/visuals/heroFoliage.js` | Procedurally generated Three.js geometry & 2D Canvas | Project original |
| Hero Zone equirectangular PMREM reflection map, flow/ripple water normal maps (64/128px DataTexture), slow mist particles & additive lamp cones | `src/visuals/heroAtmosphere.js` | Procedurally generated Three.js geometry & DataTexture/Canvas | Project original |

## External 3D Models / Audio / Textures

_None yet. Add each `.glb`, texture, or audio file here with its author, source URL, and licence before committing._
