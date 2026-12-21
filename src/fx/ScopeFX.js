import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PATTERN_NAMES = ['snowflake', 'tiled', 'figure', 'waves'];
const POINT_COUNT = 192;
const PATTERN_DURATION = 5.0;
const MORPH_DURATION = 1.15;

const _tempVec = new THREE.Vector3();

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Resample an array of strokes (each stroke is array of [x, y]) into exactly
 * `targetCount` points: Float32Array of [x, y, pen] triples (length = targetCount * 3).
 * Pen = 1.0 along strokes, 0.0 on jump transitions between disconnected strokes.
 */
function resampleStrokes(strokes, targetCount = POINT_COUNT) {
  const validStrokes = strokes.filter((s) => s && s.length >= 2);
  const out = new Float32Array(targetCount * 3);
  if (validStrokes.length === 0) return out;

  const lengths = [];
  let totalLen = 0;

  for (let s = 0; s < validStrokes.length; s++) {
    const pts = validStrokes[s];
    let len = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      len += Math.hypot(dx, dy);
    }
    const safeLen = Math.max(len, 0.001);
    lengths.push(safeLen);
    totalLen += safeLen;
  }

  // Allocate point counts proportionally per stroke (minimum 2 per stroke)
  const counts = lengths.map((l) => Math.max(2, Math.round((l / totalLen) * targetCount)));
  let sum = counts.reduce((a, b) => a + b, 0);
  while (sum !== targetCount) {
    let maxIdx = 0;
    for (let i = 1; i < counts.length; i++) {
      if (sum > targetCount ? counts[i] > counts[maxIdx] : counts[i] >= counts[maxIdx]) {
        maxIdx = i;
      }
    }
    if (sum > targetCount && counts[maxIdx] > 2) {
      counts[maxIdx]--;
      sum--;
    } else if (sum < targetCount) {
      counts[maxIdx]++;
      sum++;
    } else {
      break;
    }
  }

  let writeIdx = 0;
  for (let s = 0; s < validStrokes.length; s++) {
    const pts = validStrokes[s];
    const count = counts[s];

    // Cumulative arc lengths along this stroke
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      cum.push(cum[i - 1] + d);
    }
    const sLen = cum[cum.length - 1] || 1;

    for (let k = 0; k < count && writeIdx < targetCount; k++) {
      const targetD = (k / Math.max(1, count - 1)) * sLen;
      let seg = 0;
      while (seg < cum.length - 2 && cum[seg + 1] < targetD) {
        seg++;
      }
      const segStart = cum[seg];
      const segEnd = cum[seg + 1];
      const alpha = segEnd > segStart ? (targetD - segStart) / (segEnd - segStart) : 0;

      const x = pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * alpha;
      const y = pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * alpha;

      const i3 = writeIdx * 3;
      out[i3] = x;
      out[i3 + 1] = y;
      // First point of a new disconnected stroke marks pen-up jump
      out[i3 + 2] = k === 0 && s > 0 ? 0.0 : 1.0;
      writeIdx++;
    }
  }

  while (writeIdx < targetCount) {
    const prev = (writeIdx - 1) * 3;
    const i3 = writeIdx * 3;
    out[i3] = out[prev];
    out[i3 + 1] = out[prev + 1];
    out[i3 + 2] = 0.0;
    writeIdx++;
  }

  return out;
}

function buildSnowflakeStrokes() {
  const strokes = [];
  // Central hexagon
  const hex = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    hex.push([Math.cos(a) * 0.21, Math.sin(a) * 0.21]);
  }
  strokes.push(hex);

  // 6 crystalline arms + double V-barbs
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const py = ca;

    // Main spine
    strokes.push([
      [ca * 0.14, sa * 0.14],
      [ca * 0.76, sa * 0.76],
    ]);

    // Inner V-barb
    const b1 = 0.38;
    const b1Tip = 0.52;
    const b1W = 0.14;
    strokes.push([
      [ca * b1Tip + px * b1W, sa * b1Tip + py * b1W],
      [ca * b1, sa * b1],
      [ca * b1Tip - px * b1W, sa * b1Tip - py * b1W],
    ]);

    // Outer V-barb
    const b2 = 0.58;
    const b2Tip = 0.71;
    const b2W = 0.11;
    strokes.push([
      [ca * b2Tip + px * b2W, sa * b2Tip + py * b2W],
      [ca * b2, sa * b2],
      [ca * b2Tip - px * b2W, sa * b2Tip - py * b2W],
    ]);
  }
  return strokes;
}

