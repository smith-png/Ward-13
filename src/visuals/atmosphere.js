import * as THREE from 'three';
import { VISUAL_CONFIG } from '../world/config.js';

function createSoftFogSpriteTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);
  const puffs = [
    [0.5, 0.5, 0.48, 0.55],
    [0.36, 0.48, 0.32, 0.35],
    [0.64, 0.52, 0.32, 0.35],
    [0.5, 0.38, 0.28, 0.25],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [px, py, pr, a] = puffs[i];
    const g = ctx.createRadialGradient(px * size, py * size, 2, px * size, py * size, pr * size);
    g.addColorStop(0, `rgba(210, 228, 238, ${a})`);
    g.addColorStop(0.55, `rgba(180, 206, 222, ${a * 0.45})`);
    g.addColorStop(1, 'rgba(160, 190, 210, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAtmosphere(scene) {
  const cfgSky = VISUAL_CONFIG.sky;
  const cfgFog = VISUAL_CONFIG.fog;
  const cfgDress = VISUAL_CONFIG.dressing;

  // --- 1. GRADIENT SKY DOME (1 draw call, ~432 triangles) ---
  const moonDir = new THREE.Vector3(...cfgSky.moonDirection).normalize();
  const skyUniforms = {
    uZenithColor: { value: new THREE.Color(cfgSky.dayZenith) },
    uHorizonColor: { value: new THREE.Color(cfgSky.dayHorizon) },
    uNightFactor: { value: 0.0 },
    uTime: { value: 0.0 },
    uMoonDir: { value: moonDir },
    uMoonSize: { value: cfgSky.moonSize },
    uMoonGlow: { value: cfgSky.moonGlowStrength },
    uStarDensity: { value: cfgSky.starDensity },
    uCloudContrast: { value: cfgSky.cloudContrastDay },
    uCloudSpeed: { value: cfgSky.cloudSpeed },
  };

  const skyGeo = new THREE.SphereGeometry(cfgSky.radius, 18, 12);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform float uNightFactor;
      uniform float uTime;
      uniform vec3 uMoonDir;
      uniform float uMoonSize;
      uniform float uMoonGlow;
      uniform float uStarDensity;
      uniform float uCloudContrast;
      uniform float uCloudSpeed;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbmClouds(vec2 p) {
        float v = 0.0;
        v += 0.55 * valueNoise(p);
        v += 0.30 * valueNoise(p * 2.13 + vec2(3.1, 1.7));
        v += 0.15 * valueNoise(p * 4.31 + vec2(7.4, 2.9));
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        float gradT = pow(elev, 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, gradT);

        if (d.y > 0.02) {
          vec2 cloudUv = (d.xz / (d.y + 0.24)) * 0.85 + vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.45);
          float cVal = fbmClouds(cloudUv);
          float cloudMask = smoothstep(0.44, 0.78, cVal) * smoothstep(0.02, 0.26, d.y);
          vec3 cloudTint = mix(vec3(0.56, 0.62, 0.66), vec3(0.14, 0.25, 0.33), uNightFactor);
          col = mix(col, cloudTint, cloudMask * uCloudContrast);

          if (uNightFactor > 0.05) {
            vec2 starCell = floor(d.xz / (d.y + 0.12) * 140.0);
            float sRnd = hash21(starCell);
            if (sRnd > (1.0 - uStarDensity * 0.022)) {
              float twinkle = 0.72 + 0.28 * sin(uTime * 1.8 + sRnd * 90.0);
              float starVis = smoothstep(0.14, 0.52, d.y) * (1.0 - cloudMask * 0.8) * uNightFactor;
              col += vec3(0.62, 0.76, 0.88) * 0.42 * twinkle * starVis;
            }
          }
        }

        if (uNightFactor > 0.05) {
          float mDot = dot(d, normalize(uMoonDir));
          float moonDisc = smoothstep(1.0 - uMoonSize * 0.02, 1.0 - uMoonSize * 0.008, mDot);
          float moonHalo = pow(max(0.0, mDot), 28.0) * uMoonGlow + pow(max(0.0, mDot), 6.0) * (uMoonGlow * 0.22);
          vec3 moonCol = vec3(0.76, 0.86, 0.94);
          col += moonCol * (moonDisc * 0.82 + moonHalo) * uNightFactor * smoothstep(0.0, 0.14, d.y);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'ward13_sky_dome';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -100;
  scene.add(skyMesh);

  // --- 2. DRIFTING GROUND FOG LAYER (1 InstancedMesh draw call) ---
  const fogTex = createSoftFogSpriteTexture();
  const fogCount = Math.max(1, cfgFog.driftSpriteCount);
  const fogRadius = cfgFog.driftRadius;
  const fogPlaneGeo = new THREE.PlaneGeometry(1, 1);
  const fogMat = new THREE.MeshBasicMaterial({
    map: fogTex,
    color: new THREE.Color(cfgSky.dayHorizon),
    transparent: true,
    opacity: cfgFog.driftOpacityDay,
    depthWrite: false,
    fog: true,
    side: THREE.DoubleSide,
  });

  const fogMesh = new THREE.InstancedMesh(fogPlaneGeo, fogMat, fogCount);
  fogMesh.name = 'ward13_ground_fog_layer';
  fogMesh.frustumCulled = false;
  fogMesh.renderOrder = 2;

  const fogSeeds = new Float32Array(fogCount * 5);
  for (let i = 0; i < fogCount; i++) {
    const a = (i / fogCount) * Math.PI * 2 + (i % 5) * 0.37;
    const r = 6 + ((i * 73) % 100) * 0.01 * (fogRadius - 6);
    fogSeeds[i * 5 + 0] = Math.cos(a) * r;
    fogSeeds[i * 5 + 1] = Math.sin(a) * r;
    fogSeeds[i * 5 + 2] = 0.8 + (i % 4) * 0.42;
    fogSeeds[i * 5 + 3] = 9.5 + (i % 6) * 2.6;
    fogSeeds[i * 5 + 4] = i * 1.17;
  }
  scene.add(fogMesh);

  // --- 3. FLOATING DUST / MIST PARTICLES NEAR FLASHLIGHT (1 Points draw call) ---
  const dustCount = Math.max(1, cfgDress.dustParticleCount);
  const dustRadius = cfgDress.dustRadius;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3 + 0] = (Math.random() - 0.5) * dustRadius * 2;
    dustPositions[i * 3 + 1] = 0.25 + Math.random() * 3.4;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * dustRadius * 2;
    dustPhases[i] = Math.random() * Math.PI * 2;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 1));

  const dustUniforms = {
    uTime: { value: 0 },
    uPlayerPos: { value: new THREE.Vector3() },
    uBoxSize: { value: dustRadius * 2 },
    uNightFactor: { value: 0 },
    uFlashPos: { value: new THREE.Vector3() },
    uFlashDir: { value: new THREE.Vector3(0, 0, -1) },
    uFlashActive: { value: 0 },
    uPixelRatio: { value: 1 },
  };

  const dustMat = new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      uniform vec3 uPlayerPos;
      uniform float uBoxSize;
      uniform vec3 uFlashPos;
      uniform vec3 uFlashDir;
      uniform float uFlashActive;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.35 + aPhase) * 0.55 + uTime * 0.18;
        p.y += cos(uTime * 0.42 + aPhase * 1.7) * 0.22;
        p.z += cos(uTime * 0.31 + aPhase * 1.3) * 0.55;

        float halfBox = uBoxSize * 0.5;
        vec2 rel = mod(p.xz - uPlayerPos.xz + halfBox, uBoxSize) - halfBox;
        vec3 worldP = vec3(uPlayerPos.x + rel.x, max(0.2, p.y), uPlayerPos.z + rel.y);

        vec4 mvPos = modelViewMatrix * vec4(worldP, 1.0);
        float dist = max(0.5, -mvPos.z);

        float coneBoost = 0.0;
        if (uFlashActive > 0.5) {
          vec3 toP = worldP - uFlashPos;
          float dFlash = length(toP);
          if (dFlash > 0.45 && dFlash < 16.0) {
            float align = dot(toP / dFlash, normalize(uFlashDir));
            coneBoost = smoothstep(0.76, 0.96, align) * (1.0 - dFlash / 16.0);
          }
        }

        float nearFade = smoothstep(0.5, 1.6, dist);
        float farFade = 1.0 - smoothstep(halfBox * 0.55, halfBox, dist);
        vAlpha = (0.14 + coneBoost * 0.68) * nearFade * farFade;

        gl_PointSize = clamp((16.0 + coneBoost * 14.0) * uPixelRatio / dist, 1.5, 9.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uNightFactor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r2 = dot(c, c);
        if (r2 > 0.25) discard;
        float soft = exp(-r2 * 14.0);
        vec3 col = mix(vec3(0.72, 0.78, 0.80), vec3(0.86, 0.84, 0.76), uNightFactor);
        gl_FragColor = vec4(col, soft * vAlpha * mix(0.25, 0.72, uNightFactor));
      }
    `,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'ward13_dust_motes';
  dustPoints.frustumCulled = false;
  scene.add(dustPoints);

  // Pre-allocated scratch math objects (zero per-frame allocations)
  const _mat = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _scale = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);
  const _lookTarget = new THREE.Vector3();
  const _lookMat = new THREE.Matrix4();
  const _flashPos = new THREE.Vector3();
  const _flashDir = new THREE.Vector3(0, 0, -1);

  let fogLayerEnabled = Boolean(cfgFog.enabled);
  let particlesEnabled = Boolean(cfgDress.enabled);
  let legacyMode = false;

  function syncVisibility() {
    skyMesh.visible = !legacyMode && cfgSky.enabled;
    fogMesh.visible = !legacyMode && cfgFog.enabled && fogLayerEnabled;
    dustPoints.visible = !legacyMode && cfgDress.enabled && particlesEnabled;
  }

  function syncEnvironment({ isNight, fogColor, fogDensity }) {
    skyUniforms.uNightFactor.value = isNight ? 1.0 : 0.0;
    skyUniforms.uZenithColor.value.setHex(isNight ? cfgSky.nightZenith : cfgSky.dayZenith);
    if (fogColor) {
      skyUniforms.uHorizonColor.value.copy(fogColor);
      fogMat.color.copy(fogColor).multiplyScalar(isNight ? 1.38 : 1.04);
    } else {
      skyUniforms.uHorizonColor.value.setHex(isNight ? cfgSky.nightHorizon : cfgSky.dayHorizon);
    }
    skyUniforms.uCloudContrast.value = isNight
      ? cfgSky.cloudContrastNight
      : cfgSky.cloudContrastDay;

    const refNight = VISUAL_CONFIG.lighting.night.fogDensity || 0.058;
    const fogBoost = isNight
      ? THREE.MathUtils.clamp((fogDensity ?? refNight) / refNight, 0.25, 1.8)
      : 1.0;
    fogMat.opacity = (isNight ? cfgFog.driftOpacityNight : cfgFog.driftOpacityDay) * fogBoost;
    dustUniforms.uNightFactor.value = isNight ? 1.0 : 0.0;
  }

  function setVisualTier(tier) {
    fogLayerEnabled = Boolean(tier.groundFogLayers);
    particlesEnabled = Boolean(tier.particles);
    syncVisibility();
  }

  function setLegacyMode(isLegacy) {
    legacyMode = Boolean(isLegacy);
    syncVisibility();
  }

  function update(elapsed, camera, flashlight, pixelRatio = 1) {
    if (legacyMode || !camera) return;

    const camPos = camera.position;
    if (skyMesh.visible) {
      skyMesh.position.copy(camPos);
      skyUniforms.uTime.value = elapsed;
    }

    if (fogMesh.visible) {
      const span = fogRadius * 2;
      const driftX = elapsed * cfgFog.driftSpeed;
      const driftZ = elapsed * cfgFog.driftSpeed * 0.45;

      for (let i = 0; i < fogCount; i++) {
        const base = i * 5;
        let wx = fogSeeds[base + 0] + driftX;
        let wz = fogSeeds[base + 1] + driftZ;
        wx = camPos.x + ((((wx - camPos.x + fogRadius) % span) + span) % span) - fogRadius;
        wz = camPos.z + ((((wz - camPos.z + fogRadius) % span) + span) % span) - fogRadius;

        const wy = fogSeeds[base + 2] + Math.sin(elapsed * 0.35 + fogSeeds[base + 4]) * 0.22;
        const sc = fogSeeds[base + 3];

        const dx = wx - camPos.x;
        const dz = wz - camPos.z;
        const dSq = dx * dx + dz * dz;
        const nearFade =
          dSq < 25 ? THREE.MathUtils.clamp((Math.sqrt(dSq) - 2.2) / 2.8, 0, 1) : 1;

        _pos.set(wx, wy, wz);
        _lookTarget.set(camPos.x, wy, camPos.z);
        _lookMat.lookAt(_lookTarget, _pos, _up);
        _quat.setFromRotationMatrix(_lookMat);
        _scale.set(sc * nearFade, sc * 0.38 * nearFade, 1);
        _mat.compose(_pos, _quat, _scale);
        fogMesh.setMatrixAt(i, _mat);
      }
      fogMesh.instanceMatrix.needsUpdate = true;
    }

    if (dustPoints.visible) {
      dustUniforms.uTime.value = elapsed;
      dustUniforms.uPlayerPos.value.copy(camPos);
      dustUniforms.uPixelRatio.value = pixelRatio;

      if (flashlight && typeof flashlight.getBeamVectors === 'function') {
        const active = flashlight.getBeamVectors(_flashPos, _flashDir);
        dustUniforms.uFlashPos.value.copy(_flashPos);
        dustUniforms.uFlashDir.value.copy(_flashDir);
        dustUniforms.uFlashActive.value = active ? 1.0 : 0.0;
      } else {
        dustUniforms.uFlashActive.value = 0.0;
      }
    }
  }

  function dispose() {
    scene.remove(skyMesh, fogMesh, dustPoints);
    skyGeo.dispose();
    skyMat.dispose();
    fogPlaneGeo.dispose();
    fogMat.dispose();
    fogTex.dispose();
    dustGeo.dispose();
    dustMat.dispose();
  }

  syncVisibility();

  return {
    syncEnvironment,
    setVisualTier,
    setLegacyMode,
    update,
    dispose,
  };
}
