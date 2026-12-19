import './index.css';
import '@fontsource/im-fell-english-sc';
import '@fontsource/special-elite';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { createPlayer } from './player.js';
import { createFlashlight } from './flashlight.js';
import { createUI } from './ui.js';

const DPR_STEPS = [1.5, 1, 0.75, 0.5];

function detectSoftwareGl() {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

const viewport = document.getElementById('viewport');
const isSoftwareGl = detectSoftwareGl();

const renderer = new THREE.WebGLRenderer({
  antialias: !isSoftwareGl,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

// Cap pixel ratio at 1.5 by default and match an exact DPR button step
const cappedDeviceDpr = isSoftwareGl
  ? 1
  : Math.min(window.devicePixelRatio || 1, 1.5);
let activePixelRatio =
  DPR_STEPS.find((step) => step <= cappedDeviceDpr + 0.001) ?? 0.5;
renderer.setPixelRatio(activePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);

// No real-time shadows from flashlight initially
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.style.touchAction = 'none';

viewport.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  160,
);
scene.add(camera);

const world = createWorld(scene, renderer);
const player = createPlayer(camera, renderer.domElement);
const flashlight = createFlashlight(camera);

let shadowsEnabled = false;
let autoQualityEnabled = true;
let lowFpsDurationMs = 0;
let gameStarted = false;

function applyPixelRatio(dpr) {
  activePixelRatio = dpr;
  renderer.setPixelRatio(activePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
}

const ui = createUI(viewport, {
  initialFogDensity: world.getFogDensity(),
  initialPixelRatio: activePixelRatio,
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
    applyPixelRatio(dpr);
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
    player.setJoystickInput(nx, ny);
  },
  onStart() {
    gameStarted = true;
    lowFpsDurationMs = 0;
    clock.getDelta();
  },
});

if (!isSoftwareGl) {
  renderer.compile(scene, camera);
}

let frameId = 0;
let contextLost = false;
const clock = new THREE.Clock();

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(activePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);
window.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  cancelAnimationFrame(frameId);
  clearTimeout(frameId);
});

renderer.domElement.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  clock.start();
  scheduleNext();
});

function afterDraw(cb) {
  const gl = renderer.getContext();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      frameId = window.setTimeout(poll, 5);
    } else {
      if (sync) gl.deleteSync(sync);
      frameId = window.setTimeout(cb, 80);
    }
  };
  frameId = window.setTimeout(poll, 5);
}

function scheduleNext() {
  if (contextLost) return;
  if (isSoftwareGl) {
    afterDraw(tick);
  } else {
    frameId = requestAnimationFrame(tick);
  }
}

function tick() {
  if (contextLost) return;
  const dt = Math.min(clock.getDelta(), 0.1);
  const elapsed = clock.elapsedTime;

  if (gameStarted) {
    player.update(dt, world.colliders);
    flashlight.update(dt);
  }
  world.update(elapsed);

  const flState = flashlight.getState();
  ui.updateFlashlightState(flState.isOn, flState.battery);

  const fpsSample = ui.recordFrame(performance.now());
  if (gameStarted && fpsSample && autoQualityEnabled) {
    if (fpsSample.currentFps < 30) {
      lowFpsDurationMs += fpsSample.elapsedMs;
      if (lowFpsDurationMs >= 3000) {
        const idx = DPR_STEPS.indexOf(activePixelRatio);
        if (idx !== -1 && idx < DPR_STEPS.length - 1) {
          const nextDpr = DPR_STEPS[idx + 1];
          applyPixelRatio(nextDpr);
          ui.setActivePixelRatio(nextDpr);
        }
        lowFpsDurationMs = 0;
      }
    } else {
      lowFpsDurationMs = 0;
    }
  }

  renderer.render(scene, camera);
  scheduleNext();
}

tick();
