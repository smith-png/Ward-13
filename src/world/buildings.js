import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR_HEIGHT, PALETTE } from './config.js';
import {
  cleanPolygon,
  computePolygonCenter,
  createRng,
  createShapeFromXZ,
  ensureOutwardRingXZ,
  normalizeForMerge,
  pointInPolygon,
  setGeometryVertexColor,
} from './geometryUtils.js';
import { loadBuildingWithFallback } from './buildingModels.js';

function resolveBuildingColors(building, part = null) {
  const override =
    PALETTE.buildingOverrides[building.id] ||
    PALETTE.buildingOverrides[building.kind] ||
    null;

  const wallColor =
    part?.wallColor ??
    building.wallColor ??
    override?.wall ??
    PALETTE.wall;

  const roofColor =
    part?.roofColor ??
    building.roofColor ??
    override?.roof ??
    PALETTE.roof;

  return { wallColor, roofColor };
}

function darkenHex(hex, factor = 0.86) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return c.getHex();
}

/**
 * Push a quad (p0, p1, p2, p3) oriented so its face normal points along (tx, ty, tz).
 */
function pushOrientedQuad(positions, colors, col, p0, p1, p2, p3, tx, ty, tz) {
  const ux = p1[0] - p0[0];
  const uy = p1[1] - p0[1];
  const uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0];
  const vy = p2[1] - p0[1];
  const vz = p2[2] - p0[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;

  if (nx * tx + ny * ty + nz * tz >= 0) {
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2],
    );
  } else {
    positions.push(
      p0[0], p0[1], p0[2],
      p2[0], p2[1], p2[2],
      p1[0], p1[1], p1[2],
      p0[0], p0[1], p0[2],
      p3[0], p3[1], p3[2],
      p2[0], p2[1], p2[2],
    );
  }
  for (let k = 0; k < 6; k++) colors.push(col.r, col.g, col.b);
}

/**
 * Compute outward miter vectors for each vertex of a normalized polygon ring.
 */
function computeRingMiters(ring) {
  const n = ring.length;
  const edgeNormals = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    // Outward normal in XZ for CCW in (x,-z) [CW in XZ]
    edgeNormals[i] = [dz / len, -dx / len];
  }

  const miters = new Array(n);
  for (let i = 0; i < n; i++) {
    const nPrev = edgeNormals[(i - 1 + n) % n];
    const nCurr = edgeNormals[i];
    const bx = nPrev[0] + nCurr[0];
    const bz = nPrev[1] + nCurr[1];
    const bLen = Math.hypot(bx, bz);
    if (bLen < 1e-4) {
      miters[i] = { mx: nCurr[0], mz: nCurr[1], scale: 1 };
    } else {
      const mx = bx / bLen;
      const mz = bz / bLen;
      const dot = mx * nCurr[0] + mz * nCurr[1];
      const scale = Math.min(2.0, 1 / Math.max(0.35, dot));
      miters[i] = { mx, mz, scale };
    }
  }
  return { edgeNormals, miters };
}

function offsetRingOutward(polygon, offsetMetres) {
  const ring = ensureOutwardRingXZ(polygon);
  if (ring.length < 3 || Math.abs(offsetMetres) < 1e-5) return ring;
  const { miters } = computeRingMiters(ring);
  return ring.map((pt, i) => [
    pt[0] + miters[i].mx * offsetMetres * miters[i].scale,
    pt[1] + miters[i].mz * offsetMetres * miters[i].scale,
  ]);
}

/**
 * Build a continuous mitered perimeter band along polygon edges (zero corner box overlaps).
 */
