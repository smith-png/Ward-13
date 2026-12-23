import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';
import {
  computePolygonCenter,
  createPolylineRibbonGeometry,
  createRng,
  createShapeFromXZ,
  distSqToSegment,
  normalizeForMerge,
  pointInPolygon,
  samplePolylineWithDir,
} from './geometryUtils.js';

const CANAL_BED_HALF = 3.0; // 6 m bed
const CANAL_TOP_HALF = 5.5; // 11 m top
const CANAL_DEPTH = 2.5; // 2.5 m deep (y = -2.5)
const CANAL_WATER_Y = -2.1;
const CANAL_WATER_WIDTH = 7.1; // Reaches cleanly into sloped banks at y = -2.1

const BRIDGE_WIDTH = 7.0;
const BRIDGE_LENGTH = 16.0;
const BRIDGE_DECK_THICK = 0.36;
const BRIDGE_WALL_HEIGHT = 0.9;
const BRIDGE_WALL_THICK = 0.25;

const Y_GROUND_BASE = 0.0;
const Y_GROUNDS = 0.03;
const Y_DIRT = 0.055;
const Y_ROAD = 0.085;
const Y_FOOTPATH = 0.115;

function makePeriodicGridNoise(seed, gridSize) {
  const rng = createRng(seed);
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
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
}

function createStonyDirtTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Broad soft dirt variation (60% lower contrast, zero high-freq grit or dot scatter)
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const n1 = makePeriodicGridNoise(4201, 6);
  const n2 = makePeriodicGridNoise(4217, 12);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const broad = n1(u, v) * 0.65 + n2(u, v) * 0.35;
      const d = (broad - 0.5) * 14;
      data[idx] = THREE.MathUtils.clamp(Math.round(234 + d), 195, 252);
      data[idx + 1] = THREE.MathUtils.clamp(Math.round(228 + d * 0.96), 188, 248);
      data[idx + 2] = THREE.MathUtils.clamp(Math.round(218 + d * 0.9), 178, 240);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(4, maxAnisotropy || 4);
  texture.needsUpdate = true;
  return texture;
}

function createRoadTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const base = new THREE.Color(PALETTE.road);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const n1 = makePeriodicGridNoise(99, 6);
  const n2 = makePeriodicGridNoise(131, 12);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = (y * size + x) * 4;
      const edgeDist = Math.abs(u - 0.5) * 2;
      const edgeWear = 1 - Math.pow(edgeDist, 5) * 0.04;
      const broad = n1(u, v) * 0.65 + n2(u, v) * 0.35;
      const n = (broad - 0.5) * 11;

      data[idx] = THREE.MathUtils.clamp(Math.round((r0 + n) * edgeWear), 96, 178);
      data[idx + 1] = THREE.MathUtils.clamp(Math.round((g0 + n) * edgeWear), 94, 175);
      data[idx + 2] = THREE.MathUtils.clamp(Math.round((b0 + n) * edgeWear), 88, 168);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(4, maxAnisotropy || 4);
  texture.needsUpdate = true;
  return texture;
}

function createReedTexture(maxAnisotropy) {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  const rng = createRng(7309);
  const stalkPalette = ['#4b4d33', '#595539', '#3f432b', '#665b3d', '#4f4a32'];

  for (let i = 0; i < 16; i++) {
    const bx = w * 0.5 + (rng() - 0.5) * w * 0.42;
    const topY = h * (0.06 + rng() * 0.36);
    const lean = (bx - w * 0.5) * 0.48 + (rng() - 0.5) * 28;
    const baseW = 2.6 + rng() * 2.4;

    ctx.fillStyle = stalkPalette[Math.floor(rng() * stalkPalette.length)];
    ctx.beginPath();
    ctx.moveTo(bx - baseW, h);
    ctx.quadraticCurveTo(bx + lean * 0.35, (h + topY) * 0.5, bx + lean, topY);
    ctx.quadraticCurveTo(bx + baseW + lean * 0.3, (h + topY) * 0.5, bx + baseW, h);
    ctx.closePath();
    ctx.fill();

    // Occasional muted brown reed plume at tip
    if (rng() > 0.58) {
      ctx.fillStyle = '#5c4936';
      ctx.beginPath();
      ctx.ellipse(bx + lean, topY + 10, 3.2, 11, lean * 0.012, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, maxAnisotropy || 4);
  tex.needsUpdate = true;
  return tex;
}

function buildReedClumpGeometry() {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(0.68, 1.35);
    p.translate(0, 0.62, 0);
    p.rotateX((i % 2 === 0 ? 1 : -1) * 0.12);
    p.rotateY((i / 3) * Math.PI);
    parts.push(p);
  }
  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function computeMiteredOffsetPolylines(points, offsets) {
  const pts = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) {
      pts.push([Number(p[0]), Number(p[1])]);
    }
  }
  if (pts.length < 2) return null;

  const segCount = pts.length - 1;
  const segNormals = [];
  const cumLen = [0];
  for (let i = 0; i < segCount; i++) {
    const dx = pts[i + 1][0] - pts[i][0];
    const dz = pts[i + 1][1] - pts[i][1];
    const len = Math.hypot(dx, dz) || 1;
    segNormals.push([-dz / len, dx / len]);
    cumLen.push(cumLen[i] + len);
  }

  const rails = offsets.map(() => []);
  for (let i = 0; i < pts.length; i++) {
    let nx;
    let nz;
    let scale = 1;
    if (i === 0) {
      nx = segNormals[0][0];
      nz = segNormals[0][1];
    } else if (i === pts.length - 1) {
      nx = segNormals[segCount - 1][0];
      nz = segNormals[segCount - 1][1];
    } else {
      const n0 = segNormals[i - 1];
      const n1 = segNormals[i];
      const ax = n0[0] + n1[0];
      const az = n0[1] + n1[1];
      const alen = Math.hypot(ax, az);
      if (alen < 1e-4) {
        nx = n1[0];
        nz = n1[1];
      } else {
        nx = ax / alen;
        nz = az / alen;
        const dot = nx * n1[0] + nz * n1[1];
        scale = Math.min(1.6, 1 / Math.max(0.35, dot));
      }
    }

    for (let r = 0; r < offsets.length; r++) {
      const off = offsets[r] * scale;
      rails[r].push([pts[i][0] + nx * off, pts[i][1] + nz * off]);
    }
  }

  return { pts, cumLen, rails };
}

