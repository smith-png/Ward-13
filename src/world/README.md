# Ward 13 World System

All scale, colour, lighting, and performance budgets live in `src/world/config.js`, and the entire campus world (chunks, buildings, trees, props, grounds, roads, footpaths, and spawn) is loaded at runtime from `public/data/world.json`.

## 1. Adding or Changing a Building
Edit `public/data/world.json` and add or update an entry inside `"buildings"`. Every entry supports:
```json
{
  "id": "custom_annex",
  "name": "Custom Annex",
  "type": "building",
  "kind": "academic",
  "chunkId": "hospital",
  "position": [135, 0, -25],
  "rotation": [0, 0.25, 0],
  "scale": [16, 1, 12],
  "floors": 3,
  "roofType": "flat",
  "wallColor": "#b8b2a6",
  "roofColor": "#5d646b",
  "model": null
}
```
- You can omit `"footprint"` when adding simple rectangular buildings: `dataLoader.js` generates the rotated footprint automatically from `position`, `rotation`, and `scale` (`[width, 1, depth]`).
- For custom polygon shapes, provide `"footprint"` (and optional `"wings"` / `"holes"`).
- Set `"model": "./assets/models/your_building.glb"` to load a Draco- or Meshopt-compressed CC0 GLB model instead of procedural geometry. If the file is missing, a placeholder box is shown automatically.

## 2. Adding Trees or Props
- **`"trees"`** and **`"props"`** arrays in `public/data/world.json` each use:
  `{ "id", "type", "position": [x, y, z], "rotation": [0, yaw, 0], "scale": [sx, sy, sz], "chunkId", "model": null }`
- Trees support procedural variants (`"broad_0"`, `"broad_1"`, `"tall_0"`, `"tall_1"`, `"round_0"`, `"round_1"`, `"palm_0"`, `"palm_1"`) batched per chunk in `InstancedMesh`, or a custom `"model"` GLB path.
- Props support `"lampPost"`, `"bench"`, `"boundaryWall"`, `"gate"`, `"signboard"`, `"waterTank"`, `"hedge"`, `"parkedBike"`, `"parkedCar"`, `"bin"`, `"flagpole"`, or any custom `"model"` GLB path.
- To light a lamp post for story events, call `world.setLampLit(lampIdOrIndex, true)`.

## 3. Dropping in External GLB Models & Phone Screenshot
- Place compressed `.glb` models in `public/assets/models/` and reference them as `"./assets/models/<file>.glb"` in `public/data/world.json`.
- Place the mobile block page backdrop image at `public/images/ward13-screenshot.jpg`.
- Record every third-party model/asset and its licence in `docs/ASSETS.md`.
