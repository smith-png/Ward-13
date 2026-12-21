import * as THREE from 'three';
import { VISUAL_CONFIG } from '../world/config.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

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
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackWhiteTexture() {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function createProceduralTextures(size = 256) {
  const textures = {};

  // 1. Concrete (weathered slabs + fine aggregate)
  textures.concrete = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(101);
    ctx.fillStyle = '#8a8d8e';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const v = 122 + Math.floor((rng() - 0.5) * 34);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
      ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 3, 2 + rng() * 3);
    }
    ctx.strokeStyle = 'rgba(42, 48, 52, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.5);
    ctx.lineTo(s, s * 0.5);
    ctx.moveTo(s * 0.5, 0);
    ctx.lineTo(s * 0.5, s);
    ctx.stroke();
  });

  // 2. Painted wall plaster (soft dampness streaks, low-poly stylised)
  textures.plaster = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(202);
    ctx.fillStyle = '#8b8b89';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const v = 132 + Math.floor((rng() - 0.5) * 26);
      ctx.fillStyle = `rgba(${v},${v},${v - 2},0.35)`;
      ctx.fillRect(rng() * s, rng() * s, 3 + rng() * 6, 3 + rng() * 6);
    }
    for (let i = 0; i < 24; i++) {
      const x = rng() * s;
      const w = 2 + rng() * 6;
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, 'rgba(35, 42, 46, 0.14)');
      grad.addColorStop(0.6, 'rgba(35, 42, 46, 0.04)');
      grad.addColorStop(1, 'rgba(35, 42, 46, 0.16)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, w, s);
    }
  });

  // 3. Stylised brick (subtle mortar courses)
  textures.brick = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(303);
    ctx.fillStyle = '#6c6864';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 4;
    const rh = s / rows;
    const cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const shade = 128 + Math.floor((rng() - 0.5) * 26);
        ctx.fillStyle = `rgb(${shade + 8},${shade - 2},${shade - 6})`;
        ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  });

  // 4. Dark asphalt with faint faded lane markings & aggregate
  textures.asphalt = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(404);
    ctx.fillStyle = '#6e7379';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = 96 + Math.floor((rng() - 0.5) * 38);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      ctx.fillRect(rng() * s, rng() * s, 2, 2);
    }
    ctx.fillStyle = 'rgba(26, 30, 36, 0.18)';
    ctx.fillRect(s * 0.2, 0, s * 0.18, s);
    ctx.fillRect(s * 0.62, 0, s * 0.18, s);
    ctx.fillStyle = 'rgba(188, 194, 198, 0.24)';
    ctx.fillRect(s * 0.485, s * 0.12, s * 0.03, s * 0.34);
    ctx.fillRect(s * 0.485, s * 0.62, s * 0.03, s * 0.28);
  });

  // 5. Grass with organic muted tones and patches of dirt
  textures.grass = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(505);
    ctx.fillStyle = '#7e8677';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 16; i++) {
      const x = rng() * s;
      const y = rng() * s;
      const rad = 14 + rng() * 34;
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(116, 102, 84, 0.44)');
      g.addColorStop(1, 'rgba(116, 102, 84, 0.0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
      const v = 112 + Math.floor((rng() - 0.5) * 40);
      ctx.fillStyle = `rgba(${v - 6},${v + 8},${v - 10},0.48)`;
      ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 3, 2 + rng() * 4);
    }
  });

  // 6. Damp dirt
  textures.dirt = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(606);
    ctx.fillStyle = '#82776b';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2000; i++) {
      const v = 118 + Math.floor((rng() - 0.5) * 44);
      ctx.fillStyle = `rgb(${v + 8},${v},${v - 8})`;
      ctx.fillRect(rng() * s, rng() * s, 2 + rng() * 3, 2 + rng() * 3);
    }
  });

  // 7. Brushed weathered metal
  textures.metal = makeCanvasTexture(size, (ctx, s) => {
    const rng = seededRand(707);
    ctx.fillStyle = '#868d94';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const v = 126 + Math.floor((rng() - 0.5) * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(0, y, s, 2);
    }
  });

  return textures;
}