function buildTiledHexStrokes() {
  const strokes = [];
  const cols = 4;
  const rows = 3;
  const r = 0.18;
  const dx = 0.44;
  const dy = 0.46;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const offsetX = row % 2 === 1 ? dx * 0.45 : -dx * 0.15;
      const cx = (col - (cols - 1) * 0.5) * dx + offsetX * 0.45;
      const cy = (row - (rows - 1) * 0.5) * dy;
      if (Math.abs(cx) > 0.84) continue;

      const hex = [];
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        hex.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      strokes.push(hex);

      // Tiny inner star spokes
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI;
        strokes.push([
          [cx - Math.cos(a) * r * 0.52, cy - Math.sin(a) * r * 0.52],
          [cx + Math.cos(a) * r * 0.52, cy + Math.sin(a) * r * 0.52],
        ]);
      }
    }
  }
  return strokes;
}

function buildAngularFigureStrokes() {
  // Simple angular animal-like creature outline (few clean connected strokes)
  return [
    // Main silhouette: snout -> brow -> ear -> neck -> back -> tail -> hind leg -> belly -> front leg -> chest -> jaw -> snout
    [
      [-0.68, 0.28],
      [-0.48, 0.38],
      [-0.46, 0.62],
      [-0.36, 0.42],
      [-0.22, 0.32],
      [-0.08, 0.16],
      [0.36, 0.14],
      [0.64, 0.34],
      [0.44, 0.04],
      [0.48, -0.26],
      [0.56, -0.58],
      [0.36, -0.58],
      [0.32, -0.18],
      [-0.14, -0.18],
      [-0.2, -0.58],
      [-0.34, -0.58],
      [-0.28, -0.14],
      [-0.4, 0.14],
      [-0.56, 0.16],
      [-0.68, 0.28],
    ],
    // Secondary rear & far-side leg + ear depth strokes
    [
      [-0.42, 0.44],
      [-0.34, 0.58],
      [-0.3, 0.4],
    ],
    [
      [0.24, -0.18],
      [0.28, -0.52],
      [0.4, -0.52],
    ],
    [
      [-0.24, -0.18],
      [-0.44, -0.52],
      [-0.54, -0.52],
    ],
    // Angular eye diamond
    [
      [-0.5, 0.3],
      [-0.44, 0.33],
      [-0.41, 0.28],
      [-0.47, 0.26],
      [-0.5, 0.3],
    ],
  ];
}

function buildWaveBaseStrokes() {
  const strokes = [];
  const yPositions = [0.54, 0.18, -0.18, -0.54];
  const samples = 28;
  for (let w = 0; w < 4; w++) {
    const line = [];
    for (let i = 0; i < samples; i++) {
      const x = -0.84 + (i / (samples - 1)) * 1.68;
      line.push([x, yPositions[w]]);
    }
    strokes.push(line);
  }
  return strokes;
}

function normalizeCustomPoints(inputPoints) {
  if (!Array.isArray(inputPoints) || inputPoints.length === 0) {
    return resampleStrokes(buildSnowflakeStrokes(), POINT_COUNT);
  }
  // Support either array of strokes [[x,y], ...] or flat array of points
  if (Array.isArray(inputPoints[0]) && Array.isArray(inputPoints[0][0])) {
    return resampleStrokes(inputPoints, POINT_COUNT);
  }
  const stroke = inputPoints.map((p) => {
    if (Array.isArray(p)) return [p[0] || 0, p[1] || 0];
    return [p.x || 0, p.y || 0];
  });
  return resampleStrokes([stroke], POINT_COUNT);
}

/**
 * Create procedural taped paper label texture for the oscilloscope front panel.
 * Top-left 8x8 corner is pure white (#ffffff) so all non-label vertices (UV 0,0)
 * pass through their vertex color unaltered!
 */
function createLabelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Paper base
  ctx.fillStyle = '#ece6d4';
  ctx.fillRect(0, 0, 256, 128);

  // Pure white pass-through corner for non-label UVs at (0.02, 0.98)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 16, 16);

  // Subtle paper aging speckle
  ctx.fillStyle = 'rgba(120, 105, 82, 0.12)';
  for (let i = 0; i < 60; i++) {
    const x = 20 + ((i * 53) % 220);
    const y = 18 + ((i * 37) % 98);
    ctx.fillRect(x, y, 2, 2);
  }

  // Printed border line
  ctx.strokeStyle = 'rgba(70, 62, 52, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 22, 208, 84);

  // Clinical / handwritten-style markings
  ctx.fillStyle = '#2a2622';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('CRO-42B  XY', 36, 54);

  ctx.fillStyle = '#4a4138';
  ctx.font = '15px monospace';
  ctx.fillText('WARD 13 // LAB-04', 36, 82);

  // Small red calibration stamp
  ctx.fillStyle = '#a8362e';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('CAL OK', 176, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTealGlowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(35, 245, 220, 0.55)');
  grad.addColorStop(0.28, 'rgba(25, 220, 198, 0.28)');
  grad.addColorStop(0.62, 'rgba(15, 160, 150, 0.08)');
  grad.addColorStop(1.0, 'rgba(10, 110, 110, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper to prepare a sub-part BufferGeometry for merging into the single 1-draw-call body mesh.
 */
function prepPart(geo, hexColor, options = {}) {
  const {
    translate = null,
    rotateX = 0,
    rotateY = 0,
    rotateZ = 0,
    emissive = null,
    useLabelUv = false,
  } = options;

  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (rotateX) g.rotateX(rotateX);
  if (rotateY) g.rotateY(rotateY);
  if (rotateZ) g.rotateZ(rotateZ);
  if (translate) g.translate(translate[0], translate[1], translate[2]);

  g.computeVertexNormals();

  const count = g.attributes.position.count;
  const col = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  const emissives = new Float32Array(count * 3);

  const uvAttr = g.attributes.uv;
  const uvs = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const i2 = i * 2;
    colors[i3] = col.r;
    colors[i3 + 1] = col.g;
    colors[i3 + 2] = col.b;

    if (emissive) {
      emissives[i3] = emissive[0];
      emissives[i3 + 1] = emissive[1];
      emissives[i3 + 2] = emissive[2];
    }

    if (useLabelUv && uvAttr) {
      // Keep label UV inside [0.08..0.98] x [0.02..0.86] avoiding white pass-through corner
      uvs[i2] = 0.08 + uvAttr.getX(i) * 0.9;
      uvs[i2 + 1] = uvAttr.getY(i) * 0.84;
    } else {
      // Point to top-left pure white pixel (y=1 in OpenGL UV space -> top of canvas)
      uvs[i2] = 0.02;
      uvs[i2 + 1] = 0.98;
    }
  }

  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aEmissive', new THREE.BufferAttribute(emissives, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return g;
}

function buildOscilloscopeBodyGeometry() {
  const parts = [];

  // 1. Main vintage cream/beige plastic casing (bottom sits on rubber feet at y=0.012)
  parts.push(
    prepPart(new THREE.BoxGeometry(0.42, 0.215, 0.39), 0xd4cbb6, {
      translate: [0, 0.12, 0],
    }),
  );

  // Subtle top recessed bevel cap
  parts.push(
    prepPart(new THREE.BoxGeometry(0.395, 0.014, 0.365), 0xc7bda6, {
      translate: [0, 0.232, 0],
    }),
  );

  // 4 dark rubber feet (bottom flush at y=0)
  const footPositions = [
    [-0.17, 0.008, 0.15],
    [0.17, 0.008, 0.15],
    [-0.17, 0.008, -0.15],
    [0.17, 0.008, -0.15],
  ];
  for (const [fx, fy, fz] of footPositions) {
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.018, 0.02, 0.016, 10), 0x1d2026, {
        translate: [fx, fy, fz],
      }),
    );
  }

  // Front outer cream frame
  parts.push(
    prepPart(new THREE.BoxGeometry(0.432, 0.228, 0.022), 0xded6c4, {
      translate: [0, 0.122, 0.194],
    }),
  );

  // Rear dark ventilation backplate
  parts.push(
    prepPart(new THREE.BoxGeometry(0.38, 0.18, 0.016), 0x3b3e45, {
      translate: [0, 0.12, -0.196],
    }),
  );
  // Side vent slats (3 per side)
  for (const side of [-1, 1]) {
    for (let v = 0; v < 3; v++) {
      parts.push(
        prepPart(new THREE.BoxGeometry(0.008, 0.014, 0.15), 0x454950, {
          translate: [side * 0.211, 0.09 + v * 0.032, -0.04],
        }),
      );
    }
  }

  // Top carry handle (2 brackets + textured grip bar)
  parts.push(
    prepPart(new THREE.BoxGeometry(0.024, 0.028, 0.024), 0x626870, {
      translate: [-0.11, 0.248, 0.02],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.024, 0.028, 0.024), 0x626870, {
      translate: [0.11, 0.248, 0.02],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.245, 0.018, 0.026), 0x262a30, {
      translate: [0, 0.264, 0.02],
    }),
  );

  // 2. Left CRT recessed bezel hood (framing screen centered at x=-0.095, y=0.132)
  const crtX = -0.095;
  const crtY = 0.134;
  const crtZ = 0.207;
  // Top, bottom, left, right hood walls
  parts.push(
    prepPart(new THREE.BoxGeometry(0.205, 0.014, 0.028), 0x2b3036, {
      translate: [crtX, crtY + 0.072, crtZ],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.205, 0.014, 0.028), 0x2b3036, {
      translate: [crtX, crtY - 0.072, crtZ],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.014, 0.158, 0.028), 0x2b3036, {
      translate: [crtX - 0.096, crtY, crtZ],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.014, 0.158, 0.028), 0x2b3036, {
      translate: [crtX + 0.096, crtY, crtZ],
    }),
  );

  // 3. Right control panel recessed plate
  parts.push(
    prepPart(new THREE.BoxGeometry(0.178, 0.195, 0.008), 0x3b4048, {
      translate: [0.108, 0.122, 0.206],
    }),
  );

  // Rotary knobs (2 large main dials + 4 smaller trim knobs)
  const largeKnobs = [
    [0.068, 0.148],
    [0.148, 0.148],
  ];
  for (const [kx, ky] of largeKnobs) {
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.018, 0.02, 0.018, 12), 0x1e2228, {
        rotateX: Math.PI / 2,
        translate: [kx, ky, 0.217],
      }),
    );
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.013, 0.014, 0.008, 12), 0xa8b0b8, {
        rotateX: Math.PI / 2,
        translate: [kx, ky, 0.226],
      }),
    );
    // White indicator tick
    parts.push(
      prepPart(new THREE.BoxGeometry(0.003, 0.011, 0.004), 0xf0f4f8, {
        translate: [kx, ky + 0.006, 0.23],
      }),
    );
  }

  const smallKnobs = [
    [0.056, 0.096],
    [0.105, 0.096],
    [0.154, 0.096],
    [0.105, 0.054],
  ];
  for (const [kx, ky] of smallKnobs) {
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.011, 0.012, 0.015, 10), 0x22262d, {
        rotateX: Math.PI / 2,
        translate: [kx, ky, 0.215],
      }),
    );
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.0075, 0.008, 0.006, 10), 0x9aa2ab, {
        rotateX: Math.PI / 2,
        translate: [kx, ky, 0.223],
      }),
    );
  }

  // Toggle switches (2 chrome switches)
  for (const sx of [0.056, 0.154]) {
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6), 0x969ea8, {
        rotateX: Math.PI / 2,
        translate: [sx, 0.054, 0.212],
      }),
    );
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.0024, 0.002, 0.016, 6), 0xd4dce4, {
        rotateX: Math.PI / 2 - 0.35,
        translate: [sx, 0.056, 0.22],
      }),
    );
  }

  // BNC input connectors at bottom right
  for (const bx of [0.055, 0.155]) {
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.0085, 0.0085, 0.018, 10), 0xb8c0c8, {
        rotateX: Math.PI / 2,
        translate: [bx, 0.028, 0.216],
      }),
    );
    parts.push(
      prepPart(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 8), 0x1a1e24, {
        rotateX: Math.PI / 2,
        translate: [bx, 0.028, 0.217],
      }),
    );
  }

  // 4. LEDs: Green Power LED + 2 small Red LEDs (emissive driven by uPowered)
  parts.push(
    prepPart(new THREE.SphereGeometry(0.006, 8, 8), 0x265c36, {
      translate: [0.055, 0.194, 0.211],
      emissive: [0.15, 1.0, 0.38],
    }),
  );
  for (const rx of [0.118, 0.152]) {
    parts.push(
      prepPart(new THREE.SphereGeometry(0.0045, 8, 8), 0x5c2020, {
        translate: [rx, 0.194, 0.211],
        emissive: [0.95, 0.14, 0.12],
      }),
    );
  }

  // 5. Taped paper label below the CRT bezel (slightly tilted)
  parts.push(
    prepPart(new THREE.PlaneGeometry(0.118, 0.036), 0xffffff, {
      rotateZ: -0.045,
      translate: [-0.095, 0.032, 0.207],
      useLabelUv: true,
    }),
  );
  // Translucent masking tape strips on left & right of paper label
  parts.push(
    prepPart(new THREE.BoxGeometry(0.018, 0.022, 0.002), 0xd8cba8, {
      rotateZ: 0.22,
      translate: [-0.152, 0.035, 0.208],
    }),
  );
  parts.push(
    prepPart(new THREE.BoxGeometry(0.018, 0.022, 0.002), 0xd8cba8, {
      rotateZ: -0.18,
      translate: [-0.038, 0.029, 0.208],
    }),
  );

  // 6. Cables trailing out the back across the desk
  const powerCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.11, 0.075, -0.2),
    new THREE.Vector3(0.13, 0.045, -0.29),
    new THREE.Vector3(0.16, 0.012, -0.39),
    new THREE.Vector3(0.05, 0.009, -0.52),
    new THREE.Vector3(-0.14, 0.009, -0.58),
  ]);
  parts.push(
    prepPart(new THREE.TubeGeometry(powerCableCurve, 18, 0.008, 6, false), 0x1a1e24),
  );

  const probeCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.08, 0.09, -0.2),
    new THREE.Vector3(-0.11, 0.045, -0.3),
    new THREE.Vector3(-0.17, 0.009, -0.4),
    new THREE.Vector3(-0.26, 0.009, -0.48),
  ]);
  parts.push(
    prepPart(new THREE.TubeGeometry(probeCableCurve, 14, 0.0055, 6, false), 0x262d36),
  );

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function createScreenShaderMaterial(screenTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: screenTexture },
      uTime: { value: 0 },
      uPowered: { value: 1.0 },
      uNoise: { value: 0.0 },
      uFogInfluence: { value: 0.0 },
      uFogColor: { value: new THREE.Color(0x0d1522) },
      uFogDensity: { value: 0.075 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uPowered;
      uniform float uNoise;
      uniform float uFogInfluence;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;

      void main() {
        // Subtle CRT barrel curvature
        vec2 centered = vUv * 2.0 - 1.0;
        float r2 = dot(centered, centered);
        vec2 warped = centered * (1.0 + 0.065 * r2);
        vec2 texUv = warped * 0.5 + 0.5;

        // Rounded CRT bezel corner mask
        vec2 cornerDist = abs(warped);
        float roundBox = length(max(cornerDist - vec2(0.84, 0.82), 0.0));
        float bezelMask = 1.0 - smoothstep(0.11, 0.16, roundBox);

        // Dark teal glass base color
        vec3 glassBase = vec3(0.012, 0.048, 0.054);

        vec3 traceCol = vec3(0.0);
        if (texUv.x >= 0.0 && texUv.x <= 1.0 && texUv.y >= 0.0 && texUv.y <= 1.0) {
          traceCol = texture2D(uMap, texUv).rgb;
        }

        // Faint graticule divisions on glass
        vec2 grid = abs(fract(texUv * vec2(6.0, 5.0) - 0.5) - 0.5);
        float gridLine = (1.0 - smoothstep(0.0, 0.03, min(grid.x, grid.y))) * 0.045 * uPowered;

        // Subtle CRT scanlines + vignette
        float scan = 0.90 + 0.10 * sin(texUv.y * 220.0);
        float vig = 1.0 - smoothstep(0.45, 1.18, length(centered * vec2(0.95, 1.05)));

        // Faint diagonal glass specular reflection
        vec3 viewDir = normalize(-vViewPos);
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormalView))), 2.6);
        float diag = smoothstep(0.18, 0.52, centered.x * 0.6 + centered.y * 0.75) *
                     (1.0 - smoothstep(0.55, 0.95, centered.x * 0.6 + centered.y * 0.75));
        vec3 glassReflection = vec3(0.12, 0.22, 0.24) * (diag * 0.28 + fresnel * 0.35);

        vec3 col = glassBase + vec3(0.02, 0.16, 0.15) * gridLine;
        col += traceCol * scan * (1.28 + uNoise * 0.25);
        col *= mix(0.45, 1.0, vig);
        col += glassReflection;
        col *= bezelMask;

        if (uFogInfluence > 0.001) {
          float viewDist = length(vViewPos);
          float fogFactor = 1.0 - exp(-pow(uFogDensity * viewDist, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0) * uFogInfluence);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    fog: false,
    toneMapped: false,
  });
}