function pushUpwardQuad(positions, normals, uvs, a, b, c, d, uvScale = 0.0625) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  // Ensure front face points upward (+Y) when non-vertical, or inward along canal cap
  let v0 = a;
  let v1 = b;
  let v2 = c;
  let v3 = d;
  if (ny < -1e-4) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
    v1 = d;
    v3 = b;
  }

  const pushTri = (p, q, r) => {
    positions.push(p[0], p[1], p[2], q[0], q[1], q[2], r[0], r[1], r[2]);
    normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    uvs.push(
      p[0] * uvScale,
      p[2] * uvScale,
      q[0] * uvScale,
      q[2] * uvScale,
      r[0] * uvScale,
      r[2] * uvScale,
    );
  };
  pushTri(v0, v1, v2);
  pushTri(v0, v2, v3);
}

function buildCanalChannelGeometry(streamPts) {
  const data = computeMiteredOffsetPolylines(streamPts, [
    -CANAL_TOP_HALF,
    -CANAL_BED_HALF,
    CANAL_BED_HALF,
    CANAL_TOP_HALF,
  ]);
  if (!data) return null;

  const { pts, rails } = data;
  const [leftTop, leftBed, rightBed, rightTop] = rails;

  const positions = [];
  const normals = [];
  const uvs = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const lt0 = [leftTop[i][0], 0, leftTop[i][1]];
    const lt1 = [leftTop[i + 1][0], 0, leftTop[i + 1][1]];
    const lb0 = [leftBed[i][0], -CANAL_DEPTH, leftBed[i][1]];
    const lb1 = [leftBed[i + 1][0], -CANAL_DEPTH, leftBed[i + 1][1]];
    const rb0 = [rightBed[i][0], -CANAL_DEPTH, rightBed[i][1]];
    const rb1 = [rightBed[i + 1][0], -CANAL_DEPTH, rightBed[i + 1][1]];
    const rt0 = [rightTop[i][0], 0, rightTop[i][1]];
    const rt1 = [rightTop[i + 1][0], 0, rightTop[i + 1][1]];

    // Left bank slope, flat bed, right bank slope
    pushUpwardQuad(positions, normals, uvs, lt0, lt1, lb1, lb0);
    pushUpwardQuad(positions, normals, uvs, lb0, lb1, rb1, rb0);
    pushUpwardQuad(positions, normals, uvs, rb0, rb1, rt1, rt0);
  }

  // Start & end bank caps closing the ends cleanly
  const last = pts.length - 1;
  pushUpwardQuad(
    positions,
    normals,
    uvs,
    [leftTop[0][0], 0, leftTop[0][1]],
    [leftBed[0][0], -CANAL_DEPTH, leftBed[0][1]],
    [rightBed[0][0], -CANAL_DEPTH, rightBed[0][1]],
    [rightTop[0][0], 0, rightTop[0][1]],
  );
  pushUpwardQuad(
    positions,
    normals,
    uvs,
    [rightTop[last][0], 0, rightTop[last][1]],
    [rightBed[last][0], -CANAL_DEPTH, rightBed[last][1]],
    [leftBed[last][0], -CANAL_DEPTH, leftBed[last][1]],
    [leftTop[last][0], 0, leftTop[last][1]],
  );

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  return {
    geo,
    leftTop,
    rightTop,
    canalHolePolygon: [...leftTop, ...rightTop.slice().reverse()],
  };
}

/**
 * Clip a 2D XZ polygon against an infinite half-plane (P - lineA) . normal >= 0.
 */
function clipPolygonHalfPlane(poly, ax, az, nx, nz) {
  if (!poly || poly.length < 3) return [];
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % poly.length];
    const dCur = (cur[0] - ax) * nx + (cur[1] - az) * nz;
    const dNxt = (nxt[0] - ax) * nx + (nxt[1] - az) * nz;
    const inCur = dCur >= -1e-5;
    const inNxt = dNxt >= -1e-5;

    if (inCur && inNxt) {
      out.push(nxt);
    } else if (inCur && !inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + t * (nxt[0] - cur[0]), cur[1] + t * (nxt[1] - cur[1])]);
    } else if (!inCur && inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + t * (nxt[0] - cur[0]), cur[1] + t * (nxt[1] - cur[1])]);
      out.push(nxt);
    }
  }
  return out;
}

/**
 * Subtract the 11 m canal corridor from any ground/dirt polygon that overlaps it
 * so no flat ground or dirt slab spans over the canal.
 */
