import * as THREE from 'three';
import { LOOK } from './config.js';
import { createAtmosphere } from '../visuals/atmosphere.js';
import { visualBridge } from '../visuals/visualBridge.js';

/**
 * Tunable lighting & fog presets for Ward 13 (sourced from LOOK in config.js).
 * Switching between 'day' and 'night' updates scene state in place with zero reload.
 */
export const ENVIRONMENT_PRESETS = LOOK;

const FOG_STORAGE_KEY = 'ward13.fogEnabled';

function readStoredFogEnabled(fallback = true) {
  try {
    const raw = window.localStorage.getItem(FOG_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    if (raw === 'true' || raw === '1') return true;
  } catch {
    // Ignore storage read failures
  }
  return fallback;
}

function writeStoredFogEnabled(enabled) {
  try {
    window.localStorage.setItem(FOG_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write failures
  }
}

export function createEnvironment(scene, renderer = null) {
  // Tag main campus scene so the visual post-process & animation bridge attaches cleanly
  scene.userData.__ward13MainScene = true;
  scene.userData.setPresenceProximity = (v) => visualBridge.setPresenceProximity(v);

  let mode = 'day'; // Default mode: muted overcast day
  let fogEnabled = readStoredFogEnabled(true);
  let sunStrength = 1.0;
  let flashlightStrength = 1.0;

  const modeSettings = {
    day: {
      fogDensity: ENVIRONMENT_PRESETS.day.fogDensity,
      fogBrightness: ENVIRONMENT_PRESETS.day.fogBrightness,
    },
    night: {
      fogDensity: ENVIRONMENT_PRESETS.night.fogDensity,
      fogBrightness: ENVIRONMENT_PRESETS.night.fogBrightness,
    },
  };

  const bgColor = new THREE.Color(ENVIRONMENT_PRESETS.day.bgHex);
  const baseBgColor = new THREE.Color();
  scene.background = bgColor;
  scene.fog = new THREE.FogExp2(
    ENVIRONMENT_PRESETS.day.fogColor,
    fogEnabled ? modeSettings.day.fogDensity : 0,
  );

  // Soft sky/ground hemisphere fill
  const hemiLight = new THREE.HemisphereLight(
    ENVIRONMENT_PRESETS.day.hemiSky,
    ENVIRONMENT_PRESETS.day.hemiGround,
    ENVIRONMENT_PRESETS.day.hemiIntensity,
  );
  scene.add(hemiLight);

  // Subtle shadow floor so night shadows stay readable blue-teal instead of pure black
  const ambientLight = new THREE.AmbientLight(
    ENVIRONMENT_PRESETS.day.ambientColor,
    ENVIRONMENT_PRESETS.day.ambientIntensity,
  );
  scene.add(ambientLight);

  // Overcast sun (day) / dim cool moonlight (night) — shadowless to protect budget
  const dirLight = new THREE.DirectionalLight(
    ENVIRONMENT_PRESETS.day.dirColor,
    ENVIRONMENT_PRESETS.day.dirIntensity,
  );
  dirLight.position.set(...ENVIRONMENT_PRESETS.day.dirPosition);
  dirLight.castShadow = false;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.03;
  scene.add(dirLight);

  // Gradient sky dome, drifting ground fog sprites, and flashlight dust motes
  const atmosphere = createAtmosphere(scene);

  let boundMaterials = null;
  let onEnvironmentApplied = null;

  function bindMaterials(materials) {
    boundMaterials = materials;
    apply();
  }

  function setOnApply(callback) {
    onEnvironmentApplied = callback;
    apply();
  }

  function apply() {
    const preset = ENVIRONMENT_PRESETS[mode];
    const settings = modeSettings[mode];
    const isNight = mode === 'night';
    const effectiveFogDensity = fogEnabled ? settings.fogDensity : 0;

    // Keep fog colour strictly matched to background & sky horizon
    baseBgColor.setHex(preset.fogColor ?? preset.bgHex);
    bgColor.copy(baseBgColor).multiplyScalar(settings.fogBrightness);
    scene.background.copy(bgColor);
    scene.fog.color.copy(bgColor);
    scene.fog.density = effectiveFogDensity;

    if (renderer) {
      renderer.toneMappingExposure = preset.exposure ?? 1.0;
    }

    const dayMul = isNight ? 1.0 : sunStrength;
    const hemiSunMul = isNight ? 1.0 : 0.45 + 0.55 * sunStrength;

    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity * hemiSunMul;

    ambientLight.color.setHex(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity * (isNight ? 1.0 : 0.6 + 0.4 * sunStrength);

    dirLight.color.setHex(preset.dirColor);
    dirLight.intensity = preset.dirIntensity * dayMul;
    dirLight.position.set(...preset.dirPosition);
    dirLight.castShadow = false;

    if (boundMaterials) {
      if (boundMaterials.groundMat) {
        boundMaterials.groundMat.color.setHex(preset.groundTint);
        if (preset.groundTintBoost && preset.groundTintBoost !== 1.0) {
          boundMaterials.groundMat.color.multiplyScalar(preset.groundTintBoost);
        }
      }
      if (boundMaterials.groundsMat) {
        boundMaterials.groundsMat.color.setHex(preset.groundsTint);
        if (preset.groundsTintBoost && preset.groundsTintBoost !== 1.0) {
          boundMaterials.groundsMat.color.multiplyScalar(preset.groundsTintBoost);
        }
      }
      if (boundMaterials.roadMat) {
        boundMaterials.roadMat.color.setHex(preset.roadTint);
        if (preset.roadTintBoost && preset.roadTintBoost !== 1.0) {
          boundMaterials.roadMat.color.multiplyScalar(preset.roadTintBoost);
        }
      }
      if (boundMaterials.bridgeMat) {
        const bridgeBase = preset.roadTint === 0xffffff ? 0x8a877f : preset.roadTint;
        boundMaterials.bridgeMat.color.setHex(bridgeBase);
        if (preset.roadTintBoost && preset.roadTintBoost !== 1.0) {
          boundMaterials.bridgeMat.color.multiplyScalar(preset.roadTintBoost);
        }
      }
      if (boundMaterials.footpathMat && preset.footpathTint !== undefined) {
        boundMaterials.footpathMat.color.setHex(preset.footpathTint);
      }
      if (boundMaterials.lampHeadMat) {
        boundMaterials.lampHeadMat.color.setHex(preset.lampHeadHex);
        boundMaterials.lampHeadMat.emissive.setHex(preset.lampEmissiveHex);
        boundMaterials.lampHeadMat.emissiveIntensity = preset.lampEmissiveIntensity;
      }
    }

    const envSync = {
      isNight,
      fogColor: bgColor,
      fogDensity: settings.fogDensity,
      fogEnabled,
    };
    atmosphere.syncEnvironment(envSync);
    visualBridge.onEnvironmentApply(envSync);
    if (typeof onEnvironmentApplied === 'function') {
      onEnvironmentApplied(envSync);
    }
  }

  function setMode(nextMode) {
    if (nextMode !== 'day' && nextMode !== 'night') return mode;
    mode = nextMode;
    apply();
    return mode;
  }

  function toggleMode() {
    return setMode(mode === 'day' ? 'night' : 'day');
  }

  function setFogEnabled(enabled) {
    fogEnabled = Boolean(enabled);
    writeStoredFogEnabled(fogEnabled);
    apply();
    return fogEnabled;
  }

  function toggleFogEnabled() {
    return setFogEnabled(!fogEnabled);
  }

  function getFogEnabled() {
    return fogEnabled;
  }

  function setFogDensity(nextDensity) {
    const clamped = THREE.MathUtils.clamp(Number(nextDensity) || 0, 0, 0.25);
    modeSettings[mode].fogDensity = Number(clamped.toFixed(4));
    apply();
    return modeSettings[mode].fogDensity;
  }

  function setFogBrightness(nextBrightness) {
    const clamped = THREE.MathUtils.clamp(Number(nextBrightness) || 1, 0.15, 2.0);
    modeSettings[mode].fogBrightness = Number(clamped.toFixed(2));
    apply();
    return modeSettings[mode].fogBrightness;
  }

  function setSunStrength(nextStrength) {
    sunStrength = Number(THREE.MathUtils.clamp(Number(nextStrength) ?? 1, 0, 3.0).toFixed(2));
    apply();
    return sunStrength;
  }

  function setFlashlightStrength(nextStrength) {
    flashlightStrength = Number(
      THREE.MathUtils.clamp(Number(nextStrength) ?? 1, 0.2, 2.5).toFixed(2),
    );
    return flashlightStrength;
  }

  function setVisualTier(tier) {
    atmosphere.setVisualTier(tier);
    apply();
  }

  function setLegacyMode(isLegacy) {
    atmosphere.setLegacyMode(isLegacy);
    apply();
  }

  function update(elapsed, camera, flashlight, pixelRatio = 1) {
    atmosphere.update(elapsed, camera, flashlight, pixelRatio);
  }

  function getState() {
    const preset = ENVIRONMENT_PRESETS[mode];
    const settings = modeSettings[mode];
    return {
      mode,
      label: preset.label,
      isNight: mode === 'night',
      fogEnabled,
      fogDensity: settings.fogDensity,
      fogBrightness: settings.fogBrightness,
      sunStrength,
      flashlightStrength,
      flashlightDefaultOn: preset.flashlightDefaultOn,
      allowShadows: preset.allowShadows,
    };
  }

  function dispose() {
    atmosphere.dispose();
  }

  const envApi = {
    bindMaterials,
    setOnApply,
    setMode,
    toggleMode,
    setFogEnabled,
    toggleFogEnabled,
    getFogEnabled,
    setFogDensity,
    setFogBrightness,
    setSunStrength,
    setFlashlightStrength,
    setVisualTier,
    setLegacyMode,
    update,
    getState,
    apply,
    dispose,
  };

  apply();
  visualBridge.registerEnvironment(envApi);

  return envApi;
}
