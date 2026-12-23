import * as THREE from 'three';

export function seededRand(seed) {
  let s = (Number(seed) || 1337) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePeriodicNoise(seed, gridSize) {
  const rng = seededRand(seed);
  const g = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return (u, v) => {
    const x = (((u % 1) + 1) % 1) * gridSize;
    const y = (((v % 1) + 1) % 1) * gridSize;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = g[y0 * gridSize + x0];
    const b = g[y0 * gridSize + x1];
    const c = g[y1 * gridSize + x0];
    const d = g[y1 * gridSize + x1];
    const ab = a + (b - a) * sx;
    const cd = c + (d - c) * sx;
    return ab + (cd - ab) * sy;
  };
}

function configureTexture(tex, isColor) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalAndRoughnessMaps(size, heightMap, roughMapData, normalStrength) {
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const p4 = idx * 4;

      const hL = heightMap[y * size + xm];
      const hR = heightMap[y * size + xp];
      const hD = heightMap[ym * size + x];
      const hU = heightMap[yp * size + x];

      const dx = (hL - hR) * normalStrength;
      const dy = (hD - hU) * normalStrength;
      const invLen = 1 / Math.hypot(dx, dy, 1.0);

      normalData[p4] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      normalData[p4 + 3] = 255;

      const rByte = Math.max(8, Math.min(255, Math.round(roughMapData[idx] * 255)));
      roughData[p4] = rByte;
      roughData[p4 + 1] = rByte;
      roughData[p4 + 2] = rByte;
      roughData[p4 + 3] = 255;
    }
  }

  const normalMap = configureTexture(
    new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat),
    false,
  );
  const roughnessMap = configureTexture(
    new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat),
    false,
  );
  return { normalMap, roughnessMap };
}

function buildTextureSet(size, seed, paintFn, normalStrength = 2.6) {
  const n1 = makePeriodicNoise(seed + 11, 8);
  const n2 = makePeriodicNoise(seed + 29, 24);
  const n3 = makePeriodicNoise(seed + 53, 64);
  const n4 = makePeriodicNoise(seed + 89, 128);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const pixels = imgData.data;

  const heightMap = new Float32Array(size * size);
  const roughMap = new Float32Array(size * size);
  const out = { r: 128, g: 128, b: 128, h: 0.5, rough: 0.85 };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const p4 = idx * 4;
      paintFn(u, v, n1(u, v), n2(u, v), n3(u, v), n4(u, v), out);
      pixels[p4] = Math.max(0, Math.min(255, Math.round(out.r)));
      pixels[p4 + 1] = Math.max(0, Math.min(255, Math.round(out.g)));
      pixels[p4 + 2] = Math.max(0, Math.min(255, Math.round(out.b)));
      pixels[p4 + 3] = 255;
      heightMap[idx] = out.h;
      roughMap[idx] = out.rough;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  const map = configureTexture(new THREE.CanvasTexture(canvas), true);
  const { normalMap, roughnessMap } = buildNormalAndRoughnessMaps(
    size,
    heightMap,
    roughMap,
    normalStrength,
  );
  return { map, normalMap, roughnessMap };
}

/**
 * Generates seeded 512px procedural color, normal, and roughness maps for
 * stained plaster, cracked asphalt, soil, bark, and concrete, plus rain-streak decal texture.
 */