function buildPerimeterBandGeometry(polygon, yBottom, yTop, innerOffset, outerOffset, colorHex) {
  const ring = ensureOutwardRingXZ(polygon);
  const n = ring.length;
  if (n < 3) return null;

  const height = yTop - yBottom;
  const depth = outerOffset - innerOffset;
  if (height <= 0.001 || depth <= 0.001) return null;

  const { edgeNormals, miters } = computeRingMiters(ring);
  const inPts = new Array(n);
  const outPts = new Array(n);

  for (let i = 0; i < n; i++) {
    const p = ring[i];
    const { mx, mz, scale } = miters[i];
    inPts[i] = [p[0] + mx * innerOffset * scale, p[1] + mz * innerOffset * scale];
    outPts[i] = [p[0] + mx * outerOffset * scale, p[1] + mz * outerOffset * scale];
  }

  const col = new THREE.Color(colorHex);
  const positions = [];
  const colors = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [nx, nz] = edgeNormals[i];
    const ia = inPts[i];
    const ib = inPts[j];
    const oa = outPts[i];
    const ob = outPts[j];

    // Outer vertical face
    pushOrientedQuad(
      positions, colors, col,
      [oa[0], yBottom, oa[1]],
      [oa[0], yTop, oa[1]],
      [ob[0], yTop, ob[1]],
      [ob[0], yBottom, ob[1]],
      nx, 0, nz,
    );

    // Inner vertical face
    pushOrientedQuad(
      positions, colors, col,
      [ia[0], yBottom, ia[1]],
      [ib[0], yBottom, ib[1]],
      [ib[0], yTop, ib[1]],
      [ia[0], yTop, ia[1]],
      -nx, 0, -nz,
    );

    // Top face
    pushOrientedQuad(
      positions, colors, col,
      [ia[0], yTop, ia[1]],
      [oa[0], yTop, oa[1]],
      [ob[0], yTop, ob[1]],
      [ib[0], yTop, ib[1]],
      0, 1, 0,
    );

    // Bottom face
    pushOrientedQuad(
      positions, colors, col,
      [ia[0], yBottom, ia[1]],
      [ib[0], yBottom, ib[1]],
      [ob[0], yBottom, ob[1]],
      [oa[0], yBottom, oa[1]],
      0, -1, 0,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const vertCount = positions.length / 3;
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
  return geo;
}

/**
 * Compute oriented bounding box of a polygon aligned to its longest edge.
 */
function computePolygonOBB(ring) {
  let bestLenSq = 0;
  let bestDx = 1;
  let bestDz = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const lSq = dx * dx + dz * dz;
    if (lSq > bestLenSq) {
      bestLenSq = lSq;
      bestDx = dx;
      bestDz = dz;
    }
  }
  const len = Math.sqrt(bestLenSq) || 1;
  const ux = bestDx / len;
  const uz = bestDz / len;
  const vx = -uz;
  const vz = ux;

  const center = computePolygonCenter(ring);
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;

  for (let i = 0; i < ring.length; i++) {
    const rx = ring[i][0] - center.x;
    const rz = ring[i][1] - center.z;
    const u = rx * ux + rz * uz;
    const v = rx * vx + rz * vz;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }

  return { center, ux, uz, vx, vz, minU, maxU, minV, maxV, length: maxU - minU, width: maxV - minV };
}

function addOrientedTriangle(positions, colors, col, ax, ay, az, bx, by, bz, cx, cy, cz, tx, ty, tz) {
  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = cx - ax;
  const vy = cy - ay;
  const vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;

  if (nx * tx + ny * ty + nz * tz >= 0) {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  } else {
    positions.push(ax, ay, az, cx, cy, cz, bx, by, bz);
  }
  for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
}

/**
 * Build roof geometry split into main shell parts (deck/pitched slopes) and trim parts (parapets/copings/eaves).
 */
