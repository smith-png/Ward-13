import * as THREE from 'three';

/**
 * Deterministic 32-bit LCG PRNG.
 */
export function createRng(seed) {
  let state = (Number(seed) || 1337) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Deterministic integer hash for chunk / rule seeds.
 */
export function hashCoords(ix, iz, salt = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(salt, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function cleanPolygon(polygon) {
  const pts = [];
  if (!Array.isArray(polygon)) return pts;
  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    if (!pt || pt.length < 2) continue;
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.02) {
      pts.push([Number(pt[0]), Number(pt[1])]);
    }
  }
  if (pts.length > 2) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= 0.02) {
      pts.pop();
    }
  }
  return pts;
}

export function signedAreaXZ(polygon) {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area * 0.5;
}

/**
 * Ensure polygon vertices run counter-clockwise in (x, -z) space (clockwise in XZ)
 * so outward edge normals are consistent.
 */
export function ensureOutwardRingXZ(polygon) {
  const pts = cleanPolygon(polygon);
  if (pts.length < 3) return pts;
  // In (x, z) where +z is south, signedAreaXZ > 0 means clockwise in (x, -z)
  // Shape uses (x, -z). CCW in (x, -z) corresponds to signedAreaXZ < 0.
  if (signedAreaXZ(pts) > 0) {
    pts.reverse();
  }
  return pts;
}

/**
 * Convert an [x, z] footprint (with optional courtyard holes) into a normalized
 * THREE.Shape in (x, -z) space so rotateX(-PI/2) extrudes upward (+Y) with outward normals.
 */
export function createShapeFromXZ(polygon, holes = null) {
  const ring = ensureOutwardRingXZ(polygon);
  const vecs = ring.map((p) => new THREE.Vector2(p[0], -p[1]));
  const shape = new THREE.Shape(vecs);

  if (Array.isArray(holes)) {
    for (let h = 0; h < holes.length; h++) {
      const holePts = cleanPolygon(holes[h]);
      if (holePts.length < 3) continue;
      // Hole winding must be opposite of outer ring (CW in (x, -z) -> signedAreaXZ > 0)
      if (signedAreaXZ(holePts) < 0) {
        holePts.reverse();
      }
      const holeVecs = holePts.map((p) => new THREE.Vector2(p[0], -p[1]));
      shape.holes.push(new THREE.Path(holeVecs));
    }
  }
  return shape;
}

export function computePolygonCenter(polygon) {
  if (!polygon || polygon.length === 0) return { x: 0, z: 0 };
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < polygon.length; i++) {
    sx += polygon[i][0];
    sz += polygon[i][1];
  }
  return { x: sx / polygon.length, z: sz / polygon.length };
}

export function pointInPolygon(px, pz, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function distSqToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function distSqToPolygonEdges(px, pz, poly) {
  let minSq = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const dSq = distSqToSegment(px, pz, a[0], a[1], b[0], b[1]);
    if (dSq < minSq) minSq = dSq;
  }
  return minSq;
}

export function isPointInOrNearPolygon(px, pz, poly, margin = 0) {
  if (pointInPolygon(px, pz, poly)) return true;
  if (margin <= 0) return false;
  return distSqToPolygonEdges(px, pz, poly) < margin * margin;
}

/**
 * Build a flat, gap-free mitered ribbon strip in XZ at height `y` with upward normals.
 */
