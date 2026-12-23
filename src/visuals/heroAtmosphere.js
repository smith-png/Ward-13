import * as THREE from 'three';
import { VISUAL_CONFIG, isWorkingLampId } from '../world/config.js';
import { getHospitalDoorCenter } from '../world/geometryUtils.js';
import { getGroundHeightAt } from '../world/ground.js';
import { seededRand } from './proceduralTextures.js';

/**
 * Hero Zone (40 m radius around Hospital main door) Atmosphere:
 * - Slow drifting ground mist particles (hidden when Fog toggle is Off or Low quality)
 * - Soft additive light cones under working hero lamps (instanced, night only, hidden when Fog Off)
 */
export function createHeroAtmosphere(worldData, scene, renderer) {
  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const group = new THREE.Group();
  group.name = 'ward13_hero_atmosphere';
  scene.add(group);

  const disposables = [];
  const props = Array.isArray(worldData.props) ? worldData.props : [];

  // --- 1. SLOW GROUND MIST PARTICLES IN HERO ZONE (1 Points draw call) ---
  const mistCount = 88;
  const mistRng = seededRand(9201);
  const mistPositions = new Float32Array(mistCount * 3);
  const mistSeeds = new Float32Array(mistCount * 2);

  for (let i = 0; i < mistCount; i++) {
    const r = 4.0 + Math.sqrt(mistRng()) * (heroZone.radius - 5.0);
    const a = mistRng() * Math.PI * 2;
    const px = heroZone.x + Math.cos(a) * r;
    const pz = heroZone.z + Math.sin(a) * r;
    const gy = getGroundHeightAt(px, pz, worldData);
    mistPositions[i * 3 + 0] = px;
    mistPositions[i * 3 + 1] = gy + 0.25 + mistRng() * 1.15;
    mistPositions[i * 3 + 2] = pz;
    mistSeeds[i * 2 + 0] = mistRng() * Math.PI * 2;
    mistSeeds[i * 2 + 1] = 0.7 + mistRng() * 0.75;
  }

  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mistPositions, 3));
  mistGeo.setAttribute('aSeed', new THREE.BufferAttribute(mistSeeds, 2));

  const mistUniforms = {
    uTime: { value: 0 },
    uHeroCenter: { value: new THREE.Vector2(heroZone.x, heroZone.z) },
    uHeroRadius: { value: heroZone.radius },
    uMistColor: { value: new THREE.Color(0x070a10) },
    uOpacity: { value: 0.025 },
    uPixelRatio: { value: 1.0 },
  };

  const mistMat = new THREE.ShaderMaterial({
    uniforms: mistUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    fog: false,
    vertexShader: `
      attribute vec2 aSeed;
      uniform float uTime;
      uniform vec2 uHeroCenter;
      uniform float uHeroRadius;
      uniform float uPixelRatio;
      varying float vAlpha;

      void main() {
        float phase = aSeed.x;
        float spd = aSeed.y;
        vec3 wp = position;
        wp.x += sin(uTime * 0.16 * spd + phase) * 2.4;
        wp.z += cos(uTime * 0.14 * spd + phase * 1.3) * 2.4;
        wp.y += sin(uTime * 0.24 * spd + phase * 0.7) * 0.18;

        // Keep gently inside 40 m Hero Zone
        vec2 rel = wp.xz - uHeroCenter;
        float heroD = length(rel);
        float zoneFade = 1.0 - smoothstep(uHeroRadius - 6.0, uHeroRadius, heroD);

        vec4 mvPos = modelViewMatrix * vec4(wp, 1.0);
        float camD = max(0.5, -mvPos.z);
        float nearFade = smoothstep(1.2, 3.8, camD);
        float farFade = 1.0 - smoothstep(32.0, 56.0, camD);

        vAlpha = zoneFade * nearFade * farFade;
        gl_PointSize = clamp((190.0 * spd * uPixelRatio) / camD, 6.0, 120.0 * uPixelRatio);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uMistColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float r = length(c) * 2.0;
        if (r > 1.0) discard;
        float puff = pow(1.0 - smoothstep(0.0, 1.0, r), 1.8);
        gl_FragColor = vec4(uMistColor, puff * vAlpha * uOpacity);
      }
    `,
  });

  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.name = 'hero_ground_mist';
  mistPoints.frustumCulled = false;
  mistPoints.renderOrder = 2;
  group.add(mistPoints);
  disposables.push(mistGeo, mistMat);

  // --- 2. SOFT ADDITIVE LIGHT CONES UNDER WORKING HERO LAMPS (1 InstancedMesh draw call) ---
  const heroLamps = [];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.type !== 'lampPost' || !Array.isArray(p.position) || !isWorkingLampId(p.id)) continue;
    const dx = p.position[0] - heroZone.x;
    const dz = p.position[2] - heroZone.z;
    if (dx * dx + dz * dz <= heroRadiusSq) {
      heroLamps.push(p);
    }
  }

  let lampConesMesh = null;
  if (heroLamps.length > 0) {
    const lampConeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xdce8ff) },
        uOpacity: { value: 0.05 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 localPos = vec4(position, 1.0);
          vec3 localNorm = normal;
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
            localNorm = mat3(instanceMatrix) * localNorm;
          #endif
          vec4 mvPos = modelViewMatrix * localPos;
          vViewNormal = normalize(normalMatrix * localNorm);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vViewNormal;
        varying vec3 vViewDir;
        void main() {
          // vUv.y = 1.0 at lamp bulb apex, 0.0 above ground
          float topFade = smoothstep(1.0, 0.86, vUv.y);
          float groundFade = smoothstep(0.14, 0.72, vUv.y);
          float fresnel = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.65);
          float alpha = topFade * groundFade * (0.24 + 0.76 * fresnel) * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const coneGeo = new THREE.ConeGeometry(1.65, 1.0, 20, 1, true);
    lampConesMesh = new THREE.InstancedMesh(coneGeo, lampConeMat, heroLamps.length);
    lampConesMesh.name = 'hero_lamp_cones';
    lampConesMesh.renderOrder = 3;
    lampConesMesh.visible = false;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < heroLamps.length; i++) {
      const l = heroLamps[i];
      const h = l.height || l.scale?.[1] || 5.2;
      const yaw = l.rotation?.[1] || 0;
      const hoodX = l.position[0] + Math.sin(yaw) * 0.62;
      const hoodY = (l.position[1] || 0) + h - 0.12;
      const hoodZ = l.position[2] + Math.cos(yaw) * 0.62;
      const coneHeight = Math.max(2.0, hoodY - getGroundHeightAt(hoodX, hoodZ, worldData) - 0.12);

      dummy.position.set(hoodX, hoodY - coneHeight * 0.5, hoodZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, coneHeight, 1);
      dummy.updateMatrix();
      lampConesMesh.setMatrixAt(i, dummy.matrix);
    }
    lampConesMesh.instanceMatrix.needsUpdate = true;
    lampConesMesh.computeBoundingBox();
    lampConesMesh.computeBoundingSphere();

    group.add(lampConesMesh);
    disposables.push(coneGeo, lampConeMat);
  }

  let isNightMode = false;
  let envFogEnabled = true;
  let mistTierEnabled = true;
  let lampHaloTierEnabled = true;
  let legacyMode = false;

  function syncHeroLampsAndVisibility() {
    group.visible = !legacyMode;
    mistPoints.visible =
      !legacyMode &&
      isNightMode &&
      VISUAL_CONFIG.fog.enabled &&
      envFogEnabled &&
      mistTierEnabled;

    if (lampConesMesh) {
      lampConesMesh.visible =
        !legacyMode && isNightMode && envFogEnabled && lampHaloTierEnabled;
    }
  }

  function setEnvironmentMode(envSync) {
    isNightMode = Boolean(envSync?.isNight);
    envFogEnabled = envSync?.fogEnabled !== false;
    if (envSync?.fogColor) {
      mistUniforms.uMistColor.value.copy(envSync.fogColor);
    }
    mistUniforms.uOpacity.value = isNightMode ? 0.025 : 0.0;
    syncHeroLampsAndVisibility();
  }

  function setVisualTier(tier) {
    mistTierEnabled = Boolean(tier.particles || tier.groundFogLayers);
    lampHaloTierEnabled = Boolean(tier.lampHalos);
    syncHeroLampsAndVisibility();
  }

  function setLegacyMode(isLegacy) {
    legacyMode = Boolean(isLegacy);
    syncHeroLampsAndVisibility();
  }

  function update(elapsed) {
    if (legacyMode) return;
    if (mistPoints.visible) {
      mistUniforms.uTime.value = elapsed;
      mistUniforms.uPixelRatio.value = renderer ? renderer.getPixelRatio() : 1.0;
    }
  }

  function dispose() {
    scene.remove(group);
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  syncHeroLampsAndVisibility();

  return {
    setEnvironmentMode,
    setVisualTier,
    setLegacyMode,
    update,
    dispose,
  };
}
