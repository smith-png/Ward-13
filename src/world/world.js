import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  FLOOR_HEIGHT_M,
  worldBounds,
  buildings as buildingData,
  grounds as groundData,
  roads as roadData,
  stream as streamData,
  gatesUnconfirmed,
  trees as treeData,
  benches as benchData,
  lamps as lampData,
  bins as binData,
  flagpole as flagpoleData,
} from './campusData.js';
import { loadBuildingWithFallback } from './buildingModels.js';

const KIND_COLORS = {
  hospital: 0xc2c7cc,
  academic: 0xb7a690,
  hostel: 0xa67c6c,
  utility: 0x7b858d,
  other: 0x9299a1,
};

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createGrassNoiseTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#536f41';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(42);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 24;
    const coarse = rng() > 0.88 ? (rng() - 0.5) * 18 : 0;
    const delta = n + coarse;
    data[i] = THREE.MathUtils.clamp(83 + delta * 0.85, 48, 120);
    data[i + 1] = THREE.MathUtils.clamp(111 + delta * 1.05, 68, 152);
    data[i + 2] = THREE.MathUtils.clamp(65 + delta * 0.75, 36, 98);
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(160, 130);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

function createRoadTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4e5258';
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(99);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const edgeDist = Math.abs(u - 0.5) * 2;
      const edgeShade = 1 - Math.pow(edgeDist, 4) * 0.22;
      const n = (rng() - 0.5) * 16;

      data[idx] = THREE.MathUtils.clamp((78 + n) * edgeShade, 44, 108);
      data[idx + 1] = THREE.MathUtils.clamp((82 + n) * edgeShade, 46, 112);
      data[idx + 2] = THREE.MathUtils.clamp((88 + n) * edgeShade, 50, 118);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.anisotropy = Math.min(4, maxAnisotropy);
  return texture;
}

/**
 * Convert an [x, z] footprint into a normalized counter-clockwise THREE.Shape
 * in (x, -z) space so rotateX(-PI/2) extrudes upward (+Y) with outward normals.
 */
function createShapeFromXZ(polygon) {
  const cleaned = [];
  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt[0] - prev.x, -pt[1] - prev.y) > 0.01) {
      cleaned.push(new THREE.Vector2(pt[0], -pt[1]));
    }
  }
  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.01) {
      cleaned.pop();
    }
  }
  if (THREE.ShapeUtils.isClockWise(cleaned)) {
    cleaned.reverse();
  }
  return new THREE.Shape(cleaned);
}

/**
 * Build a flat, gap-free mitered ribbon strip in XZ at height `y` with upward normals.
 */
