import * as THREE from 'three';
import { VISUAL_CONFIG } from '../world/config.js';
import { createProceduralTextureLibrary, seededRand } from './proceduralTextures.js';

function makeCanvasTexture(size, drawFn, { repeat = 1, isColor = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackWhiteTexture() {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function createFallbackNormalTexture() {
  const data = new Uint8Array([128, 128, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createExtraCampusTextures(size = 256) {
  const textures = {};

  // Stylised brick (subtle soft courses, 60% reduced contrast)
  textures.brick = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(303);
    ctx.fillStyle = '#7b7671';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 128 + Math.floor((rng() - 0.5) * 10);
        ctx.fillStyle = `rgb(${shade + 3},${shade - 1},${shade - 2})`;
        ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  });

  // Soft weathered metal (60% reduced contrast)
  textures.metal = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(707);
    ctx.fillStyle = '#868d94';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = 128 + Math.floor((rng() - 0.5) * 11);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
      ctx.fillRect(0, y, s, 2);
    }
  });

  return textures;
}

function inferMaterialProfile(mat) {
  if (mat.transparent && mat.map) {
    return {
      surface: null,
      scale: 1.0,
      detailStrength: 0.0,
      aoStrength: 0.0,
      roughness: mat.roughness ?? 0.78,
      metalness: mat.metalness ?? 0.02,
      skipWallAo: true,
    };
  }

  const name = (mat.name || '').toLowerCase();
  const c = mat.color;
  const r = c ? c.r : 0.5;
  const g = c ? c.g : 0.5;
  const b = c ? c.b : 0.5;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  if (
    name.includes('window') ||
    name.includes('glass') ||
    (lum < 0.045 && b > r * 1.15 && (mat.roughness ?? 0.5) < 0.55)
  ) {
    return {
      surface: 'glass',
      scale: 0.45,
      detailStrength: 0.14,
      windowMode: true,
      aoStrength: 0.1,
      roughness: 0.18,
      metalness: 0.35,
    };
  }

  if (name.includes('roof')) {
    return {
      surface: 'concrete',
      scale: 0.068, // ~14.7 m tile
      detailStrength: 0.14,
      aoStrength: 0.18,
      roughness: 0.88,
      metalness: 0.05,
    };
  }

  if (
    name.includes('metal') ||
    name.includes('pole') ||
    name.includes('gate') ||
    name.includes('frame')
  ) {
    return {
      surface: 'metal',
      scale: 0.08, // 12.5 m tile
      detailStrength: 0.11,
      aoStrength: 0.28,
      roughness: 0.48,
      metalness: 0.42,
    };
  }

  if (
    name.includes('plinth') ||
    name.includes('trim') ||
    name.includes('concrete') ||
    name.includes('kerb')
  ) {
    return {
      surface: 'concrete',
      scale: 0.072, // ~13.9 m tile
      detailStrength: 0.15,
      aoStrength: 0.42,
      roughness: 0.9,
      metalness: 0.03,
    };
  }

  if (name.includes('brick') || name.includes('hostel')) {
    return {
      surface: 'brick',
      scale: 0.075, // ~13.3 m tile
      detailStrength: 0.14,
      aoStrength: 0.38,
      roughness: 0.9,
      metalness: 0.02,
    };
  }

  return {
    surface: mat.vertexColors ? 'plaster' : 'concrete',
    scale: 0.072, // ~13.9 m tile
    detailStrength: VISUAL_CONFIG.materials.surfaceDetailStrength,
    aoStrength: VISUAL_CONFIG.materials.aoStrength,
    roughness: Math.max(mat.roughness ?? 0.85, 0.78),
    metalness: Math.min(mat.metalness ?? 0.04, 0.12),
  };
}

/**
 * Shared material & shader enhancement system.
 * Day/night and animation updates mutate shared uniform objects in place — zero shader recompiles.
 */
export function createMaterialSystem(heroZone = { x: 158, z: -31, radius: 40 }) {
  const matCfg = VISUAL_CONFIG.materials;
  const pbrLib = createProceduralTextureLibrary(matCfg.textureSize || 512);
  const extraTex = createExtraCampusTextures(256);

  const textures = {
    plaster: pbrLib.plaster.map,
    asphalt: pbrLib.asphalt.map,
    soil: pbrLib.soil.map,
    dirt: pbrLib.soil.map,
    bark: pbrLib.bark.map,
    concrete: pbrLib.concrete.map,
    brick: extraTex.brick,
    metal: extraTex.metal,
  };

  const pbrSets = {
    plaster: pbrLib.plaster,
    asphalt: pbrLib.asphalt,
    soil: pbrLib.soil,
    dirt: pbrLib.soil,
    bark: pbrLib.bark,
    concrete: pbrLib.concrete,
  };

  const fallbackTex = createFallbackWhiteTexture();
  const fallbackNormalTex = createFallbackNormalTexture();
  const patchedMaterials = new Set();

  const sharedUniforms = {
    uW13Time: { value: 0 },
    uW13NightFactor: { value: 0 },
    uW13HeightFogColor: { value: new THREE.Color(VISUAL_CONFIG.lighting.day.fogColor) },
    uW13HeightFogDensity: { value: VISUAL_CONFIG.fog.enabled ? VISUAL_CONFIG.fog.dayHeightDensity : 0 },
    uW13HeightFogFalloff: { value: VISUAL_CONFIG.fog.heightFalloff },
    uW13HeightFogBase: { value: VISUAL_CONFIG.fog.heightBaseY },
    uW13AoHeight: { value: matCfg.aoHeight },
    uW13WindStrength: { value: VISUAL_CONFIG.animation.windStrength },
    uW13WindSpeed: { value: VISUAL_CONFIG.animation.windSpeed },
    uW13RoadWetness: { value: matCfg.roadWetnessDay },
    uW13WindowEmissive: { value: matCfg.windowEmissiveIntensity },
    uW13WindowLitCutoff: { value: 1.0 - THREE.MathUtils.clamp(matCfg.windowLitRatio, 0, 1) },
    uW13HeroCenter: { value: new THREE.Vector2(heroZone.x, heroZone.z) },
    uW13HeroRadius: { value: heroZone.radius || 40 },
    uW13LegacyMode: { value: matCfg.enabled ? 0.0 : 1.0 },
  };

  function patchMaterial(material, options = {}) {
    if (!material || patchedMaterials.has(material)) return material;
    if (
      !material.isMeshStandardMaterial &&
      !material.isMeshLambertMaterial &&
      !material.isMeshPhongMaterial
    ) {
      return material;
    }

    const {
      surface = 'concrete',
      scale = 0.2,
      detailStrength = matCfg.surfaceDetailStrength,
      aoStrength = matCfg.aoStrength,
      isRoad = false,
      windowMode = false,
      windSway = false,
      swayStartY = 2.6,
      swayEndY = 9.0,
      applyWallAo = true,
      normalStrength = 0.72,
      foliageMode = 0,
      doubleSideNoFlip = false,
      leafFill = false,
      barkNormalize = false,
      lampHeadMode = false,
    } = options;

    const pbrSet = surface && pbrSets[surface] ? pbrSets[surface] : null;
    const surfaceTex = pbrSet ? pbrSet.map : surface && textures[surface] ? textures[surface] : null;
    const hasPbrNormals = Boolean(pbrSet && material.isMeshStandardMaterial);
    const roadRoughPatch = Boolean((isRoad || hasPbrNormals) && material.isMeshStandardMaterial);
    const cacheKey = `w13_v7_${surfaceTex ? 't' : 'n'}_${hasPbrNormals ? 'p' : 'x'}_${roadRoughPatch ? 'r' : 'x'}_${windowMode ? 'w' : 'x'}_${windSway ? 's' : 'x'}_${applyWallAo ? 'a' : 'x'}_f${foliageMode}_${doubleSideNoFlip ? 'd' : 'x'}_${leafFill ? 'l' : 'x'}_${barkNormalize ? 'b' : 'x'}_${lampHeadMode ? 'h' : 'x'}`;

    const prevCompile = material.onBeforeCompile;
    material.customProgramCacheKey = () => cacheKey;

    material.onBeforeCompile = (shader, renderer) => {
      if (typeof prevCompile === 'function') {
        prevCompile(shader, renderer);
      }

      Object.assign(shader.uniforms, sharedUniforms);
      shader.uniforms.uW13SurfaceMap = { value: surfaceTex || fallbackTex };
      shader.uniforms.uW13NormalMap = { value: pbrSet ? pbrSet.normalMap : fallbackNormalTex };
      shader.uniforms.uW13RoughnessMap = { value: pbrSet ? pbrSet.roughnessMap : fallbackTex };
      shader.uniforms.uW13HasSurfaceMap = { value: surfaceTex ? 1.0 : 0.0 };
      shader.uniforms.uW13HasPbrMaps = { value: hasPbrNormals ? 1.0 : 0.0 };
      shader.uniforms.uW13SurfaceScale = { value: scale };
      shader.uniforms.uW13DetailStrength = { value: detailStrength };
      shader.uniforms.uW13NormalStrength = { value: normalStrength };
      shader.uniforms.uW13LocalAoStrength = { value: aoStrength };
      shader.uniforms.uW13IsRoad = { value: isRoad ? 1.0 : 0.0 };
      shader.uniforms.uW13WindowMode = { value: windowMode ? 1.0 : 0.0 };
      shader.uniforms.uW13ApplyWallAo = { value: applyWallAo ? 1.0 : 0.0 };
      shader.uniforms.uW13SwayStartY = { value: swayStartY };
      shader.uniforms.uW13SwayEndY = { value: swayEndY };
      shader.uniforms.uW13FoliageMode = { value: foliageMode };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uW13Time;
        uniform float uW13WindStrength;
        uniform float uW13WindSpeed;
        uniform float uW13SwayStartY;
        uniform float uW13SwayEndY;
        uniform float uW13LegacyMode;
        varying vec3 vW13WorldPos;
        varying vec3 vW13WorldNormal;
        ${windowMode ? `
        #ifdef USE_INSTANCING
          attribute float aW13WinSeed;
        #endif
        varying float vW13WinSeed;
        varying float vW13WinUvY;
        ` : ''}
        ${lampHeadMode ? `
        #ifdef USE_INSTANCING
          attribute float aW13LampLit;
        #endif
        varying float vW13LampLit;
        ` : ''}
        `,
      );

      if (windSway) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (uW13WindStrength > 0.0001 && uW13LegacyMode < 0.5) {
            float swayMask = smoothstep(uW13SwayStartY, uW13SwayEndY, position.y);
            vec3 instOrigin = vec3(0.0);
            #ifdef USE_INSTANCING
              instOrigin = instanceMatrix[3].xyz;
            #endif
            float phase = uW13Time * uW13WindSpeed + instOrigin.x * 0.21 + instOrigin.z * 0.17;
            float gust = sin(phase) + 0.45 * sin(phase * 2.3 + position.y * 0.4);
            transformed.x += gust * uW13WindStrength * swayMask;
            transformed.z += cos(phase * 0.85) * uW13WindStrength * 0.65 * swayMask;
          }
          `,
        );
      }

      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 w13LocalPos = vec4(transformed, 1.0);
        vec3 w13LocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          w13LocalPos = instanceMatrix * w13LocalPos;
          w13LocalNorm = mat3(instanceMatrix) * w13LocalNorm;
        #endif
        vW13WorldPos = (modelMatrix * w13LocalPos).xyz;
        vW13WorldNormal = normalize(mat3(modelMatrix) * w13LocalNorm);
        ${windowMode ? `
        vW13WinUvY = uv.y;
        vW13WinSeed = 0.0;
        #ifdef USE_INSTANCING
          vW13WinSeed = aW13WinSeed;
        #endif
        ` : ''}
        ${lampHeadMode ? `
        vW13LampLit = 1.0;
        #ifdef USE_INSTANCING
          vW13LampLit = aW13LampLit;
        #endif
        ` : ''}
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uW13Time;
        uniform float uW13NightFactor;
        uniform vec3 uW13HeightFogColor;
        uniform float uW13HeightFogDensity;
        uniform float uW13HeightFogFalloff;
        uniform float uW13HeightFogBase;
        uniform float uW13AoHeight;
        uniform float uW13LocalAoStrength;
        uniform float uW13ApplyWallAo;
        uniform float uW13HasSurfaceMap;
        uniform float uW13HasPbrMaps;
        uniform sampler2D uW13SurfaceMap;
        uniform sampler2D uW13NormalMap;
        uniform sampler2D uW13RoughnessMap;
        uniform float uW13SurfaceScale;
        uniform float uW13DetailStrength;
        uniform float uW13NormalStrength;
        uniform float uW13IsRoad;
        uniform float uW13RoadWetness;
        uniform float uW13WindowMode;
        uniform float uW13WindowEmissive;
        uniform float uW13WindowLitCutoff;
        uniform vec2 uW13HeroCenter;
        uniform float uW13HeroRadius;
        uniform float uW13LegacyMode;
        uniform float uW13FoliageMode;
        varying vec3 vW13WorldPos;
        varying vec3 vW13WorldNormal;
        ${windowMode ? `
        varying float vW13WinSeed;
        varying float vW13WinUvY;
        ` : ''}
        ${lampHeadMode ? `
        varying float vW13LampLit;
        ` : ''}

        vec2 w13PlanarUv(vec3 wp, vec3 wn, float sc) {
          vec3 an = abs(wn);
          if (an.y >= an.x && an.y >= an.z) return wp.xz * sc;
          if (an.x >= an.z) return wp.zy * sc;
          return wp.xy * sc;
        }

        float w13HeroMask(vec3 wp) {
          float d = length(wp.xz - uW13HeroCenter);
          return 1.0 - smoothstep(uW13HeroRadius - 4.0, uW13HeroRadius + 4.0, d);
        }
        `,
      );

      if (foliageMode > 0) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          if (uW13FoliageMode > 1.5) {
            #ifdef USE_MAP
              // Remap yellow/gold aspen leaf blades to dull green (#3F5A2E) while keeping woody stems #4A3B2E
              float leafMask = smoothstep(0.02, 0.14, sampledDiffuseColor.r - sampledDiffuseColor.b);
              float leafLum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
              float leafShade = clamp(0.58 + leafLum * 0.68, 0.44, 1.14);
              vec3 stemCol = vec3(0.068, 0.044, 0.027) * clamp(0.60 + leafLum * 0.80, 0.42, 1.10);
              diffuseColor.rgb = mix(stemCol, diffuse * leafShade, leafMask);
            #endif
          } else if (uW13FoliageMode > 0.5) {
            #ifdef USE_MAP
              // Preserve leaf blade texture contrast around dull green (#3F5A2E)
              float leafLum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
              float leafShade = clamp(0.60 + leafLum * 0.66, 0.46, 1.14);
              diffuseColor.rgb = diffuse * leafShade;
            #endif
          }
          `,
        );
      } else if (barkNormalize) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          #ifdef USE_MAP
            // Normalize bark grain around #4A3B2E so trunk colour reads accurately
            float barkLum = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            float barkShade = clamp(0.58 + barkLum * 1.35, 0.48, 1.22);
            diffuseColor.rgb = diffuse * barkShade;
          #endif
          `,
        );
      }

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uW13LegacyMode < 0.5) {
          float heroMask = w13HeroMask(vW13WorldPos);
          vec2 pUv = w13PlanarUv(vW13WorldPos, vW13WorldNormal, uW13SurfaceScale);

          if (uW13HasSurfaceMap > 0.5) {
            vec3 texSample = texture2D(uW13SurfaceMap, pUv).rgb;
            vec3 detailMul = mix(vec3(1.0), texSample * 1.12, uW13DetailStrength);
            diffuseColor.rgb *= detailMul;
          }

          if (uW13ApplyWallAo > 0.5) {
            float wallMask = 1.0 - smoothstep(0.55, 0.85, abs(vW13WorldNormal.y));
            float hAo = smoothstep(0.0, max(0.05, uW13AoHeight), max(0.0, vW13WorldPos.y));
            float aoFactor = mix(1.0 - uW13LocalAoStrength * wallMask, 1.0, hAo);
            diffuseColor.rgb *= aoFactor;

            // Hero Zone wall-base grime band with organic horizontal variation
            if (heroMask > 0.01) {
              float grimeWave = sin(vW13WorldPos.x * 0.42 + vW13WorldPos.z * 0.37) * 0.5 + 0.5;
              float grimeReach = 0.85 + grimeWave * 0.85;
              float grimeMask = (1.0 - smoothstep(0.0, grimeReach, max(0.0, vW13WorldPos.y))) * wallMask * heroMask;
              diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.54, 0.49), grimeMask * 0.58);
            }
          }

          if (uW13IsRoad > 0.5) {
            float wetPatch = sin(vW13WorldPos.x * 0.14) * cos(vW13WorldPos.z * 0.17) * 0.5 + 0.5;
            float wetMask = smoothstep(0.42, 0.78, wetPatch) * uW13RoadWetness;
            diffuseColor.rgb *= mix(1.0, 0.74, wetMask);
          }
        }
        ${lampHeadMode ? `
        #ifdef USE_COLOR
          float w13HoodColorMask = smoothstep(0.4, 0.75, vColor.r);
          if (vW13LampLit < 0.5 && w13HoodColorMask > 0.5) {
            diffuseColor.rgb *= vec3(0.045, 0.056, 0.072);
          }
        #endif
        ` : ''}
        `,
      );

      if (doubleSideNoFlip) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          `
          float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
          vec3 normal = normalize( vNormal );
          vec3 nonPerturbedNormal = normal;
          `,
        );
      }

      if (hasPbrNormals) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (uW13LegacyMode < 0.5 && uW13HasPbrMaps > 0.5) {
            float heroNMask = w13HeroMask(vW13WorldPos);
            if (heroNMask > 0.01) {
              vec3 wn = normalize(vW13WorldNormal);
              vec3 an = abs(wn);
              vec2 nUv;
              vec3 wT;
              vec3 wB;
              if (an.y >= an.x && an.y >= an.z) {
                nUv = vW13WorldPos.xz * uW13SurfaceScale;
                wT = vec3(1.0, 0.0, 0.0);
                wB = vec3(0.0, 0.0, 1.0);
              } else if (an.x >= an.z) {
                nUv = vW13WorldPos.zy * uW13SurfaceScale;
                wT = vec3(0.0, 0.0, 1.0);
                wB = vec3(0.0, 1.0, 0.0);
              } else {
                nUv = vW13WorldPos.xy * uW13SurfaceScale;
                wT = vec3(1.0, 0.0, 0.0);
                wB = vec3(0.0, 1.0, 0.0);
              }
              vec3 mapN = texture2D(uW13NormalMap, nUv).xyz * 2.0 - 1.0;
              mapN.xy *= uW13NormalStrength * heroNMask;
              vec3 worldPerturb = normalize(wT * mapN.x + wB * mapN.y + wn * max(0.05, mapN.z));
              vec3 viewPerturb = normalize((viewMatrix * vec4(worldPerturb, 0.0)).xyz);
              normal = normalize(mix(normal, viewPerturb, 0.85 * heroNMask));
            }
          }
          `,
        );
      }

      if (roadRoughPatch) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          if (uW13LegacyMode < 0.5) {
            if (uW13HasPbrMaps > 0.5) {
              float heroRMask = w13HeroMask(vW13WorldPos);
              if (heroRMask > 0.01) {
                vec2 rUv = w13PlanarUv(vW13WorldPos, vW13WorldNormal, uW13SurfaceScale);
                float roughSample = texture2D(uW13RoughnessMap, rUv).g;
                roughnessFactor = mix(roughnessFactor, clamp(roughSample, 0.35, 0.98), heroRMask * 0.85);
              }
            }
            if (uW13IsRoad > 0.5) {
              float wetPatchR = sin(vW13WorldPos.x * 0.14) * cos(vW13WorldPos.z * 0.17) * 0.5 + 0.5;
              float wetMaskR = smoothstep(0.42, 0.78, wetPatchR) * uW13RoadWetness;
              roughnessFactor = mix(roughnessFactor, 0.17, wetMaskR);
            }
          }
          `,
        );
      }

      if (windowMode || leafFill || lampHeadMode) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          ${windowMode ? `
          if (uW13LegacyMode < 0.5 && uW13NightFactor > 0.02 && vW13WinSeed > uW13WindowLitCutoff) {
            float steadyVar = 0.86 + 0.14 * fract(vW13WinSeed * 23.7);
            vec3 winCol = vec3(0.807, 0.871, 1.0);
            float paneGrad = 0.78 + 0.22 * vW13WinUvY;
            totalEmissiveRadiance += winCol * steadyVar * paneGrad * uW13WindowEmissive * uW13NightFactor;
          }
          ` : ''}
          ${leafFill ? `
          if (uW13LegacyMode < 0.5) {
            float fillAmt = mix(0.25, 0.04, uW13NightFactor);
            totalEmissiveRadiance += diffuseColor.rgb * fillAmt;
          }
          ` : ''}
          ${lampHeadMode ? `
          float w13HoodEmissiveMask = 1.0;
          #ifdef USE_COLOR
            w13HoodEmissiveMask = smoothstep(0.4, 0.75, vColor.r);
          #endif
          totalEmissiveRadiance *= step(0.5, vW13LampLit) * w13HoodEmissiveMask;
          ` : ''}
          `,
        );
      }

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

    material.needsUpdate = true;
    patchedMaterials.add(material);
    return material;
  }

  function enhanceWorldMaterials({ groundRes, buildingShared, treeShared, propShared }) {
    if (groundRes) {
      if (groundRes.groundMat) {
        groundRes.groundMat.roughness = 0.95;
        patchMaterial(groundRes.groundMat, {
          surface: 'soil',
          scale: 0.0625, // 16 m tile
          detailStrength: 0.14,
          applyWallAo: false,
          normalStrength: 0.34,
        });
      }
      if (groundRes.groundsMat) {
        groundRes.groundsMat.roughness = 0.94;
        patchMaterial(groundRes.groundsMat, {
          surface: 'soil',
          scale: 0.065, // 15.4 m tile
          detailStrength: 0.14,
          applyWallAo: false,
          normalStrength: 0.32,
        });
      }
      if (groundRes.roadMat) {
        groundRes.roadMat.roughness = 0.89;
        groundRes.roadMat.metalness = 0.03;
        patchMaterial(groundRes.roadMat, {
          surface: 'concrete',
          scale: 0.068, // 14.7 m tile
          detailStrength: 0.14,
          isRoad: false,
          applyWallAo: false,
          normalStrength: 0.32,
        });
      }
      if (groundRes.bridgeMat) {
        groundRes.bridgeMat.roughness = 0.88;
        groundRes.bridgeMat.metalness = 0.03;
        patchMaterial(groundRes.bridgeMat, {
          surface: 'concrete',
          scale: 0.072, // 13.9 m tile
          detailStrength: 0.14,
          aoStrength: 0.32,
          applyWallAo: true,
          normalStrength: 0.32,
        });
      }
      if (groundRes.waterMat) {
        patchMaterial(groundRes.waterMat, {
          surface: null,
          detailStrength: 0.0,
          applyWallAo: false,
        });
      }
      if (groundRes.reedsMat) {
        patchMaterial(groundRes.reedsMat, {
          surface: null,
          detailStrength: 0.0,
          windSway: true,
          swayStartY: 0.08,
          swayEndY: 1.25,
          applyWallAo: false,
          doubleSideNoFlip: true,
        });
      }
      if (groundRes.footpathMat) {
        groundRes.footpathMat.roughness = 0.88;
        patchMaterial(groundRes.footpathMat, {
          surface: 'concrete',
          scale: 0.075, // 13.3 m tile
          detailStrength: 0.15,
          applyWallAo: false,
          normalStrength: 0.3,
        });
      }
      if (Array.isArray(groundRes.trackedMaterials)) {
        for (let i = 0; i < groundRes.trackedMaterials.length; i++) {
          const m = groundRes.trackedMaterials[i];
          if (!patchedMaterials.has(m)) {
            patchMaterial(m, {
              surface: 'soil',
              scale: 0.072, // 13.9 m tile
              detailStrength: 0.14,
              applyWallAo: false,
              normalStrength: 0.34,
            });
          }
        }
      }
    }

    if (treeShared && treeShared.treeMat) {
      patchMaterial(treeShared.treeMat, {
        surface: null,
        detailStrength: 0.0,
        windSway: true,
        swayStartY: 2.8,
        swayEndY: 9.2,
        aoStrength: 0.3,
        applyWallAo: true,
      });
    }

    if (buildingShared && Array.isArray(buildingShared.trackedMaterials)) {
      for (let i = 0; i < buildingShared.trackedMaterials.length; i++) {
        const mat = buildingShared.trackedMaterials[i];
        const profile = inferMaterialProfile(mat);
        if (mat.isMeshStandardMaterial) {
          mat.roughness = profile.roughness;
          mat.metalness = profile.metalness;
        }
        patchMaterial(mat, {
          surface: profile.surface === 'glass' ? null : profile.surface,
          scale: profile.scale,
          detailStrength: profile.detailStrength,
          aoStrength: profile.aoStrength,
          windowMode: Boolean(profile.windowMode),
          applyWallAo: !profile.windowMode && !profile.skipWallAo,
          normalStrength: 0.32,
        });
      }
    }

    if (propShared && Array.isArray(propShared.trackedMaterials)) {
      for (let i = 0; i < propShared.trackedMaterials.length; i++) {
        const mat = propShared.trackedMaterials[i];
        if (mat === propShared.lampHeadMat) {
          patchMaterial(mat, {
            surface: null,
            detailStrength: 0.0,
            applyWallAo: false,
            lampHeadMode: true,
          });
          continue;
        }
        const profile = inferMaterialProfile(mat);
        patchMaterial(mat, {
          surface: profile.surface === 'glass' ? null : profile.surface,
          scale: profile.scale,
          detailStrength: profile.detailStrength * 0.85,
          aoStrength: 0.32,
          applyWallAo: true,
        });
      }
    }
  }

  function syncEnvironment({ isNight, fogColor, fogDensity, fogEnabled = true }) {
    sharedUniforms.uW13NightFactor.value = isNight ? 1.0 : 0.0;
    if (fogColor) {
      sharedUniforms.uW13HeightFogColor.value.copy(fogColor);
    }
    if (!VISUAL_CONFIG.fog.enabled || !fogEnabled) {
      sharedUniforms.uW13HeightFogDensity.value = 0;
    } else {
      const baseHeightDensity = isNight
        ? VISUAL_CONFIG.fog.nightHeightDensity
        : VISUAL_CONFIG.fog.dayHeightDensity;
      const refFog = isNight
        ? VISUAL_CONFIG.lighting.night.fogDensity
        : VISUAL_CONFIG.lighting.day.fogDensity;
      const sliderRatio =
        refFog > 0 ? THREE.MathUtils.clamp((fogDensity ?? refFog) / refFog, 0, 2.5) : 1.0;
      sharedUniforms.uW13HeightFogDensity.value = baseHeightDensity * sliderRatio;
    }
    sharedUniforms.uW13RoadWetness.value = isNight
      ? matCfg.roadWetnessNight
      : matCfg.roadWetnessDay;
  }

  function setVisualTier(tier) {
    sharedUniforms.uW13WindStrength.value = tier.windSway
      ? VISUAL_CONFIG.animation.windStrength
      : 0.0;
  }

  function setLegacyMode(isLegacy) {
    sharedUniforms.uW13LegacyMode.value = isLegacy || !matCfg.enabled ? 1.0 : 0.0;
  }

  function update(elapsed) {
    sharedUniforms.uW13Time.value = elapsed;
  }

  function dispose() {
    pbrLib.dispose();
    Object.values(extraTex).forEach((t) => t.dispose());
    fallbackTex.dispose();
    fallbackNormalTex.dispose();
    patchedMaterials.clear();
  }

  return {
    textures,
    pbrLib,
    sharedUniforms,
    patchMaterial,
    enhanceWorldMaterials,
    syncEnvironment,
    setVisualTier,
    setLegacyMode,
    update,
    dispose,
  };
}
