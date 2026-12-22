import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR_HEIGHT, PALETTE } from './config.js';
import {
  computePolygonCenter,
  createRng,
  createShapeFromXZ,
  distSqToPolygonEdges,
  ensureOutwardRingXZ,
  getHospitalDoorCenter,
  hashCoords,
  normalizeForMerge,
  pointInPolygon,
} from './geometryUtils.js';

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

function computeRingMiters(ring) {
  const n = ring.length;
  const edgeNormals = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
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

    pushOrientedQuad(
      positions, colors, col,
      [oa[0], yBottom, oa[1]],
      [oa[0], yTop, oa[1]],
      [ob[0], yTop, ob[1]],
      [ob[0], yBottom, ob[1]],
      nx, 0, nz,
    );

    pushOrientedQuad(
      positions, colors, col,
      [ia[0], yBottom, ia[1]],
      [ib[0], yBottom, ib[1]],
      [ib[0], yTop, ib[1]],
      [ia[0], yTop, ia[1]],
      -nx, 0, -nz,
    );

    pushOrientedQuad(
      positions, colors, col,
      [ia[0], yTop, ia[1]],
      [oa[0], yTop, oa[1]],
      [ob[0], yTop, ob[1]],
      [ib[0], yTop, ib[1]],
      0, 1, 0,
    );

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

function buildRoofGeometries(polygon, holes, height, roofType, wallColorHex, roofColorHex) {
  const ring = ensureOutwardRingXZ(polygon);
  if (ring.length < 3) return { mainRoofGeo: null, trimRoofGeo: null };

  const mainParts = [];
  const trimParts = [];
  const type = roofType || 'flat';

  if (type === 'flat') {
    const shape = createShapeFromXZ(ring, holes);
    const deckGeo = new THREE.ShapeGeometry(shape);
    deckGeo.rotateX(-Math.PI / 2);
    deckGeo.translate(0, height + 0.08, 0);
    mainParts.push(normalizeForMerge(deckGeo, roofColorHex));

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
            positions, colors, col,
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
            positions, colors, roofCol,
            a[0], baseRoofY, a[1],
            firstR[0], firstR[1], firstR[2],
            b[0], baseRoofY, b[1],
            0, 1, 0,
          );
          addOrientedTriangle(
            positions, colors, roofCol,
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
            positions, colors, roofCol,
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

function createWindowUnitGeometries() {
  const glassGeo = new THREE.BoxGeometry(1.52, 1.44, 0.08);
  glassGeo.translate(0, 0, 0.02);

  const parts = [];
  const stileL = new THREE.BoxGeometry(0.18, 1.46, 0.112);
  stileL.translate(-0.84, 0, 0.03);
  parts.push(normalizeForMerge(stileL, PALETTE.windowFrame));

  const stileR = new THREE.BoxGeometry(0.18, 1.46, 0.112);
  stileR.translate(0.84, 0, 0.03);
  parts.push(normalizeForMerge(stileR, PALETTE.windowFrame));

  const lintel = new THREE.BoxGeometry(1.9, 0.14, 0.12);
  lintel.translate(0, 0.78, 0.03);
  parts.push(normalizeForMerge(lintel, PALETTE.trim));

  const sill = new THREE.BoxGeometry(1.94, 0.14, 0.126);
  sill.translate(0, -0.78, 0.03);
  parts.push(normalizeForMerge(sill, PALETTE.trim));

  const mullion = new THREE.BoxGeometry(0.07, 1.47, 0.09);
  mullion.translate(0, 0, 0.03);
  parts.push(normalizeForMerge(mullion, PALETTE.windowFrame));

  const frameGeo = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();

  return { glassGeo, frameGeo };
}

function createDoorUnitGeometry() {
  const parts = [];

  const leaf = new THREE.BoxGeometry(1.72, 2.24, 0.18);
  leaf.translate(0, 1.28, 0.07);
  parts.push(normalizeForMerge(leaf, PALETTE.door));

  const jambL = new THREE.BoxGeometry(0.24, 2.46, 0.25);
  jambL.translate(-0.96, 1.21, 0.095);
  parts.push(normalizeForMerge(jambL, PALETTE.doorFrame));

  const jambR = new THREE.BoxGeometry(0.24, 2.46, 0.25);
  jambR.translate(0.96, 1.21, 0.095);
  parts.push(normalizeForMerge(jambR, PALETTE.doorFrame));

  const canopy = new THREE.BoxGeometry(2.5, 0.18, 0.96);
  canopy.translate(0, 2.5, 0.44);
  parts.push(normalizeForMerge(canopy, PALETTE.trim));

  const step = new THREE.BoxGeometry(2.4, 0.24, 0.76);
  step.translate(0, 0.08, 0.34);
  parts.push(normalizeForMerge(step, PALETTE.plinth));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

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

function getBuildingParts(b) {
  const mainFloors = Math.max(1, Number(b.floors) || 1);
  const parts = [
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
      parts.push({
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
  return parts;
}

function splitAndBakeWallGroundAO(geo, aoHeight = 1.8, minFactor = 0.62) {
  const posAttr = geo.getAttribute('position');
  const normAttr = geo.getAttribute('normal');
  const uvAttr = geo.getAttribute('uv');
  const colAttr = geo.getAttribute('color');
  if (!posAttr || !colAttr) return geo;

  const newPos = [];
  const newNorm = [];
  const newUv = [];
  const newCol = [];

  const pushVert = (vx, vy, vz, nx, ny, nz, u, v, r, g, b) => {
    newPos.push(vx, vy, vz);
    newNorm.push(nx, ny, nz);
    newUv.push(u, v);
    newCol.push(r, g, b);
  };

  const lerpVert = (a, b, t) => ({
    x: a.x + (b.x - a.x) * t,
    y: aoHeight,
    z: a.z + (b.z - a.z) * t,
    nx: a.nx + (b.nx - a.nx) * t,
    ny: a.ny + (b.ny - a.ny) * t,
    nz: a.nz + (b.nz - a.nz) * t,
    u: a.u + (b.u - a.u) * t,
    v: a.v + (b.v - a.v) * t,
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });

  const pushTri = (a, b, c) => {
    pushVert(a.x, a.y, a.z, a.nx, a.ny, a.nz, a.u, a.v, a.r, a.g, a.b);
    pushVert(b.x, b.y, b.z, b.nx, b.ny, b.nz, b.u, b.v, b.r, b.g, b.b);
    pushVert(c.x, c.y, c.z, c.nx, c.ny, c.nz, c.u, c.v, c.r, c.g, c.b);
  };

  const readVert = (idx) => ({
    x: posAttr.getX(idx),
    y: posAttr.getY(idx),
    z: posAttr.getZ(idx),
    nx: normAttr ? normAttr.getX(idx) : 0,
    ny: normAttr ? normAttr.getY(idx) : 1,
    nz: normAttr ? normAttr.getZ(idx) : 0,
    u: uvAttr ? uvAttr.getX(idx) : 0,
    v: uvAttr ? uvAttr.getY(idx) : 0,
    r: colAttr.getX(idx),
    g: colAttr.getY(idx),
    b: colAttr.getZ(idx),
  });

  for (let i = 0; i < posAttr.count; i += 3) {
    const v0 = readVert(i);
    const v1 = readVert(i + 1);
    const v2 = readVert(i + 2);
    const verts = [v0, v1, v2];
    const above = [v0.y > aoHeight + 1e-4, v1.y > aoHeight + 1e-4, v2.y > aoHeight + 1e-4];
    const aboveCount = (above[0] ? 1 : 0) + (above[1] ? 1 : 0) + (above[2] ? 1 : 0);

    if (aboveCount === 0 || aboveCount === 3) {
      pushTri(v0, v1, v2);
      continue;
    }

    // Rotate vertex order so isolated vertex is at index 0 (preserving winding)
    const targetAbove = aboveCount === 1;
    let rot = 0;
    if (above[1] === targetAbove) rot = 1;
    else if (above[2] === targetAbove) rot = 2;

    const a = verts[rot];
    const b = verts[(rot + 1) % 3];
    const c = verts[(rot + 2) % 3];
    const tAB = (aoHeight - a.y) / (b.y - a.y || 1e-5);
    const tAC = (aoHeight - a.y) / (c.y - a.y || 1e-5);
    const mAB = lerpVert(a, b, tAB);
    const mAC = lerpVert(a, c, tAC);

    pushTri(a, mAB, mAC);
    pushTri(mAB, b, c);
    pushTri(mAB, c, mAC);
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  outGeo.setAttribute('normal', new THREE.Float32BufferAttribute(newNorm, 3));
  outGeo.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));

  const vertTotal = newPos.length / 3;
  for (let i = 0; i < vertTotal; i++) {
    const y = newPos[i * 3 + 1];
    if (y < aoHeight) {
      const t = THREE.MathUtils.clamp(y / aoHeight, 0, 1);
      const smooth = t * t * (3 - 2 * t);
      const ao = minFactor + (1 - minFactor) * smooth;
      newCol[i * 3] *= ao;
      newCol[i * 3 + 1] *= ao;
      newCol[i * 3 + 2] *= ao;
    }
  }
  outGeo.setAttribute('color', new THREE.Float32BufferAttribute(newCol, 3));
  geo.dispose();
  return outGeo;
}

export function createBuildingSharedResources(options = {}) {
  const { rainStreakMap = null } = options;

  const buildingStaticMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.05,
  });

  const buildingTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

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

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const tankMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.15,
  });

  const rainStreakMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rainStreakMap,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    roughness: 0.78,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const { glassGeo, frameGeo } = createWindowUnitGeometries();
  const doorGeo = createDoorUnitGeometry();
  const tankGeo = createRoofTankUnitGeometry();

  const trackedMaterials = [
    buildingStaticMat,
    buildingTrimMat,
    glassMat,
    frameMat,
    doorMat,
    tankMat,
    rainStreakMat,
  ];

  function dispose() {
    glassGeo.dispose();
    frameGeo.dispose();
    doorGeo.dispose();
    tankGeo.dispose();
    for (let i = 0; i < trackedMaterials.length; i++) {
      trackedMaterials[i].dispose();
    }
  }

  return {
    buildingStaticMat,
    buildingTrimMat,
    glassMat,
    frameMat,
    doorMat,
    tankMat,
    rainStreakMat,
    glassGeo,
    frameGeo,
    doorGeo,
    tankGeo,
    trackedMaterials,
    dispose,
  };
}

/**
 * Compute projected 2D label targets from all world buildings upfront.
 */
export function buildBuildingLabelTargets(buildingsData) {
  const targets = [];
  for (let i = 0; i < buildingsData.length; i++) {
    const b = buildingsData[i];
    const center = computePolygonCenter(b.footprint);
    let maxH = Math.max(1, Number(b.floors) || 1) * FLOOR_HEIGHT;
    if (Array.isArray(b.wings)) {
      for (let w = 0; w < b.wings.length; w++) {
        maxH = Math.max(maxH, (Math.max(1, Number(b.wings[w].floors) || 1)) * FLOOR_HEIGHT);
      }
    }
    targets.push({
      id: b.id,
      label: b.name || b.label || b.id,
      x: center.x,
      y: maxH + 2.6,
      z: center.z,
      isGate: false,
    });
  }
  return targets;
}

/**
 * Build static Rapier colliders for all buildings from world data so collision is always active.
 */
export function buildBuildingColliders(buildingsData, RAPIER, physicsWorld) {
  if (!RAPIER || !physicsWorld) return;

  for (let bIdx = 0; bIdx < buildingsData.length; bIdx++) {
    const b = buildingsData[bIdx];
    const parts = getBuildingParts(b);

    for (let pIdx = 0; pIdx < parts.length; pIdx++) {
      const part = parts[pIdx];
      const ring = ensureOutwardRingXZ(part.footprint);
      if (ring.length < 3) continue;

      const height = part.floors * FLOOR_HEIGHT + (part.isMain ? 0 : 0.04);
      const shape = createShapeFromXZ(ring, part.holes);
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: height + 0.06,
        bevelEnabled: false,
        curveSegments: 1,
        steps: 1,
      });
      extrudeGeo.rotateX(-Math.PI / 2);
      extrudeGeo.translate(0, -0.06, 0);
      extrudeGeo.deleteAttribute('normal');
      extrudeGeo.deleteAttribute('uv');

      const welded = mergeVertices(extrudeGeo, 1e-4);
      extrudeGeo.dispose();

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
  }
}

/**
 * Build merged static buildings (LOD 0 detailed + LOD 1 low-poly silhouette)
 * and per-chunk instanced windows, doors, and roof tanks for one chunk.
 */
export function buildChunkBuildings(
  chunkId,
  buildingsInChunk,
  shared,
  assetLoader,
  detailGroup,
  lowPolyGroup,
) {
  const chunkDisposables = [];
  const modelHandles = [];

  if (!buildingsInChunk || buildingsInChunk.length === 0) {
    return {
      dispose() {},
    };
  }

  const chunkMainGeos = [];
  const chunkTrimGeos = [];
  const chunkLowPolyGeos = [];
  const windowInstances = [];
  const doorInstances = [];
  const tankInstances = [];

  const rng = createRng(9090 + chunkId.length * 131);

  const heroZone = getHospitalDoorCenter({ buildings: buildingsInChunk });
  const heroRadiusSq = heroZone.radius * heroZone.radius;

  for (let bIdx = 0; bIdx < buildingsInChunk.length; bIdx++) {
    const b = buildingsInChunk[bIdx];
    const mainFloors = Math.max(1, Number(b.floors) || 1);
    const mainHeight = mainFloors * FLOOR_HEIGHT;
    const allParts = getBuildingParts(b);

    // Custom GLB model entry (cached + placeholder fallback)
    if (b.model && assetLoader) {
      const { wallColor } = resolveBuildingColors(b);
      const scaleW = Array.isArray(b.scale) ? b.scale[0] : 1;
      const scaleD = Array.isArray(b.scale) ? b.scale[2] : 1;
      const fallbackW = scaleW > 1.5 ? scaleW : 12;
      const fallbackD = scaleD > 1.5 ? scaleD : 10;

      const handle = assetLoader.attachModel(
        b.model,
        detailGroup,
        {
          position: b.position || [0, 0, 0],
          rotation: b.rotation || [0, 0, 0],
          scale: [1, 1, 1],
        },
        {
          name: `building_model_${b.id}`,
          castShadow: true,
          receiveShadow: true,
          fallbackSize: [fallbackW, mainHeight, fallbackD],
          fallbackColor: wallColor,
        },
      );
      modelHandles.push(handle);

      // Low-poly LOD 1 silhouette box for distant view
      const lodBox = new THREE.BoxGeometry(fallbackW, mainHeight, fallbackD);
      lodBox.translate(b.position[0], mainHeight * 0.5, b.position[2]);
      chunkLowPolyGeos.push(normalizeForMerge(lodBox, wallColor));
      continue;
    }

    for (let pIdx = 0; pIdx < allParts.length; pIdx++) {
      const part = allParts[pIdx];
      const floors = part.floors;
      const height = floors * FLOOR_HEIGHT + (part.isMain ? 0 : 0.04);
      const { wallColor, roofColor } = resolveBuildingColors(b, part);
      const ring = ensureOutwardRingXZ(part.footprint);
      if (ring.length < 3) continue;

      const overlapsHeroZone =
        b.id === 'hospital' ||
        distSqToPolygonEdges(heroZone.x, heroZone.z, ring) <= (heroZone.radius + 6) ** 2;

      // 1. Extruded solid wall core (used in LOD 0 AND cloned/simplified for LOD 1)
      const shape = createShapeFromXZ(ring, part.holes);
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: height + 0.06,
        bevelEnabled: false,
        curveSegments: 1,
        steps: 1,
      });
      extrudeGeo.rotateX(-Math.PI / 2);
      extrudeGeo.translate(0, -0.06, 0);

      // Low-poly LOD 1 uses just the plain wall silhouette (no trims, windows, doors, or tanks)
      chunkLowPolyGeos.push(normalizeForMerge(extrudeGeo.clone(), wallColor));
      const mainNormGeo = normalizeForMerge(extrudeGeo, wallColor);
      chunkMainGeos.push(
        overlapsHeroZone ? splitAndBakeWallGroundAO(mainNormGeo, 1.8, 0.62) : mainNormGeo,
      );

      // 2. Plinth + floor bands
      const plinthGeo = buildPerimeterBandGeometry(
        ring,
        -0.06,
        0.56,
        -0.06,
        0.14,
        darkenHex(wallColor, 0.72),
      );
      if (plinthGeo) {
        chunkTrimGeos.push(
          overlapsHeroZone ? splitAndBakeWallGroundAO(plinthGeo, 0.56, 0.64) : plinthGeo,
        );
      }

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
        if (bandGeo) chunkTrimGeos.push(bandGeo);
      }

      // 3. Roof (main slopes/deck + parapet/eave trims)
      const { mainRoofGeo, trimRoofGeo } = buildRoofGeometries(
        ring,
        part.holes,
        height,
        part.roofType,
        wallColor,
        roofColor,
      );
      if (mainRoofGeo) chunkMainGeos.push(mainRoofGeo);
      if (trimRoofGeo) chunkTrimGeos.push(trimRoofGeo);

      // 4. Door & windows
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

      const edgeLengths = new Array(ring.length);
      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const c = ring[(e + 1) % ring.length];
        edgeLengths[e] = Math.hypot(c[0] - a[0], c[1] - a[1]);
      }

      // One central column on each building's two shortest outer walls (wide enough for a window frame)
      const shortestOuterSet = new Set(
        edgeLengths
          .map((len, idx) => ({ len, idx }))
          .filter((item) => item.len >= 2.2)
          .sort((u, v) => u.len - v.len)
          .slice(0, 2)
          .map((item) => item.idx),
      );

      let bIdHash = 0;
      const bIdStr = String(b.id || bIdx);
      for (let ch = 0; ch < bIdStr.length; ch++) {
        bIdHash = (Math.imul(bIdHash, 31) + bIdStr.charCodeAt(ch)) | 0;
      }

      const BAY_SPACING = 4.5;
      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const c = ring[(e + 1) % ring.length];
        const dx = c[0] - a[0];
        const dz = c[1] - a[1];
        const len = edgeLengths[e];
        const isShortestOuter = shortestOuterSet.has(e);

        // Windows only on walls >= 9 m, except 1 central column on the 2 shortest outer walls
        if (!isShortestOuter && len < 9.0) continue;
        if (isShortestOuter && len < 2.2) continue;

        const nx = dz / len;
        const nz = -dx / len;
        const yaw = Math.atan2(nx, nz);

        let bayCount;
        let actualStep;
        let startDist;
        if (isShortestOuter) {
          bayCount = 1;
          actualStep = 0;
          startDist = len * 0.5;
        } else {
          const usableLen = len - 1.4;
          bayCount = Math.max(1, Math.floor(usableLen / BAY_SPACING));
          actualStep = usableLen / bayCount;
          startDist = (len - actualStep * (bayCount - 1)) * 0.5;
        }

        for (let bBay = 0; bBay < bayCount; bBay++) {
          const distAlong = startDist + bBay * actualStep;
          const t = distAlong / len;
          const wx = a[0] + dx * t;
          const wz = a[1] + dz * t;

          for (let f = 0; f < floors; f++) {
            if (
              f === 0 &&
              e === longestEdgeIdx &&
              doorMidDist >= 0 &&
              Math.abs(distAlong - doorMidDist) < 1.9
            ) {
              continue;
            }
            if (isOccludedBySiblingPart(wx + nx * 0.3, wz + nz * 0.3, f)) {
              continue;
            }
            const winHash = hashCoords(bIdHash + pIdx * 131 + e * 37, bBay * 53 + f, 7919);
            const litSeed = (winHash & 0xfffff) / 0x100000;
            windowInstances.push({
              x: wx,
              y: f * FLOOR_HEIGHT + 1.55,
              z: wz,
              yaw,
              litSeed,
            });
          }
        }
      }

      // 5. Roof tanks on flat roofs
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
  }

  // Merge all static main building geometry in this chunk into ONE mesh (1 draw call)
  if (chunkMainGeos.length > 0) {
    const mergedMain = mergeGeometries(chunkMainGeos, false);
    for (let i = 0; i < chunkMainGeos.length; i++) chunkMainGeos[i].dispose();
    mergedMain.computeBoundingBox();
    mergedMain.computeBoundingSphere();

    const mainMesh = new THREE.Mesh(mergedMain, shared.buildingStaticMat);
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    mainMesh.frustumCulled = true;
    mainMesh.name = `chunk_${chunkId}_buildings_hi`;
    detailGroup.add(mainMesh);
    chunkDisposables.push(mergedMain);
  }

  // Merge all building trims in this chunk into ONE mesh (1 draw call)
  if (chunkTrimGeos.length > 0) {
    const mergedTrim = mergeGeometries(chunkTrimGeos, false);
    for (let i = 0; i < chunkTrimGeos.length; i++) chunkTrimGeos[i].dispose();
    mergedTrim.computeBoundingBox();
    mergedTrim.computeBoundingSphere();

    const trimMesh = new THREE.Mesh(mergedTrim, shared.buildingTrimMat);
    trimMesh.castShadow = false;
    trimMesh.receiveShadow = true;
    trimMesh.frustumCulled = true;
    trimMesh.name = `chunk_${chunkId}_buildings_trim`;
    detailGroup.add(trimMesh);
    chunkDisposables.push(mergedTrim);
  }

  // Merge all low-poly LOD 1 building hulls in this chunk into ONE mesh (1 draw call)
  if (chunkLowPolyGeos.length > 0) {
    const mergedLod = mergeGeometries(chunkLowPolyGeos, false);
    for (let i = 0; i < chunkLowPolyGeos.length; i++) chunkLowPolyGeos[i].dispose();
    mergedLod.computeBoundingBox();
    mergedLod.computeBoundingSphere();

    const lodMesh = new THREE.Mesh(mergedLod, shared.buildingStaticMat);
    lodMesh.castShadow = false;
    lodMesh.receiveShadow = true;
    lodMesh.frustumCulled = true;
    lodMesh.name = `chunk_${chunkId}_buildings_lod1`;
    lowPolyGroup.add(lodMesh);
    chunkDisposables.push(mergedLod);
  }

  const dummy = new THREE.Object3D();

  // Instanced windows, doors, and roof tanks scoped to this chunk (LOD 0)
  if (windowInstances.length > 0) {
    const chunkGlassGeo = shared.glassGeo.clone();
    const winSeeds = new Float32Array(windowInstances.length);
    for (let i = 0; i < windowInstances.length; i++) {
      winSeeds[i] = windowInstances[i].litSeed;
    }
    chunkGlassGeo.setAttribute('aW13WinSeed', new THREE.InstancedBufferAttribute(winSeeds, 1));
    chunkDisposables.push(chunkGlassGeo);

    const glassMesh = new THREE.InstancedMesh(chunkGlassGeo, shared.glassMat, windowInstances.length);
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = true;
    glassMesh.frustumCulled = true;

    const frameMesh = new THREE.InstancedMesh(shared.frameGeo, shared.frameMat, windowInstances.length);
    frameMesh.castShadow = false;
    frameMesh.receiveShadow = true;
    frameMesh.frustumCulled = true;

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
    glassMesh.computeBoundingBox();
    glassMesh.computeBoundingSphere();
    frameMesh.computeBoundingBox();
    frameMesh.computeBoundingSphere();

    detailGroup.add(glassMesh, frameMesh);
    chunkDisposables.push(glassMesh, frameMesh);

    // Rain streaks directly under Hero Zone windows (1 merged draw call per chunk)
    if (shared.rainStreakMat && shared.rainStreakMat.map) {
      const streakGeos = [];
      for (let i = 0; i < windowInstances.length; i++) {
        const w = windowInstances[i];
        const dx = w.x - heroZone.x;
        const dz = w.z - heroZone.z;
        if (dx * dx + dz * dz > heroRadiusSq) continue;

        const sillBottomY = w.y - 0.85;
        const maxDrop = Math.min(1.32, Math.max(0.25, sillBottomY - 0.04));
        if (maxDrop < 0.28) continue;

        const q = new THREE.PlaneGeometry(1.78, maxDrop);
        q.translate(0, -maxDrop * 0.5, 0.022);
        q.rotateY(w.yaw);
        q.translate(w.x, sillBottomY, w.z);
        streakGeos.push(q);
      }
      if (streakGeos.length > 0) {
        const mergedStreaks = mergeGeometries(streakGeos, false);
        for (let s = 0; s < streakGeos.length; s++) streakGeos[s].dispose();
        mergedStreaks.computeBoundingBox();
        mergedStreaks.computeBoundingSphere();

        const streakMesh = new THREE.Mesh(mergedStreaks, shared.rainStreakMat);
        streakMesh.name = `chunk_${chunkId}_hero_rain_streaks`;
        streakMesh.receiveShadow = true;
        streakMesh.frustumCulled = true;
        detailGroup.add(streakMesh);
        chunkDisposables.push(mergedStreaks);
      }
    }
  }

  if (doorInstances.length > 0) {
    const doorMesh = new THREE.InstancedMesh(shared.doorGeo, shared.doorMat, doorInstances.length);
    doorMesh.castShadow = true;
    doorMesh.receiveShadow = true;
    doorMesh.frustumCulled = true;

    for (let i = 0; i < doorInstances.length; i++) {
      const d = doorInstances[i];
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      doorMesh.setMatrixAt(i, dummy.matrix);
    }
    doorMesh.instanceMatrix.needsUpdate = true;
    doorMesh.computeBoundingBox();
    doorMesh.computeBoundingSphere();

    detailGroup.add(doorMesh);
    chunkDisposables.push(doorMesh);
  }

  if (tankInstances.length > 0) {
    const tankMesh = new THREE.InstancedMesh(shared.tankGeo, shared.tankMat, tankInstances.length);
    tankMesh.castShadow = true;
    tankMesh.receiveShadow = true;
    tankMesh.frustumCulled = true;

    for (let i = 0; i < tankInstances.length; i++) {
      const t = tankInstances[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tankMesh.setMatrixAt(i, dummy.matrix);
    }
    tankMesh.instanceMatrix.needsUpdate = true;
    tankMesh.computeBoundingBox();
    tankMesh.computeBoundingSphere();

    detailGroup.add(tankMesh);
    chunkDisposables.push(tankMesh);
  }

  return {
    dispose() {
      for (let i = 0; i < modelHandles.length; i++) {
        modelHandles[i].dispose();
      }
      for (let i = 0; i < chunkDisposables.length; i++) {
        chunkDisposables[i].dispose();
      }
      chunkDisposables.length = 0;
    },
  };
}