function createPolylineRibbonGeometry(points, width, y, uvLengthScale = 0.12) {
  if (!points || points.length < 2) return null;

  // Deduplicate sequential vertices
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
    // Right normal in XZ: (dx, 0, dz) x (0, 1, 0) = (-dz, 0, dx)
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
    const v0 = i * 2; // L_i
    const v1 = v0 + 1; // R_i
    const v2 = v0 + 2; // L_{i+1}
    const v3 = v0 + 3; // R_{i+1}
    const idx = i * 6;
    // Triangle winding checked for +Y normal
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

function normalizeForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

function computePolygonCenter(polygon) {
  let sx = 0;
  let sz = 0;
  for (let i = 0; i < polygon.length; i++) {
    sx += polygon[i][0];
    sz += polygon[i][1];
  }
  return { x: sx / polygon.length, z: sz / polygon.length };
}

function pointInPolygon(px, pz, poly) {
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

function distSqToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-9) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

function isInsideOrNearAnyBuilding(px, pz, margin = 2.6) {
  const mSq = margin * margin;
  for (let i = 0; i < buildingData.length; i++) {
    const fp = buildingData[i].footprint;
    if (pointInPolygon(px, pz, fp)) return true;
    for (let j = 0; j < fp.length; j++) {
      const a = fp[j];
      const b = fp[(j + 1) % fp.length];
      if (distSqToSegment(px, pz, a[0], a[1], b[0], b[1]) < mSq) return true;
    }
  }
  return false;
}

function findSafeTeleportSpot(targetX, targetZ, polygon = null) {
  let baseRadius = 5.0;
  if (polygon) {
    let maxD = 0;
    for (let i = 0; i < polygon.length; i++) {
      const d = Math.hypot(polygon[i][0] - targetX, polygon[i][1] - targetZ);
      if (d > maxD) maxD = d;
    }
    // Check closer radii first around concave footprints, expanding outward if blocked
    for (let r = 6; r <= maxD + 10; r += 4) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const cx = targetX + Math.cos(ang) * r;
        const cz = targetZ + Math.sin(ang) * r;
        if (
          cx > worldBounds.xMin + 4 &&
          cx < worldBounds.xMax - 4 &&
          cz > worldBounds.zMin + 4 &&
          cz < worldBounds.zMax - 4 &&
          !isInsideOrNearAnyBuilding(cx, cz, 2.5)
        ) {
          return {
            x: cx,
            z: cz,
            yaw: Math.atan2(-(targetX - cx), -(targetZ - cz)),
          };
        }
      }
    }
    baseRadius = maxD + 6;
  }

  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    const cx = targetX + Math.cos(ang) * baseRadius;
    const cz = targetZ + Math.sin(ang) * baseRadius;
    if (!isInsideOrNearAnyBuilding(cx, cz, 2.5)) {
      return {
        x: cx,
        z: cz,
        yaw: Math.atan2(-(targetX - cx), -(targetZ - cz)),
      };
    }
  }
  return { x: targetX, z: targetZ + 6, yaw: 0 };
}

function samplePolylinePoints(points, stepMetres, sideOffset = 0) {
  const result = [];
  if (!points || points.length < 2) return result;
  let nextSampleDist = 0;
  let totalDist = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz);
    if (segLen < 1e-4) continue;
    const nx = -dz / segLen;
    const nz = dx / segLen;

    while (nextSampleDist <= totalDist + segLen) {
      const localT = (nextSampleDist - totalDist) / segLen;
      const px = a[0] + dx * localT + nx * sideOffset;
      const pz = a[1] + dz * localT + nz * sideOffset;
      if (!isInsideOrNearAnyBuilding(px, pz, 1.5)) {
        result.push({ x: px, z: pz, dist: nextSampleDist });
      }
      nextSampleDist += stepMetres;
    }
    totalDist += segLen;
  }
  return result;
}

