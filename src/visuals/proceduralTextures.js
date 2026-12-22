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
  // 1. Stained plaster (subtle dampness patches, micro-trowel pits, muted stains)
  const plaster = buildTextureSet(
    size,
    2021,
    (u, v, a, b, c, d, out) => {
      const fbm = a * 0.45 + b * 0.3 + c * 0.16 + d * 0.09;
      const stainWave = a * 0.7 + b * 0.3;
      const dampStreak = Math.max(0, 1 - Math.abs(Math.sin((u * 3.0 + a * 0.6) * Math.PI)) * 3.4);
      const stain = Math.max(0, (stainWave - 0.52) * 1.45) + dampStreak * (0.28 + 0.35 * (1 - v));
      const base = 152 + (fbm - 0.5) * 32 - stain * 42;
      out.r = base + 2;
      out.g = base + 1;
      out.b = base - 4 - stain * 4;
      out.h = fbm * 0.75 + d * 0.25 - dampStreak * 0.12;
      out.rough = THREE.MathUtils.clamp(0.84 + (0.5 - fbm) * 0.16 - stain * 0.14, 0.56, 0.96);
    },
    2.2,
  );

  // 2. Cracked asphalt (mineral aggregate + branching dark fracture seams)
  const asphalt = buildTextureSet(
    size,
    4041,
    (u, v, a, b, c, d, out) => {
      const warpU = u + (a - 0.5) * 0.14 + (b - 0.5) * 0.04;
      const warpV = v + (b - 0.5) * 0.14 + (c - 0.5) * 0.03;
      const ridge1 = Math.abs(Math.sin(warpU * Math.PI * 2.0) * 0.65 + Math.cos(warpV * Math.PI * 2.0) * 0.35);
      const ridge2 = Math.abs(Math.cos((warpU + warpV) * Math.PI * 3.0));
      const crackA = 1 - THREE.MathUtils.smoothstep(ridge1, 0.012, 0.032);
      const crackB = (1 - THREE.MathUtils.smoothstep(ridge2, 0.008, 0.022)) * 0.75;
      const crack = Math.max(crackA, crackB);

      const grit = c * 0.55 + d * 0.45;
      const vBase = 86 + (a - 0.5) * 18 + (grit - 0.5) * 34;
      const darkened = vBase * (1 - crack * 0.62);
      out.r = darkened;
      out.g = darkened + 2;
      out.b = darkened + 5;
      out.h = grit * 0.55 + b * 0.25 - crack * 0.65;
      out.rough = THREE.MathUtils.clamp(0.76 + (grit - 0.5) * 0.24 - a * 0.12 + crack * 0.18, 0.45, 0.96);
    },
    3.4,
  );

  // 3. Soil (rich damp earth, pebble pockets, humus variation)
  const soil = buildTextureSet(
    size,
    6061,
    (u, v, a, b, c, d, out) => {
      const clump = a * 0.45 + b * 0.35 + c * 0.2;
      const pebble = d > 0.84 ? (d - 0.84) * 3.2 : 0;
      const r = 82 + (clump - 0.5) * 34 + pebble * 28;
      const g = 70 + (clump - 0.5) * 28 + pebble * 22;
      const bl = 56 + (clump - 0.5) * 22 + pebble * 18;
      out.r = r;
      out.g = g;
      out.b = bl;
      out.h = clump * 0.7 + pebble * 0.3;
      out.rough = THREE.MathUtils.clamp(0.88 + (0.5 - clump) * 0.18 - pebble * 0.15, 0.65, 0.98);
    },
    3.6,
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

  // 5. Concrete (poured panel slabs, aggregate, weathered edges)
  const concrete = buildTextureSet(
    size,
    9091,
    (u, v, a, b, c, d, out) => {
      const fbm = a * 0.4 + b * 0.3 + c * 0.2 + d * 0.1;
      const seamU = Math.min(u, 1 - u, Math.abs(u - 0.5));
      const seamV = Math.min(v, 1 - v, Math.abs(v - 0.5));
      const seam = 1 - THREE.MathUtils.smoothstep(Math.min(seamU, seamV), 0.004, 0.012);
      const val = (134 + (fbm - 0.5) * 28) * (1 - seam * 0.35);
      out.r = val - 1;
      out.g = val;
      out.b = val + 2;
      out.h = fbm * 0.8 - seam * 0.35;
      out.rough = THREE.MathUtils.clamp(0.84 + (0.5 - fbm) * 0.18 + seam * 0.1, 0.62, 0.96);
    },
    2.5,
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
  rainStreakMap.anisotropy = 2;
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