/**
 * Creates the CRT Oscilloscope (XY vector display) asset.
 * Draw calls: 3 max (Merged prop body + CRT Screen + Teal desk glow spill).
 */
export function createScope(options = {}) {
  const {
    quality = 'medium',
    maxDistance = 12.0,
    pointLight = true,
    fogInfluence = 0.0,
    onHum = null,
  } = options;

  let currentQuality = quality === 'high' ? 'high' : quality === 'low' ? 'low' : 'medium';
  let canvasSize = currentQuality === 'high' ? 512 : 256;
  let currentMaxDistance = maxDistance;
  let currentNoise = 0.0;
  let isPowered = true;
  let targetPattern = 'auto';
  let activePatternIndex = 0;
  let prevPatternIndex = 0;
  let morphProgress = 1.0;
  let autoTimer = 0.0;
  let fadeOutFramesAfterPowerOff = 0;
  let customPoints = null;
  let humVolume = 0.0;

  const basePatterns = {
    snowflake: resampleStrokes(buildSnowflakeStrokes(), POINT_COUNT),
    tiled: resampleStrokes(buildTiledHexStrokes(), POINT_COUNT),
    figure: resampleStrokes(buildAngularFigureStrokes(), POINT_COUNT),
    waves: resampleStrokes(buildWaveBaseStrokes(), POINT_COUNT),
  };

  // Pre-allocated working buffers for zero per-frame GC
  const workPoints = new Float32Array(POINT_COUNT * 3);
  const lastSampledPoints = new Float32Array(POINT_COUNT * 3);
  lastSampledPoints.set(basePatterns.snowflake);

  const group = new THREE.Group();
  group.name = 'CRTOscilloscopeFX';

  // 1. Prop body group (swappable later with a GLB model while keeping ScopeScreen intact)
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'ScopeBody';
  group.add(bodyGroup);

  const bodyGeometry = buildOscilloscopeBodyGeometry();
  const labelTexture = createLabelTexture();

  const bodyEmissiveUniform = { value: 1.0 };
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: labelTexture,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.14,
  });
  bodyMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uPowered = bodyEmissiveUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 aEmissive;\nvarying vec3 vLedEmissive;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLedEmissive = aEmissive;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uPowered;\nvarying vec3 vLedEmissive;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLedEmissive * uPowered * 1.65;',
      );
  };

  const bodyMesh = new THREE.Mesh(bodyGeometry, bodyMaterial);
  bodyMesh.name = 'OscilloscopeBodyMesh';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // 2. Separate named CRT screen mesh (Draw call 2)
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = canvasSize;
  screenCanvas.height = canvasSize;
  const screenCtx = screenCanvas.getContext('2d');
  screenCtx.fillStyle = '#020e10';
  screenCtx.fillRect(0, 0, canvasSize, canvasSize);

  let screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.generateMipmaps = false;
  screenTexture.minFilter = THREE.LinearFilter;
  screenTexture.magFilter = THREE.LinearFilter;

  const screenGeometry = new THREE.PlaneGeometry(0.178, 0.132);
  const screenMaterial = createScreenShaderMaterial(screenTexture);
  screenMaterial.uniforms.uFogInfluence.value = Math.max(0, Math.min(1, fogInfluence));

  const screenMesh = new THREE.Mesh(screenGeometry, screenMaterial);
  screenMesh.name = 'ScopeScreen';
  screenMesh.position.set(-0.095, 0.134, 0.206);
  group.add(screenMesh);

  // 3. Soft teal glow spill on the desk in front of the CRT (Draw call 3)
  const glowTexture = createTealGlowTexture(128);
  const glowGeometry = new THREE.PlaneGeometry(0.58, 0.44);
  const glowMaterial = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0x19f0d8,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const glowSpillMesh = new THREE.Mesh(glowGeometry, glowMaterial);
  glowSpillMesh.name = 'ScopeGlowSpill';
  glowSpillMesh.rotation.x = -Math.PI / 2;
  glowSpillMesh.position.set(-0.09, 0.003, 0.34);
  group.add(glowSpillMesh);

  // Optional cheap teal point light (0 draw calls, toggleable)
  const scopeLight = new THREE.PointLight(0x19f0d8, 0.85, 2.2, 2.0);
  scopeLight.name = 'ScopeTealLight';
  scopeLight.position.set(-0.095, 0.15, 0.36);
  scopeLight.visible = Boolean(pointLight);
  group.add(scopeLight);

  function getPatternArray(name) {
    if (name === 'custom' && customPoints) return customPoints;
    return basePatterns[name] || basePatterns.snowflake;
  }

  function applyPatternDynamics(srcArray, outArray, patternName, t) {
    const rotAngle = patternName === 'snowflake' ? t * 0.28 : 0;
    const pulseScale =
      patternName === 'snowflake'
        ? 1.0 + Math.sin(t * 1.45) * 0.055
        : patternName === 'tiled'
          ? 1.0 + Math.sin(t * 1.1) * 0.03
          : 1.0;

    const cR = Math.cos(rotAngle);
    const sR = Math.sin(rotAngle);

    for (let i = 0; i < POINT_COUNT; i++) {
      const i3 = i * 3;
      let x = srcArray[i3] * pulseScale;
      let y = srcArray[i3 + 1] * pulseScale;
      const pen = srcArray[i3 + 2];

      if (rotAngle !== 0) {
        const rx = x * cR - y * sR;
        const ry = x * sR + y * cR;
        x = rx;
        y = ry;
      }

      if (patternName === 'waves') {
        const rowIdx = Math.floor((i / POINT_COUNT) * 4);
        const pulseCenter = (((t * (0.62 + rowIdx * 0.09) + rowIdx * 0.37) % 2.4) + 2.4) % 2.4 - 1.2;
        const dist = x - pulseCenter;
        const bump = Math.exp(-dist * dist * 16.0) * (0.125 + 0.025 * rowIdx);
        const ripple = Math.sin(x * 11.0 - t * 4.5 + rowIdx * 1.7) * 0.022;
        y += bump + ripple;
      } else if (patternName === 'figure') {
        y += Math.sin(t * 1.6) * 0.014;
      }

      outArray[i3] = x;
      outArray[i3 + 1] = y;
      outArray[i3 + 2] = pen;
    }
  }

  function renderCanvasFrame(dt, t) {
    const size = canvasSize;
    // Phosphor persistence fade (frame-rate independent dark teal decay)
    const fadeRate = isPowered ? 10.5 : 15.0;
    const fadeAlpha = Math.max(0.14, Math.min(0.45, 1.0 - Math.exp(-dt * fadeRate)));

    screenCtx.fillStyle = `rgba(2, 16, 18, ${fadeAlpha.toFixed(3)})`;
    screenCtx.fillRect(0, 0, size, size);

    if (!isPowered) {
      screenTexture.needsUpdate = true;
      return;
    }

    const half = size * 0.5;
    const radius = size * 0.43;

    // Draw 3 layered additive-feel strokes (no shadowBlur!)
    const layers = [
      { width: size * 0.032, style: 'rgba(25, 240, 216, 0.13)' },
      { width: size * 0.014, style: 'rgba(30, 245, 222, 0.36)' },
      { width: Math.max(1.1, size * 0.0052), style: 'rgba(218, 255, 250, 0.96)' },
    ];

    screenCtx.lineCap = 'round';
    screenCtx.lineJoin = 'round';

    const jitterAmt = 0.003 + currentNoise * 0.06;
    const hSyncTear =
      currentNoise > 0.25 && Math.sin(t * 37.0) > 0.72
        ? (Math.sin(t * 193.0) * 0.18 * currentNoise)
        : 0;

    for (let l = 0; l < layers.length; l++) {
      screenCtx.lineWidth = layers[l].width;
      screenCtx.strokeStyle = layers[l].style;
      screenCtx.beginPath();

      let pathOpen = false;
      for (let i = 0; i < POINT_COUNT; i++) {
        const i3 = i * 3;
        const pen = workPoints[i3 + 2];

        // Subtle analog beam jitter + optional story-event noise distortion
        const jx = Math.sin(t * 43.0 + i * 1.91) * jitterAmt + hSyncTear;
        const jy = Math.cos(t * 51.0 + i * 2.37) * jitterAmt;

        const px = half + (workPoints[i3] + jx) * radius;
        const py = half - (workPoints[i3 + 1] + jy) * radius;

        if (i === 0 || pen < 0.25) {
          if (pathOpen) screenCtx.stroke();
          screenCtx.beginPath();
          screenCtx.moveTo(px, py);
          pathOpen = true;
        } else {
          screenCtx.lineTo(px, py);
        }
      }
      if (pathOpen) screenCtx.stroke();
    }

    // Brighter dwell dots at sparse vertices
    const dotSize = Math.max(1.5, size * 0.0085);
    screenCtx.fillStyle = 'rgba(235, 255, 252, 0.78)';
    for (let i = 0; i < POINT_COUNT; i += 6) {
      const i3 = i * 3;
      if (workPoints[i3 + 2] < 0.4) continue;
      const px = half + workPoints[i3] * radius;
      const py = half - workPoints[i3 + 1] * radius;
      screenCtx.fillRect(px - dotSize * 0.5, py - dotSize * 0.5, dotSize, dotSize);
    }

    screenTexture.needsUpdate = true;
  }

  function isWithinDistance(playerPosition, maxDist = currentMaxDistance) {
    if (!playerPosition) return true;
    group.getWorldPosition(_tempVec);
    const dx = _tempVec.x - playerPosition.x;
    const dy = _tempVec.y - (playerPosition.y ?? _tempVec.y);
    const dz = _tempVec.z - playerPosition.z;
    return dx * dx + dy * dy + dz * dz <= maxDist * maxDist;
  }

  const tempA = new Float32Array(POINT_COUNT * 3);
  const tempB = new Float32Array(POINT_COUNT * 3);

  function update(dt, time, playerPosition = null) {
    if (!group.visible) {
      humVolume = 0;
      if (onHum) onHum(0);
      return;
    }

    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    const t = typeof time === 'number' ? time : autoTimer;

    const inRange = !playerPosition || isWithinDistance(playerPosition, currentMaxDistance);

    // Hum hook updates smoothly even if canvas draw is distance-gated
    if (isPowered) {
      let distFactor = 1.0;
      if (playerPosition) {
        group.getWorldPosition(_tempVec);
        const dist = Math.hypot(
          _tempVec.x - playerPosition.x,
          _tempVec.z - playerPosition.z,
        );
        distFactor = Math.max(0, 1 - dist / currentMaxDistance);
      }
      humVolume = Math.min(1, (0.32 + currentNoise * 0.48) * distFactor);
    } else {
      humVolume = 0;
    }
    if (onHum) onHum(humVolume);

    if (!inRange) return;

    // Power-off fade finishes after ~22 frames so we stop re-uploading idle black canvas
    if (!isPowered) {
      if (fadeOutFramesAfterPowerOff > 0) {
        fadeOutFramesAfterPowerOff--;
        renderCanvasFrame(safeDt, t);
      }
      return;
    }

    screenMaterial.uniforms.uTime.value = t;

    if (targetPattern === 'auto') {
      autoTimer += safeDt;
      const idx = Math.floor(autoTimer / PATTERN_DURATION) % PATTERN_NAMES.length;
      if (idx !== activePatternIndex) {
        prevPatternIndex = activePatternIndex;
        activePatternIndex = idx;
        morphProgress = 0.0;
      }
    }

    if (morphProgress < 1.0) {
      morphProgress = Math.min(1.0, morphProgress + safeDt / MORPH_DURATION);
    }

    const activeName =
      targetPattern === 'custom'
        ? 'custom'
        : PATTERN_NAMES[activePatternIndex] || 'snowflake';
    const prevName = PATTERN_NAMES[prevPatternIndex] || 'snowflake';

    if (morphProgress >= 0.999) {
      applyPatternDynamics(getPatternArray(activeName), workPoints, activeName, t);
    } else {
      const m = smoothstep01(morphProgress);
      applyPatternDynamics(
        targetPattern === 'custom' ? lastSampledPoints : getPatternArray(prevName),
        tempA,
        prevName,
        t,
      );
      applyPatternDynamics(getPatternArray(activeName), tempB, activeName, t);
      for (let i = 0; i < POINT_COUNT; i++) {
        const i3 = i * 3;
        workPoints[i3] = tempA[i3] + (tempB[i3] - tempA[i3]) * m;
        workPoints[i3 + 1] = tempA[i3 + 1] + (tempB[i3 + 1] - tempA[i3 + 1]) * m;
        workPoints[i3 + 2] = Math.min(tempA[i3 + 2], tempB[i3 + 2]);
      }
    }

    lastSampledPoints.set(workPoints);
    renderCanvasFrame(safeDt, t);

    // Subtle organic flicker on spill light
    const flicker = 0.95 + 0.05 * Math.sin(t * 23.0) - currentNoise * 0.15 * Math.abs(Math.sin(t * 47.0));
    glowMaterial.opacity = 0.42 * flicker;
    if (scopeLight.visible) {
      scopeLight.intensity = 0.85 * flicker;
    }
  }

  function setPattern(name = 'auto') {
    if (name === 'auto') {
      targetPattern = 'auto';
      return;
    }
    const idx = PATTERN_NAMES.indexOf(name);
    if (idx >= 0) {
      targetPattern = name;
      if (idx !== activePatternIndex) {
        prevPatternIndex = activePatternIndex;
        activePatternIndex = idx;
        morphProgress = 0.0;
      }
    }
  }

  function setCustomPattern(points) {
    customPoints = normalizeCustomPoints(points);
    targetPattern = 'custom';
    morphProgress = 0.0;
  }

  function setNoise(val) {
    currentNoise = Math.max(0, Math.min(1, Number(val) || 0));
    screenMaterial.uniforms.uNoise.value = currentNoise;
  }

  function setPowered(powered) {
    const next = Boolean(powered);
    if (next === isPowered) return;
    isPowered = next;
    bodyEmissiveUniform.value = isPowered ? 1.0 : 0.0;
    screenMaterial.uniforms.uPowered.value = isPowered ? 1.0 : 0.0;
    glowSpillMesh.visible = isPowered;
    if (scopeLight) scopeLight.visible = isPowered && pointLightEnabled;
    if (!isPowered) {
      fadeOutFramesAfterPowerOff = 24;
    }
  }

  let pointLightEnabled = Boolean(pointLight);
  function setPointLightEnabled(enabled) {
    pointLightEnabled = Boolean(enabled);
    scopeLight.visible = pointLightEnabled && isPowered;
  }

  function setVisible(visible) {
    group.visible = Boolean(visible);
  }

  function setQuality(tier) {
    const nextTier = tier === 'high' ? 'high' : tier === 'low' ? 'low' : 'medium';
    const nextSize = nextTier === 'high' ? 512 : 256;
    currentQuality = nextTier;
    if (nextSize === canvasSize) return;
    canvasSize = nextSize;
    screenCanvas.width = canvasSize;
    screenCanvas.height = canvasSize;
    screenCtx.fillStyle = '#020e10';
    screenCtx.fillRect(0, 0, canvasSize, canvasSize);
    // Recreate CanvasTexture on dimension change so WebGL texture storage matches
    const oldTex = screenTexture;
    const nextTex = new THREE.CanvasTexture(screenCanvas);
    nextTex.generateMipmaps = false;
    nextTex.minFilter = THREE.LinearFilter;
    nextTex.magFilter = THREE.LinearFilter;
    screenMaterial.uniforms.uMap.value = nextTex;
    screenTexture = nextTex;
    oldTex.dispose();
  }

  function setFogInfluence(val) {
    screenMaterial.uniforms.uFogInfluence.value = Math.max(0, Math.min(1, Number(val) || 0));
  }

  function setMaxDistance(dist) {
    currentMaxDistance = Math.max(1, Number(dist) || 12);
  }

  function getHumLevel() {
    return humVolume;
  }

  function getStats() {
    return {
      quality: currentQuality,
      canvasSize,
      drawCalls: group.visible ? (glowSpillMesh.visible ? 3 : 2) : 0,
      powered: isPowered,
      pattern: targetPattern === 'auto' ? PATTERN_NAMES[activePatternIndex] : targetPattern,
    };
  }

  function dispose() {
    bodyGeometry.dispose();
    bodyMaterial.dispose();
    labelTexture.dispose();
    screenGeometry.dispose();
    screenMaterial.dispose();
    screenTexture.dispose();
    glowGeometry.dispose();
    glowMaterial.dispose();
    glowTexture.dispose();
  }

  // Note: screenTexture is mutable on quality change, so keep `let screenTexture` above
  return {
    group,
    bodyGroup,
    screenMesh,
    update,
    setPattern,
    setCustomPattern,
    setNoise,
    setPowered,
    setVisible,
    setQuality,
    setPointLightEnabled,
    setFogInfluence,
    setMaxDistance,
    isWithinDistance,
    getHumLevel,
    getStats,
    dispose,
  };
}