export function createWorld(scene, renderer, RAPIER, physicsWorld, environment) {
  const disposables = [];
  const trackedMaterials = [];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const boundsWidth = worldBounds.xMax - worldBounds.xMin;
  const boundsDepth = worldBounds.zMax - worldBounds.zMin;
  const boundsCenterX = (worldBounds.xMin + worldBounds.xMax) * 0.5;
  const boundsCenterZ = (worldBounds.zMin + worldBounds.zMax) * 0.5;

  // 1. Base flat ground plane (~1050 x 850 m)
  const groundWidth = 1050;
  const groundDepth = 850;
  const groundTexture = createGrassNoiseTexture(maxAniso);
  const groundGeo = new THREE.PlaneGeometry(groundWidth, groundDepth);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: groundTexture,
    roughness: 0.94,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set(boundsCenterX, 0, boundsCenterZ);
  groundMesh.receiveShadow = true;
  groundMesh.castShadow = false;
  scene.add(groundMesh);
  disposables.push(groundGeo, groundMat, groundTexture);
  trackedMaterials.push(groundMat);

  // Rapier static ground slab + soft worldBounds perimeter walls
  if (RAPIER && physicsWorld) {
    const groundBody = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(boundsCenterX, -0.5, boundsCenterZ),
    );
    physicsWorld.createCollider(
      RAPIER.ColliderDesc.cuboid(groundWidth * 0.5, 0.5, groundDepth * 0.5),
      groundBody,
    );

    const wallThick = 2.0;
    const wallHalfH = 8.0;
    const halfW = boundsWidth * 0.5;
    const halfD = boundsDepth * 0.5;
    const walls = [
      { x: boundsCenterX, z: worldBounds.zMin - wallThick, hx: halfW + wallThick * 2, hz: wallThick },
      { x: boundsCenterX, z: worldBounds.zMax + wallThick, hx: halfW + wallThick * 2, hz: wallThick },
      { x: worldBounds.xMin - wallThick, z: boundsCenterZ, hx: wallThick, hz: halfD + wallThick * 2 },
      { x: worldBounds.xMax + wallThick, z: boundsCenterZ, hx: wallThick, hz: halfD + wallThick * 2 },
    ];
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const body = physicsWorld.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(w.x, wallHalfH, w.z),
      );
      physicsWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(w.hx, wallHalfH, w.hz),
        body,
      );
    }
  }

  // 2. Campus grass grounds (flat polygons, no collision)
  const groundsGeos = [];
  for (let i = 0; i < groundData.length; i++) {
    const g = groundData[i];
    const shape = createShapeFromXZ(g.polygon);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.016 + i * 0.002, 0);
    groundsGeos.push(normalizeForMerge(geo));
  }
  const groundsMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  // Slight grass tone shift via vertex colors or emissive-free base color
  groundsMat.color.setHex(0x64884c);
  if (groundsGeos.length > 0) {
    const mergedGrounds = mergeGeometries(groundsGeos, false);
    const groundsMesh = new THREE.Mesh(mergedGrounds, groundsMat);
    groundsMesh.receiveShadow = true;
    groundsMesh.castShadow = false;
    scene.add(groundsMesh);
    disposables.push(mergedGrounds, groundsMat);
    for (let i = 0; i < groundsGeos.length; i++) groundsGeos[i].dispose();
    trackedMaterials.push(groundsMat);
  }

  // 3. Stream (blue strip slightly recessed with bank margin, no collision)
  const streamBankGeo = createPolylineRibbonGeometry(
    streamData.points,
    streamData.width + 1.5,
    0.004,
    0.1,
  );
  if (streamBankGeo) {
    const bankMat = new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      roughness: 0.95,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const bankMesh = new THREE.Mesh(streamBankGeo, bankMat);
    bankMesh.receiveShadow = true;
    scene.add(bankMesh);
    disposables.push(streamBankGeo, bankMat);
    trackedMaterials.push(bankMat);
  }

  const streamGeo = createPolylineRibbonGeometry(streamData.points, streamData.width, 0.01, 0.15);
  if (streamGeo) {
    const streamMat = new THREE.MeshStandardMaterial({
      color: 0x2f6b8f,
      roughness: 0.25,
      metalness: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const streamMesh = new THREE.Mesh(streamGeo, streamMat);
    streamMesh.receiveShadow = true;
    scene.add(streamMesh);
    disposables.push(streamGeo, streamMat);
    trackedMaterials.push(streamMat);
  }

  // 4. Roads (all roads merged into one mesh, each using its exact width)
  const roadGeos = [];
  for (let i = 0; i < roadData.length; i++) {
    const r = roadData[i];
    const rGeo = createPolylineRibbonGeometry(r.points, r.width, 0.028 + i * 0.002, 0.14);
    if (rGeo) roadGeos.push(normalizeForMerge(rGeo));
  }
  const roadTexture = createRoadTexture(maxAniso);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadTexture,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  if (roadGeos.length > 0) {
    const mergedRoads = mergeGeometries(roadGeos, false);
    const roadsMesh = new THREE.Mesh(mergedRoads, roadMat);
    roadsMesh.receiveShadow = true;
    roadsMesh.castShadow = false;
    scene.add(roadsMesh);
    disposables.push(mergedRoads, roadMat, roadTexture);
    for (let i = 0; i < roadGeos.length; i++) roadGeos[i].dispose();
    trackedMaterials.push(roadMat);
  }

  // 5. Buildings: extruded concave footprints merged by `kind`, plus Rapier trimesh colliders
  const geosByKind = new Map();
  const labelTargets = [];
  const fastTravelTargets = [];

  for (let i = 0; i < buildingData.length; i++) {
    const b = buildingData[i];
    const height = (b.floors || 1) * FLOOR_HEIGHT_M;
    const center = computePolygonCenter(b.footprint);

    labelTargets.push({
      id: b.id,
      label: b.label,
      x: center.x,
      y: height + 2.4,
      z: center.z,
      isGate: false,
    });

    const spot = findSafeTeleportSpot(center.x, center.z, b.footprint);
    fastTravelTargets.push({
      id: b.id,
      label: b.label,
      category: 'Building',
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
    });

    if (b.model) {
      loadBuildingWithFallback(
        {
          id: b.id,
          x: center.x,
          z: center.z,
          width: 10,
          depth: 10,
          height,
          model: b.model,
          colour: KIND_COLORS[b.kind] ?? KIND_COLORS.other,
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

    const shape = createShapeFromXZ(b.footprint);
    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1,
    });
    extrudeGeo.rotateX(-Math.PI / 2);

    // Rapier trimesh collider from welded geometry so concave walls never leak or trap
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

    const kind = b.kind || 'other';
    if (!geosByKind.has(kind)) geosByKind.set(kind, []);
    geosByKind.get(kind).push(normalizeForMerge(extrudeGeo));
  }

  geosByKind.forEach((geos, kind) => {
    const merged = mergeGeometries(geos, false);
    const mat = new THREE.MeshStandardMaterial({
      color: KIND_COLORS[kind] ?? KIND_COLORS.other,
      roughness: 0.88,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `buildings_${kind}`;
    scene.add(mesh);
    disposables.push(merged, mat);
    for (let i = 0; i < geos.length; i++) geos[i].dispose();
    trackedMaterials.push(mat);
  });

  // Add Grounds and Gates to fastTravelTargets (and Gates to labelTargets)
  for (let i = 0; i < groundData.length; i++) {
    const g = groundData[i];
    const center = computePolygonCenter(g.polygon);
    fastTravelTargets.push({
      id: g.id,
      label: g.label,
      category: 'Ground',
      x: center.x,
      z: center.z,
      yaw: 0,
    });
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 6. Gates (unconfirmed): small marker posts + labels
  if (gatesUnconfirmed.length > 0) {
    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.2, 8);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x3a4149,
      roughness: 0.7,
      metalness: 0.3,
    });
    const gatePosts = new THREE.InstancedMesh(postGeo, postMat, gatesUnconfirmed.length);

    const capGeo = new THREE.SphereGeometry(0.28, 10, 8);
    const capMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const gateCaps = new THREE.InstancedMesh(capGeo, capMat, gatesUnconfirmed.length);

    for (let i = 0; i < gatesUnconfirmed.length; i++) {
      const gate = gatesUnconfirmed[i];
      const gx = gate.position[0];
      const gz = gate.position[1];

      dummy.position.set(gx, 1.1, gz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gatePosts.setMatrixAt(i, dummy.matrix);

      dummy.position.set(gx, 2.35, gz);
      dummy.updateMatrix();
      gateCaps.setMatrixAt(i, dummy.matrix);

      labelTargets.push({
        id: gate.id,
        label: gate.label,
        x: gx,
        y: 3.1,
        z: gz,
        isGate: true,
      });

      const spot = findSafeTeleportSpot(gx, gz);
      fastTravelTargets.push({
        id: gate.id,
        label: `${gate.label} (${gate.id === 'gate_a' ? 'East' : 'North'})`,
        category: 'Gate',
        x: spot.x,
        z: spot.z,
        yaw: spot.yaw,
      });
    }
    gatePosts.instanceMatrix.needsUpdate = true;
    gateCaps.instanceMatrix.needsUpdate = true;
    scene.add(gatePosts);
    scene.add(gateCaps);
    disposables.push(postGeo, postMat, capGeo, capMat);
    trackedMaterials.push(postMat);
  }

  // 7. Instanced Placeholder Props (no collision)
  const rng = createRng(1337);

  // 7a. Trees: trunks + cone/ball canopies
  if (treeData.length > 0) {
    const ballTrees = treeData.filter((t) => t.canopy !== 'cone');
    const coneTrees = treeData.filter((t) => t.canopy === 'cone');

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 6);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x4f3b2c,
      roughness: 0.94,
      metalness: 0.02,
    });
    const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeData.length);
    trunkMesh.castShadow = true;
    trunkMesh.receiveShadow = true;

    for (let i = 0; i < treeData.length; i++) {
      const t = treeData[i];
      const trunkH = t.trunkHeight ?? 1.5;
      dummy.position.set(t.x, trunkH * 0.5, t.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      trunkMesh.setMatrixAt(i, dummy.matrix);
    }
    trunkMesh.instanceMatrix.needsUpdate = true;
    trunkMesh.computeBoundingSphere();
    scene.add(trunkMesh);
    disposables.push(trunkGeo, trunkMat);
    trackedMaterials.push(trunkMat);

    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
    });
    disposables.push(canopyMat);
    trackedMaterials.push(canopyMat);

    if (ballTrees.length > 0) {
      const ballGeo = new THREE.DodecahedronGeometry(1, 0);
      const ballMesh = new THREE.InstancedMesh(ballGeo, canopyMat, ballTrees.length);
      ballMesh.castShadow = true;
      ballMesh.receiveShadow = true;
      for (let i = 0; i < ballTrees.length; i++) {
        const t = ballTrees[i];
        const trunkH = t.trunkHeight ?? 1.5;
        const crownH = Math.max(2.0, t.height - trunkH * 0.65);
        dummy.position.set(t.x, trunkH + crownH * 0.42, t.z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(t.radius, crownH * 0.52, t.radius);
        dummy.updateMatrix();
        ballMesh.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.28 + (rng() - 0.5) * 0.05, 0.36, 0.24 + rng() * 0.08);
        ballMesh.setColorAt(i, color);
      }
      ballMesh.instanceMatrix.needsUpdate = true;
      if (ballMesh.instanceColor) ballMesh.instanceColor.needsUpdate = true;
      ballMesh.computeBoundingSphere();
      scene.add(ballMesh);
      disposables.push(ballGeo);
    }

    if (coneTrees.length > 0) {
      const coneGeo = new THREE.ConeGeometry(1, 1, 7);
      const coneMesh = new THREE.InstancedMesh(coneGeo, canopyMat, coneTrees.length);
      coneMesh.castShadow = true;
      coneMesh.receiveShadow = true;
      for (let i = 0; i < coneTrees.length; i++) {
        const t = coneTrees[i];
        const trunkH = t.trunkHeight ?? 1.5;
        const crownH = Math.max(2.6, t.height - trunkH * 0.5);
        dummy.position.set(t.x, trunkH + crownH * 0.5 - 0.2, t.z);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        dummy.scale.set(t.radius * 0.92, crownH, t.radius * 0.92);
        dummy.updateMatrix();
        coneMesh.setMatrixAt(i, dummy.matrix);
        color.setHSL(0.32 + (rng() - 0.5) * 0.04, 0.34, 0.2 + rng() * 0.07);
        coneMesh.setColorAt(i, color);
      }
      coneMesh.instanceMatrix.needsUpdate = true;
      if (coneMesh.instanceColor) coneMesh.instanceColor.needsUpdate = true;
      coneMesh.computeBoundingSphere();
      scene.add(coneMesh);
      disposables.push(coneGeo);
    }
  }

  // 7b. Benches (single InstancedMesh)
  if (benchData.length > 0) {
    const seatPart = new THREE.BoxGeometry(1.8, 0.1, 0.52);
    seatPart.translate(0, 0.45, 0);
    const backPart = new THREE.BoxGeometry(1.8, 0.4, 0.08);
    backPart.translate(0, 0.7, -0.22);
    const legL = new THREE.BoxGeometry(0.12, 0.45, 0.48);
    legL.translate(-0.75, 0.225, 0);
    const legR = new THREE.BoxGeometry(0.12, 0.45, 0.48);
    legR.translate(0.75, 0.225, 0);

    const benchGeo = mergeGeometries([seatPart, backPart, legL, legR], false);
    seatPart.dispose();
    backPart.dispose();
    legL.dispose();
    legR.dispose();

    const benchMat = new THREE.MeshStandardMaterial({
      color: 0x6e4e37,
      roughness: 0.85,
      metalness: 0.08,
    });
    const benchMesh = new THREE.InstancedMesh(benchGeo, benchMat, benchData.length);
    for (let i = 0; i < benchData.length; i++) {
      const b = benchData[i];
      dummy.position.set(b.x, 0, b.z);
      dummy.rotation.set(0, b.rotation ?? 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      benchMesh.setMatrixAt(i, dummy.matrix);
    }
    benchMesh.instanceMatrix.needsUpdate = true;
    benchMesh.computeBoundingSphere();
    scene.add(benchMesh);
    disposables.push(benchGeo, benchMat);
    trackedMaterials.push(benchMat);
  }

  // 7c. Lamps (InstancedMesh poles + InstancedMesh heads; faint emissive glow at night only, zero real lights)
  let lampHeadMat = null;
  if (lampData.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.13, 1, 7);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x353d47,
      roughness: 0.6,
      metalness: 0.55,
    });
    const lampPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampData.length);

    const headGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.3, 8);
    lampHeadMat = new THREE.MeshStandardMaterial({
      color: 0x3b444f,
      emissive: 0x000000,
      emissiveIntensity: 0,
      roughness: 0.4,
      metalness: 0.2,
    });
    const lampHeads = new THREE.InstancedMesh(headGeo, lampHeadMat, lampData.length);

    for (let i = 0; i < lampData.length; i++) {
      const l = lampData[i];
      const h = l.height ?? 5.0;
      dummy.position.set(l.x, h * 0.5, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      lampPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(l.x, h + 0.12, l.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampHeads.setMatrixAt(i, dummy.matrix);
    }
    lampPoles.instanceMatrix.needsUpdate = true;
    lampPoles.computeBoundingSphere();
    lampHeads.instanceMatrix.needsUpdate = true;
    lampHeads.computeBoundingSphere();
    scene.add(lampPoles);
    scene.add(lampHeads);
    disposables.push(poleGeo, poleMat, headGeo, lampHeadMat);
    trackedMaterials.push(poleMat, lampHeadMat);
  }

  // 7d. Bins (single InstancedMesh)
  if (binData.length > 0) {
    const binGeo = new THREE.CylinderGeometry(0.25, 0.2, 0.85, 8);
    const binMat = new THREE.MeshStandardMaterial({
      color: 0x2f5a42,
      roughness: 0.72,
      metalness: 0.18,
    });
    const binMesh = new THREE.InstancedMesh(binGeo, binMat, binData.length);
    for (let i = 0; i < binData.length; i++) {
      const b = binData[i];
      dummy.position.set(b.x, 0.425, b.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      binMesh.setMatrixAt(i, dummy.matrix);
    }
    binMesh.instanceMatrix.needsUpdate = true;
    binMesh.computeBoundingSphere();
    scene.add(binMesh);
    disposables.push(binGeo, binMat);
    trackedMaterials.push(binMat);
  }

  // 7e. Flagpole (single InstancedMesh pole + banner)
  if (flagpoleData.length > 0) {
    const fpGeo = new THREE.CylinderGeometry(0.06, 0.12, 1, 8);
    const fpMat = new THREE.MeshStandardMaterial({
      color: 0xd0d6dc,
      roughness: 0.4,
      metalness: 0.7,
    });
    const fpMesh = new THREE.InstancedMesh(fpGeo, fpMat, flagpoleData.length);

    const flagGeo = new THREE.BoxGeometry(2.0, 1.15, 0.06);
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xc24938,
      roughness: 0.85,
      metalness: 0.05,
    });
    const flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagpoleData.length);

    for (let i = 0; i < flagpoleData.length; i++) {
      const f = flagpoleData[i];
      const h = f.height ?? 10.5;
      dummy.position.set(f.x, h * 0.5, f.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      fpMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x + 1.0, h - 0.7, f.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flagMesh.setMatrixAt(i, dummy.matrix);
    }
    fpMesh.instanceMatrix.needsUpdate = true;
    flagMesh.instanceMatrix.needsUpdate = true;
    scene.add(fpMesh);
    scene.add(flagMesh);
    disposables.push(fpGeo, fpMat, flagGeo, flagMat);
    trackedMaterials.push(fpMat, flagMat);
  }

  // 8. Visibility Markers: thin tall poles every 10 m along main_road (off by default)
  let visibilityMarkersMesh = null;
  const mainRoad = roadData.find((r) => r.id === 'main_road');
  if (mainRoad) {
    const markerSamples = samplePolylinePoints(
      mainRoad.points,
      10,
      mainRoad.width * 0.5 + 0.8,
    );
    if (markerSamples.length > 0) {
      const markerGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.5, 6);
      const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      visibilityMarkersMesh = new THREE.InstancedMesh(
        markerGeo,
        markerMat,
        markerSamples.length,
      );
      visibilityMarkersMesh.visible = false;

      for (let i = 0; i < markerSamples.length; i++) {
        const m = markerSamples[i];
        dummy.position.set(m.x, 2.25, m.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        visibilityMarkersMesh.setMatrixAt(i, dummy.matrix);

        // Alternate bright amber / off-white every 10m (brighter every 50m)
        if (i % 5 === 0) {
          color.setHex(0xff5a36);
        } else {
          color.setHex(i % 2 === 0 ? 0xf8fafc : 0xfbbf24);
        }
        visibilityMarkersMesh.setColorAt(i, color);
      }
      visibilityMarkersMesh.instanceMatrix.needsUpdate = true;
      if (visibilityMarkersMesh.instanceColor) {
        visibilityMarkersMesh.instanceColor.needsUpdate = true;
      }
      visibilityMarkersMesh.computeBoundingSphere();
      scene.add(visibilityMarkersMesh);
      disposables.push(markerGeo, markerMat);
    }
  }

  if (environment) {
    environment.bindMaterials({
      groundMat,
      groundsMat,
      roadMat,
      lampHeadMat,
    });
  }

  function setVisibilityMarkersVisible(visible) {
    if (visibilityMarkersMesh) {
      visibilityMarkersMesh.visible = Boolean(visible);
    }
    return visibilityMarkersMesh ? visibilityMarkersMesh.visible : false;
  }

  function getVisibilityMarkersVisible() {
    return visibilityMarkersMesh ? visibilityMarkersMesh.visible : false;
  }

  function markMaterialsNeedsUpdate() {
    for (let i = 0; i < trackedMaterials.length; i++) {
      trackedMaterials[i].needsUpdate = true;
    }
  }

  function dispose() {
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    labelTargets,
    fastTravelTargets,
    setVisibilityMarkersVisible,
    getVisibilityMarkersVisible,
    markMaterialsNeedsUpdate,
    dispose,
  };
}