export function createPolylineRibbonGeometry(points, width, y, uvLengthScale = 0.12) {
  if (!points || points.length < 2) return null;

  const pts = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) {
      pts.push(p);
    }
  }
  if (pts.length < 2) return null;

  const halfW = width * 0.5;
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

  const leftPts = [];
  const rightPts = [];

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

    const ox = nx * halfW * scale;
    const oz = nz * halfW * scale;
    leftPts.push([pts[i][0] - ox, pts[i][1] - oz]);
    rightPts.push([pts[i][0] + ox, pts[i][1] + oz]);
  }

  const positions = new Float32Array(pts.length * 2 * 3);
  const normals = new Float32Array(pts.length * 2 * 3);
  const uvs = new Float32Array(pts.length * 2 * 2);
  const indices = new Uint32Array(segCount * 6);

  for (let i = 0; i < pts.length; i++) {
    const baseV = i * 2;
    const lp = leftPts[i];
    const rp = rightPts[i];

    positions[baseV * 3] = lp[0];
    positions[baseV * 3 + 1] = y;
    positions[baseV * 3 + 2] = lp[1];

    positions[(baseV + 1) * 3] = rp[0];
    positions[(baseV + 1) * 3 + 1] = y;
    positions[(baseV + 1) * 3 + 2] = rp[1];

    normals[baseV * 3 + 1] = 1;
    normals[(baseV + 1) * 3 + 1] = 1;

    const vCoord = cumLen[i] * uvLengthScale;
    uvs[baseV * 2] = 0;
    uvs[baseV * 2 + 1] = vCoord;
    uvs[(baseV + 1) * 2] = 1;
    uvs[(baseV + 1) * 2 + 1] = vCoord;
  }

  for (let i = 0; i < segCount; i++) {
    const v0 = i * 2;
    const v1 = v0 + 1;
    const v2 = v0 + 2;
    const v3 = v0 + 3;
    const idx = i * 6;
    indices[idx] = v0;
    indices[idx + 1] = v1;
    indices[idx + 2] = v2;
    indices[idx + 3] = v1;
    indices[idx + 4] = v3;
    indices[idx + 5] = v2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

/**
 * Normalize geometry attributes for safe BufferGeometryUtils.mergeGeometries.
 */
export function normalizeForMerge(geo, vertexColorHex = null) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (vertexColorHex !== null) {
    setGeometryVertexColor(g, vertexColorHex);
  }
  return g;
}

export function setGeometryVertexColor(geo, hex) {
  const count = geo.attributes.position.count;
  const col = new THREE.Color(hex);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Sample points with tangent direction along a polyline every `stepMetres`.
 */
export function samplePolylineWithDir(points, stepMetres, sideOffset = 0, startOffset = 0) {
  const result = [];
  if (!points || points.length < 2 || stepMetres <= 0.1) return result;
  let nextSampleDist = Math.max(0, startOffset);
  let totalDist = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-4) continue;
    const tx = dx / segLen;
    const tz = dz / segLen;
    const nx = -tz;
    const nz = tx;

    while (nextSampleDist <= totalDist + segLen) {
      const localT = (nextSampleDist - totalDist) / segLen;
      const cx = a[0] + dx * localT;
      const cz = a[1] + dz * localT;
      result.push({
        x: cx + nx * sideOffset,
        z: cz + nz * sideOffset,
        tx,
        tz,
        nx,
        nz,
        yaw: Math.atan2(tx, tz),
        dist: nextSampleDist,
      });
      nextSampleDist += stepMetres;
    }
    totalDist += segLen;
  }
  return result;
}

/**
 * Compute the Hospital's main door midpoint (center of its longest footprint edge)
 * and the 40 m Hero Zone radius around it.
 */
export function getHospitalDoorCenter(worldData) {
  const hospital = Array.isArray(worldData?.buildings)
    ? worldData.buildings.find((b) => b.id === 'hospital')
    : null;
  const ring = hospital?.footprint ? ensureOutwardRingXZ(hospital.footprint) : null;
  if (ring && ring.length >= 3) {
    let bestIdx = 0;
    let bestLen = -1;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > bestLen) {
        bestLen = len;
        bestIdx = i;
      }
    }
    const a = ring[bestIdx];
    const b = ring[(bestIdx + 1) % ring.length];
    return {
      x: (a[0] + b[0]) * 0.5,
      z: (a[1] + b[1]) * 0.5,
      radius: 40,
    };
  }
  return { x: 158, z: -31, radius: 40 };
}
