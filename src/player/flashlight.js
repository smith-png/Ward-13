import * as THREE from 'three';
import { phoneState, syncPhoneGlow } from './phoneState.js';

const DEFAULT_BATTERY_SECONDS = 180; // 3 minutes full to empty
const BASE_INTENSITY = 82;
const LIGHT_DISTANCE = 54;
const SPOT_ANGLE = Math.PI / 5.4;
const SPOT_PENUMBRA = 0.85;
const BEAM_LENGTH = 15;
const BEAM_BASE_OPACITY = 0.16;

// Weak emergency phone torch settings (active ONLY when flashlight battery is 0)
const TORCH_INTENSITY = BASE_INTENSITY * 0.25;
const TORCH_DISTANCE = 6.2;
const TORCH_ANGLE = Math.PI / 6.2;
const TORCH_PENUMBRA = 0.72;
const TORCH_DECAY = 2.0;

function createBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // v=1 (top) = near lens, v=0 (bottom) = far end fading smoothly into fog
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0.0, 'rgba(255, 244, 220, 0.5)');
  grad.addColorStop(0.25, 'rgba(255, 244, 220, 0.26)');
  grad.addColorStop(0.68, 'rgba(255, 244, 220, 0.08)');
  grad.addColorStop(0.95, 'rgba(255, 244, 220, 0.0)');
  grad.addColorStop(1.0, 'rgba(255, 244, 220, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createFlashlight(camera, initialOn = false) {
  let isOn = Boolean(initialOn);
  let battery = 1.0; // 0..1
  let batteryDuration = DEFAULT_BATTERY_SECONDS;
  let strength = 1.0;
  let shadowsDesired = false;
  let torchOn = false;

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
  spotLight.shadow.camera.far = 52;
  spotLight.shadow.bias = -0.0005;
  spotLight.shadow.normalBias = 0.03;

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

  function applyFlashlightIntensity(mul = 1.0) {
    spotLight.intensity = BASE_INTENSITY * strength * mul;
    coneMat.opacity = BEAM_BASE_OPACITY * (0.55 + 0.45 * strength) * mul;
  }

  function syncVisibility() {
    if (battery > 0 && torchOn) {
      torchOn = false;
    }
    phoneState.torchOn = torchOn && battery <= 0;
    syncPhoneGlow();

    const flashlightActive = isOn && battery > 0;
    const torchActive = !flashlightActive && battery <= 0 && torchOn;

    if (flashlightActive) {
      spotLight.color.setHex(0xfff2dc);
      spotLight.distance = LIGHT_DISTANCE;
      spotLight.angle = SPOT_ANGLE;
      spotLight.penumbra = SPOT_PENUMBRA;
      spotLight.decay = 1.6;
      spotLight.castShadow = shadowsDesired;
      spotLight.visible = true;
      coneMesh.visible = true;
      applyFlashlightIntensity(battery < 0.2 ? flickerLevel : 1.0);
    } else if (torchActive) {
      spotLight.color.setHex(0xeef6ff);
      spotLight.intensity = TORCH_INTENSITY;
      spotLight.distance = TORCH_DISTANCE;
      spotLight.angle = TORCH_ANGLE;
      spotLight.penumbra = TORCH_PENUMBRA;
      spotLight.decay = TORCH_DECAY;
      spotLight.castShadow = false; // Torch never casts shadows
      spotLight.visible = true;
      coneMesh.visible = false; // Weak phone LED must not cut through fog like flashlight
    } else {
      spotLight.visible = false;
      coneMesh.visible = false;
    }
  }

  function setOn(enabled) {
    isOn = Boolean(enabled) && battery > 0;
    syncVisibility();
    return { isOn, battery };
  }

  function setStrength(nextStrength) {
    strength = THREE.MathUtils.clamp(Number(nextStrength) || 1.0, 0.2, 2.5);
    if (isOn && battery > 0) {
      applyFlashlightIntensity(battery < 0.2 ? flickerLevel : 1.0);
    }
    return strength;
  }

  function toggle() {
    if (battery <= 0) {
      battery = 1.0;
      flickerLevel = 1.0;
      torchOn = false;
      isOn = true;
    } else {
      isOn = !isOn;
    }
    syncVisibility();
    return { isOn, battery };
  }

  function drain() {
    battery = 0;
    isOn = false;
    syncVisibility();
    return { isOn, battery };
  }

  function setTorchOn(enabled) {
    if (battery > 0) {
      torchOn = false;
      syncVisibility();
      return { allowed: false, torchOn: false, battery };
    }
    torchOn = Boolean(enabled);
    syncVisibility();
    return { allowed: true, torchOn, battery };
  }

  function toggleTorch() {
    if (battery > 0) {
      torchOn = false;
      syncVisibility();
      return { allowed: false, torchOn: false, battery };
    }
    return setTorchOn(!torchOn);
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
    torchOn = false;
    syncVisibility();
  }

  function setShadowsEnabled(enabled) {
    shadowsDesired = Boolean(enabled);
    if (isOn && battery > 0) {
      spotLight.castShadow = shadowsDesired;
    } else {
      spotLight.castShadow = false;
    }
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
          const severity = 1 - battery / 0.2;
          if (Math.random() < 0.22 + severity * 0.28) {
            flickerLevel = 0.12 + Math.random() * 0.28;
          } else {
            flickerLevel = 0.65 + Math.random() * 0.35;
          }
        }
        applyFlashlightIntensity(flickerLevel);
      } else {
        applyFlashlightIntensity(1.0);
      }
    }
  }

  function getState() {
    return {
      isOn,
      battery,
      shadowsEnabled: shadowsDesired,
      batteryDuration,
      strength,
      torchOn: phoneState.torchOn,
    };
  }

  function dispose() {
    coneGeo.dispose();
    coneMat.dispose();
    beamTexture.dispose();
  }

  syncVisibility();

  return {
    setOn,
    setStrength,
    toggle,
    drain,
    setTorchOn,
    toggleTorch,
    setBatteryDuration,
    getBatteryDuration,
    recharge,
    setShadowsEnabled,
    update,
    getState,
    dispose,
  };
}
