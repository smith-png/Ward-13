import * as THREE from 'three';

/**
 * Tunable lighting & fog presets for Ward 13.
 * Switching between 'day' and 'night' updates scene state in place with zero reload.
 */
export const ENVIRONMENT_PRESETS = {
  day: {
    id: 'day',
    label: 'Day',
    bgHex: 0xa4cbe8, // Light sky-blue
    fogDensity: 0.0018, // Gentle light haze far away
    fogBrightness: 1.0,
    hemiSky: 0xdff0ff,
    hemiGround: 0x4b5c42,
    hemiIntensity: 0.95,
    ambientColor: 0xffffff,
    ambientIntensity: 0.14,
    dirColor: 0xfff3db,
    dirIntensity: 1.7,
    dirPosition: [160, 220, 110],
    groundTint: 0xffffff,
    groundsTint: 0xffffff,
    roadTint: 0xffffff,
    lampHeadHex: 0x3b444f,
    lampEmissiveHex: 0x000000,
    lampEmissiveIntensity: 0.0,
    flashlightDefaultOn: false,
    allowShadows: false, // No real-time shadows in day mode
  },
  night: {
    id: 'night',
    label: 'Foggy Night',
    bgHex: 0x0d1522, // Dark blue-grey matching fog exactly (no horizon band)
    fogDensity: 0.075,
    fogBrightness: 1.0,
    hemiSky: 0x162438,
    hemiGround: 0x080c10,
    hemiIntensity: 0.045,
    ambientColor: 0x12191c,
    ambientIntensity: 0.035,
    dirColor: 0x6480b0,
    dirIntensity: 0.045,
    dirPosition: [42, 68, -36],
    groundTint: 0x526056,
    groundsTint: 0x4c5e4c,
    roadTint: 0x585c62,
    lampHeadHex: 0xffe0b2,
    lampEmissiveHex: 0xffb866,
    lampEmissiveIntensity: 0.65,
    flashlightDefaultOn: true,
    allowShadows: true,
  },
};

export function createEnvironment(scene) {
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
  scene.fog = new THREE.FogExp2(bgColor.getHex(), modeSettings.day.fogDensity);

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
    baseBgColor.setHex(preset.bgHex);
    bgColor.copy(baseBgColor).multiplyScalar(settings.fogBrightness);
    scene.background.copy(bgColor);
    scene.fog.color.copy(bgColor);
    scene.fog.density = settings.fogDensity;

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