export function createProceduralTextureLibrary(size = 512) {
  // 1. Soft weathered plaster (broad subtle tonal drift, 60% reduced contrast, no streaks/grit)
  const plaster = buildTextureSet(
    size,
    2021,
    (_u, v, a, b, _c, _d, out) => {
      const broad = a * 0.65 + b * 0.35;
      const stain = Math.max(0, (broad - 0.54) * 1.1) + (1 - v) * 0.14;
      const base = 152 + (broad - 0.5) * 13 - stain * 15;
      out.r = base + 1;
      out.g = base;
      out.b = base - 2 - stain * 2;
      out.h = broad * 0.85 - stain * 0.08;
      out.rough = THREE.MathUtils.clamp(0.86 + (0.5 - broad) * 0.08, 0.72, 0.95);
    },
    0.85,
  );

  // 2. Smooth weathered asphalt (broad soft variation, zero drawn cracks or high-freq grit)
  const asphalt = buildTextureSet(
    size,
    4041,
    (_u, _v, a, b, _c, _d, out) => {
      const broad = a * 0.65 + b * 0.35;
      const vBase = 88 + (broad - 0.5) * 12;
      out.r = vBase;
      out.g = vBase + 1;
      out.b = vBase + 3;
      out.h = broad * 0.6;
      out.rough = THREE.MathUtils.clamp(0.82 + (0.5 - broad) * 0.1, 0.68, 0.94);
    },
    0.9,
  );

  // 3. Calm soil (broad soft earth variation, zero pebble dots, 60% reduced contrast)
  const soil = buildTextureSet(
    size,
    6061,
    (_u, _v, a, b, _c, _d, out) => {
      const broad = a * 0.65 + b * 0.35;
      const r = 84 + (broad - 0.5) * 13;
      const g = 71 + (broad - 0.5) * 11;
      const bl = 57 + (broad - 0.5) * 9;
      out.r = r;
      out.g = g;
      out.b = bl;
      out.h = broad * 0.65;
      out.rough = THREE.MathUtils.clamp(0.9 + (0.5 - broad) * 0.08, 0.78, 0.97);
    },
    0.9,
  );

  // 4. Tree bark (vertical ridges, deep bark fissures, muted moss hints)
  const bark = buildTextureSet(
    size,
    8081,
    (u, v, a, b, c, d, out) => {
      const furrow = Math.sin((u * 14.0 + a * 1.4 + b * 0.45) * Math.PI * 2.0) * 0.5 + 0.5;
      const fissure = Math.pow(furrow, 0.65);
      const scale = c * 0.6 + d * 0.4;
      const moss = Math.max(0, a - 0.62) * 0.8;
      const h = fissure * 0.72 + scale * 0.28;
      out.r = 56 + h * 46 - moss * 14;
      out.g = 45 + h * 36 + moss * 16;
      out.b = 35 + h * 26 - moss * 10;
      out.h = h;
      out.rough = THREE.MathUtils.clamp(0.92 - h * 0.16, 0.7, 0.98);
    },
    4.4,
  );

  // 5. Concrete (broad soft variation, zero drawn panel crack/seam lines, 60% reduced contrast)
  const concrete = buildTextureSet(
    size,
    9091,
    (_u, _v, a, b, _c, _d, out) => {
      const broad = a * 0.65 + b * 0.35;
      const val = 136 + (broad - 0.5) * 11;
      out.r = val - 1;
      out.g = val;
      out.b = val + 1;
      out.h = broad * 0.65;
      out.rough = THREE.MathUtils.clamp(0.86 + (0.5 - broad) * 0.08, 0.74, 0.95);
    },
    0.8,
  );

  // Rain-streak decal texture for under Hero Zone windows
  const rainCanvas = document.createElement('canvas');
  rainCanvas.width = 128;
  rainCanvas.height = 256;
  const rCtx = rainCanvas.getContext('2d');
  rCtx.clearRect(0, 0, 128, 256);
  const rRng = seededRand(7741);
  for (let i = 0; i < 16; i++) {
    const sx = 12 + rRng() * 104;
    const sw = 3 + rRng() * 9;
    const sh = 110 + rRng() * 135;
    const g = rCtx.createLinearGradient(0, 0, 0, sh);
    g.addColorStop(0, 'rgba(20, 24, 24, 0.48)');
    g.addColorStop(0.35, 'rgba(24, 28, 26, 0.28)');
    g.addColorStop(1, 'rgba(24, 28, 26, 0.0)');
    rCtx.fillStyle = g;
    rCtx.fillRect(sx, 0, sw, sh);
  }
  const rainStreakMap = new THREE.CanvasTexture(rainCanvas);
  rainStreakMap.colorSpace = THREE.SRGBColorSpace;
  rainStreakMap.generateMipmaps = true;
  rainStreakMap.minFilter = THREE.LinearMipmapLinearFilter;
  rainStreakMap.magFilter = THREE.LinearFilter;
  rainStreakMap.anisotropy = 4;
  rainStreakMap.needsUpdate = true;

  function dispose() {
    [plaster, asphalt, soil, bark, concrete].forEach((set) => {
      set.map.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
    });
    rainStreakMap.dispose();
  }

  return {
    plaster,
    asphalt,
    soil,
    bark,
    concrete,
    rainStreakMap,
    dispose,
  };
}
