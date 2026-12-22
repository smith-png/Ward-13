import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, DPR_STEPS } from './core/renderer.js';
import { createInput } from './core/input.js';
import { createGameLoop } from './core/gameLoop.js';
import { createGameClock } from './core/gameClock.js';
import { loadWorldData } from './world/dataLoader.js';
import { createEnvironment } from './world/environment.js';
import { createWorld } from './world/world.js';
import { createPlayer } from './player/player.js';
import { createFlashlight } from './player/flashlight.js';
import {
  phoneState,
  toggleSimulatedSignal,
  updateSignalSpots,
} from './player/phoneState.js';
import { unlockNextPlaceholderClue } from './data/clues.js';
import { createUI } from './ui/ui.js';
import { createPhoneUI } from './ui/phone.js';
import { createMinimap } from './ui/minimap.js';

export async function startGame() {
  await RAPIER.init();

  const viewport = document.getElementById('viewport');
  const display = createRenderer(viewport);
  const { renderer, isSoftwareGl } = display;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.3,
    400,
  );
  scene.add(camera);

  const LOOK_SENS_STORAGE_KEY = 'ward13_look_sens';
  const STICK_SIZE_STORAGE_KEY = 'ward13_stick_size';
  const DEAD_ZONE_STORAGE_KEY = 'ward13_stick_deadzone';

  function readStoredFloat(key, fallback, min, max) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          return Math.max(min, Math.min(max, parsed));
        }
      }
    } catch {
      // Ignore storage read failures
    }
    return fallback;
  }

  function writeStoredSetting(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Ignore storage write failures
    }
  }

  const initialLookSensitivity = readStoredFloat(LOOK_SENS_STORAGE_KEY, 1.0, 0.3, 2.5);
  const initialStickSize = Math.round(readStoredFloat(STICK_SIZE_STORAGE_KEY, 120, 80, 180));
  const initialDeadZone = readStoredFloat(DEAD_ZONE_STORAGE_KEY, 0.1, 0, 0.35);

  const physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const input = createInput(renderer.domElement, viewport, {
    enabled: false,
    lookSensitivity: initialLookSensitivity,
    stickSize: initialStickSize,
    deadZone: initialDeadZone,
  });
  const worldData = await loadWorldData();
  const gameClock = createGameClock();
  const environment = createEnvironment(scene, renderer);
  const world = createWorld(worldData, scene, renderer, RAPIER, physicsWorld, environment);
  const player = createPlayer(camera, input, RAPIER, physicsWorld, worldData.spawn);
  const minimap = createMinimap(viewport, worldData);

  const initialEnv = environment.getState();
  const flashlight = createFlashlight(camera, initialEnv.flashlightDefaultOn);
  flashlight.setStrength(initialEnv.flashlightStrength);

  // Reusable 360x480 (3:4 portrait) canvas for same-frame photo capture (preserveDrawingBuffer stays false)
  const captureCanvas = document.createElement('canvas');
  captureCanvas.width = 360;
  captureCanvas.height = 480;
  const captureCtx = captureCanvas.getContext('2d');
  let capturePhotoRequested = false;

  const PHONE_SIZE_STORAGE_KEY = 'ward13_phone_size';
  const initialPhoneSizePct = Math.round(readStoredFloat(PHONE_SIZE_STORAGE_KEY, 100, 60, 100));

  let shadowsEnabled = true;
  let autoQualityEnabled = true;
  let showLabels = false; // Off by default to avoid unnecessary DOM work
  let lowFpsDurationMs = 0;
  let gameStarted = false;

  let gameLoop = null;
  let ui = null;

  const phone = createPhoneUI(viewport, {
    initialScale: initialPhoneSizePct / 100,
    onRequestPhotoCapture() {
      capturePhotoRequested = true;
    },
    onToggleTorch() {
      return flashlight.toggleTorch();
    },
    getFlashlightState() {
      return flashlight.getState();
    },
    getClockState() {
      return gameClock.getState();
    },
    onVisibilityChange(isOpen) {
      if (ui) ui.setPhoneOpenState(isOpen);
    },
    onFrameSizeChange(widthPx) {
      if (ui) ui.setPhoneFrameWidth(widthPx);
    },
  });

  function applyUserShadowToggle() {
    renderer.shadowMap.enabled = shadowsEnabled;
    flashlight.setShadowsEnabled(shadowsEnabled);
    world.markMaterialsNeedsUpdate();
  }

  ui = createUI(viewport, {
    initialEnvState: initialEnv,
    initialClockState: gameClock.getState(),
    initialQualityState: world.getQualityState(),
    initialPhoneSize: initialPhoneSizePct,
    initialLookSensitivity,
    initialStickSize,
    initialDeadZone,
    initialPixelRatio: display.getPixelRatioStep(),
    initialAutoQuality: autoQualityEnabled,
    initialShowLabels: showLabels,
    initialVisibilityMarkers: world.getVisibilityMarkersVisible(),
    initialMinimapVisible: minimap.isVisible(),
    initialMinimapLabels: minimap.areLabelsVisible(),
    initialShadowsEnabled: shadowsEnabled,
    dprOptions: DPR_STEPS,
    fastTravelTargets: world.fastTravelTargets,
    labelTargets: world.labelTargets,
    onToggleMode() {
      environment.toggleMode();
      const env = environment.getState();
      flashlight.setOn(env.flashlightDefaultOn);
      flashlight.setShadowsEnabled(Boolean(shadowsEnabled && env.allowShadows));
      return env;
    },
    onToggleFog() {
      environment.toggleFogEnabled();
      return environment.getState();
    },
    onFogDensityChange(val) {
      return environment.setFogDensity(val);
    },
    onFogBrightnessChange(val) {
      return environment.setFogBrightness(val);
    },
    onFlashlightStrengthChange(val) {
      const next = environment.setFlashlightStrength(val);
      flashlight.setStrength(next);
      return next;
    },
    onSunStrengthChange(val) {
      return environment.setSunStrength(val);
    },
    onToggleShowLabels() {
      showLabels = !showLabels;
      return showLabels;
    },
    onToggleVisibilityMarkers() {
      return world.setVisibilityMarkersVisible(!world.getVisibilityMarkersVisible());
    },
    onToggleMinimap() {
      return minimap.setVisible(!minimap.isVisible());
    },
    onToggleMinimapLabels() {
      return minimap.setLabelsVisible(!minimap.areLabelsVisible());
    },
    onFastTravel(target) {
      player.teleportTo(target.x, target.z, target.yaw);
      world.update(target.x, target.z, true);
    },
    onToggleGameMode() {
      const mode = gameClock.toggleMode();
      phone.refreshActiveDataViews();
      return mode;
    },
    onSetGameTime(minutes) {
      const st = gameClock.setTimeMinutes(minutes);
      phone.refreshActiveDataViews();
      return st;
    },
    onToggleSimulateSignal() {
      return toggleSimulatedSignal();
    },
    onDrainFlashlight() {
      const res = flashlight.drain();
      phone.refreshActiveDataViews();
      return res;
    },
    onUnlockPlaceholderClue() {
      const res = unlockNextPlaceholderClue();
      phone.refreshActiveDataViews();
      return res;
    },
    onPhoneSizeChange(pct) {
      const clamped = Math.max(60, Math.min(100, Math.round(pct)));
      phone.setSizeScale(clamped / 100);
      writeStoredSetting(PHONE_SIZE_STORAGE_KEY, clamped);
      return clamped;
    },
    onLookSensitivityChange(val) {
      const next = input.setLookSensitivity(val);
      writeStoredSetting(LOOK_SENS_STORAGE_KEY, next);
      return next;
    },
    onStickSizeChange(px) {
      const next = input.setStickSize(px);
      writeStoredSetting(STICK_SIZE_STORAGE_KEY, next);
      return next;
    },
    onDeadZoneChange(val) {
      const next = input.setDeadZone(val);
      writeStoredSetting(DEAD_ZONE_STORAGE_KEY, next);
      return next;
    },
    onTogglePhone() {
      return phone.toggleOpen();
    },
    onToggleShadows() {
      shadowsEnabled = !shadowsEnabled;
      applyUserShadowToggle();
      return shadowsEnabled;
    },
    onSelectPixelRatio(dpr) {
      lowFpsDurationMs = 0;
      display.setPixelRatioStep(dpr);
    },
    onToggleAutoQuality() {
      autoQualityEnabled = !autoQualityEnabled;
      lowFpsDurationMs = 0;
      return autoQualityEnabled;
    },
    onSelectQualityMode(mode) {
      return world.setQualityMode(mode);
    },
    onToggleFlashlight() {
      const res = flashlight.toggle();
      phone.refreshActiveDataViews();
      return res;
    },
    onStart() {
      gameStarted = true;
      lowFpsDurationMs = 0;
      minimap.setStarted(true);
      input.setControlsEnabled(true);
      input.resetLookDelta();
      if (gameLoop) gameLoop.resetDelta();
    },
  });

  // Pre-compile scene shaders once after world setup, before the first frame
  renderer.compile(scene, camera);

  function onResize() {
    display.resize(camera);
  }
  window.addEventListener('resize', onResize);

  const reusablePose = { x: 0, z: 0, yaw: 0 };

  gameLoop = createGameLoop({
    renderer,
    isSoftwareGl,
    onFrame(dt) {
      const now = performance.now();
      if (gameStarted) {
        player.update(dt);
        flashlight.update(dt);
        gameClock.update(dt);
      } else {
        input.consumeLookDelta();
      }

      const pos = player.getPosition();
      reusablePose.x = pos.x;
      reusablePose.z = pos.z;
      reusablePose.yaw = player.getYaw();

      world.update(reusablePose.x, reusablePose.z);

      if (gameStarted) {
        updateSignalSpots(reusablePose.x, reusablePose.z, dt);
        minimap.draw(reusablePose, now);
      }

      const envState = environment.getState();
      const flState = flashlight.getState();
      const clockState = gameClock.getState();

      ui.updateFlashlightState(flState.isOn, flState.battery);
      ui.updatePlayerPosition(reusablePose.x, reusablePose.z, now);
      ui.updateLabels(camera, envState.isNight, now);
      ui.updatePhoneAndClockDebug(clockState, phoneState, now);

      if (phoneState.open) {
        phone.update(now, clockState, reusablePose, flState);
      }

      renderer.render(scene, camera);
      const renderCalls = renderer.info.render.calls;
      const renderTriangles = renderer.info.render.triangles;
      const worldStats = world.getStats();

      const fpsSample = ui.recordFrame(
        now,
        renderCalls,
        renderTriangles,
        worldStats.activeChunks,
        worldStats.totalChunks,
      );
      if (fpsSample) {
        if (world.enforceBudget(renderCalls, renderTriangles)) {
          ui.setQualityState(world.getQualityState());
        }
        if (gameStarted && autoQualityEnabled) {
          if (fpsSample.currentFps < 50) {
            lowFpsDurationMs += fpsSample.elapsedMs;
            if (lowFpsDurationMs >= 2000) {
              const curDpr = display.getPixelRatioStep();
              const nextDpr = DPR_STEPS.find((step) => step <= curDpr - 0.25 + 0.001);
              if (nextDpr !== undefined && nextDpr < curDpr - 0.001) {
                display.setPixelRatioStep(nextDpr);
                ui.setActivePixelRatio(nextDpr);
              } else if (world.stepDownQuality()) {
                ui.setQualityState(world.getQualityState());
              }
              lowFpsDurationMs = 0;
            }
          } else {
            lowFpsDurationMs = 0;
          }
        }
      }

      if (capturePhotoRequested) {
        capturePhotoRequested = false;
        const sw = renderer.domElement.width;
        const sh = renderer.domElement.height;
        if (sw > 0 && sh > 0) {
          let cropH = sh;
          let cropW = cropH * 0.75;
          if (cropW > sw) {
            cropW = sw;
            cropH = cropW / 0.75;
          }
          const sx = (sw - cropW) * 0.5;
          const sy = (sh - cropH) * 0.5;
          captureCtx.drawImage(
            renderer.domElement,
            sx,
            sy,
            cropW,
            cropH,
            0,
            0,
            captureCanvas.width,
            captureCanvas.height,
          );
          const dataUrl = captureCanvas.toDataURL('image/jpeg', 0.6);
          const headingDeg = (((-reusablePose.yaw * 180) / Math.PI) % 360 + 360) % 360;
          phone.addCapturedPhoto(dataUrl, {
            timestamp: clockState.timeString,
            x: Number(reusablePose.x.toFixed(1)),
            z: Number(reusablePose.z.toFixed(1)),
            heading: Math.round(headingDeg),
          });
        }
      }
    },
  });

  gameLoop.start();
}
