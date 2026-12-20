# Ward 13 — Assets & Libraries

Track every external library, font, and asset used in this project along with its source and licence. Add a new line to the appropriate section for every future addition.

## Libraries & Tooling

| Name | Version | Purpose | Licence |
| --- | --- | --- | --- |
| `three` | `0.174.0` | 3D rendering engine (`WebGLRenderer`, `FogExp2`, `InstancedMesh`, `GLTFLoader`) | MIT |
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
| Grass ground noise texture (256px canvas) | `src/world/world.js` | Procedurally generated in code | Project original |
| Road tarmac noise texture (256px canvas) | `src/world/world.js` | Procedurally generated in code | Project original |
| Flashlight beam gradient (16×128 canvas) | `src/player/flashlight.js` | Procedurally generated in code | Project original |
| OSM campus buildings, grounds, roads, stream & instanced props | `src/world/world.js` + `src/world/campusData.js` | Procedurally generated Three.js geometry | Project original |
| Gear icon SVG | `src/ui/ui.js` | Inline Lucide-style settings gear SVG path | ISC (Lucide) |

## External 3D Models / Audio / Textures

_None yet. Add each `.glb`, texture, or audio file here with its author, source URL, and licence before committing._
