import './index.css';
import '@fontsource/im-fell-english-sc';
import '@fontsource/special-elite';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { createRenderer, DPR_STEPS } from './core/renderer.js';
import { createInput } from './core/input.js';
import { createGameLoop } from './core/gameLoop.js';
import { spawnPoint } from './world/campusData.js';
import { createWorld } from './world/world.js';
import { createPlayer } from './player/player.js';
import { createFlashlight } from './player/flashlight.js';
import { createUI } from './ui/ui.js';

async function bootstrap() {
  await RAPIER.init();

  const viewport = document.getElementById('viewport');
  const display = createRenderer(viewport);
  const { renderer, isSoftwareGl } = display;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    70,
    window.innerWidth / window.innerHeight,
    0.1,
    180,
  );
  scene.add(camera);

  const physicsWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const input = createInput(renderer.domElement);
  const world = createWorld(scene, renderer, RAPIER, physicsWorld);
  const player = createPlayer(camera, input, RAPIER, physicsWorld, spawnPoint);
  const flashlight = createFlashlight(camera);

  let shadowsEnabled = false;
  let autoQualityEnabled = true;
  let lowFpsDurationMs = 0;
  let gameStarted = false;

  let gameLoop = null;

  const ui = createUI(viewport, {
    initialFogDensity: world.getFogDensity(),
    initialPixelRatio: display.getPixelRatioStep(),
    initialAutoQuality: autoQualityEnabled,
    dprOptions: DPR_STEPS,
    onFogStep(delta) {
      return world.setFogDensity(world.getFogDensity() + delta);
    },
    onToggleShadows() {
      shadowsEnabled = !shadowsEnabled;
      renderer.shadowMap.enabled = shadowsEnabled;
      flashlight.setShadowsEnabled(shadowsEnabled);
      world.markMaterialsNeedsUpdate();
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
    onToggleFlashlight() {
      return flashlight.toggle();
    },
    onJoystickMove(nx, ny) {
      input.setJoystickInput(nx, ny);
    },
    onStart() {
      gameStarted = true;
      lowFpsDurationMs = 0;
      input.resetLookDelta();
      if (gameLoop) gameLoop.resetDelta();
    },
  });

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  function onResize() {
    display.resize(camera);
  }
  window.addEventListener('resize', onResize);

  gameLoop = createGameLoop({
    renderer,
    isSoftwareGl,
    onFrame(dt, elapsed) {
      if (gameStarted) {
        player.update(dt);
        flashlight.update(dt);
      } else {
        input.consumeLookDelta();
      }
      world.update(elapsed);

      const flState = flashlight.getState();
      ui.updateFlashlightState(flState.isOn, flState.battery);

      const fpsSample = ui.recordFrame(performance.now());
      if (gameStarted && fpsSample && autoQualityEnabled) {
        if (fpsSample.currentFps < 30) {
          lowFpsDurationMs += fpsSample.elapsedMs;
          if (lowFpsDurationMs >= 3000) {
            const curDpr = display.getPixelRatioStep();
            const idx = DPR_STEPS.indexOf(curDpr);
            if (idx !== -1 && idx < DPR_STEPS.length - 1) {
              const nextDpr = DPR_STEPS[idx + 1];
              display.setPixelRatioStep(nextDpr);
              ui.setActivePixelRatio(nextDpr);
            }
            lowFpsDurationMs = 0;
          }
        } else {
          lowFpsDurationMs = 0;
        }
      }

      renderer.render(scene, camera);
    },
  });

  gameLoop.start();
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Ward 13:', err);
});
