# Ward 13 World System

All scale, colour, lighting, and performance budgets live in `src/world/config.js`, and all world layouts are loaded from JSON/GeoJSON data in `public/data/`.

## 1. Adding a Building
Edit `public/data/buildings.json` and add an entry to `"buildings"`:
```json
{
  "id": "canteen",
  "name": "Central Canteen",
  "kind": "other",
  "floors": 2,
  "roofType": "gabled",
  "wallColor": "#b8aa98",
  "roofColor": "#634e44",
  "footprint": [[10, 20], [32, 20], [32, 34], [10, 34]],
  "wings": [
    {
      "footprint": [[32, 20], [42, 20], [42, 28], [32, 28]],
      "floors": 1,
      "roofType": "flat"
    }
  ]
}
```
- `footprint` uses `[x, z]` coordinates in metres (1 unit = 1 m; `floors * 3.0 m` height).
- `roofType` supports `"flat"`, `"gabled"`, or `"hipped"`.
- `wings` is optional and supports extra sections at different floor counts.
- If `public/data/campus.geojson` exists, OSM building footprints are matched by `id` or `osmId` and inherit metadata from `buildings.json`.

## 2. Adding a Tree Zone
Edit the `"trees"` section in `public/data/props.json`. Trees are placed deterministically by rule (never hand-placed) and streamed in 60 m chunks around the player:
- **Along roads/footpaths** (`"alongRoads"`): `{ "roadIds": ["main_road"], "spacing": 24, "sideOffset": 4.6, "bothSides": true, "jitter": 2.4, "species": ["broad", "tall", "palm"] }`
- **Around grounds** (`"aroundGrounds"`): `{ "groundIds": ["main_ground"], "spacing": 17, "offsetRange": [-1.8, 3.2], "species": ["broad", "round", "palm"] }`
- **Clusters / groves** (`"clusters"`): `{ "id": "my_grove", "center": [120, -60], "radius": 18, "count": 14, "species": ["broad", "round", "tall"] }`

Available species: `"broad"`, `"tall"`, `"round"`, `"palm"` (each has 2 stylised variants).

## 3. Adding or Tuning a Prop Type
1. **Configure rules in `public/data/props.json`** under `"props"`:
   ```json
   "myProp": {
     "model": "myProp",
     "spacing": 20,
     "density": 0.8,
     "allowedZones": ["footpathEdge", "groundEdge"]
   }
   ```
2. **If introducing a brand-new 3D prop shape**, add a procedural geometry builder (using `PALETTE` colours from `config.js`) and placement evaluator in `src/world/props.js`, then register it via `buildInstancedProp(...)` so it batches into a single `InstancedMesh` and obeys the automatic density/budget scaler.
3. **Lamp lights for story triggers**: call `world.setLampLit(lampIdOrIndex, true)` to switch on an individual lamp's `PointLight` (all are off by default).