function buildRoofGeometries(polygon, holes, height, roofType, wallColorHex, roofColorHex) {
  const ring = ensureOutwardRingXZ(polygon);
  if (ring.length < 3) return { mainRoofGeo: null, trimRoofGeo: null };

  const mainParts = [];
  const trimParts = [];
  const type = roofType || 'flat';

  if (type === 'flat') {
    // Inner roof deck lifted cleanly (+0.08 m) above the wall core top cap
    const shape = createShapeFromXZ(ring, holes);
    const deckGeo = new THREE.ShapeGeometry(shape);
    deckGeo.rotateX(-Math.PI / 2);
    deckGeo.translate(0, height + 0.08, 0);
    mainParts.push(normalizeForMerge(deckGeo, roofColorHex));

    // Perimeter parapet wall (>= 0.05 m protrusion) + coping lip
    const parapet = buildPerimeterBandGeometry(
      ring,
      height - 0.08,
      height + 0.64,
      -0.28,
      0.16,
      darkenHex(wallColorHex, 0.9),
    );
    if (parapet) trimParts.push(parapet);

    const coping = buildPerimeterBandGeometry(
      ring,
      height + 0.60,
      height + 0.74,
      -0.32,
      0.22,
      roofColorHex,
    );
    if (coping) trimParts.push(coping);
  } else {
    // Pitched roof (gabled or hipped) with overhanging eave band
    const eaveBand = buildPerimeterBandGeometry(
      ring,
      height - 0.18,
      height + 0.08,
      -0.12,
      0.42,
      darkenHex(roofColorHex, 0.85),
    );
    if (eaveBand) trimParts.push(eaveBand);

    const obb = computePolygonOBB(ring);
    const span = Math.max(3, Math.min(obb.length, obb.width));
    const ridgeH = THREE.MathUtils.clamp(span * 0.24, 1.3, 3.6);
    const roofCol = new THREE.Color(roofColorHex);
    const gableWallCol = new THREE.Color(wallColorHex);
    const baseRoofY = height + 0.05;

    const positions = [];
    const colors = [];

    if (ring.length === 4 && (!holes || holes.length === 0)) {
      const overhang = 0.42;
      const expanded = offsetRingOutward(ring, overhang);

      const uMid = (obb.minU + obb.maxU) * 0.5;
      const vMid = (obb.minV + obb.maxV) * 0.5;
      const alongU = obb.length >= obb.width;
      const halfMajor = (alongU ? obb.length : obb.width) * 0.5 + overhang;
      const halfMinor = (alongU ? obb.width : obb.length) * 0.5 + overhang;
      const ridgeInset = type === 'hipped' ? Math.min(halfMajor * 0.65, halfMinor * 0.85) : 0;

      const toWorld = (u, v, y) => [
        obb.center.x + u * obb.ux + v * obb.vx,
        y,
        obb.center.z + u * obb.uz + v * obb.vz,
      ];

      let rA;
      let rB;
      if (alongU) {
        rA = toWorld(obb.minU - overhang + ridgeInset, vMid, baseRoofY + ridgeH);
        rB = toWorld(obb.maxU + overhang - ridgeInset, vMid, baseRoofY + ridgeH);
      } else {
        rA = toWorld(uMid, obb.minV - overhang + ridgeInset, baseRoofY + ridgeH);
        rB = toWorld(uMid, obb.maxV + overhang - ridgeInset, baseRoofY + ridgeH);
      }

      for (let i = 0; i < 4; i++) {
        const a = expanded[i];
        const b = expanded[(i + 1) % 4];
        const mx = (a[0] + b[0]) * 0.5 - obb.center.x;
        const mz = (a[1] + b[1]) * 0.5 - obb.center.z;
        const mu = mx * obb.ux + mz * obb.uz;
        const mv = mx * obb.vx + mz * obb.vz;

        const dA = Math.hypot(a[0] - rA[0], a[1] - rA[2]);
        const dB = Math.hypot(a[0] - rB[0], a[1] - rB[2]);
        const isEndEdge = alongU
          ? Math.abs(mu) > Math.abs(mv) * (obb.length / Math.max(1, obb.width)) * 0.65
          : Math.abs(mv) > Math.abs(mu) * (obb.width / Math.max(1, obb.length)) * 0.65;

        if (isEndEdge) {
          const ridgePt = dA < dB ? rA : rB;
          const col = type === 'gabled' ? gableWallCol : roofCol;
          addOrientedTriangle(
            positions,
            colors,
            col,
            a[0], baseRoofY, a[1],
            ridgePt[0], ridgePt[1], ridgePt[2],
            b[0], baseRoofY, b[1],
            mx, 0.35, mz,
          );
        } else {
          const daA = Math.hypot(a[0] - rA[0], a[1] - rA[2]);
          const daB = Math.hypot(a[0] - rB[0], a[1] - rB[2]);
          const firstR = daA <= daB ? rA : rB;
          const secondR = daA <= daB ? rB : rA;

          addOrientedTriangle(
            positions,
            colors,
            roofCol,
            a[0], baseRoofY, a[1],
            firstR[0], firstR[1], firstR[2],
            b[0], baseRoofY, b[1],
            0, 1, 0,
          );
          addOrientedTriangle(
            positions,
            colors,
            roofCol,
            b[0], baseRoofY, b[1],
            firstR[0], firstR[1], firstR[2],
            secondR[0], secondR[1], secondR[2],
            0, 1, 0,
          );
        }
      }
    } else {
      const shape = createShapeFromXZ(ring, holes);
      const pts2D = shape.extractPoints(1);
      const contour = pts2D.shape;
      const holePts = pts2D.holes || [];
      const faces = THREE.ShapeUtils.triangulateShape(contour, holePts);
      const allPts = contour.concat(...holePts);

      const center = computePolygonCenter(ring);
      const cx = center.x;
      const cz = center.z;
      const centerInside = pointInPolygon(cx, cz, ring);

      if (centerInside && (!holes || holes.length === 0)) {
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          addOrientedTriangle(
            positions,
            colors,
            roofCol,
            a[0], height + 0.08, a[1],
            cx, height + ridgeH * 0.85, cz,
            b[0], height + 0.08, b[1],
            0, 1, 0,
          );
        }
      } else {
        for (let f = 0; f < faces.length; f++) {
          const tri = faces[f];
          const p0 = allPts[tri[0]];
          const p1 = allPts[tri[1]];
          const p2 = allPts[tri[2]];
          const mx = (p0.x + p1.x + p2.x) / 3;
          const mz = -(p0.y + p1.y + p2.y) / 3;
          const hMid = height + ridgeH * 0.42;
          addOrientedTriangle(positions, colors, roofCol, p0.x, height + 0.08, -p0.y, mx, hMid, mz, p1.x, height + 0.08, -p1.y, 0, 1, 0);
          addOrientedTriangle(positions, colors, roofCol, p1.x, height + 0.08, -p1.y, mx, hMid, mz, p2.x, height + 0.08, -p2.y, 0, 1, 0);
          addOrientedTriangle(positions, colors, roofCol, p2.x, height + 0.08, -p2.y, mx, hMid, mz, p0.x, height + 0.08, -p0.y, 0, 1, 0);
        }
      }
    }

    if (positions.length > 0) {
      const roofGeo = new THREE.BufferGeometry();
      roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      roofGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      roofGeo.computeVertexNormals();
      const vertCount = positions.length / 3;
      roofGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vertCount * 2), 2));
      mainParts.push(roofGeo);
    }
  }

  let mainRoofGeo = null;
  if (mainParts.length > 0) {
    mainRoofGeo = mergeGeometries(mainParts, false);
    for (let i = 0; i < mainParts.length; i++) mainParts[i].dispose();
  }

  let trimRoofGeo = null;
  if (trimParts.length > 0) {
    trimRoofGeo = mergeGeometries(trimParts, false);
    for (let i = 0; i < trimParts.length; i++) trimParts[i].dispose();
  }

  return { mainRoofGeo, trimRoofGeo };
}

