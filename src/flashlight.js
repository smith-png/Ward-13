import * as THREE from 'three';

const DEFAULT_BATTERY_SECONDS = 180; // 3 minutes full to empty
const BASE_INTENSITY = 72;
const LIGHT_DISTANCE = 72;
const SPOT_ANGLE = Math.PI / 5.4;
const SPOT_PENUMBRA = 0.85;
const BEAM_LENGTH = 20;
const BEAM_BASE_OPACITY = 0.11;

function createBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // v=1 (top) = near lens, v=0 (bottom) = far end fading smoothly into fog
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, 'rgba(255, 244, 220, 0.42)');
  grad.addColorStop(0.22, 'rgba(255, 244, 220, 0.22)');
  grad.addColorStop(0.65, 'rgba(255, 244, 220, 0.06)');
  grad.addColorStop(0.95, 'rgba(255, 244, 220, 0.0)');
  grad.addColorStop(1.0, 'rgba(255, 244, 220, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createFlashlight(camera) {
  let isOn = true;
  let battery = 1.0; // 0..1
  let batteryDuration = DEFAULT_BATTERY_SECONDS;

  // Low-battery random flicker state (< 20%)
  let flickerTimer = 0;
  let flickerLevel = 1.0;

  const spotLight = new THREE.SpotLight(
    0xfff2dc,
    BASE_INTENSITY,
    LIGHT_DISTANCE,
    SPOT_ANGLE,
    SPOT_PENUMBRA,
    1.6,
  );
  spotLight.position.set(0.16, -0.14, -0.12);
  spotLight.castShadow = false; // No real-time shadows initially
  spotLight.shadow.mapSize.set(512, 512);
  spotLight.shadow.camera.near = 0.4;
  spotLight.shadow.camera.far = 68;
  spotLight.shadow.bias = -0.0005;

  spotLight.target.position.set(0, -0.04, -14);
  camera.add(spotLight);
  camera.add(spotLight.target);

  // Cheap transparent additive cone mesh in front of camera for visible fog beam
  const coneRadius = Math.tan(SPOT_ANGLE * 0.72) * BEAM_LENGTH;
  const coneGeo = new THREE.ConeGeometry(coneRadius, BEAM_LENGTH, 18, 1, true);
  coneGeo.translate(0, -BEAM_LENGTH * 0.5, 0);
  coneGeo.rotateX(Math.PI / 2);

  const beamTexture = createBeamTexture();
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff2dc,
    map: beamTexture,
    transparent: true,
    opacity: BEAM_BASE_OPACITY,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.FrontSide,
    fog: false,
  });

  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.copy(spotLight.position);
  coneMesh.lookAt(spotLight.target.position);
  coneMesh.frustumCulled = false;
  camera.add(coneMesh);

  function syncVisibility() {
    const active = isOn && battery > 0;
    spotLight.visible = active;
    coneMesh.visible = active;
  }

  function toggle() {
    if (battery <= 0) {
      battery = 1.0;
      flickerLevel = 1.0;
      isOn = true;
    } else {
      isOn = !isOn;
    }
    syncVisibility();
    return { isOn, battery };
  }

  function setBatteryDuration(seconds) {
    batteryDuration = Math.max(5, Number(seconds) || DEFAULT_BATTERY_SECONDS);
  }

  function getBatteryDuration() {
    return batteryDuration;
  }

  function recharge() {
    battery = 1.0;
    flickerLevel = 1.0;
    syncVisibility();
  }

  function setShadowsEnabled(enabled) {
    spotLight.castShadow = Boolean(enabled);
  }

  function update(dt) {
    if (isOn && battery > 0) {
      battery = Math.max(0, battery - dt / batteryDuration);
      if (battery <= 0) {
        isOn = false;
        syncVisibility();
        return;
      }

      if (battery < 0.2) {
        flickerTimer -= dt;
        if (flickerTimer <= 0) {
          flickerTimer = 0.04 + Math.random() * 0.11;
          // More severe & frequent sputters as battery nears 0%
          const severity = 1 - battery / 0.2;
          if (Math.random() < 0.22 + severity * 0.28) {
            flickerLevel = 0.12 + Math.random() * 0.28;
          } else {
            flickerLevel = 0.65 + Math.random() * 0.35;
          }
        }
        spotLight.intensity = BASE_INTENSITY * flickerLevel;
        coneMat.opacity = BEAM_BASE_OPACITY * flickerLevel;
      } else {
        spotLight.intensity = BASE_INTENSITY;
        coneMat.opacity = BEAM_BASE_OPACITY;
      }
    }
  }

  function getState() {
    return {
      isOn,
      battery,
      shadowsEnabled: spotLight.castShadow,
      batteryDuration,
    };
  }

  function dispose() {
    coneGeo.dispose();
    coneMat.dispose();
    beamTexture.dispose();
  }

  syncVisibility();

  return {
    toggle,
    setBatteryDuration,
    getBatteryDuration,
    recharge,
    setShadowsEnabled,
    update,
    getState,
    dispose,
  };
}
