import * as THREE from 'three';
import { LOOK } from './config.js';

/**
 * Tunable lighting & fog presets for Ward 13 (sourced from LOOK in config.js).
 * Switching between 'day' and 'night' updates scene state in place with zero reload.
 */
export const ENVIRONMENT_PRESETS = LOOK;

export function createEnvironment(scene, renderer = null) {
  let mode = 'day'; // Start in DAYTIME so layout can be inspected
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
  scene.fog = new THREE.FogExp2(ENVIRONMENT_PRESETS.day.fogColor, modeSettings.day.fogDensity);

  const hemiLight = new THREE.HemisphereLight(
    ENVIRONMENT_PRESETS.day.hemiSky,
    ENVIRONMENT_PRESETS.day.hemiGround,
    ENVIRONMENT_PRESETS.day.hemiIntensity,
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(
    ENVIRONMENT_PRESETS.day.ambientColor,
    ENVIRONMENT_PRESETS.day.ambientIntensity,
  );
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(
    ENVIRONMENT_PRESETS.day.dirColor,
    ENVIRONMENT_PRESETS.day.dirIntensity,
  );
  dirLight.position.set(...ENVIRONMENT_PRESETS.day.dirPosition);
  dirLight.castShadow = false;
  dirLight.shadow.bias = -0.0005;
  dirLight.shadow.normalBias = 0.03;
  scene.add(dirLight);

  let boundMaterials = null;

  function bindMaterials(materials) {
    boundMaterials = materials;
    apply();
  }

  function apply() {
    const preset = ENVIRONMENT_PRESETS[mode];
    const settings = modeSettings[mode];

    // Keep fog colour strictly identical to background so there is no horizon band
    baseBgColor.setHex(preset.fogColor ?? preset.bgHex);
    bgColor.copy(baseBgColor).multiplyScalar(settings.fogBrightness);
    scene.background.copy(bgColor);
    scene.fog.color.copy(bgColor);
    scene.fog.density = settings.fogDensity;

    if (renderer) {
      renderer.toneMappingExposure = preset.exposure ?? 1.05;
    }

    const dayMul = mode === 'day' ? sunStrength : 1.0;
    const hemiSunMul = mode === 'day' ? 0.45 + 0.55 * sunStrength : 1.0;

    hemiLight.color.setHex(preset.hemiSky);
    hemiLight.groundColor.setHex(preset.hemiGround);
    hemiLight.intensity = preset.hemiIntensity * hemiSunMul;

    ambientLight.color.setHex(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity * (mode === 'day' ? 0.6 + 0.4 * sunStrength : 1.0);

    dirLight.color.setHex(preset.dirColor);
    dirLight.intensity = preset.dirIntensity * dayMul;
    dirLight.position.set(...preset.dirPosition);
    dirLight.castShadow = false;

    if (boundMaterials) {
      if (boundMaterials.groundMat) {
        boundMaterials.groundMat.color.setHex(preset.groundTint);
      }
      if (boundMaterials.groundsMat) {
        boundMaterials.groundsMat.color.setHex(preset.groundsTint);
      }
      if (boundMaterials.roadMat) {
        boundMaterials.roadMat.color.setHex(preset.roadTint);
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

  function getState() {
    const preset = ENVIRONMENT_PRESETS[mode];
    const settings = modeSettings[mode];
    return {
      mode,
      label: preset.label,
      isNight: mode === 'night',
      fogDensity: settings.fogDensity,
      fogBrightness: settings.fogBrightness,
      sunStrength,
      flashlightStrength,
      flashlightDefaultOn: preset.flashlightDefaultOn,
      allowShadows: preset.allowShadows,
    };
  }

  apply();

  return {
    bindMaterials,
    setMode,
    toggleMode,
    setFogDensity,
    setFogBrightness,
    setSunStrength,
    setFlashlightStrength,
    getState,
    apply,
  };
}