/**
 * Create unit geometry for dark window box protruding 0.06 m from the wall
 * and slightly larger surrounding frame protruding 0.09 m, with zero coplanar quads.
 */
function createWindowUnitGeometries() {
  // 1. Dark glass box: z spans [-0.02, +0.06] (embedded in wall, protrudes 0.06 m)
  const glassGeo = new THREE.BoxGeometry(1.52, 1.44, 0.08);
  glassGeo.translate(0, 0, 0.02);

  // 2. Surrounding frame protruding 0.09 m, overlapping joints cleanly (no coplanar faces)
  const parts = [];

  // Left & right side stiles: z in [-0.026, +0.086], y in [-0.73, +0.73], x in [±0.75, ±0.93]
  const stileL = new THREE.BoxGeometry(0.18, 1.46, 0.112);
  stileL.translate(-0.84, 0, 0.03);
  parts.push(normalizeForMerge(stileL, PALETTE.windowFrame));

  const stileR = new THREE.BoxGeometry(0.18, 1.46, 0.112);
  stileR.translate(0.84, 0, 0.03);
  parts.push(normalizeForMerge(stileR, PALETTE.windowFrame));

  // Top lintel: z in [-0.03, +0.09] (protrudes 0.09 m), y in [0.71, 0.85], x in [-0.95, +0.95]
  const lintel = new THREE.BoxGeometry(1.9, 0.14, 0.12);
  lintel.translate(0, 0.78, 0.03);
  parts.push(normalizeForMerge(lintel, PALETTE.trim));

  // Bottom sill: z in [-0.033, +0.093] (~0.09 m proud sill), y in [-0.85, -0.71], x in [-0.97, +0.97]
  const sill = new THREE.BoxGeometry(1.94, 0.14, 0.126);
  sill.translate(0, -0.78, 0.03);
  parts.push(normalizeForMerge(sill, PALETTE.trim));

  // Central slender mullion: z in [-0.015, +0.075], y in [-0.735, +0.735]
  const mullion = new THREE.BoxGeometry(0.07, 1.47, 0.09);
  mullion.translate(0, 0, 0.03);
  parts.push(normalizeForMerge(mullion, PALETTE.windowFrame));

  const frameGeo = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();

  return { glassGeo, frameGeo };
}

