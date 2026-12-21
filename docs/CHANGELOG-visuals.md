# Ward 13 — Visual Upgrade Changelog

Cumulative visual-only upgrade delivering stylised dark low-poly horror lighting, height fog, procedural surfaces, lightweight post-processing, instanced scene dressing, and 3-tier quality controls without altering gameplay, controls, phone UI, minimap, joystick, flashlight logic, or fog logic.

## Modified Files

### `src/world/config.js`
- Refined `PALETTE` to muted, cold, low-poly tones (no harsh brights or pure black crush).
- Updated `LOOK.day` to a muted overcast palette and `LOOK.night` to deep blue-teal shadows with desaturated moonlight and warm sodium lamp accents.
- Added the single master `VISUAL_CONFIG` object consolidating every tunable visual knob (lighting, height fog, sky dome, flashlight cone, procedural materials, post-processing, scene dressing, wind/flicker animation, Low/Medium/High quality tiers, and low-FPS auto-assist).

### `src/core/renderer.js`
- Preserved DPR capping at `Math.min(devicePixelRatio, 1.5)` and added `setTierDprCap(cap)` for visual tiers (`1.0` Low / `1.25` Medium / `1.5` High).
- Enabled `PCFSoftShadowMap` (active only when the flashlight casts shadows on Medium/High at night).
- Wrapped `renderer.render()` for the main Ward 13 scene through `visualBridge` so post-processing, sky/fog/wind animation, and accurate total draw-call/triangle reporting (`renderer.info.render`) run automatically without altering `/fx` or offscreen renders.

### `src/world/environment.js`
- Tagged the main scene (`scene.userData.__ward13MainScene = true`) and exposed `scene.userData.setPresenceProximity(0..1)`.
- Upgraded lighting to soft hemisphere fill + readable shadow floor + dim cool moonlight (night) / muted overcast sun (day).
- Attached `createAtmosphere(scene)` and synchronized sky horizon, height fog, flashlight beam opacity, and post-processing automatically on every Day/Night switch or fog slider update with zero shader recompiles.

### `src/player/flashlight.js`
- Preserved all battery drain, low-battery flicker, recharge, and emergency phone torch rules.
- Upgraded the visible fog beam to a Fresnel-softened additive volumetric cone shader with smooth edge and distance falloff.
- Added `setEnvironmentMode()`, `setTierShadowsAllowed()`, and zero-allocation `getBeamVectors()` for dust motes; tightened shadow frustum to `36 m` (`512x512`).

### `src/world/trees.js`
- Baked vertical ground-to-crown and canopy-underside ambient occlusion directly into all 8 merged tree variant geometries (`0` runtime cost).
- Enabled `flatShading: true` on shared tree material for crisp low-poly planes.

### `src/world/world.js`
- Wired `createMaterialSystem()` to enhance shared ground, building, tree, and prop materials without changing chunk streaming or Rapier colliders.
- Wired `createSceneDressing()` to place instanced puddles, litter decals, bushes, rocks, signboards, power lines, and flickering sodium streetlight halos.
- Added `setVisualTier()`, `setLegacyMode()`, and `updateVisuals()` hooks registered with `visualBridge`.

### `src/index.css`
- Preserved all existing rules verbatim.
- Added compact top-center styling for the Visuals tier selector (`Low / Medium / High / A/B Legacy`), Before/After telemetry readout, and bottom-center low-FPS drop-tier toast.

## New Modules

### `src/visuals/materials.js`
- Generates tiny shared `256x256` procedural `CanvasTexture` surfaces (concrete, damp plaster, brick, dark asphalt with subtle lane markings, varied grass with dirt patches, dirt, metal).
- Patches shared world materials once via `onBeforeCompile` (zero extra draw calls, zero shader recompiles) for height-based ground fog, baked-looking ground-edge wall AO, wet-asphalt specular patches, dark/dimly-lit/flickering emissive windows, and vertex-shader wind sway.

### `src/visuals/atmosphere.js`
- Horizon-matched gradient sky dome with dim moon, subtle halo, faint twinkling stars, and drifting low-contrast cloud layer (`1` draw call).
- Instanced drifting ground fog sprites wrapped continuously around the player (`1` draw call, zero per-frame allocations).
- GPU-wrapped floating dust/mist particles that illuminate inside the flashlight beam (`1` draw call).

### `src/visuals/postProcess.js`
- Native Three.js post-processing pipeline with zero external dependencies: selective bright-extract + separable 5-tap Gaussian bloom (`1/4` res on Medium, `1/2` res on High) targeting emissives and flashlight hotspot only.
- Single composite pass combining bloom, ACES Filmic tone mapping, desaturated midtones + blue-teal shadow lift, gentle vignette, subtle film grain, and an unseen-presence chromatic aberration hook.
- Zero-overhead direct render bypass on Low tier and Legacy A/B mode.

### `src/visuals/dressing.js`
- Instanced flat reflective road puddles, scattered leaves/litter decals, vertex-swaying low-poly bushes, rocks, campus signboards, merged overhead catenary power lines, and warm flickering sodium lamp halos at night (`0` real-time lights added).
- Automatically reads built road and grass elevations from the scene to prevent z-fighting or floating decals.

### `src/visuals/qualityController.js`
- Manages `Low`, `Medium` (default), and `High` visual tiers with `localStorage` persistence, rolling FPS monitoring for automatic low-FPS drop-tier suggestions, and live Before/After FPS, triangle, and draw-call tracking.

### `src/visuals/visualOverlay.js`
- Compact top-center `Visuals` toggle pill with tier selector, Legacy A/B toggle, optional pinned Before/After stats readout, and low-FPS suggestion toast.

### `src/visuals/visualBridge.js`
- Coordinates renderer, environment, world, flashlight, post-processing, quality controller, and overlay automatically; exposes `window.__ward13Visuals` for live tuning and Stage 6 presence proximity hooks.
