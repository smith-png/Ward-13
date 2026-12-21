import * as THREE from 'three';

const QUALITY_CONFIG = {
  low: { particles: 800, filaments: 24, segmentsPerFilament: 7 },
  medium: { particles: 1500, filaments: 32, segmentsPerFilament: 9 },
  high: { particles: 2500, filaments: 40, segmentsPerFilament: 10 },
};

const PHASE_NAMES = ['swirl', 'bloom', 'disc', 'dissolve'];
const PHASE_DURATION = 4.8; // seconds per phase in auto mode
const TRANSITION_FRACTION = 0.28; // smooth morph window at end of each phase

const _tempVec = new THREE.Vector3();

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function createRadialGlowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 225, 245, 0.72)');
  grad.addColorStop(0.18, 'rgba(255, 110, 195, 0.44)');
  grad.addColorStop(0.45, 'rgba(210, 75, 235, 0.16)');
  grad.addColorStop(0.75, 'rgba(170, 45, 210, 0.04)');
  grad.addColorStop(1.0, 'rgba(140, 20, 180, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildFilamentFrame(count) {
  const frames = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);

  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const radius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;

    const dir = new THREE.Vector3(
      Math.cos(theta) * radius,
      y,
      Math.sin(theta) * radius,
    ).normalize();

    const ref = Math.abs(dir.y) > 0.92 ? altUp : up;
    const perp = new THREE.Vector3().crossVectors(dir, ref).normalize();

    frames.push({
      dir,
      perp,
      azimuth: (i / count) * Math.PI * 2,
      seed: ((i * 73.137) % 1 + 1) % 1,
    });
  }
  return frames;
}