function inferMaterialProfile(mat) {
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
      scale: 0.14,
      detailStrength: 0.32,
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
      scale: 0.35,
      detailStrength: 0.28,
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
      scale: 0.22,
      detailStrength: 0.36,
      aoStrength: 0.42,
      roughness: 0.9,
      metalness: 0.03,
    };
  }

  if (name.includes('brick') || name.includes('hostel')) {
    return {
      surface: 'brick',
      scale: 0.28,
      detailStrength: 0.34,
      aoStrength: 0.38,
      roughness: 0.9,
      metalness: 0.02,
    };
  }

  return {
    surface: mat.vertexColors ? 'plaster' : 'concrete',
    scale: 0.18,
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
export function createMaterialSystem() {
  const matCfg = VISUAL_CONFIG.materials;
  const textures = createProceduralTextures(matCfg.textureSize);
  const fallbackTex = createFallbackWhiteTexture();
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
    uW13WindowFlickerCutoff: { value: 1.0 - THREE.MathUtils.clamp(matCfg.windowFlickerRatio, 0, 1) },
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
    } = options;

    const surfaceTex = surface && textures[surface] ? textures[surface] : null;
    const roadRoughPatch = Boolean(isRoad && material.isMeshStandardMaterial);
    const cacheKey = `w13_v2_${surfaceTex ? 't' : 'n'}_${roadRoughPatch ? 'r' : 'x'}_${windowMode ? 'w' : 'x'}_${windSway ? 's' : 'x'}_${applyWallAo ? 'a' : 'x'}`;

    const prevCompile = material.onBeforeCompile;
    material.customProgramCacheKey = () => cacheKey;

    material.onBeforeCompile = (shader, renderer) => {
      if (typeof prevCompile === 'function') {
        prevCompile(shader, renderer);
      }

      Object.assign(shader.uniforms, sharedUniforms);
      shader.uniforms.uW13SurfaceMap = { value: surfaceTex || fallbackTex };
      shader.uniforms.uW13HasSurfaceMap = { value: surfaceTex ? 1.0 : 0.0 };
      shader.uniforms.uW13SurfaceScale = { value: scale };
      shader.uniforms.uW13DetailStrength = { value: detailStrength };
      shader.uniforms.uW13LocalAoStrength = { value: aoStrength };
      shader.uniforms.uW13IsRoad = { value: isRoad ? 1.0 : 0.0 };
      shader.uniforms.uW13WindowMode = { value: windowMode ? 1.0 : 0.0 };
      shader.uniforms.uW13ApplyWallAo = { value: applyWallAo ? 1.0 : 0.0 };
      shader.uniforms.uW13SwayStartY = { value: swayStartY };
      shader.uniforms.uW13SwayEndY = { value: swayEndY };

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
        uniform sampler2D uW13SurfaceMap;
        uniform float uW13SurfaceScale;
        uniform float uW13DetailStrength;
        uniform float uW13IsRoad;
        uniform float uW13RoadWetness;
        uniform float uW13WindowMode;
        uniform float uW13WindowEmissive;
        uniform float uW13WindowLitCutoff;
        uniform float uW13WindowFlickerCutoff;
        uniform float uW13LegacyMode;
        varying vec3 vW13WorldPos;
        varying vec3 vW13WorldNormal;

        float w13Hash3(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        vec2 w13PlanarUv(vec3 wp, vec3 wn, float sc) {
          vec3 an = abs(wn);
          if (an.y >= an.x && an.y >= an.z) return wp.xz * sc;
          if (an.x >= an.z) return wp.zy * sc;
          return wp.xy * sc;
        }
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uW13LegacyMode < 0.5) {
          if (uW13HasSurfaceMap > 0.5) {
            vec2 pUv = w13PlanarUv(vW13WorldPos, vW13WorldNormal, uW13SurfaceScale);
            vec3 texSample = texture2D(uW13SurfaceMap, pUv).rgb;
            vec3 detailMul = mix(vec3(1.0), texSample * 1.48, uW13DetailStrength);
            diffuseColor.rgb *= detailMul;
          }
          if (uW13ApplyWallAo > 0.5) {
            float wallMask = 1.0 - smoothstep(0.55, 0.85, abs(vW13WorldNormal.y));
            float hAo = smoothstep(0.0, max(0.05, uW13AoHeight), max(0.0, vW13WorldPos.y));
            float aoFactor = mix(1.0 - uW13LocalAoStrength * wallMask, 1.0, hAo);
            diffuseColor.rgb *= aoFactor;
          }
          if (uW13IsRoad > 0.5) {
            float wetPatch = sin(vW13WorldPos.x * 0.14) * cos(vW13WorldPos.z * 0.17) * 0.5 + 0.5;
            float wetMask = smoothstep(0.42, 0.78, wetPatch) * uW13RoadWetness;
            diffuseColor.rgb *= mix(1.0, 0.74, wetMask);
          }
        }
        `,
      );

      if (roadRoughPatch) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          if (uW13LegacyMode < 0.5) {
            float wetPatchR = sin(vW13WorldPos.x * 0.14) * cos(vW13WorldPos.z * 0.17) * 0.5 + 0.5;
            float wetMaskR = smoothstep(0.42, 0.78, wetPatchR) * uW13RoadWetness;
            roughnessFactor = mix(roughnessFactor, 0.17, wetMaskR);
          }
          `,
        );
      }

      if (windowMode) {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          if (uW13LegacyMode < 0.5 && uW13NightFactor > 0.02) {
            vec3 winCell = floor(vW13WorldPos * vec3(0.42, 0.34, 0.42));
            float wRnd = w13Hash3(winCell);
            if (wRnd > uW13WindowLitCutoff) {
              float warmVar = fract(wRnd * 23.7);
              vec3 warmCol = mix(vec3(1.0, 0.66, 0.30), vec3(0.84, 0.88, 0.74), warmVar * 0.45);
              float flicker = 1.0;
              if (wRnd > uW13WindowFlickerCutoff) {
                float fWave = sin(uW13Time * (9.5 + warmVar * 12.0) + wRnd * 40.0);
                float fDrop = sin(uW13Time * 2.1 + wRnd * 19.0);
                flicker = mix(0.22, 1.0, step(-0.35, fWave * fDrop));
              }
              float paneGrad = 0.65 + 0.35 * fract(vW13WorldPos.y * 0.34);
              totalEmissiveRadiance += warmCol * (0.45 + 0.55 * warmVar) * paneGrad * flicker * uW13WindowEmissive * uW13NightFactor;
            }
          }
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
            float distMist = 1.0 - exp(-vFogDepth * uW13HeightFogDensity);
            float groundMist = clamp(hFall * distMist * 0.78, 0.0, 0.86);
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
        groundRes.groundMat.roughness = 0.94;
        patchMaterial(groundRes.groundMat, {
          surface: 'grass',
          scale: 0.085,
          detailStrength: 0.42,
          applyWallAo: false,
        });
      }
      if (groundRes.groundsMat) {
        groundRes.groundsMat.roughness = 0.92;
        patchMaterial(groundRes.groundsMat, {
          surface: 'grass',
          scale: 0.11,
          detailStrength: 0.36,
          applyWallAo: false,
        });
      }
      if (groundRes.roadMat) {
        groundRes.roadMat.roughness = 0.84;
        groundRes.roadMat.metalness = 0.08;
        patchMaterial(groundRes.roadMat, {
          surface: 'asphalt',
          scale: 0.16,
          detailStrength: 0.45,
          isRoad: true,
          applyWallAo: false,
        });
      }
      if (groundRes.footpathMat) {
        groundRes.footpathMat.roughness = 0.88;
        patchMaterial(groundRes.footpathMat, {
          surface: 'concrete',
          scale: 0.28,
          detailStrength: 0.38,
          applyWallAo: false,
        });
      }
      if (Array.isArray(groundRes.trackedMaterials)) {
        for (let i = 0; i < groundRes.trackedMaterials.length; i++) {
          const m = groundRes.trackedMaterials[i];
          if (!patchedMaterials.has(m)) {
            patchMaterial(m, {
              surface: 'dirt',
              scale: 0.15,
              detailStrength: 0.35,
              applyWallAo: false,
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
          applyWallAo: !profile.windowMode,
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

  function syncEnvironment({ isNight, fogColor, fogDensity }) {
    sharedUniforms.uW13NightFactor.value = isNight ? 1.0 : 0.0;
    if (fogColor) {
      sharedUniforms.uW13HeightFogColor.value.copy(fogColor);
    }
    if (!VISUAL_CONFIG.fog.enabled) {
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
    Object.values(textures).forEach((t) => t.dispose());
    fallbackTex.dispose();
    patchedMaterials.clear();
  }

  return {
    textures,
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