function subtractCanalFromPolygon(polygon, streamPts, canalHalfW = CANAL_TOP_HALF) {
  if (!polygon || polygon.length < 3 || !streamPts || streamPts.length < 2) {
    return [polygon];
  }

  let overlaps = false;
  const checkSq = (canalHalfW + 0.15) ** 2;
  for (let i = 0; i < streamPts.length - 1 && !overlaps; i++) {
    const ax = streamPts[i][0];
    const az = streamPts[i][1];
    const bx = streamPts[i + 1][0];
    const bz = streamPts[i + 1][1];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      if (pointInPolygon(ax + t * (bx - ax), az + t * (bz - az), polygon)) {
        overlaps = true;
        break;
      }
    }
    if (!overlaps) {
      for (let v = 0; v < polygon.length; v++) {
        if (distSqToSegment(polygon[v][0], polygon[v][1], ax, az, bx, bz) < checkSq) {
          overlaps = true;
          break;
        }
      }
    }
  }
  if (!overlaps) return [polygon];

  // Find stream segment passing nearest the polygon center
  const center = computePolygonCenter(polygon);
  let bestSeg = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < streamPts.length - 1; i++) {
    const dSq = distSqToSegment(
      center.x,
      center.z,
      streamPts[i][0],
      streamPts[i][1],
      streamPts[i + 1][0],
      streamPts[i + 1][1],
    );
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSeg = i;
    }
  }

  const sa = streamPts[bestSeg];
  const sb = streamPts[bestSeg + 1];
  const dx = sb[0] - sa[0];
  const dz = sb[1] - sa[1];
  const len = Math.hypot(dx, dz) || 1;
  const nx = -dz / len;
  const nz = dx / len;

  // Clip polygon onto each side outside ±canalHalfW
  const negSide = clipPolygonHalfPlane(
    polygon,
    sa[0] - nx * canalHalfW,
    sa[1] - nz * canalHalfW,
    -nx,
    -nz,
  );
  const posSide = clipPolygonHalfPlane(
    polygon,
    sa[0] + nx * canalHalfW,
    sa[1] + nz * canalHalfW,
    nx,
    nz,
  );

  const pieces = [];
  if (negSide.length >= 3) pieces.push(negSide);
  if (posSide.length >= 3) pieces.push(posSide);
  return pieces;
}

function findHostelWalkBridgePose(worldData) {
  const streamPts = worldData.stream?.points || [];
  const hostelWalk = Array.isArray(worldData.footpaths)
    ? worldData.footpaths.find((f) => f.id === 'hostel_walk')
    : null;
  const pts = hostelWalk?.points;
  if (!pts || pts.length < 2 || streamPts.length < 2) return null;

  const a = pts[0];
  const b = pts[pts.length - 1];
  const wdx = b[0] - a[0];
  const wdz = b[1] - a[1];
  const walkLen = Math.hypot(wdx, wdz) || 1;
  const fx = wdx / walkLen;
  const fz = wdz / walkLen;
  const rx = fz;
  const rz = -fx;

  for (let i = 0; i < streamPts.length - 1; i++) {
    const c = streamPts[i];
    const d = streamPts[i + 1];
    const denom = wdx * (d[1] - c[1]) - wdz * (d[0] - c[0]);
    if (Math.abs(denom) < 1e-8) continue;
    const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / denom;
    const u = ((c[0] - a[0]) * wdz - (c[1] - a[1]) * wdx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      const cx = a[0] + t * wdx;
      const cz = a[1] + t * wdz;
      return {
        cx,
        cz,
        fx,
        fz,
        rx,
        rz,
        yaw: Math.atan2(fx, fz),
        walkStart: a,
        walkEnd: b,
        walkLen,
        crossingDist: t * walkLen,
      };
    }
  }
  return null;
}

