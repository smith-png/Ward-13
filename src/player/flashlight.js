import * as THREE from 'three';
import { phoneState, syncPhoneGlow } from './phoneState.js';
import { VISUAL_CONFIG } from '../world/config.js';
import { visualBridge } from '../visuals/visualBridge.js';

const DEFAULT_BATTERY_SECONDS = 180; // 3 minutes full to empty (logic unchanged)

// Weak emergency phone torch settings (active ONLY when flashlight battery is 0)
const TORCH_DISTANCE = 6.2;
const TORCH_ANGLE = Math.PI / 6.2;
const TORCH_PENUMBRA = 0.72;
const TORCH_DECAY = 2.0;

export function createFlashlight(camera, initialOn = false) {
  const cfg = VISUAL_CONFIG.flashlight;

  let isOn = Boolean(initialOn);
  let battery = 1.0; // 0..1
  let batteryDuration = DEFAULT_BATTERY_SECONDS;
  let strength = 1.0;
  let shadowsDesired = false;
  let tierShadowsAllowed = true;
  let torchOn = false;
  let isNightMode = false;
  let fogEnabled = true;

  // Low-battery random flicker state (< 20%)
  let flickerTimer = 0;
  let flickerLevel = 1.0;

  const spotLight = new THREE.SpotLight(
    cfg.warmColor,
    cfg.baseIntensity,
    cfg.distance,
    cfg.coneAngle,
    cfg.penumbra,
    cfg.decay,
  );
  spotLight.position.set(0.14, -0.14, -0.02);
  spotLight.castShadow = false;
  spotLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
  spotLight.shadow.camera.near = 0.15;
  spotLight.shadow.camera.far = cfg.shadowFar;
  spotLight.shadow.bias = -0.0004;
  spotLight.shadow.normalBias = 0.03;

  spotLight.target.position.set(0, -0.06, -12);
  camera.add(spotLight);
  camera.add(spotLight.target);

  // Cheap Fresnel-softened fake volumetric fog cone (1 draw call, soft edges, points forward along -Z)
  const coneRadius = Math.tan(cfg.coneAngle * 0.56) * cfg.beamLength;
  const coneGeo = new THREE.ConeGeometry(coneRadius, cfg.beamLength, 20, 1, true);
  coneGeo.translate(0, -cfg.beamLength * 0.5, 0);
  coneGeo.rotateX(-Math.PI / 2);

  const coneUniforms = {
    uColor: { value: new THREE.Color(cfg.warmColor) },
    uOpacity: { value: cfg.beamOpacityNight },
    uFresnelPower: { value: cfg.beamFresnelPower },
  };

  const coneMat = new THREE.ShaderMaterial({
    uniforms: coneUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      varying float vWorldY;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldY = worldPos.y;
        vec4 mvPos = viewMatrix * worldPos;
        vViewNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewDir;
      varying float vWorldY;
      void main() {
        float nearFade = smoothstep(1.0, 0.88, vUv.y);
        float farFade = smoothstep(0.12, 0.88, vUv.y);
        float groundFade = smoothstep(0.32, 0.95, vWorldY);
        float edgeFade = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), uFresnelPower);
        float core = pow(edgeFade, 2.2) * 0.45 + edgeFade * 0.55;
        float alpha = nearFade * farFade * groundFade * core * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const coneMesh = new THREE.Mesh(coneGeo, coneMat);
  coneMesh.position.copy(spotLight.position);
  coneMesh.lookAt(spotLight.target.position);
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 4;
  camera.add(coneMesh);

  function applyFlashlightIntensity(mul = 1.0) {
    spotLight.intensity = cfg.baseIntensity * strength * mul;
    const baseConeOpacity = isNightMode ? cfg.beamOpacityNight : cfg.beamOpacityDay;
    coneUniforms.uOpacity.value = baseConeOpacity * (0.55 + 0.45 * strength) * mul;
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
      spotLight.color.setHex(cfg.warmColor);
      spotLight.distance = cfg.distance;
      spotLight.angle = cfg.coneAngle;
      spotLight.penumbra = cfg.penumbra;
      spotLight.decay = cfg.decay;
      spotLight.castShadow = shadowsDesired && tierShadowsAllowed;
      spotLight.visible = true;
      coneMesh.visible = fogEnabled;
      applyFlashlightIntensity(battery < 0.2 ? flickerLevel : 1.0);
    } else if (torchActive) {
      spotLight.color.setHex(0xeef6ff);
      spotLight.intensity = cfg.baseIntensity * 0.24;
      spotLight.distance = TORCH_DISTANCE;
      spotLight.angle = TORCH_ANGLE;
      spotLight.penumbra = TORCH_PENUMBRA;
      spotLight.decay = TORCH_DECAY;
      spotLight.castShadow = false;
      spotLight.visible = true;
      coneMesh.visible = false;
    } else {
      spotLight.visible = false;
      coneMesh.visible = false;
    }
  }

  function setEnvironmentMode(isNight) {
    isNightMode = Boolean(isNight);
    if (isOn && battery > 0) {
      applyFlashlightIntensity(battery < 0.2 ? flickerLevel : 1.0);
    }
  }

  function setFogEnabled(enabled) {
    fogEnabled = Boolean(enabled);
    syncVisibility();
  }

  function setTierShadowsAllowed(allowed) {
    tierShadowsAllowed = Boolean(allowed);
    if (isOn && battery > 0) {
      spotLight.castShadow = shadowsDesired && tierShadowsAllowed;
    } else {
      spotLight.castShadow = false;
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
      spotLight.castShadow = shadowsDesired && tierShadowsAllowed;
    } else {
      spotLight.castShadow = false;
    }
  }

  function getBeamVectors(outOrigin, outDir) {
    const active = isOn && battery > 0;
    if (!active) return false;
    spotLight.getWorldPosition(outOrigin);
    camera.getWorldDirection(outDir);
    return true;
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
      shadowsEnabled: shadowsDesired && tierShadowsAllowed,
      batteryDuration,
      strength,
      torchOn: phoneState.torchOn,
    };
  }

  function dispose() {
    coneGeo.dispose();
    coneMat.dispose();
  }

  const flashlightApi = {
    setEnvironmentMode,
    setFogEnabled,
    setTierShadowsAllowed,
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
    getBeamVectors,
    update,
    getState,
    dispose,
  };

  syncVisibility();
  visualBridge.registerFlashlight(flashlightApi);

  return flashlightApi;
}