function buildParticleGeometry(particleCount, filamentCount) {
  const frames = buildFilamentFrame(filamentCount);
  const geometry = new THREE.BufferGeometry();

  const positions = new Float32Array(particleCount * 3);
  const aDir = new Float32Array(particleCount * 3);
  const aPerp = new Float32Array(particleCount * 3);
  const aParam = new Float32Array(particleCount * 4); // x: t, y: speed, z: size, w: role (0=core, 1=filament, 2=flake)
  const aSeed = new Float32Array(particleCount * 4);

  const coreCount = Math.min(21, Math.max(12, Math.floor(particleCount * 0.015)));
  const flakeStart = Math.floor(particleCount * 0.8);

  // Deterministic pseudo-random helper so quality switches look consistent
  let rngState = 133791;
  const rand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;
    const i4 = i * 4;

    if (i < coreCount) {
      // 3 bright central glowing nodes (multiple overlapping soft particles per node)
      const nodeIdx = i % 3;
      const angle = (nodeIdx / 3) * Math.PI * 2;
      const dirX = Math.cos(angle);
      const dirY = (nodeIdx - 1) * 0.45;
      const dirZ = Math.sin(angle);
      const len = Math.hypot(dirX, dirY, dirZ) || 1;

      aDir[i3] = dirX / len;
      aDir[i3 + 1] = dirY / len;
      aDir[i3 + 2] = dirZ / len;

      aPerp[i3] = -dirZ / len;
      aPerp[i3 + 1] = 0.2;
      aPerp[i3 + 2] = dirX / len;

      aParam[i4] = nodeIdx / 3;
      aParam[i4 + 1] = 0.3 + rand() * 0.25;
      aParam[i4 + 2] = 2.6 + rand() * 1.4; // larger white-hot core glow
      aParam[i4 + 3] = 0.0; // core role
    } else if (i < flakeStart) {
      // Streaming particles along curved filaments + dotted tip streaks
      const fIdx = (i - coreCount) % filamentCount;
      const frame = frames[fIdx];

      // Slight radial scatter around the filament spine
      const jitterScale = 0.065;
      const dx = frame.dir.x + (rand() - 0.5) * jitterScale;
      const dy = frame.dir.y + (rand() - 0.5) * jitterScale;
      const dz = frame.dir.z + (rand() - 0.5) * jitterScale;
      const dLen = Math.hypot(dx, dy, dz) || 1;

      aDir[i3] = dx / dLen;
      aDir[i3 + 1] = dy / dLen;
      aDir[i3 + 2] = dz / dLen;

      aPerp[i3] = frame.perp.x;
      aPerp[i3 + 1] = frame.perp.y;
      aPerp[i3 + 2] = frame.perp.z;

      // Bias slightly toward outer half for crisp dotted tip trails
      const tBase = rand();
      const isTipBead = tBase > 0.7;
      aParam[i4] = tBase;
      aParam[i4 + 1] = 0.22 + (fIdx % 5) * 0.025 + rand() * 0.06;
      aParam[i4 + 2] = isTipBead ? 0.55 + rand() * 0.45 : 0.85 + rand() * 0.85;
      aParam[i4 + 3] = 1.0; // filament stream role
    } else {
      // Outer drifting sparkle / dissolve petal flakes
      const u = rand() * 2 - 1;
      const phi = rand() * Math.PI * 2;
      const rXZ = Math.sqrt(Math.max(0, 1 - u * u));

      aDir[i3] = Math.cos(phi) * rXZ;
      aDir[i3 + 1] = u;
      aDir[i3 + 2] = Math.sin(phi) * rXZ;

      aPerp[i3] = -Math.sin(phi);
      aPerp[i3 + 1] = rand() - 0.5;
      aPerp[i3 + 2] = Math.cos(phi);

      aParam[i4] = 0.25 + rand() * 0.75;
      aParam[i4 + 1] = 0.12 + rand() * 0.16;
      aParam[i4 + 2] = 0.65 + rand() * 0.9;
      aParam[i4 + 3] = 2.0; // outer flake role
    }

    aSeed[i4] = rand();
    aSeed[i4 + 1] = rand();
    aSeed[i4 + 2] = rand();
    aSeed[i4 + 3] = rand();

    // Base bounding positions (approximate max extent for frustum culling)
    positions[i3] = aDir[i3] * 0.5;
    positions[i3 + 1] = aDir[i3 + 1] * 0.5;
    positions[i3 + 2] = aDir[i3 + 2] * 0.5;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(aDir, 3));
  geometry.setAttribute('aPerp', new THREE.BufferAttribute(aPerp, 3));
  geometry.setAttribute('aParam', new THREE.BufferAttribute(aParam, 4));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.8);

  return geometry;
}

