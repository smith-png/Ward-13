import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VISUAL_CONFIG } from '../world/config.js';
import {
  distSqToSegment,
  getHospitalDoorCenter,
  isPointInOrNearPolygon,
} from '../world/geometryUtils.js';
import { getGroundHeightAt } from '../world/ground.js';
import { seededRand } from './proceduralTextures.js';

function createHeroEnvTexture(renderer) {
  const w = 128;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Moody overcast/night equirectangular reflection sky + dark wet ground
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#09111b');
  grad.addColorStop(0.38, '#16242c');
  grad.addColorStop(0.5, '#25353d');
  grad.addColorStop(0.53, '#0b1116');
  grad.addColorStop(1.0, '#06090c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faint moonlight reflection patch
  const moonGrad = ctx.createRadialGradient(w * 0.28, h * 0.22, 1, w * 0.28, h * 0.22, 14);
  moonGrad.addColorStop(0.0, 'rgba(185, 210, 232, 0.72)');
  moonGrad.addColorStop(0.5, 'rgba(120, 152, 178, 0.22)');
  moonGrad.addColorStop(1.0, 'rgba(80, 110, 130, 0.0)');
  ctx.fillStyle = moonGrad;
  ctx.fillRect(0, 0, w, h);

  // Warm amber streetlamp glow spot for puddle highlights
  const lampGrad = ctx.createRadialGradient(w * 0.72, h * 0.42, 1, w * 0.72, h * 0.42, 12);
  lampGrad.addColorStop(0.0, 'rgba(255, 178, 92, 0.85)');
  lampGrad.addColorStop(0.45, 'rgba(255, 152, 68, 0.25)');
  lampGrad.addColorStop(1.0, 'rgba(255, 132, 48, 0.0)');
  ctx.fillStyle = lampGrad;
  ctx.fillRect(0, 0, w, h);

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;
  eqTex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(eqTex);
  pmrem.dispose();
  eqTex.dispose();
  return envRT;
}

function createRippleNormalTexture(size = 128) {
  const data = new Uint8Array(size * size * 4);
  const heightField = new Float32Array(size * size);
  const rng = seededRand(8801);

  // Overlapping periodic concentric raindrop rings + fine capillary ripples
  const rings = [];
  for (let i = 0; i < 12; i++) {
    rings.push({
      cx: rng() * size,
      cy: rng() * size,
      r: 10 + rng() * 18,
      amp: 0.35 + rng() * 0.45,
      freq: 0.45 + rng() * 0.35,
    });
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h =
        Math.sin((x / size) * Math.PI * 2 * 3 + Math.cos((y / size) * Math.PI * 2 * 2)) * 0.16 +
        Math.cos((y / size) * Math.PI * 2 * 4 - Math.sin((x / size) * Math.PI * 2 * 2)) * 0.14;

      for (let i = 0; i < rings.length; i++) {
        const rg = rings[i];
        let dx = x - rg.cx;
        let dy = y - rg.cy;
        if (dx > size * 0.5) dx -= size;
        if (dx < -size * 0.5) dx += size;
        if (dy > size * 0.5) dy -= size;
        if (dy < -size * 0.5) dy += size;
        const d = Math.hypot(dx, dy);
        if (d < rg.r * 1.45) {
          const env = Math.exp(-Math.pow((d - rg.r * 0.55) / (rg.r * 0.45), 2));
          h += Math.sin(d * rg.freq) * env * rg.amp;
        }
      }
      heightField[y * size + x] = h;
    }
  }

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (heightField[y * size + xp] - heightField[y * size + xm]) * strength;
      const dy = (heightField[yp * size + x] - heightField[ym * size + x]) * strength;
      const invLen = 1 / Math.hypot(-dx, -dy, 1.0);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = 1.0 * invLen;
      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createFlowMapTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const fx = Math.sin(u + Math.cos(v * 2.0)) * 0.5 + 0.5;
      const fy = Math.cos(v - Math.sin(u * 2.0)) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      data[idx + 0] = Math.round(fx * 255);
      data[idx + 1] = Math.round(fy * 255);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildOrganicPuddleGeometry(cx, y, cz, rx, rz, yaw, seed) {
  const rng = seededRand(seed);
  const segs = 28;
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const cYaw = Math.cos(yaw);
  const sYaw = Math.sin(yaw);

  const positions = [];
  const normals = [];
  const uvs = [];

  const ringPts = [];
  const ringUvs = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const lobe = 0.82 + 0.12 * Math.sin(a * 3 + p1) + 0.08 * Math.cos(a * 5 + p2);
    const lx = Math.cos(a) * rx * lobe;
    const lz = Math.sin(a) * rz * lobe;
    const wx = cx + lx * cYaw - lz * sYaw;
    const wz = cz + lx * sYaw + lz * cYaw;
    ringPts.push([wx, wz]);
    ringUvs.push([0.5 + Math.cos(a) * 0.48 * lobe, 0.5 + Math.sin(a) * 0.48 * lobe]);
  }

  for (let i = 0; i < segs; i++) {
    const a = ringPts[i];
    const b = ringPts[i + 1];
    const ua = ringUvs[i];
    const ub = ringUvs[i + 1];

    positions.push(cx, y, cz, b[0], y, b[1], a[0], y, a[1]);
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0.5, 0.5, ub[0], ub[1], ua[0], ua[1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Hero Zone (40 m radius around Hospital main door) Water & Atmosphere:
 * - 3 low-roughness puddles with a small procedural PMREM environment map + scrolling flow-map ripples
 * - Slow drifting ground mist particles (hidden when Fog toggle is Off or Low quality)
 * - Soft additive light cone + warm PointLight under each hero lamp (night only, hidden when Fog Off)
 */
export function createHeroAtmosphere(worldData, scene, renderer, materialSystem, propMeta) {
  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const group = new THREE.Group();
  group.name = 'ward13_hero_atmosphere';
  scene.add(group);

  const disposables = [];
  const buildings = Array.isArray(worldData.buildings) ? worldData.buildings : [];
  const props = Array.isArray(worldData.props) ? worldData.props : [];
  const footpaths = Array.isArray(worldData.footpaths) ? worldData.footpaths : [];
  const parkingZones = Array.isArray(worldData.parkingZones) ? worldData.parkingZones : [];

  function isPuddleSpotClear(x, z) {
    if (Math.hypot(x - heroZone.x, z - heroZone.z) > heroZone.radius - 2.0) return false;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.footprint && isPointInOrNearPolygon(x, z, b.footprint, 2.0)) return false;
      if (Array.isArray(b.wings)) {
        for (let w = 0; w < b.wings.length; w++) {
          if (b.wings[w].footprint && isPointInOrNearPolygon(x, z, b.wings[w].footprint, 2.0)) {
            return false;
          }
        }
      }
    }
    for (let i = 0; i < parkingZones.length; i++) {
      const pk = parkingZones[i];
      const px = x - pk.center[0];
      const pz = z - pk.center[1];
      const c = Math.cos(-(pk.yaw || 0));
      const s = Math.sin(-(pk.yaw || 0));
      const lx = px * c - pz * s;
      const lz = px * s + pz * c;
      if (
        Math.abs(lx) < (pk.width || 10) * 0.5 + 1.4 &&
        Math.abs(lz) < (pk.depth || 6) * 0.5 + 1.4
      ) {
        return false;
      }
    }
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!Array.isArray(p.position)) continue;
      if (Math.hypot(x - p.position[0], z - p.position[2]) < 2.2) return false;
    }
    for (let i = 0; i < footpaths.length; i++) {
      const f = footpaths[i];
      const pts = f.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (f.width || 2.2) * 0.5;
      for (let s = 0; s < pts.length - 1; s++) {
        const dSq = distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]);
        // Keep puddles clear of footpath edge step seams so one side doesn't hang off
        if (dSq > (halfW - 0.6) ** 2 && dSq < (halfW + 1.4) ** 2) return false;
      }
    }
    return true;
  }

  // --- 1. SMALL PROCEDURAL ENVIRONMENT MAP + 3 FLOW-MAP RIPPLED PUDDLES ---
  const heroEnvRT = createHeroEnvTexture(renderer);
  const rippleNormalMap = createRippleNormalTexture(128);
  const flowMap = createFlowMapTexture(64);
  disposables.push(heroEnvRT, rippleNormalMap, flowMap);

  const puddleCandidates = [
    { x: 157.5, z: -28.0, rx: 1.95, rz: 1.35, yaw: 0.22, seed: 9101 }, // Right outside Hospital door
    { x: 145.0, z: -28.5, rx: 2.25, rz: 1.55, yaw: -0.34, seed: 9102 }, // Forecourt dirt
    { x: 137.9, z: -18.2, rx: 1.85, rz: 1.3, yaw: 0.55, seed: 9103 }, // Near hero lamp_68
  ];

  const puddleGeos = [];
  for (let i = 0; i < puddleCandidates.length; i++) {
    const c = puddleCandidates[i];
    if (!isPuddleSpotClear(c.x, c.z)) continue;
    const baseY = getGroundHeightAt(c.x, c.z, worldData);
    puddleGeos.push(
      buildOrganicPuddleGeometry(c.x, baseY + 0.018, c.z, c.rx, c.rz, c.yaw, c.seed),
    );
  }

  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x162229,
    roughness: 0.045,
    metalness: 0.36,
    envMap: heroEnvRT.texture,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sharedUniforms = materialSystem?.sharedUniforms;
  puddleMat.onBeforeCompile = (shader) => {
    if (sharedUniforms) {
      Object.assign(shader.uniforms, sharedUniforms);
    } else {
      shader.uniforms.uW13Time = { value: 0 };
      shader.uniforms.uW13HeightFogColor = { value: new THREE.Color(0x10181c) };
      shader.uniforms.uW13HeightFogDensity = { value: 0 };
      shader.uniforms.uW13HeightFogFalloff = { value: 0.34 };
      shader.uniforms.uW13HeightFogBase = { value: 0 };
      shader.uniforms.uW13LegacyMode = { value: 0 };
    }
    shader.uniforms.uHeroRippleMap = { value: rippleNormalMap };
    shader.uniforms.uHeroFlowMap = { value: flowMap };

    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>
      varying vec3 vW13WorldPos;
      varying vec2 vPuddleUv;
      `,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      `#include <worldpos_vertex>
      vW13WorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vPuddleUv = uv;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uW13Time;
      uniform vec3 uW13HeightFogColor;
      uniform float uW13HeightFogDensity;
      uniform float uW13HeightFogFalloff;
      uniform float uW13HeightFogBase;
      uniform float uW13LegacyMode;
      uniform sampler2D uHeroRippleMap;
      uniform sampler2D uHeroFlowMap;
      varying vec3 vW13WorldPos;
      varying vec2 vPuddleUv;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float radialD = length(vPuddleUv - 0.5) * 2.0;
      float edgeMask = 1.0 - smoothstep(0.62, 0.98, radialD);
      diffuseColor.a *= edgeMask;
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      vec2 flow = (texture2D(uHeroFlowMap, vW13WorldPos.xz * 0.24).rg * 2.0 - 1.0) * 0.14;
      vec2 ripUvA = vW13WorldPos.xz * 0.62 + flow + vec2(uW13Time * 0.055, -uW13Time * 0.042);
      vec2 ripUvB = vW13WorldPos.xz * 0.95 - flow * 0.75 + vec2(-uW13Time * 0.046, uW13Time * 0.052);
      vec3 rA = texture2D(uHeroRippleMap, ripUvA).xyz * 2.0 - 1.0;
      vec3 rB = texture2D(uHeroRippleMap, ripUvB).xyz * 2.0 - 1.0;
      vec2 rComb = (rA.xy + rB.xy) * 0.34;
      vec3 worldRippleN = normalize(vec3(rComb.x, 1.0, rComb.y));
      vec3 viewRippleN = normalize((viewMatrix * vec4(worldRippleN, 0.0)).xyz);
      normal = normalize(mix(normal, viewRippleN, 0.92));
      `,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <fog_fragment>',
      `#include <fog_fragment>
      #ifdef USE_FOG
        if (uW13LegacyMode < 0.5 && uW13HeightFogDensity > 0.0001) {
          float w13H = max(0.0, vW13WorldPos.y - uW13HeightFogBase);
          float hFall = exp(-w13H * uW13HeightFogFalloff);
          float gArg = vFogDepth * uW13HeightFogDensity * hFall;
          float groundMist = clamp(1.0 - exp(-gArg * gArg), 0.0, 0.88);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uW13HeightFogColor, groundMist);
        }
      #endif
      `,
    );
  };
  puddleMat.customProgramCacheKey = () => 'w13_hero_puddle_v1';

  const mergedPuddleGeo = mergeGeometries(puddleGeos, false);
  for (let i = 0; i < puddleGeos.length; i++) puddleGeos[i].dispose();
  mergedPuddleGeo.computeBoundingBox();
  mergedPuddleGeo.computeBoundingSphere();

  const puddleMesh = new THREE.Mesh(mergedPuddleGeo, puddleMat);
  puddleMesh.name = 'hero_puddles';
  puddleMesh.receiveShadow = true;
  puddleMesh.castShadow = false;
  puddleMesh.renderOrder = 1;
  group.add(puddleMesh);
  disposables.push(mergedPuddleGeo, puddleMat);

  // --- 2. SLOW GROUND MIST PARTICLES IN HERO ZONE (1 Points draw call) ---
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
    uMistColor: { value: new THREE.Color(0x10181c) },
    uOpacity: { value: 0.16 },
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

  // --- 3. SOFT ADDITIVE LIGHT CONE UNDER EACH HERO LAMP ---
  const heroLamps = [];
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.type !== 'lampPost' || !Array.isArray(p.position)) continue;
    const dx = p.position[0] - heroZone.x;
    const dz = p.position[2] - heroZone.z;
    if (dx * dx + dz * dz <= heroRadiusSq) {
      heroLamps.push(p);
    }
  }

  const lampCones = [];
  let lampConeMat = null;
  if (heroLamps.length > 0) {
    lampConeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffb25c) },
        uOpacity: { value: 0.14 },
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
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewNormal = normalize(normalMatrix * normal);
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
          // vUv.y = 1.0 at lamp bulb apex, 0.0 at ground base
          float topFade = smoothstep(1.0, 0.86, vUv.y);
          float groundFade = pow(clamp(vUv.y, 0.0, 1.0), 1.45);
          float fresnel = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.55);
          float alpha = topFade * groundFade * (0.28 + 0.72 * fresnel) * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    disposables.push(lampConeMat);

    for (let i = 0; i < heroLamps.length; i++) {
      const l = heroLamps[i];
      const h = l.height || l.scale?.[1] || 5.2;
      const yaw = l.rotation?.[1] || 0;
      const hoodX = l.position[0] + Math.sin(yaw) * 0.62;
      const hoodY = (l.position[1] || 0) + h - 0.12;
      const hoodZ = l.position[2] + Math.cos(yaw) * 0.62;
      const coneHeight = Math.max(2.0, hoodY - getGroundHeightAt(hoodX, hoodZ, worldData) + 0.15);

      const coneGeo = new THREE.ConeGeometry(2.35, coneHeight, 18, 1, true);
      const coneMesh = new THREE.Mesh(coneGeo, lampConeMat);
      coneMesh.name = `hero_lamp_cone_${l.id}`;
      coneMesh.position.set(hoodX, hoodY - coneHeight * 0.5, hoodZ);
      coneMesh.renderOrder = 3;
      coneMesh.visible = false;
      group.add(coneMesh);
      disposables.push(coneGeo);
      lampCones.push(coneMesh);
    }
  }

  let isNightMode = false;
  let envFogEnabled = true;
  let mistTierEnabled = true;
  let lampHaloTierEnabled = true;
  let legacyMode = false;

  function syncHeroLampsAndVisibility() {
    group.visible = !legacyMode;
    mistPoints.visible =
      !legacyMode && VISUAL_CONFIG.fog.enabled && envFogEnabled && mistTierEnabled;

    const showLampCones =
      !legacyMode && isNightMode && envFogEnabled && lampHaloTierEnabled;
    for (let i = 0; i < lampCones.length; i++) {
      lampCones[i].visible = showLampCones;
    }

    if (propMeta && typeof propMeta.setLampLit === 'function') {
      const litAtNight = !legacyMode && isNightMode;
      for (let i = 0; i < heroLamps.length; i++) {
        propMeta.setLampLit(heroLamps[i].id, litAtNight, {
          color: 0xffb25c,
          intensity: 14,
          distance: 20,
        });
      }
    }
  }

  function setEnvironmentMode(envSync) {
    isNightMode = Boolean(envSync?.isNight);
    envFogEnabled = envSync?.fogEnabled !== false;
    if (envSync?.fogColor) {
      mistUniforms.uMistColor.value.copy(envSync.fogColor).lerp(
        new THREE.Color(isNightMode ? 0x263842 : 0xa5b1b8),
        0.35,
      );
    }
    mistUniforms.uOpacity.value = isNightMode ? 0.16 : 0.09;
    puddleMat.envMapIntensity = isNightMode ? 1.35 : 0.8;
    puddleMat.color.setHex(isNightMode ? 0x162229 : 0x3b4950);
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