function buildSlopedApproachRibbon(p0, p1, width, y0, y1, uvLengthScale = 0.0625) {
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return null;

  // Insert an intermediate knot 2.2 m before p1 if long enough so only the bridge transition slopes down
  const rampLen = Math.min(2.2, len * 0.45);
  const midT = (len - rampLen) / len;
  const pts =
    Math.abs(y0 - y1) > 1e-4 && len > 2.6
      ? [
          [p0[0], y0, p0[1], 0],
          [p0[0] + dx * midT, y0, p0[1] + dz * midT, len - rampLen],
          [p1[0], y1, p1[1], len],
        ]
      : [
          [p0[0], y0, p0[1], 0],
          [p1[0], y1, p1[1], len],
        ];

  const nx = -dz / len;
  const nz = dx / len;
  const halfW = width * 0.5;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < pts.length; i++) {
    const px = pts[i][0];
    const py = pts[i][1];
    const pz = pts[i][2];
    const dist = pts[i][3];
    positions.push(
      px - nx * halfW,
      py,
      pz - nz * halfW,
      px + nx * halfW,
      py,
      pz + nz * halfW,
    );
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, dist * uvLengthScale, 1, dist * uvLengthScale);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const v0 = i * 2;
    indices.push(v0, v0 + 1, v0 + 2, v0 + 1, v0 + 3, v0 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildBridgeGeometry(pose) {
  const parts = [];

  const scaleBoxUvs = (geo, sx, sy, sz) => {
    const uv = geo.attributes.uv;
    const norm = geo.attributes.normal;
    if (!uv || !norm) return;
    for (let i = 0; i < uv.count; i++) {
      const anx = Math.abs(norm.getX(i));
      const any = Math.abs(norm.getY(i));
      let uScale = sx;
      let vScale = sz;
      if (anx > 0.6) {
        uScale = sz;
        vScale = sy;
      } else if (any < 0.6) {
        uScale = sx;
        vScale = sy;
      }
      uv.setXY(i, uv.getX(i) * uScale * 0.0625, uv.getY(i) * vScale * 0.0625);
    }
    uv.needsUpdate = true;
  };

  // Flat concrete deck top at y = 0 (thickness 0.36 m below y = 0)
  const deck = new THREE.BoxGeometry(BRIDGE_WIDTH, BRIDGE_DECK_THICK, BRIDGE_LENGTH);
  scaleBoxUvs(deck, BRIDGE_WIDTH, BRIDGE_DECK_THICK, BRIDGE_LENGTH);
  deck.translate(0, -BRIDGE_DECK_THICK * 0.5, 0);
  parts.push(normalizeForMerge(deck));

  // Solid concrete side walls: 0.9 m high, 0.25 m thick
  const wallOffsetX = BRIDGE_WIDTH * 0.5 - BRIDGE_WALL_THICK * 0.5;
  for (const side of [-1, 1]) {
    const wall = new THREE.BoxGeometry(BRIDGE_WALL_THICK, BRIDGE_WALL_HEIGHT, BRIDGE_LENGTH);
    scaleBoxUvs(wall, BRIDGE_WALL_THICK, BRIDGE_WALL_HEIGHT, BRIDGE_LENGTH);
    wall.translate(side * wallOffsetX, BRIDGE_WALL_HEIGHT * 0.5, 0);
    parts.push(normalizeForMerge(wall));
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();

  merged.rotateY(pose.yaw);
  merged.translate(pose.cx, 0, pose.cz);
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Split a segment (A -> B) into subsegments outside the bridge crossing corridor
 * so invisible canal barriers are open cleanly at the bridge deck width.
 */
function subtractBridgeOpeningFromSegment(ax, az, bx, bz, bridgePose) {
  if (!bridgePose) return [[[ax, az], [bx, bz]]];

  const toLocal = (px, pz) => {
    const dx = px - bridgePose.cx;
    const dz = pz - bridgePose.cz;
    return [dx * bridgePose.rx + dz * bridgePose.rz, dx * bridgePose.fx + dz * bridgePose.fz];
  };

  const [lax, laz] = toLocal(ax, az);
  const [lbx, lbz] = toLocal(bx, bz);
  const halfOpenX = BRIDGE_WIDTH * 0.5 - BRIDGE_WALL_THICK; // Open across clear deck width
  const halfOpenZ = BRIDGE_LENGTH * 0.5 + 0.5;

  // Slab clip along local X and local Z for intersection t in [0, 1]
  let t0 = 0;
  let t1 = 1;
  const clipAxis = (p0, p1, minV, maxV) => {
    const d = p1 - p0;
    if (Math.abs(d) < 1e-8) return p0 >= minV && p0 <= maxV;
    let enter = (minV - p0) / d;
    let exit = (maxV - p0) / d;
    if (enter > exit) [enter, exit] = [exit, enter];
    t0 = Math.max(t0, enter);
    t1 = Math.min(t1, exit);
    return t0 <= t1;
  };

  const hits =
    clipAxis(lax, lbx, -halfOpenX, halfOpenX) && clipAxis(laz, lbz, -halfOpenZ, halfOpenZ);
  if (!hits || t1 - t0 < 1e-4) {
    return [[[ax, az], [bx, bz]]];
  }

  const out = [];
  const lerpPt = (t) => [ax + t * (bx - ax), az + t * (bz - az)];
  if (t0 > 0.01) out.push([[ax, az], lerpPt(t0)]);
  if (t1 < 0.99) out.push([lerpPt(t1), [bx, bz]]);
  return out;
}

function appendGeometryTrianglesToTrimesh(geo, offsetX, offsetY, offsetZ, outVerts, outIndices) {
  const pos = geo.attributes.position;
  if (!pos) return;
  const baseVertex = outVerts.length / 3;
  for (let i = 0; i < pos.count; i++) {
    outVerts.push(pos.getX(i) + offsetX, pos.getY(i) + offsetY, pos.getZ(i) + offsetZ);
  }
  const idx = geo.index;
  if (idx) {
    for (let i = 0; i < idx.count; i += 3) {
      outIndices.push(
        baseVertex + idx.getX(i),
        baseVertex + idx.getX(i + 1),
        baseVertex + idx.getX(i + 2),
      );
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      outIndices.push(baseVertex + i, baseVertex + i + 1, baseVertex + i + 2);
    }
  }
}

/**
 * Build layered ground meshes, deep canal with dark water + reeds + bridge,
 * and matching Rapier terrain/bridge/barrier colliders.
 */
export function buildGroundLayers(worldData, scene, renderer, RAPIER, physicsWorld) {
  const disposables = [];
  const trackedMaterials = [];
  const fastTravelTargets = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const wb = worldData.worldBounds;
  const boundsWidth = wb.xMax - wb.xMin;
  const boundsDepth = wb.zMax - wb.zMin;
  const boundsCenterX = (wb.xMin + wb.xMax) * 0.5;
  const boundsCenterZ = (wb.zMin + wb.zMax) * 0.5;

  const streamPts = worldData.stream?.points || [];
  const canalData = streamPts.length >= 2 ? buildCanalChannelGeometry(streamPts) : null;
  const bridgePose = findHostelWalkBridgePose(worldData);

  // 1. Base stony brown dirt terrain plane (Y = 0.00) with canal hole cut cleanly out
  const groundWidth = Math.max(1080, boundsWidth + 180);
  const groundDepth = Math.max(960, boundsDepth + 310);
  const xMinG = boundsCenterX - groundWidth * 0.5;
  const xMaxG = boundsCenterX + groundWidth * 0.5;
  const zMinG = boundsCenterZ - groundDepth * 0.5;
  const zMaxG = boundsCenterZ + groundDepth * 0.5;

  const outerPoly = [
    [xMinG, zMinG],
    [xMaxG, zMinG],
    [xMaxG, zMaxG],
    [xMinG, zMaxG],
  ];
  const holes = canalData ? [canalData.canalHolePolygon] : null;
  const groundShape = createShapeFromXZ(outerPoly, holes);
  const groundGeo = new THREE.ShapeGeometry(groundShape);
  groundGeo.rotateX(-Math.PI / 2);

  // Assign deterministic world-scale UVs & upward normals
  const gPos = groundGeo.attributes.position;
  const gUv = groundGeo.attributes.uv;
  const gNorm = groundGeo.attributes.normal;
  for (let i = 0; i < gPos.count; i++) {
    const wx = gPos.getX(i);
    const wz = gPos.getZ(i);
    if (gUv) gUv.setXY(i, wx * 0.0625, wz * 0.0625);
    if (gNorm) gNorm.setXYZ(i, 0, 1, 0);
  }
  if (gUv) gUv.needsUpdate = true;
  if (gNorm) gNorm.needsUpdate = true;
  groundGeo.computeBoundingBox();
  groundGeo.computeBoundingSphere();

  const groundTexture = createStonyDirtTexture(maxAniso);
  const groundMat = new THREE.MeshStandardMaterial({
    color: PALETTE.baseDirt,
    map: groundTexture,
    roughness: 0.95,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(0, Y_GROUND_BASE, 0);
  groundMesh.receiveShadow = true;
  groundMesh.name = 'ground_terrain_base';
  scene.add(groundMesh);
  disposables.push(groundGeo, groundMat, groundTexture);
  trackedMaterials.push(groundMat);

  // 2. Canal sloped earth banks & bed (Y = 0 down to -2.5), water surface (Y = -2.1), and instanced reeds
  let waterMat = null;
  let reedsMat = null;
  if (canalData) {
    const canalMesh = new THREE.Mesh(canalData.geo, groundMat);
    canalMesh.receiveShadow = true;
    canalMesh.name = 'ground_canal_channel';
    scene.add(canalMesh);
    disposables.push(canalData.geo);

    const waterGeo = createPolylineRibbonGeometry(streamPts, CANAL_WATER_WIDTH, CANAL_WATER_Y, 0.0625);
    if (waterGeo) {
      waterMat = new THREE.MeshStandardMaterial({
        color: PALETTE.water,
        roughness: 0.2,
        metalness: 0.22,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.receiveShadow = true;
      waterMesh.name = 'ground_canal_water';
      scene.add(waterMesh);
      disposables.push(waterGeo, waterMat);
      trackedMaterials.push(waterMat);
    }

    // Instanced reeds in patches on lower sloped earth banks
    const reedTex = createReedTexture(maxAniso);
    const reedGeo = buildReedClumpGeometry();
    reedsMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: reedTex,
      alphaTest: 0.5,
      alphaToCoverage: true,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    });
    const reedRng = createRng(7301);
    const reedSamples = samplePolylineWithDir(streamPts, 1.4, 0, 4.0);
    const buildings = Array.isArray(worldData.buildings) ? worldData.buildings : [];
    const reedSpots = [];

    for (let i = 0; i < reedSamples.length; i++) {
      const s = reedSamples[i];
      // Clumped patch wave along stream
      const patchWave = Math.sin(s.dist * 0.11) + 0.5 * Math.cos(s.dist * 0.27);
      if (patchWave < 0.05) continue;

      for (const side of [-1, 1]) {
        if (reedRng() < 0.28) continue;
        const bankDist = 3.45 + reedRng() * 0.95; // Lower sloped bank (water edge to mid-lower slope)
        const rx = s.x + s.nx * bankDist * side + (reedRng() - 0.5) * 0.45;
        const rz = s.z + s.nz * bankDist * side + (reedRng() - 0.5) * 0.45;

        // Skip bridge zone
        if (bridgePose) {
          const bdx = rx - bridgePose.cx;
          const bdz = rz - bridgePose.cz;
          const bx = bdx * bridgePose.rx + bdz * bridgePose.rz;
          const bz = bdx * bridgePose.fx + bdz * bridgePose.fz;
          if (Math.abs(bx) < BRIDGE_WIDTH * 0.5 + 1.8 && Math.abs(bz) < BRIDGE_LENGTH * 0.5 + 1.5) {
            continue;
          }
        }

        // Skip near buildings (e.g., stp corner)
        let nearBldg = false;
        for (let b = 0; b < buildings.length; b++) {
          const fp = buildings[b].footprint;
          if (fp && pointInPolygon(rx, rz, fp)) {
            nearBldg = true;
            break;
          }
        }
        if (nearBldg) continue;

        const bankT = THREE.MathUtils.clamp(
          (bankDist - CANAL_BED_HALF) / (CANAL_TOP_HALF - CANAL_BED_HALF),
          0,
          1,
        );
        const ry = THREE.MathUtils.lerp(-CANAL_DEPTH, 0, bankT) - 0.05;
        reedSpots.push({
          x: rx,
          y: ry,
          z: rz,
          yaw: reedRng() * Math.PI * 2,
          sx: 0.75 + reedRng() * 0.55,
          sy: 0.72 + reedRng() * 0.65,
        });
      }
    }

    const maxReeds = Math.min(240, reedSpots.length);
    if (maxReeds > 0) {
      const reedMesh = new THREE.InstancedMesh(reedGeo, reedsMat, maxReeds);
      reedMesh.name = 'ground_canal_reeds';
      reedMesh.castShadow = false;
      reedMesh.receiveShadow = true;
      reedMesh.frustumCulled = true;
      const dummy = new THREE.Object3D();
      const tintCol = new THREE.Color();
      for (let i = 0; i < maxReeds; i++) {
        const sp = reedSpots[i];
        dummy.position.set(sp.x, sp.y, sp.z);
        dummy.rotation.set(0, sp.yaw, 0);
        dummy.scale.set(sp.sx, sp.sy, sp.sx);
        dummy.updateMatrix();
        reedMesh.setMatrixAt(i, dummy.matrix);
        const shade = 0.8 + reedRng() * 0.35;
        tintCol.setRGB(shade, shade * 0.96, shade * 0.86);
        reedMesh.setColorAt(i, tintCol);
      }
      reedMesh.instanceMatrix.needsUpdate = true;
      if (reedMesh.instanceColor) reedMesh.instanceColor.needsUpdate = true;
      reedMesh.computeBoundingBox();
      reedMesh.computeBoundingSphere();
      scene.add(reedMesh);
      disposables.push(reedTex, reedGeo, reedsMat);
      trackedMaterials.push(reedsMat);
    } else {
      reedTex.dispose();
      reedGeo.dispose();
      reedsMat.dispose();
      reedsMat = null;
    }
  }

  // Rapier terrain trimesh (open ground + sunken canal, NO flat collider over canal) + edge barriers + bridge
  if (RAPIER && physicsWorld) {
    const triVerts = [];
    const triIndices = [];
    appendGeometryTrianglesToTrimesh(groundGeo, 0, Y_GROUND_BASE, 0, triVerts, triIndices);
    if (canalData) {
      appendGeometryTrianglesToTrimesh(canalData.geo, 0, 0, 0, triVerts, triIndices);
    }
    const terrainBody = physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.trimesh(new Float32Array(triVerts), new Uint32Array(triIndices)),
      terrainBody,
    );

    // Invisible barriers along both canal edges (open at the bridge) + stream end caps
    if (canalData) {
      const addBarrierSeg = (ax, az, bx, bz) => {
        const dx = bx - ax;
        const dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len < 0.08) return;
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const yaw = Math.atan2(dx, dz);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const body = physicsWorld.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(mx, 1.0, mz)
            .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
        );
        physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(0.18, 2.0, len * 0.5 + 0.15), body);
      };

      const { leftTop, rightTop } = canalData;
      for (let i = 0; i < leftTop.length - 1; i++) {
        const segsL = subtractBridgeOpeningFromSegment(
          leftTop[i][0],
          leftTop[i][1],
          leftTop[i + 1][0],
          leftTop[i + 1][1],
          bridgePose,
        );
        for (let k = 0; k < segsL.length; k++) {
          addBarrierSeg(segsL[k][0][0], segsL[k][0][1], segsL[k][1][0], segsL[k][1][1]);
        }

        const segsR = subtractBridgeOpeningFromSegment(
          rightTop[i][0],
          rightTop[i][1],
          rightTop[i + 1][0],
          rightTop[i + 1][1],
          bridgePose,
        );
        for (let k = 0; k < segsR.length; k++) {
          addBarrierSeg(segsR[k][0][0], segsR[k][0][1], segsR[k][1][0], segsR[k][1][1]);
        }
      }
      const last = leftTop.length - 1;
      addBarrierSeg(leftTop[0][0], leftTop[0][1], rightTop[0][0], rightTop[0][1]);
      addBarrierSeg(leftTop[last][0], leftTop[last][1], rightTop[last][0], rightTop[last][1]);
    }

    // Bridge colliders (deck top at y = 0, solid 0.9 m high x 0.25 m thick side walls)
    if (bridgePose) {
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        bridgePose.yaw,
      );
      const bridgeBody = physicsWorld.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(bridgePose.cx, 0, bridgePose.cz)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      );
      physicsWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(BRIDGE_WIDTH * 0.5, BRIDGE_DECK_THICK * 0.5, BRIDGE_LENGTH * 0.5)
          .setTranslation(0, -BRIDGE_DECK_THICK * 0.5, 0),
        bridgeBody,
      );
      const wallOffsetX = BRIDGE_WIDTH * 0.5 - BRIDGE_WALL_THICK * 0.5;
      physicsWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(
          BRIDGE_WALL_THICK * 0.5,
          BRIDGE_WALL_HEIGHT * 0.5,
          BRIDGE_LENGTH * 0.5,
        ).setTranslation(-wallOffsetX, BRIDGE_WALL_HEIGHT * 0.5, 0),
        bridgeBody,
      );
      physicsWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(
          BRIDGE_WALL_THICK * 0.5,
          BRIDGE_WALL_HEIGHT * 0.5,
          BRIDGE_LENGTH * 0.5,
        ).setTranslation(wallOffsetX, BRIDGE_WALL_HEIGHT * 0.5, 0),
        bridgeBody,
      );
    }

    // Perimeter campus invisible bounds
    const wallThick = 2.0;
    const wallHalfH = 8.0;
    const halfW = boundsWidth * 0.5;
    const halfD = boundsDepth * 0.5;
    const walls = [
      { x: boundsCenterX, z: wb.zMin - wallThick, hx: halfW + wallThick * 2, hz: wallThick },
      { x: boundsCenterX, z: wb.zMax + wallThick, hx: halfW + wallThick * 2, hz: wallThick },
      { x: wb.xMin - wallThick, z: boundsCenterZ, hx: wallThick, hz: halfD + wallThick * 2 },
      { x: wb.xMax + wallThick, z: boundsCenterZ, hx: wallThick, hz: halfD + wallThick * 2 },
    ];
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const body = physicsWorld.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(w.x, wallHalfH, w.z),
      );
      physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(w.hx, wallHalfH, w.hz), body);
    }

    physicsWorld.step();
  }

  // 3. Main & Secondary Ground: bare packed dirt #5A4A33 (canal cutout if overlapping)
  const groundsMat = new THREE.MeshStandardMaterial({
    color: PALETTE.packedDirt,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundsGeos = [];
  for (let i = 0; i < worldData.grounds.length; i++) {
    const g = worldData.grounds[i];
    const pieces = subtractCanalFromPolygon(g.polygon, streamPts, CANAL_TOP_HALF);
    for (let p = 0; p < pieces.length; p++) {
      const shape = createShapeFromXZ(pieces[p]);
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, Y_GROUNDS + i * 0.004, 0);
      groundsGeos.push(normalizeForMerge(geo));
    }

    const center = computePolygonCenter(g.polygon);
    fastTravelTargets.push({
      id: g.id,
      label: g.label || g.id,
      category: 'Ground',
      x: center.x,
      z: center.z,
      yaw: 0,
    });
  }
  if (groundsGeos.length > 0) {
    const mergedGrounds = mergeGeometries(groundsGeos, false);
    const groundsMesh = new THREE.Mesh(mergedGrounds, groundsMat);
    groundsMesh.receiveShadow = true;
    groundsMesh.name = 'ground_dirt_grounds';
    scene.add(groundsMesh);
    disposables.push(mergedGrounds, groundsMat);
    for (let i = 0; i < groundsGeos.length; i++) groundsGeos[i].dispose();
    trackedMaterials.push(groundsMat);
  } else {
    groundsMat.dispose();
  }

  // 4. Dirt zones (clipped against the 11 m canal so no flat dirt crosses the stream)
  const dirtGeos = [];
  for (let i = 0; i < worldData.dirtZones.length; i++) {
    const d = worldData.dirtZones[i];
    if (!d.polygon || d.polygon.length < 3) continue;
    const pieces = subtractCanalFromPolygon(d.polygon, streamPts, CANAL_TOP_HALF);
    for (let p = 0; p < pieces.length; p++) {
      const shape = createShapeFromXZ(pieces[p]);
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, Y_DIRT + i * 0.004, 0);
      dirtGeos.push(normalizeForMerge(geo));
    }
  }
  if (dirtGeos.length > 0) {
    const mergedDirt = mergeGeometries(dirtGeos, false);
    const dirtMat = new THREE.MeshStandardMaterial({
      color: PALETTE.dirt,
      roughness: 0.96,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const dirtMesh = new THREE.Mesh(mergedDirt, dirtMat);
    dirtMesh.receiveShadow = true;
    dirtMesh.name = 'ground_dirt';
    scene.add(dirtMesh);
    disposables.push(mergedDirt, dirtMat);
    for (let i = 0; i < dirtGeos.length; i++) dirtGeos[i].dispose();
    trackedMaterials.push(dirtMat);
  }

  // 5. Roads + hostel_walk: cracked pale concrete #8A877F, NO raised kerbs
  const roadGeos = [];
  for (let i = 0; i < worldData.roads.length; i++) {
    const r = worldData.roads[i];
    const rGeo = createPolylineRibbonGeometry(r.points, r.width, Y_ROAD + i * 0.004, 0.0625);
    if (rGeo) roadGeos.push(normalizeForMerge(rGeo));
  }

  const roadTexture = createRoadTexture(maxAniso);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadTexture,
    roughness: 0.9,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });

  // Add hostel_walk approaches to roadGeos so it shares the cracked pale concrete #8A877F material,
  // stopping cleanly at the 16 m bridge deck ends so there is no flat strip over the canal.
  const hostelWalk = Array.isArray(worldData.footpaths)
    ? worldData.footpaths.find((f) => f.id === 'hostel_walk')
    : null;
  if (hostelWalk && hostelWalk.points?.length >= 2) {
    const hwWidth = hostelWalk.width || 7;
    if (bridgePose) {
      const halfSpan = BRIDGE_LENGTH * 0.5 - 0.05;
      const dNorthEnd = bridgePose.crossingDist - halfSpan;
      const dSouthStart = bridgePose.crossingDist + halfSpan;
      if (dNorthEnd > 0.2) {
        const northBridgePt = [
          bridgePose.walkStart[0] + bridgePose.fx * dNorthEnd,
          bridgePose.walkStart[1] + bridgePose.fz * dNorthEnd,
        ];
        const gA = buildSlopedApproachRibbon(
          bridgePose.walkStart,
          northBridgePt,
          hwWidth,
          Y_ROAD,
          0.0,
          0.0625,
        );
        if (gA) roadGeos.push(normalizeForMerge(gA));
      }
      if (bridgePose.walkLen - dSouthStart > 0.2) {
        const southBridgePt = [
          bridgePose.walkStart[0] + bridgePose.fx * dSouthStart,
          bridgePose.walkStart[1] + bridgePose.fz * dSouthStart,
        ];
        const gB = buildSlopedApproachRibbon(
          bridgePose.walkEnd,
          southBridgePt,
          hwWidth,
          Y_ROAD,
          0.0,
          0.0625,
        );
        if (gB) roadGeos.push(normalizeForMerge(gB));
      }
    } else {
      const hwGeo = createPolylineRibbonGeometry(hostelWalk.points, hwWidth, Y_ROAD + 0.02, 0.0625);
      if (hwGeo) roadGeos.push(normalizeForMerge(hwGeo));
    }
  }

  if (roadGeos.length > 0) {
    const mergedRoads = mergeGeometries(roadGeos, false);
    const roadsMesh = new THREE.Mesh(mergedRoads, roadMat);
    roadsMesh.receiveShadow = true;
    roadsMesh.name = 'ground_roads';
    scene.add(roadsMesh);
    disposables.push(mergedRoads, roadMat, roadTexture);
    for (let i = 0; i < roadGeos.length; i++) roadGeos[i].dispose();
    trackedMaterials.push(roadMat);
  } else {
    roadMat.dispose();
    roadTexture.dispose();
  }

  // 6. Concrete Bridge across the stream on hostel_walk
  let bridgeMat = null;
  if (bridgePose) {
    const bridgeGeo = buildBridgeGeometry(bridgePose);
    bridgeMat = new THREE.MeshStandardMaterial({
      color: PALETTE.road,
      roughness: 0.88,
      metalness: 0.03,
    });
    const bridgeMesh = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridgeMesh.receiveShadow = true;
    bridgeMesh.castShadow = false;
    bridgeMesh.name = 'ground_canal_bridge';
    scene.add(bridgeMesh);
    disposables.push(bridgeGeo, bridgeMat);
    trackedMaterials.push(bridgeMat);
  }

  // 7. Other footpaths (unchanged)
  let footpathMat = null;
  const footpathGeos = [];
  for (let i = 0; i < worldData.footpaths.length; i++) {
    const fp = worldData.footpaths[i];
    if (fp.id === 'hostel_walk') continue;
    const fpGeo = createPolylineRibbonGeometry(fp.points, fp.width || 2.2, Y_FOOTPATH + i * 0.004, 0.07);
    if (fpGeo) footpathGeos.push(normalizeForMerge(fpGeo));
  }
  if (footpathGeos.length > 0) {
    const mergedFootpaths = mergeGeometries(footpathGeos, false);
    footpathMat = new THREE.MeshStandardMaterial({
      color: PALETTE.footpath,
      roughness: 0.9,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    const footpathMesh = new THREE.Mesh(mergedFootpaths, footpathMat);
    footpathMesh.receiveShadow = true;
    footpathMesh.name = 'ground_footpaths';
    scene.add(footpathMesh);
    disposables.push(mergedFootpaths, footpathMat);
    for (let i = 0; i < footpathGeos.length; i++) footpathGeos[i].dispose();
    trackedMaterials.push(footpathMat);
  }

  return {
    groundMat,
    groundsMat: groundsGeos.length > 0 ? groundsMat : null,
    roadMat: roadGeos.length > 0 ? roadMat : null,
    bridgeMat,
    waterMat,
    reedsMat,
    footpathMat,
    fastTravelTargets,
    trackedMaterials,
    disposables,
  };
}

/**
 * Exact surface Y elevation at (x, z) matching buildGroundLayers offsets.
 */
export function getGroundHeightAt(x, z, worldData) {
  if (!worldData) return 0;

  const bridgePose = findHostelWalkBridgePose(worldData);
  if (bridgePose) {
    const dx = x - bridgePose.cx;
    const dz = z - bridgePose.cz;
    const lx = dx * bridgePose.rx + dz * bridgePose.rz;
    const lz = dx * bridgePose.fx + dz * bridgePose.fz;
    if (Math.abs(lx) <= BRIDGE_WIDTH * 0.5 && Math.abs(lz) <= BRIDGE_LENGTH * 0.5) {
      return 0;
    }
  }

  if (Array.isArray(worldData.footpaths)) {
    for (let i = worldData.footpaths.length - 1; i >= 0; i--) {
      const fp = worldData.footpaths[i];
      const pts = fp.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (fp.width || 2.2) * 0.5;
      const rSq = halfW * halfW;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) <= rSq) {
          return fp.id === 'hostel_walk' ? Y_ROAD : Y_FOOTPATH + i * 0.004;
        }
      }
    }
  }

  if (Array.isArray(worldData.roads)) {
    for (let i = worldData.roads.length - 1; i >= 0; i--) {
      const r = worldData.roads[i];
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (r.width || 6.5) * 0.5;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) <= halfW * halfW) {
          return Y_ROAD + i * 0.004;
        }
      }
    }
  }

  const streamPts = worldData.stream?.points;
  if (Array.isArray(streamPts) && streamPts.length >= 2) {
    let minSq = Infinity;
    for (let s = 0; s < streamPts.length - 1; s++) {
      const dSq = distSqToSegment(
        x,
        z,
        streamPts[s][0],
        streamPts[s][1],
        streamPts[s + 1][0],
        streamPts[s + 1][1],
      );
      if (dSq < minSq) minSq = dSq;
    }
    const d = Math.sqrt(minSq);
    if (d <= CANAL_BED_HALF) return -CANAL_DEPTH;
    if (d < CANAL_TOP_HALF) {
      const t = (d - CANAL_BED_HALF) / (CANAL_TOP_HALF - CANAL_BED_HALF);
      return THREE.MathUtils.lerp(-CANAL_DEPTH, 0, t);
    }
  }

  if (Array.isArray(worldData.dirtZones)) {
    for (let i = worldData.dirtZones.length - 1; i >= 0; i--) {
      const d = worldData.dirtZones[i];
      if (d.polygon && d.polygon.length >= 3 && pointInPolygon(x, z, d.polygon)) {
        return Y_DIRT + i * 0.004;
      }
    }
  }

  if (Array.isArray(worldData.grounds)) {
    for (let i = worldData.grounds.length - 1; i >= 0; i--) {
      const g = worldData.grounds[i];
      if (g.polygon && g.polygon.length >= 3 && pointInPolygon(x, z, g.polygon)) {
        return Y_GROUNDS + i * 0.004;
      }
    }
  }

  return Y_GROUND_BASE;
}