function buildFilamentLineGeometry(filamentCount, segmentsPerFilament) {
  const frames = buildFilamentFrame(filamentCount);
  const vertexCount = filamentCount * segmentsPerFilament * 2;

  const positions = new Float32Array(vertexCount * 3);
  const aDir = new Float32Array(vertexCount * 3);
  const aPerp = new Float32Array(vertexCount * 3);
  const aParam = new Float32Array(vertexCount * 4);
  const aSeed = new Float32Array(vertexCount * 4);

  let v = 0;
  for (let f = 0; f < filamentCount; f++) {
    const frame = frames[f];
    for (let s = 0; s < segmentsPerFilament; s++) {
      const t0 = (s / segmentsPerFilament) * 0.86;
      const t1 = ((s + 1) / segmentsPerFilament) * 0.86;

      for (let end = 0; end < 2; end++) {
        const t = end === 0 ? t0 : t1;
        const v3 = v * 3;
        const v4 = v * 4;

        positions[v3] = frame.dir.x * t * 0.6;
        positions[v3 + 1] = frame.dir.y * t * 0.6;
        positions[v3 + 2] = frame.dir.z * t * 0.6;

        aDir[v3] = frame.dir.x;
        aDir[v3 + 1] = frame.dir.y;
        aDir[v3 + 2] = frame.dir.z;

        aPerp[v3] = frame.perp.x;
        aPerp[v3 + 1] = frame.perp.y;
        aPerp[v3 + 2] = frame.perp.z;

        aParam[v4] = t;
        aParam[v4 + 1] = 0.25;
        aParam[v4 + 2] = 1.0 - t;
        aParam[v4 + 3] = 1.0;

        aSeed[v4] = frame.seed;
        aSeed[v4 + 1] = (f * 0.37) % 1;
        aSeed[v4 + 2] = (f * 0.61) % 1;
        aSeed[v4 + 3] = (f * 0.19) % 1;

        v++;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aDir', new THREE.BufferAttribute(aDir, 3));
  geometry.setAttribute('aPerp', new THREE.BufferAttribute(aPerp, 3));
  geometry.setAttribute('aParam', new THREE.BufferAttribute(aParam, 4));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1.8);

  return geometry;
}

const SHARED_MORPH_GLSL = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uScale;
  uniform float uDissolvePulse;
  uniform vec4 uPhaseWeights; // x=swirl, y=bloom, z=disc, w=dissolve

  vec3 computeOrbMorphPos(
    vec3 dir,
    vec3 perp,
    float t,
    float role,
    vec4 seed,
    out float outAlphaScale,
    out float outCoreBoost
  ) {
    float tTime = uTime * uSpeed;
    outAlphaScale = 1.0;
    outCoreBoost = 0.0;

    // Core nodes: 3 tight orbiting bright clusters at centre
    if (role < 0.5) {
      float nodeAngle = t * 6.283185 + tTime * 0.85;
      float wobble = sin(tTime * 1.9 + seed.x * 6.283185) * 0.018;
      vec3 corePos = vec3(
        cos(nodeAngle) * (0.048 + wobble),
        sin(tTime * 1.3 + nodeAngle) * 0.032 + (seed.y - 0.5) * 0.02,
        sin(nodeAngle) * (0.048 - wobble)
      );
      // Shrink and scatter slightly during dissolve
      float dissolveWeight = uPhaseWeights.w;
      corePos += dir * dissolveWeight * uDissolvePulse * 0.16;
      outCoreBoost = 1.0;
      outAlphaScale = mix(1.0, 0.25, dissolveWeight * uDissolvePulse);
      return corePos * uScale;
    }

    // 1. SWIRL: rotating crescent / vortex arc
    float crescentTheta = (seed.y - 0.5) * 3.55 + t * 2.35 + tTime * 0.92;
    float swirlRadius = mix(0.14, 0.72, pow(t, 0.85)) + (seed.z - 0.5) * 0.11;
    float arcRibbon = (dir.y * 0.22 + (seed.w - 0.5) * 0.08) * (1.0 - 0.35 * t);
    vec3 pSwirl = vec3(
      cos(crescentTheta) * swirlRadius,
      arcRibbon + sin(crescentTheta * 2.0 - tTime * 1.3) * 0.085,
      sin(crescentTheta) * swirlRadius
    );
    // Tilt vortex plane organically
    float tilt = 0.38;
    float sy = pSwirl.y * cos(tilt) - pSwirl.z * sin(tilt);
    float sz = pSwirl.y * sin(tilt) + pSwirl.z * cos(tilt);
    pSwirl.y = sy;
    pSwirl.z = sz;

    // 2. BLOOM: flower-like jellyfish / dandelion burst of curved filaments
    float bloomR = 0.04 + pow(t, 0.92) * 0.82;
    vec3 bloomDir = normalize(dir + vec3(0.0, 0.26 * (1.0 - t), 0.0));
    float sway = sin(tTime * 1.55 + seed.x * 6.283185 + t * 3.14159) * 0.055 * t;
    vec3 curveBend = perp * (sin(t * 3.4 + seed.z * 6.283185) * 0.21 * t + sway);
    vec3 pBloom = bloomDir * bloomR + curveBend;
    pBloom.y -= pow(t, 1.85) * 0.23;

    // 3. DISC: flatter wave / disc spreading sideways
    vec2 xz = vec2(dir.x, dir.z);
    float xzLen = length(xz);
    vec2 radialXZ = xzLen > 0.001 ? xz / xzLen : vec2(1.0, 0.0);
    float discRot = tTime * 0.48 + t * 0.65;
    float cR = cos(discRot);
    float sR = sin(discRot);
    vec2 rotXZ = vec2(
      radialXZ.x * cR - radialXZ.y * sR,
      radialXZ.x * sR + radialXZ.y * cR
    );
    float discR = 0.06 + pow(t, 0.85) * 0.96;
    float waveY = sin(discR * 9.5 - tTime * 2.8 + seed.y * 1.6) * 0.085 * (0.25 + 0.75 * t);
    waveY += dir.y * 0.075 * (1.0 - 0.65 * t);
    vec3 pDisc = vec3(rotXZ.x * discR, waveY, rotXZ.y * discR);

    // 4. DISSOLVE: breaks into scattered tiny petal-like flakes drifting & fading out
    float dProg = uDissolvePulse; // 0 -> 1 -> 0 across dissolve cycle
    float scatterR = 0.16 + pow(t, 0.8) * 0.68 + dProg * (0.42 + seed.z * 0.55);
    vec3 drift = vec3(
      sin(tTime * 1.1 + seed.y * 12.0) * 0.16 * dProg,
      dProg * (0.22 + seed.w * 0.34) + cos(tTime * 0.9 + seed.x * 10.0) * 0.08,
      cos(tTime * 1.0 + seed.z * 12.0) * 0.16 * dProg
    );
    vec3 pDissolve = dir * scatterR + drift;

    // Blend the 4 shapes
    vec3 pos =
      pSwirl * uPhaseWeights.x +
      pBloom * uPhaseWeights.y +
      pDisc * uPhaseWeights.z +
      pDissolve * uPhaseWeights.w;

    // Outer flakes sit slightly looser
    if (role > 1.5) {
      pos *= 1.14 + 0.08 * sin(tTime * 1.4 + seed.w * 6.283185);
      outAlphaScale *= 0.78;
    }

    // Dotted tip taper & dissolve fade
    float tipFade = 1.0 - smoothstep(0.76, 1.0, t) * 0.55;
    float dissolveFade = 1.0 - uPhaseWeights.w * smoothstep(0.25, 0.92, dProg) * 0.86;
    outAlphaScale *= tipFade * dissolveFade;
    outCoreBoost = (1.0 - smoothstep(0.0, 0.28, t)) * 0.45 * (1.0 - uPhaseWeights.w * 0.7);

    // Gentle floating mid-air drift
    pos.y += sin(tTime * 0.82) * 0.05;
    pos.x += cos(tTime * 0.53) * 0.028;

    return pos * uScale;
  }
`;

function createParticleMaterial(primaryColor, secondaryColor, pixelRatio) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 1.0 },
      uScale: { value: 1.0 },
      uIntensity: { value: 1.0 },
      uDissolvePulse: { value: 0.0 },
      uPhaseWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
      uColorPrimary: { value: new THREE.Color(primaryColor) },
      uColorSecondary: { value: new THREE.Color(secondaryColor) },
      uPointSizeScale: { value: 26.0 * pixelRatio },
      uFogInfluence: { value: 0.0 },
      uFogColor: { value: new THREE.Color(0x0d1522) },
      uFogDensity: { value: 0.075 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute vec3 aPerp;
      attribute vec4 aParam;
      attribute vec4 aSeed;

      uniform float uPointSizeScale;
      uniform float uIntensity;

      varying float vAlpha;
      varying float vCore;
      varying float vColorMix;
      varying float vPetalMix;
      varying float vSeed;
      varying float vViewDist;

      ${SHARED_MORPH_GLSL}

      void main() {
        float role = aParam.w;
        float t = aParam.x;
        // Core nodes stay anchored; filament/flake particles stream outward continuously
        if (role > 0.5) {
          t = fract(aParam.x + uTime * uSpeed * aParam.y + aSeed.x);
        }

        float alphaScale;
        float coreBoost;
        vec3 morphed = computeOrbMorphPos(aDir, aPerp, t, role, aSeed, alphaScale, coreBoost);

        vec4 mvPosition = modelViewMatrix * vec4(morphed, 1.0);
        vViewDist = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;

        // Tip beads get crisp dotted sparkle pulse
        float tipSpark = 1.0 + 0.35 * sin(uTime * uSpeed * 5.0 + aSeed.y * 24.0) * smoothstep(0.65, 0.95, t);
        float sizeMul = aParam.z * uScale * tipSpark;
        // Slightly shrink tips and flakes
        if (role > 0.5) {
          sizeMul *= mix(1.05, 0.52, smoothstep(0.65, 1.0, t));
        }

        gl_PointSize = clamp((uPointSizeScale * sizeMul) / max(0.35, -mvPosition.z), 1.5, 68.0);

        vAlpha = alphaScale * uIntensity;
        vCore = coreBoost;
        vColorMix = clamp(t * 0.85 + aSeed.z * 0.35 - 0.1, 0.0, 1.0);
        vPetalMix = uPhaseWeights.w * step(0.42, aSeed.w);
        vSeed = aSeed.y;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;
      uniform float uFogInfluence;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying float vAlpha;
      varying float vCore;
      varying float vColorMix;
      varying float vPetalMix;
      varying float vSeed;
      varying float vViewDist;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);

        // Subtle petal-flake elongation during dissolve phase
        if (vPetalMix > 0.01) {
          float ang = vSeed * 6.283185;
          float c = cos(ang);
          float s = sin(ang);
          vec2 rotUv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
          rotUv.x *= mix(1.0, 1.65, vPetalMix);
          rotUv.y *= mix(1.0, 0.82, vPetalMix);
          uv = rotUv;
        }

        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        // Soft outer halo + bright white-hot core with quick falloff
        float halo = exp(-d * d * 4.8) * (1.0 - d * d);
        float hotCore = exp(-d * d * 18.0);

        vec3 baseCol = mix(uColorPrimary, uColorSecondary, vColorMix);
        vec3 whiteHot = vec3(1.0, 0.94, 0.98);
        vec3 col = mix(baseCol, whiteHot, clamp(hotCore * 0.85 + vCore * 0.75, 0.0, 1.0));

        float alpha = (halo * 0.88 + hotCore * 0.65) * vAlpha;

        if (uFogInfluence > 0.001) {
          float fogFactor = 1.0 - exp(-pow(uFogDensity * vViewDist, 2.0));
          float atten = 1.0 - clamp(fogFactor, 0.0, 1.0) * uFogInfluence;
          alpha *= atten;
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0) * uFogInfluence * 0.45);
        }

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
}

function createFilamentMaterial(primaryColor, secondaryColor) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 1.0 },
      uScale: { value: 1.0 },
      uIntensity: { value: 1.0 },
      uDissolvePulse: { value: 0.0 },
      uPhaseWeights: { value: new THREE.Vector4(1, 0, 0, 0) },
      uColorPrimary: { value: new THREE.Color(primaryColor) },
      uColorSecondary: { value: new THREE.Color(secondaryColor) },
      uFogInfluence: { value: 0.0 },
      uFogDensity: { value: 0.075 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aDir;
      attribute vec3 aPerp;
      attribute vec4 aParam;
      attribute vec4 aSeed;

      uniform float uIntensity;

      varying float vAlpha;
      varying float vT;
      varying float vViewDist;

      ${SHARED_MORPH_GLSL}

      void main() {
        float t = aParam.x;
        float alphaScale;
        float coreBoost;
        vec3 morphed = computeOrbMorphPos(aDir, aPerp, t, 1.0, aSeed, alphaScale, coreBoost);

        vec4 mvPosition = modelViewMatrix * vec4(morphed, 1.0);
        vViewDist = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;

        // Filaments fade toward tips so dotted particle streams take over
        float alongFade = (1.0 - smoothstep(0.45, 0.86, t)) * smoothstep(0.0, 0.12, t);
        // Hide solid lines gracefully during dissolve
        float dissolveHide = 1.0 - smoothstep(0.05, 0.45, uPhaseWeights.w);
        vAlpha = alongFade * dissolveHide * uIntensity * 0.34;
        vT = t;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorPrimary;
      uniform vec3 uColorSecondary;
      uniform float uFogInfluence;
      uniform float uFogDensity;

      varying float vAlpha;
      varying float vT;
      varying float vViewDist;

      void main() {
        if (vAlpha <= 0.002) discard;
        vec3 col = mix(vec3(1.0, 0.88, 0.96), mix(uColorPrimary, uColorSecondary, vT), smoothstep(0.0, 0.55, vT));
        float alpha = vAlpha;
        if (uFogInfluence > 0.001) {
          float fogFactor = 1.0 - exp(-pow(uFogDensity * vViewDist, 2.0));
          alpha *= 1.0 - clamp(fogFactor, 0.0, 1.0) * uFogInfluence;
        }
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
}

/**
 * Creates the Floating Orb particle swarm FX asset.
 * Draw calls: 3 max (Points + LineSegments + soft additive glow Sprite).
 */
export function createOrb(options = {}) {
  const {
    color = 0xff45a8,
    secondaryColor = 0xc97bff,
    quality = 'medium',
    scale = 1.0,
    speed = 1.0,
    fogInfluence = 0.0,
    pointLight = true,
    maxDistance = 18.0,
    pixelRatio = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 1.5) : 1,
  } = options;

  let currentQuality = QUALITY_CONFIG[quality] ? quality : 'medium';
  let currentScale = scale;
  let currentSpeed = speed;
  let currentIntensity = 1.0;
  let currentFogInfluence = Math.max(0, Math.min(1, fogInfluence));
  let currentMaxDistance = maxDistance;
  let targetPhase = 'auto';
  let internalTime = 0;

  const currentWeights = new THREE.Vector4(1, 0, 0, 0);
  const desiredWeights = new THREE.Vector4(1, 0, 0, 0);

  const group = new THREE.Group();
  group.name = 'FloatingOrbFX';

  const cfg = QUALITY_CONFIG[currentQuality];
  let pointsGeo = buildParticleGeometry(cfg.particles, cfg.filaments);
  const pointsMat = createParticleMaterial(color, secondaryColor, pixelRatio);
  pointsMat.uniforms.uScale.value = currentScale;
  pointsMat.uniforms.uSpeed.value = currentSpeed;
  pointsMat.uniforms.uFogInfluence.value = currentFogInfluence;

  const pointsMesh = new THREE.Points(pointsGeo, pointsMat);
  pointsMesh.name = 'OrbParticles';
  pointsMesh.frustumCulled = true;
  group.add(pointsMesh);

  let linesGeo = buildFilamentLineGeometry(cfg.filaments, cfg.segmentsPerFilament);
  const linesMat = createFilamentMaterial(color, secondaryColor);
  linesMat.uniforms.uScale.value = currentScale;
  linesMat.uniforms.uSpeed.value = currentSpeed;
  linesMat.uniforms.uFogInfluence.value = currentFogInfluence;

  const linesMesh = new THREE.LineSegments(linesGeo, linesMat);
  linesMesh.name = 'OrbFilaments';
  linesMesh.frustumCulled = true;
  group.add(linesMesh);

  const glowTexture = createRadialGlowTexture(128);
  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.name = 'OrbGlowSprite';
  glowSprite.scale.setScalar(2.15 * currentScale);
  group.add(glowSprite);

  const orbLight = new THREE.PointLight(color, 1.15, 4.8 * currentScale, 2.0);
  orbLight.name = 'OrbPointLight';
  orbLight.visible = Boolean(pointLight);
  group.add(orbLight);

  function syncSharedUniforms(timeVal, dissolvePulse) {
    pointsMat.uniforms.uTime.value = timeVal;
    pointsMat.uniforms.uPhaseWeights.value.copy(currentWeights);
    pointsMat.uniforms.uDissolvePulse.value = dissolvePulse;

    linesMat.uniforms.uTime.value = timeVal;
    linesMat.uniforms.uPhaseWeights.value.copy(currentWeights);
    linesMat.uniforms.uDissolvePulse.value = dissolvePulse;
  }

  function isWithinDistance(playerPosition, maxDist = currentMaxDistance) {
    if (!playerPosition) return true;
    group.getWorldPosition(_tempVec);
    const dx = _tempVec.x - playerPosition.x;
    const dy = _tempVec.y - (playerPosition.y ?? _tempVec.y);
    const dz = _tempVec.z - playerPosition.z;
    return dx * dx + dy * dy + dz * dz <= maxDist * maxDist;
  }

  function update(dt, time, playerPosition = null) {
    if (!group.visible) return;
    if (playerPosition && !isWithinDistance(playerPosition, currentMaxDistance)) {
      return;
    }

    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    internalTime += safeDt;
    const t = typeof time === 'number' && targetPhase === 'auto' ? time : internalTime;

    let dissolvePulse = 0;

    if (targetPhase === 'auto') {
      const scaledT = t * currentSpeed;
      const totalCycle = PHASE_DURATION * 4;
      const cyclePos = ((scaledT % totalCycle) + totalCycle) % totalCycle;
      const phaseIdx = Math.floor(cyclePos / PHASE_DURATION);
      const localNorm = (cyclePos - phaseIdx * PHASE_DURATION) / PHASE_DURATION;

      const morphStart = 1.0 - TRANSITION_FRACTION;
      let blend = 0;
      if (localNorm > morphStart) {
        blend = smoothstep01((localNorm - morphStart) / TRANSITION_FRACTION);
      }

      const nextIdx = (phaseIdx + 1) % 4;
      desiredWeights.set(0, 0, 0, 0);
      desiredWeights.setComponent(phaseIdx, 1.0 - blend);
      desiredWeights.setComponent(nextIdx, blend);
      currentWeights.copy(desiredWeights);

      if (phaseIdx === 3) {
        dissolvePulse = Math.sin(Math.min(1, localNorm * 1.15) * Math.PI);
      } else if (nextIdx === 3) {
        dissolvePulse = blend * 0.45;
      }
    } else {
      const idx = PHASE_NAMES.indexOf(targetPhase);
      desiredWeights.set(0, 0, 0, 0);
      if (idx >= 0) desiredWeights.setComponent(idx, 1);
      const lerpAlpha = 1 - Math.exp(-safeDt * 4.5);
      currentWeights.lerp(desiredWeights, lerpAlpha);
      if (targetPhase === 'dissolve') {
        dissolvePulse = 0.5 + 0.45 * Math.sin(internalTime * currentSpeed * 1.4);
      } else {
        dissolvePulse = currentWeights.w * 0.65;
      }
    }

    syncSharedUniforms(t, dissolvePulse);

    // Subtle breathing glow sprite & point light synced to dissolve/intensity
    const breathe = 0.94 + 0.06 * Math.sin(t * currentSpeed * 2.1);
    const dissolveDim = 1.0 - currentWeights.w * dissolvePulse * 0.65;
    const activeGlow = currentIntensity * breathe * dissolveDim;

    const fogAtten = 1.0 - currentFogInfluence * 0.55;
    glowMat.opacity = 0.68 * activeGlow * fogAtten;
    glowSprite.scale.setScalar((2.05 + 0.2 * breathe) * currentScale);
    glowSprite.position.y = Math.sin(t * currentSpeed * 0.82) * 0.05 * currentScale;

    if (orbLight.visible) {
      orbLight.intensity = 1.15 * activeGlow;
      orbLight.position.copy(glowSprite.position);
    }
  }

  function setPhase(name = 'auto') {
    if (name === 'auto' || PHASE_NAMES.includes(name)) {
      targetPhase = name;
    }
  }

  function setIntensity(val) {
    currentIntensity = Math.max(0, Math.min(1, Number(val) || 0));
    pointsMat.uniforms.uIntensity.value = currentIntensity;
    linesMat.uniforms.uIntensity.value = currentIntensity;
  }

  function setFogInfluence(val) {
    currentFogInfluence = Math.max(0, Math.min(1, Number(val) || 0));
    pointsMat.uniforms.uFogInfluence.value = currentFogInfluence;
    linesMat.uniforms.uFogInfluence.value = currentFogInfluence;
  }

  function setFogParams(colorHex, density) {
    if (colorHex !== undefined) pointsMat.uniforms.uFogColor.value.set(colorHex);
    if (typeof density === 'number') {
      pointsMat.uniforms.uFogDensity.value = density;
      linesMat.uniforms.uFogDensity.value = density;
    }
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function setColors(primaryHex, secondaryHex) {
    if (primaryHex !== undefined) {
      pointsMat.uniforms.uColorPrimary.value.set(primaryHex);
      linesMat.uniforms.uColorPrimary.value.set(primaryHex);
      glowMat.color.set(primaryHex);
      orbLight.color.set(primaryHex);
    }
    if (secondaryHex !== undefined) {
      pointsMat.uniforms.uColorSecondary.value.set(secondaryHex);
      linesMat.uniforms.uColorSecondary.value.set(secondaryHex);
    }
  }

  function setQuality(tier) {
    if (!QUALITY_CONFIG[tier] || tier === currentQuality) return;
    currentQuality = tier;
    const nextCfg = QUALITY_CONFIG[tier];

    const nextPointsGeo = buildParticleGeometry(nextCfg.particles, nextCfg.filaments);
    pointsMesh.geometry = nextPointsGeo;
    pointsGeo.dispose();
    pointsGeo = nextPointsGeo;

    const nextLinesGeo = buildFilamentLineGeometry(nextCfg.filaments, nextCfg.segmentsPerFilament);
    linesMesh.geometry = nextLinesGeo;
    linesGeo.dispose();
    linesGeo = nextLinesGeo;
  }

  function setSpeed(val) {
    currentSpeed = Math.max(0.05, Number(val) || 1);
    pointsMat.uniforms.uSpeed.value = currentSpeed;
    linesMat.uniforms.uSpeed.value = currentSpeed;
  }

  function setScale(val) {
    currentScale = Math.max(0.1, Number(val) || 1);
    pointsMat.uniforms.uScale.value = currentScale;
    linesMat.uniforms.uScale.value = currentScale;
    orbLight.distance = 4.8 * currentScale;
  }

  function setPointLightEnabled(enabled) {
    orbLight.visible = Boolean(enabled);
  }

  function setMaxDistance(dist) {
    currentMaxDistance = Math.max(1, Number(dist) || 18);
  }

  function getStats() {
    const q = QUALITY_CONFIG[currentQuality];
    return {
      quality: currentQuality,
      particles: q.particles,
      filaments: q.filaments,
      drawCalls: group.visible ? 3 : 0,
      phase: targetPhase,
    };
  }

  function dispose() {
    pointsGeo.dispose();
    pointsMat.dispose();
    linesGeo.dispose();
    linesMat.dispose();
    glowTexture.dispose();
    glowMat.dispose();
  }

  // Initialize first uniform state so a single static render looks alive immediately
  syncSharedUniforms(0, 0);

  return {
    group,
    update,
    setPhase,
    setIntensity,
    setFogInfluence,
    setFogParams,
    setVisible,
    setColors,
    setQuality,
    setSpeed,
    setScale,
    setPointLightEnabled,
    setMaxDistance,
    isWithinDistance,
    getStats,
    dispose,
  };
}