/**
 * Create unit geometry for ground-level building entrance door (panel + frame + canopy + step).
 * All sub-boxes overlap joints cleanly with zero coplanar quads against wall, plinth, or ground.
 */
function createDoorUnitGeometry() {
  const parts = [];

  // Dark door leaf proud of plinth (z in [-0.02, +0.16])
  const leaf = new THREE.BoxGeometry(1.72, 2.24, 0.18);
  leaf.translate(0, 1.28, 0.07);
  parts.push(normalizeForMerge(leaf, PALETTE.door));

  // Left & right jamb piers (z in [-0.03, +0.22])
  const jambL = new THREE.BoxGeometry(0.24, 2.46, 0.25);
  jambL.translate(-0.96, 1.21, 0.095);
  parts.push(normalizeForMerge(jambL, PALETTE.doorFrame));

  const jambR = new THREE.BoxGeometry(0.24, 2.46, 0.25);
  jambR.translate(0.96, 1.21, 0.095);
  parts.push(normalizeForMerge(jambR, PALETTE.doorFrame));

  // Entrance canopy overhang (z in [-0.04, +0.92])
  const canopy = new THREE.BoxGeometry(2.5, 0.18, 0.96);
  canopy.translate(0, 2.5, 0.44);
  parts.push(normalizeForMerge(canopy, PALETTE.trim));

  // Threshold step rooted below ground level (y in [-0.04, +0.20])
  const step = new THREE.BoxGeometry(2.4, 0.24, 0.76);
  step.translate(0, 0.08, 0.34);
  parts.push(normalizeForMerge(step, PALETTE.plinth));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

/**
 * Create unit geometry for overhead roof water tank (base embedded slightly into roof deck).
 */
function createRoofTankUnitGeometry() {
  const parts = [];

  const stand = new THREE.BoxGeometry(1.4, 0.46, 1.4);
  stand.translate(0, 0.2, 0);
  parts.push(normalizeForMerge(stand, PALETTE.waterTankStand));

  const tank = new THREE.CylinderGeometry(0.68, 0.68, 1.45, 10);
  tank.translate(0, 0.42 + 0.725, 0);
  parts.push(normalizeForMerge(tank, PALETTE.roofTank));

  const lid = new THREE.CylinderGeometry(0.32, 0.45, 0.16, 8);
  lid.translate(0, 1.94, 0);
  parts.push(normalizeForMerge(lid, darkenHex(PALETTE.roofTank, 0.8)));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

/**
 * Generate buildings from data:
 * - Static walls, plinth, floor bands, and roof merged PER BUILDING (frustum culling kept)
 * - Windows, doors, and roof tanks instanced across campus
 * - Rapier trimesh colliders per building part
 */
export function buildBuildings(buildingsData, scene, RAPIER, physicsWorld) {
  const disposables = [];
  const trackedMaterials = [];
  const buildingMeshes = [];
  const labelTargets = [];

  const windowInstances = []; // { x, y, z, yaw }
  const doorInstances = []; // { x, y, z, yaw }
  const tankInstances = []; // { x, y, z, yaw }

  // Shared material for main walls & roofs (no polygonOffset)
  const buildingStaticMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Shared material for protruding trim bands, plinths, parapets, and eaves
  const buildingTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  disposables.push(buildingStaticMat, buildingTrimMat);
  trackedMaterials.push(buildingStaticMat, buildingTrimMat);

  const rng = createRng(9090);

  for (let bIdx = 0; bIdx < buildingsData.length; bIdx++) {
    const b = buildingsData[bIdx];
    const mainFloors = Math.max(1, Number(b.floors) || 1);
    const mainHeight = mainFloors * FLOOR_HEIGHT;
    const center = computePolygonCenter(b.footprint);

    const allParts = [
      {
        footprint: b.footprint,
        holes: b.holes || null,
        floors: mainFloors,
        roofType: b.roofType || 'flat',
        wallColor: b.wallColor,
        roofColor: b.roofColor,
        isMain: true,
      },
    ];

    if (Array.isArray(b.wings)) {
      for (let w = 0; w < b.wings.length; w++) {
        const wing = b.wings[w];
        if (!wing || !Array.isArray(wing.footprint) || wing.footprint.length < 3) continue;
        allParts.push({
          footprint: offsetRingOutward(wing.footprint, 0.04),
          holes: wing.holes || null,
          floors: Math.max(1, Number(wing.floors) || mainFloors),
          roofType: wing.roofType || b.roofType || 'flat',
          wallColor: wing.wallColor ?? b.wallColor,
          roofColor: wing.roofColor ?? b.roofColor,
          isMain: false,
        });
      }
    }

    let maxPartHeight = mainHeight;
    for (let p = 0; p < allParts.length; p++) {
      maxPartHeight = Math.max(maxPartHeight, allParts[p].floors * FLOOR_HEIGHT);
    }

    labelTargets.push({
      id: b.id,
      label: b.name || b.label || b.id,
      x: center.x,
      y: maxPartHeight + 2.6,
      z: center.z,
      isGate: false,
    });

    if (b.model) {
      loadBuildingWithFallback(
        {
          id: b.id,
          x: center.x,
          z: center.z,
          width: 10,
          depth: 10,
          height: mainHeight,
          model: b.model,
          colour: resolveBuildingColors(b).wallColor,
        },
        scene,
        (geo, mat) => {
          if (geo) disposables.push(geo);
          if (mat) disposables.push(mat);
        },
        (mat) => {
          if (mat && !trackedMaterials.includes(mat)) trackedMaterials.push(mat);
        },
      );
      continue;
    }

    const buildingMainGeos = [];
    const buildingTrimGeos = [];

    for (let pIdx = 0; pIdx < allParts.length; pIdx++) {
      const part = allParts[pIdx];
      const floors = part.floors;
      const height = floors * FLOOR_HEIGHT + (part.isMain ? 0 : 0.04);
      const { wallColor, roofColor } = resolveBuildingColors(b, part);
      const ring = ensureOutwardRingXZ(part.footprint);
      if (ring.length < 3) continue;

      // 1. Extruded solid wall core (starts slightly below y=0 so bottom never z-fights ground)
      const shape = createShapeFromXZ(ring, part.holes);
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: height + 0.06,
        bevelEnabled: false,
        curveSegments: 1,
        steps: 1,
      });
      extrudeGeo.rotateX(-Math.PI / 2);
      extrudeGeo.translate(0, -0.06, 0);

      // Rapier trimesh collider for this part
      if (RAPIER && physicsWorld) {
        const colRaw = extrudeGeo.clone();
        colRaw.deleteAttribute('normal');
        colRaw.deleteAttribute('uv');
        const welded = mergeVertices(colRaw, 1e-4);
        colRaw.dispose();

        const posAttr = welded.getAttribute('position');
        const vertices = new Float32Array(posAttr.array);
        let indices;
        if (welded.index) {
          indices = new Uint32Array(welded.index.array);
        } else {
          indices = new Uint32Array(posAttr.count);
          for (let k = 0; k < posAttr.count; k++) indices[k] = k;
        }
        welded.dispose();

        const fixedBody = physicsWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed());
        physicsWorld.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices), fixedBody);
      }

      buildingMainGeos.push(normalizeForMerge(extrudeGeo, wallColor));

      // 2. Ground-floor plinth (>= 0.05 m protrusion: 0.14 m)
      const plinthGeo = buildPerimeterBandGeometry(
        ring,
        -0.06,
        0.56,
        -0.06,
        0.14,
        darkenHex(wallColor, 0.72),
      );
      if (plinthGeo) buildingTrimGeos.push(plinthGeo);

      // 3. Floor-line horizontal bands at every floor (>= 0.05 m protrusion: 0.10 m)
      const bandColor = darkenHex(wallColor, 0.85);
      for (let f = 1; f < floors; f++) {
        const bandY = f * FLOOR_HEIGHT;
        const bandGeo = buildPerimeterBandGeometry(
          ring,
          bandY - 0.11,
          bandY + 0.11,
          -0.05,
          0.10,
          bandColor,
        );
        if (bandGeo) buildingTrimGeos.push(bandGeo);
      }

      // 4. Roof (deck/slopes in main, parapets/copings/eaves in trim)
      const { mainRoofGeo, trimRoofGeo } = buildRoofGeometries(
        ring,
        part.holes,
        height,
        part.roofType,
        wallColor,
        roofColor,
      );
      if (mainRoofGeo) buildingMainGeos.push(mainRoofGeo);
      if (trimRoofGeo) buildingTrimGeos.push(trimRoofGeo);

      // 5. Find longest exterior wall on main part for ground-floor door
      let longestEdgeIdx = -1;
      let longestEdgeLen = 0;
      if (part.isMain) {
        for (let e = 0; e < ring.length; e++) {
          const a = ring[e];
          const c = ring[(e + 1) % ring.length];
          const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
          if (len > longestEdgeLen) {
            longestEdgeLen = len;
            longestEdgeIdx = e;
          }
        }
      }

      const isOccludedBySiblingPart = (wx, wz, floorNum) => {
        for (let otherIdx = 0; otherIdx < allParts.length; otherIdx++) {
          if (otherIdx === pIdx) continue;
          const other = allParts[otherIdx];
          if (floorNum < other.floors && pointInPolygon(wx, wz, other.footprint)) {
            return true;
          }
        }
        return false;
      };

      // 6. Place door on longest wall at ground level
      let doorMidDist = -1;
      if (part.isMain && longestEdgeIdx !== -1) {
        const a = ring[longestEdgeIdx];
        const c = ring[(longestEdgeIdx + 1) % ring.length];
        const dx = c[0] - a[0];
        const dz = c[1] - a[1];
        const len = Math.hypot(dx, dz) || 1;
        const nx = dz / len;
        const nz = -dx / len;
        const yaw = Math.atan2(nx, nz);
        const mx = (a[0] + c[0]) * 0.5;
        const mz = (a[1] + c[1]) * 0.5;
        if (!isOccludedBySiblingPart(mx + nx * 0.25, mz + nz * 0.25, 0)) {
          doorInstances.push({ x: mx, y: 0, z: mz, yaw });
          doorMidDist = len * 0.5;
        }
      }

      // 7. Place aligned window bays (~every 3.0 m) on every floor along each wall
      const BAY_SPACING = 3.0;
      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const c = ring[(e + 1) % ring.length];
        const dx = c[0] - a[0];
        const dz = c[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 3.4) continue;

        const nx = dz / len;
        const nz = -dx / len;
        const yaw = Math.atan2(nx, nz);

        const usableLen = len - 1.4;
        const bayCount = Math.max(1, Math.floor(usableLen / BAY_SPACING));
        const actualStep = usableLen / bayCount;
        const startDist = (len - actualStep * (bayCount - 1)) * 0.5;

        for (let bBay = 0; bBay < bayCount; bBay++) {
          const distAlong = startDist + bBay * actualStep;
          const t = distAlong / len;
          const wx = a[0] + dx * t;
          const wz = a[1] + dz * t;

          for (let f = 0; f < floors; f++) {
            if (f === 0 && e === longestEdgeIdx && doorMidDist >= 0 && Math.abs(distAlong - doorMidDist) < 1.9) {
              continue;
            }
            if (isOccludedBySiblingPart(wx + nx * 0.3, wz + nz * 0.3, f)) {
              continue;
            }
            const wy = f * FLOOR_HEIGHT + 1.55;
            windowInstances.push({ x: wx, y: wy, z: wz, yaw });
          }
        }
      }

      // 8. Place roof tank on flat roofs
      if (part.roofType === 'flat') {
        const partCenter = computePolygonCenter(ring);
        if (pointInPolygon(partCenter.x, partCenter.z, ring)) {
          tankInstances.push({
            x: partCenter.x,
            y: height + 0.08,
            z: partCenter.z,
            yaw: rng() * Math.PI * 2,
          });
        }
      }
    }

    if (buildingMainGeos.length > 0) {
      const mergedBuilding = mergeGeometries(buildingMainGeos, false);
      for (let g = 0; g < buildingMainGeos.length; g++) buildingMainGeos[g].dispose();

      mergedBuilding.computeBoundingSphere();
      const mesh = new THREE.Mesh(mergedBuilding, buildingStaticMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `building_${b.id}`;
      scene.add(mesh);
      buildingMeshes.push(mesh);
      disposables.push(mergedBuilding);
    }

    if (buildingTrimGeos.length > 0) {
      const mergedTrim = mergeGeometries(buildingTrimGeos, false);
      for (let g = 0; g < buildingTrimGeos.length; g++) buildingTrimGeos[g].dispose();

      mergedTrim.computeBoundingSphere();
      const trimMesh = new THREE.Mesh(mergedTrim, buildingTrimMat);
      trimMesh.castShadow = false;
      trimMesh.receiveShadow = true;
      trimMesh.name = `building_trim_${b.id}`;
      scene.add(trimMesh);
      disposables.push(mergedTrim);
    }
  }

  // --- InstancedMesh batches for all windows, frames, doors, and roof tanks ---
  const dummy = new THREE.Object3D();

  if (windowInstances.length > 0) {
    const { glassGeo, frameGeo } = createWindowUnitGeometries();

    const glassMat = new THREE.MeshStandardMaterial({
      color: PALETTE.windowGlass,
      roughness: 0.14,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const glassMesh = new THREE.InstancedMesh(glassGeo, glassMat, windowInstances.length);
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = true;

    const frameMesh = new THREE.InstancedMesh(frameGeo, frameMat, windowInstances.length);
    frameMesh.castShadow = false;
    frameMesh.receiveShadow = true;

    for (let i = 0; i < windowInstances.length; i++) {
      const w = windowInstances[i];
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(0, w.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      glassMesh.setMatrixAt(i, dummy.matrix);
      frameMesh.setMatrixAt(i, dummy.matrix);
    }
    glassMesh.instanceMatrix.needsUpdate = true;
    frameMesh.instanceMatrix.needsUpdate = true;
    glassMesh.computeBoundingSphere();
    frameMesh.computeBoundingSphere();

    scene.add(glassMesh);
    scene.add(frameMesh);
    disposables.push(glassGeo, frameGeo, glassMat, frameMat);
    trackedMaterials.push(glassMat, frameMat);
  }

  if (doorInstances.length > 0) {
    const doorGeo = createDoorUnitGeometry();
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const doorMesh = new THREE.InstancedMesh(doorGeo, doorMat, doorInstances.length);
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;

    for (let i = 0; i < doorInstances.length; i++) {
      const d = doorInstances[i];
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      doorMesh.setMatrixAt(i, dummy.matrix);
    }
    doorMesh.instanceMatrix.needsUpdate = true;
    doorMesh.computeBoundingSphere();
    scene.add(doorMesh);
    disposables.push(doorGeo, doorMat);
    trackedMaterials.push(doorMat);
  }

  if (tankInstances.length > 0) {
    const tankGeo = createRoofTankUnitGeometry();
    const tankMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.15,
    });
    const tankMesh = new THREE.InstancedMesh(tankGeo, tankMat, tankInstances.length);
    tankMesh.castShadow = true;
    tankMesh.receiveShadow = true;

    for (let i = 0; i < tankInstances.length; i++) {
      const t = tankInstances[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tankMesh.setMatrixAt(i, dummy.matrix);
    }
    tankMesh.instanceMatrix.needsUpdate = true;
    tankMesh.computeBoundingSphere();
    scene.add(tankMesh);
    disposables.push(tankGeo, tankMat);
    trackedMaterials.push(tankMat);
  }

  return {
    buildingMeshes,
    labelTargets,
    trackedMaterials,
    disposables,
    stats: {
      buildingCount: buildingsData.length,
      windowCount: windowInstances.length,
      doorCount: doorInstances.length,
      tankCount: tankInstances.length,
    },
  };
}
