import * as THREE from 'three';
import { VISUAL_CONFIG } from '../world/config.js';

function createFullscreenTriangleGeometry() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return geo;
}

function getBestRenderTargetType(renderer) {
  const isWebGL2 = renderer.capabilities?.isWebGL2;
  const hasHalfFloat =
    isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_float') ||
      renderer.extensions.has('EXT_color_buffer_half_float'));
  return hasHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
}

export function createPostProcessor(renderer, rawRender) {
  const cfg = VISUAL_CONFIG.post;
  const fsGeo = createFullscreenTriangleGeometry();
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const rtType = getBestRenderTargetType(renderer);
  const rtParams = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: true,
    stencilBuffer: false,
  };
  const bloomRtParams = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: rtType,
    depthBuffer: false,
    stencilBuffer: false,
  };

  const _drawSize = new THREE.Vector2();
  renderer.getDrawingBufferSize(_drawSize);
  let width = Math.max(2, _drawSize.x);
  let height = Math.max(2, _drawSize.y);
  let bloomScale = 0.25;

  const sceneRT = new THREE.WebGLRenderTarget(width, height, rtParams);
  const bloomRT_A = new THREE.WebGLRenderTarget(
    Math.max(2, Math.floor(width * bloomScale)),
    Math.max(2, Math.floor(height * bloomScale)),
    bloomRtParams,
  );
  const bloomRT_B = new THREE.WebGLRenderTarget(
    Math.max(2, Math.floor(width * bloomScale)),
    Math.max(2, Math.floor(height * bloomScale)),
    bloomRtParams,
  );

  // Pass 1: Selective bright-extract (emissives & bright flashlight hotspot only)
  const brightMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: sceneRT.texture },
      uThreshold: { value: cfg.bloomThreshold },
      uSoftKnee: { value: cfg.bloomSoftKnee },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uThreshold;
      uniform float uSoftKnee;
      varying vec2 vUv;
      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;
        float br = max(col.r, max(col.g, col.b));
        float knee = uThreshold * uSoftKnee + 0.0001;
        float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
        soft = (soft * soft) / (4.0 * knee);
        float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
        gl_FragColor = vec4(col * max(0.0, contrib), 1.0);
      }
    `,
  });

  // Pass 2 & 3: Separable 5-tap linear-filtered Gaussian blur
  const blurMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tDiffuse: { value: null },
      uTexelStep: { value: new THREE.Vector2(1 / width, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uTexelStep;
      varying vec2 vUv;
      void main() {
        vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.22702703;
        sum += texture2D(tDiffuse, vUv + uTexelStep * 1.38461538).rgb * 0.31621622;
        sum += texture2D(tDiffuse, vUv - uTexelStep * 1.38461538).rgb * 0.31621622;
        sum += texture2D(tDiffuse, vUv + uTexelStep * 3.23076923).rgb * 0.07027027;
        sum += texture2D(tDiffuse, vUv - uTexelStep * 3.23076923).rgb * 0.07027027;
        gl_FragColor = vec4(sum, 1.0);
      }
    `,
  });

  // Pass 4: Final composite (Bloom + ACES Tone Map + Grade + Vignette + Film Grain + Presence CA)
  const compositeUniforms = {
    tDiffuse: { value: sceneRT.texture },
    tBloom: { value: bloomRT_A.texture },
    uBloomStrength: { value: cfg.bloomStrengthDay },
    uExposure: { value: 1.0 },
    uNightFactor: { value: 0.0 },
    uVignetteStrength: { value: cfg.vignetteStrengthDay },
    uVignetteSoftness: { value: cfg.vignetteSoftness },
    uGrainStrength: { value: cfg.grainStrengthDay },
    uDesaturation: { value: cfg.desaturationDay },
    uShadowTeal: { value: new THREE.Vector3(...cfg.shadowTealTint) },
    uChromatic: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: compositeUniforms,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform sampler2D tBloom;
      uniform float uBloomStrength;
      uniform float uExposure;
      uniform float uNightFactor;
      uniform float uVignetteStrength;
      uniform float uVignetteSoftness;
      uniform float uGrainStrength;
      uniform float uDesaturation;
      uniform vec3 uShadowTeal;
      uniform float uChromatic;
      uniform float uTime;
      varying vec2 vUv;

      vec3 acesToneMap(vec3 x) {
        const float a = 2.51;
        const float b = 0.03;
        const float c = 2.43;
        const float d = 0.59;
        const float e = 0.14;
        return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
      }

      float fastGrain(vec2 uv, float t) {
        vec2 p = uv * vec2(420.0, 260.0) + vec2(fract(t * 17.3) * 91.0, fract(t * 23.7) * 53.0);
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      }

      void main() {
        vec3 col;
        if (uChromatic > 0.0001) {
          vec2 dir = vUv - 0.5;
          vec2 shift = dir * uChromatic;
          col.r = texture2D(tDiffuse, vUv + shift).r;
          col.g = texture2D(tDiffuse, vUv).g;
          col.b = texture2D(tDiffuse, vUv - shift).b;
        } else {
          col = texture2D(tDiffuse, vUv).rgb;
        }

        if (uBloomStrength > 0.001) {
          col += texture2D(tBloom, vUv).rgb * uBloomStrength;
        }

        col = acesToneMap(col * uExposure);

        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float midMask = 1.0 - smoothstep(0.55, 0.95, luma);
        col = mix(col, vec3(luma), uDesaturation * midMask);

        float shadowMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
        col += uShadowTeal * shadowMask * mix(0.22, 1.0, uNightFactor);

        vec2 distUv = (vUv - 0.5) * vec2(1.22, 1.0);
        float vig = smoothstep(0.32, 0.32 + uVignetteSoftness, length(distUv));
        col *= 1.0 - vig * uVignetteStrength;

        if (uGrainStrength > 0.0001) {
          col += fastGrain(vUv, uTime) * uGrainStrength;
        }

        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const brightMesh = new THREE.Mesh(fsGeo, brightMat);
  brightMesh.frustumCulled = false;
  const brightScene = new THREE.Scene();
  brightScene.add(brightMesh);

  const blurMesh = new THREE.Mesh(fsGeo, blurMat);
  blurMesh.frustumCulled = false;
  const blurScene = new THREE.Scene();
  blurScene.add(blurMesh);

  const compositeMesh = new THREE.Mesh(fsGeo, compositeMat);
  compositeMesh.frustumCulled = false;
  const compositeScene = new THREE.Scene();
  compositeScene.add(compositeMesh);

  let enabled = Boolean(cfg.enabled);
  let bloomEnabled = true;
  let grainEnabled = true;
  let legacyMode = false;
  let isNightMode = false;
  let presenceProximity = 0;

  const stats = {
    sceneDrawCalls: 0,
    sceneTriangles: 0,
    postPasses: 0,
    totalDrawCalls: 0,
  };

  function syncStyleUniforms() {
    compositeUniforms.uNightFactor.value = isNightMode ? 1.0 : 0.0;
    compositeUniforms.uBloomStrength.value = bloomEnabled
      ? isNightMode
        ? cfg.bloomStrengthNight
        : cfg.bloomStrengthDay
      : 0.0;
    compositeUniforms.uVignetteStrength.value = isNightMode
      ? cfg.vignetteStrengthNight
      : cfg.vignetteStrengthDay;
    compositeUniforms.uGrainStrength.value = grainEnabled
      ? isNightMode
        ? cfg.grainStrengthNight
        : cfg.grainStrengthDay
      : 0.0;
    compositeUniforms.uDesaturation.value = isNightMode
      ? cfg.desaturationNight
      : cfg.desaturationDay;
    compositeUniforms.uChromatic.value = presenceProximity * cfg.chromaticAberrationMax;
  }

  function resize() {
    renderer.getDrawingBufferSize(_drawSize);
    const nextW = Math.max(2, _drawSize.x);
    const nextH = Math.max(2, _drawSize.y);
    if (nextW === width && nextH === height) return;
    width = nextW;
    height = nextH;
    sceneRT.setSize(width, height);
    bloomRT_A.setSize(
      Math.max(2, Math.floor(width * bloomScale)),
      Math.max(2, Math.floor(height * bloomScale)),
    );
    bloomRT_B.setSize(
      Math.max(2, Math.floor(width * bloomScale)),
      Math.max(2, Math.floor(height * bloomScale)),
    );
  }

  function setVisualTier(tier) {
    enabled = Boolean(cfg.enabled && tier.postProcessing);
    bloomEnabled = Boolean(tier.bloom);
    grainEnabled = Boolean(tier.grain);
    const nextScale = tier.bloomScale || 0.25;
    if (Math.abs(nextScale - bloomScale) > 0.01) {
      bloomScale = nextScale;
      bloomRT_A.setSize(
        Math.max(2, Math.floor(width * bloomScale)),
        Math.max(2, Math.floor(height * bloomScale)),
      );
      bloomRT_B.setSize(
        Math.max(2, Math.floor(width * bloomScale)),
        Math.max(2, Math.floor(height * bloomScale)),
      );
    }
    syncStyleUniforms();
  }

  function setEnvironmentMode(isNight) {
    isNightMode = Boolean(isNight);
    syncStyleUniforms();
  }

  function setPresenceProximity(amount) {
    presenceProximity = THREE.MathUtils.clamp(Number(amount) || 0, 0, 1);
    compositeUniforms.uChromatic.value = presenceProximity * cfg.chromaticAberrationMax;
  }

  function setLegacyMode(isLegacy) {
    legacyMode = Boolean(isLegacy);
  }

  function render(scene, camera, elapsed = 0) {
    resize();

    const prevAutoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();

    if (!enabled || legacyMode) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setRenderTarget(null);
      rawRender(scene, camera);
      stats.sceneDrawCalls = renderer.info.render.calls;
      stats.sceneTriangles = renderer.info.render.triangles;
      stats.postPasses = 0;
      stats.totalDrawCalls = stats.sceneDrawCalls;
      renderer.info.autoReset = prevAutoReset;
      return stats;
    }

    const savedExposure = renderer.toneMappingExposure;
    compositeUniforms.uExposure.value = savedExposure;
    compositeUniforms.uTime.value = elapsed;

    // 1. Render main 3D scene in linear space
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(sceneRT);
    rawRender(scene, camera);
    stats.sceneDrawCalls = renderer.info.render.calls;
    stats.sceneTriangles = renderer.info.render.triangles;

    let passes = 1;

    // 2. Selective bloom (extract -> H blur -> V blur)
    if (bloomEnabled && compositeUniforms.uBloomStrength.value > 0.001) {
      renderer.setRenderTarget(bloomRT_A);
      rawRender(brightScene, fsCam);

      blurMat.uniforms.tDiffuse.value = bloomRT_A.texture;
      blurMat.uniforms.uTexelStep.value.set(1 / bloomRT_A.width, 0);
      renderer.setRenderTarget(bloomRT_B);
      rawRender(blurScene, fsCam);

      blurMat.uniforms.tDiffuse.value = bloomRT_B.texture;
      blurMat.uniforms.uTexelStep.value.set(0, 1 / bloomRT_B.height);
      renderer.setRenderTarget(bloomRT_A);
      rawRender(blurScene, fsCam);
      passes += 3;
    }

    // 3. Final composite to default framebuffer
    renderer.setRenderTarget(null);
    rawRender(compositeScene, fsCam);

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = savedExposure;

    stats.postPasses = passes;
    stats.totalDrawCalls = stats.sceneDrawCalls + passes;
    renderer.info.autoReset = prevAutoReset;
    return stats;
  }

  function getRenderStats() {
    return stats;
  }

  function dispose() {
    sceneRT.dispose();
    bloomRT_A.dispose();
    bloomRT_B.dispose();
    fsGeo.dispose();
    brightMat.dispose();
    blurMat.dispose();
    compositeMat.dispose();
  }

  syncStyleUniforms();

  return {
    render,
    resize,
    setVisualTier,
    setEnvironmentMode,
    setPresenceProximity,
    setLegacyMode,
    getRenderStats,
    dispose,
  };
}
