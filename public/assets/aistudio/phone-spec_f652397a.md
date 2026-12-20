# Ward 13 - Phone feature, version 1 (the player's phone)

## Rules
Follow AGENTS.md and HANDOFF.md (they may be in the repo root or in docs/; use whichever exists). Free only. Smallest change that completes the task. No real people's names or real incidents anywhere in text or data. Do not touch `.github/workflows/build-apk.yml`. No `android/` folder. Keep the debug panel and Auto Quality. Never remove an existing feature without saying so. Remove redundant code only if you are sure it is redundant. Mobile first: no per-frame allocations in phone code, low draw calls, small textures.

## Step 0 - check state
Look at the existing UI, input, player, flashlight and world code first. If the joystick batch (nipplejs) is already applied, keep it working. Tell me what you found.

## Concept
The player carries a phone. The campus has bad network, so the status bar always says "No signal", except at a few hidden signal spots (added later). The phone has NO battery (it never runs out). Using the phone screen is risky: it glows, and later the presence will be attracted to that glow. Version 1 builds the phone and its basic apps. Story, messages content and signal spot placement come later; build the structure for them now with placeholder data.

## Phone look
- Landscape game: the phone appears as an overlay on the right side of the screen (about 35-40% of the width, full height minus margins) so the left half stays free for the move stick and the world stays visible. Slide in and out.
- A small phone button on screen (near the existing Light/Battery HUD) opens and closes it. A second tap on the button or a Back/Home gesture closes apps.
- The world keeps running while the phone is open (no pause). Touches on the phone must not rotate the camera or move the player. Touches outside it work as before (move stick, look).
- Style: clean Android-style layout (status bar, home screen with app icons, back button) mixed with a dark, grimy, slightly cracked and glitchy look. Use CSS only: dark theme, a crack overlay drawn with a small inline SVG in one corner, faint scanlines, and an occasional brief glitch (tiny horizontal offset and colour split on the status bar text, every 20-40 s, about 150 ms). No large images. Respect prefers-reduced-motion by turning the glitch off.
- Status bar: time (from the game clock below), signal indicator, no battery icon. The signal indicator shows an "x" and the words "No signal" by default. If signal is simulated, it shows one bar and "Weak signal".

## Apps (home screen icons)
1. Camera: a viewfinder. Shutter button takes a photo. Capture from the game canvas in the same frame right after rendering (do not enable preserveDrawingBuffer for the whole game), downscale to about 480x270, store as JPEG data URL (quality about 0.6). Keep the latest 20 photos in memory (oldest dropped). Show a brief white flash overlay that does NOT light the world. Store a small record per photo: id, timestamp (game clock), player x,z and heading, and an empty `clueId` field for later.
2. Gallery: thumbnails grid of the photos, tap for full view, delete button, empty state text.
3. Map and compass: a simple 2D top-down map drawn on a small canvas from the campus data (building footprints as polygons, roads as lines, grounds as tinted areas, labels for named buildings only). Player marker with heading arrow. Pinch is not needed; add + and - buttons for zoom and a "follow player" default. Redraw at most 10 times per second and only while this app is open. Compass: a small N arrow that rotates with the player heading.
4. Clue log: a list screen with entries from a data file (`src/data/clues.js`). Entries are shown only if unlocked. Version 1: empty list with the text "Nothing found yet". Provide a function `unlockClue(id)` that adds an entry, and one debug-panel button that unlocks a placeholder clue so I can see it work. Placeholder text must be generic and fictional.
5. Messages and voice notes: a conversation list screen driven by `src/data/messages.js`. Each message has: id, sender (fictional placeholder), text, `source` ("saved" or "signal"), `unlocked` flag. Saved messages are visible from the start; signal messages appear only after `unlockSignalMessages()` is called. Voice notes: just show a play button that logs "audio later" for now (no audio yet). Include 2 placeholder saved messages and 1 placeholder signal message with obviously placeholder text ("placeholder message 1"). Do not write story content.
6. Clock and night timer: shows the game clock time. Night timer shows "Dawn in HH:MM" in story mode, hidden in free roam. See game clock below.
7. Torch: see torch rules below.

## Game clock (small module)
`gameClock`: starts at 22:00, advances 1 game minute per 1 real second, dawn at 06:00. At dawn it just stops and sets a `dawnReached` flag (no ending yet). Expose current time, minutes to dawn, and a debug-panel slider to set the time. Phone status bar and Clock app read from it. Free roam vs story mode: if a mode flag already exists use it, otherwise add `mode = "freeRoam"` with a debug toggle and show the night timer only in "story".

## Torch rules
- The torch works ONLY when the flashlight battery is empty (flashlight dead). If the flashlight still has battery, the Torch app shows "Flashlight still working" and the torch stays off.
- When allowed, the torch is a weak light: reuse the flashlight light object or add one SpotLight with much lower intensity (about 25% of the flashlight), a short distance (about 6 m) and a narrow-to-medium cone, no shadows. It must not cut through fog like the flashlight.
- The torch never drains anything.
- Debug panel: a "Drain flashlight" button to test it.

## Phone glow state (for later presence logic)
Create a small shared state object `phoneState` with: `open`, `activeApp`, `screenOn`, `glow` (0 to 1: 1 when the phone is open or the torch is on, 0 otherwise), `signalLevel` (0 or 1), `torchOn`. Do not add presence behaviour now. Show `glow` and `signalLevel` in the debug panel so I can see them change.

## Signal spots (structure only)
Add `signalSpots: []` to `src/world/campusData.js` (each spot: id, position [x,z], radius). Add a function that sets `signalLevel` to 1 when the player is inside a spot and 0 otherwise (cheap check, once per 0.25 s). Leave the list empty. Debug panel button "Simulate signal" toggles `signalLevel` manually. Entering a spot for the first time should call `unlockSignalMessages()` (so wiring exists), but with the empty list nothing happens yet.

## Debug panel additions
Buttons or sliders: Simulate signal, Drain flashlight, Unlock placeholder clue, Set game time, Mode toggle (free roam / story), readouts for phone glow and signal.

## Performance
Phone UI is plain HTML and CSS over the canvas, hidden with `display: none` when closed, no per-frame DOM work when closed. No new heavy libraries; prefer none. If you add one, pin the exact version and record it in ASSETS.md.

## Docs
Update HANDOFF.md: stage 4 "phone v1 in progress", list the new modules and data files, and add a session log entry. Update ASSETS.md only if you add something.

## When finished
List every file you changed and anything you were unsure about. Give me simple tap-by-tap test steps for the phone (open it, take a photo, open the gallery, check the map shows buildings and my arrow, drain the flashlight and use the torch, simulate signal, unlock a clue, check the game clock).
