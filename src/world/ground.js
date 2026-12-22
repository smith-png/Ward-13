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
} from './geometryUtils.js';

function createGrassNoiseTexture(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const base = new THREE.Color(PALETTE.grass);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  const rng = createRng(42);

  for (let i = 0; i < data.length; i += 4) {
    const n = (rng() - 0.5) * 24;
    const coarse = rng() > 0.88 ? (rng() - 0.5) * 18 : 0;
    const delta = n + coarse;
    data[i] = THREE.MathUtils.clamp(r0 + delta * 0.85, 36, 130);
    data[i + 1] = THREE.MathUtils.clamp(g0 + delta * 1.05, 52, 160);
    data[i + 2] = THREE.MathUtils.clamp(b0 + delta * 0.75, 28, 108);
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

  const base = new THREE.Color(PALETTE.road);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  ctx.fillStyle = `rgb(${r0},${g0},${b0})`;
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

      data[idx] = THREE.MathUtils.clamp((r0 + n) * edgeShade, 38, 120);
      data[idx + 1] = THREE.MathUtils.clamp((g0 + n) * edgeShade, 40, 122);
      data[idx + 2] = THREE.MathUtils.clamp((b0 + n) * edgeShade, 44, 128);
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
 * Build layered flat ground meshes at distinct Y offsets (>= 0.03 m apart) to eliminate z-fighting:
 * grass (0.00) -> stream bank (0.035) -> stream water (0.070) -> manicured grounds (0.105)
 * -> dirt (0.145) -> kerb (0.185) -> road (0.240) -> footpath (0.300).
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

  // 1. Base grass terrain plane (Y = 0.00)
  const groundWidth = Math.max(1050, boundsWidth + 150);
  const groundDepth = Math.max(850, boundsDepth + 200);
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
  groundMesh.name = 'ground_grass_base';
  scene.add(groundMesh);
  disposables.push(groundGeo, groundMat, groundTexture);
  trackedMaterials.push(groundMat);

  // Rapier static ground slab + perimeter invisible bounds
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
  }

  // 2. Stream bank + water (Y = 0.035, 0.070)
  const streamPts = worldData.stream?.points || [];
  const streamWidth = worldData.stream?.width || 3;
  if (streamPts.length >= 2) {
    const bankGeo = createPolylineRibbonGeometry(streamPts, streamWidth + 1.5, 0.035, 0.1);
    if (bankGeo) {
      const bankMat = new THREE.MeshStandardMaterial({
        color: PALETTE.streamBank,
        roughness: 0.95,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const bankMesh = new THREE.Mesh(bankGeo, bankMat);
      bankMesh.receiveShadow = true;
      bankMesh.name = 'ground_stream_bank';
      scene.add(bankMesh);
      disposables.push(bankGeo, bankMat);
      trackedMaterials.push(bankMat);
    }

    const streamGeo = createPolylineRibbonGeometry(streamPts, streamWidth, 0.07, 0.15);
    if (streamGeo) {
      const streamMat = new THREE.MeshStandardMaterial({
        color: PALETTE.water,
        roughness: 0.25,
        metalness: 0.18,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const streamMesh = new THREE.Mesh(streamGeo, streamMat);
      streamMesh.receiveShadow = true;
      streamMesh.name = 'ground_stream_water';
      scene.add(streamMesh);
      disposables.push(streamGeo, streamMat);
      trackedMaterials.push(streamMat);
    }
  }

  // 3. Manicured grass grounds (Y = 0.105)
  const groundsMat = new THREE.MeshStandardMaterial({
    color: PALETTE.grassGround,
    roughness: 0.92,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const groundsGeos = [];
  for (let i = 0; i < worldData.grounds.length; i++) {
    const g = worldData.grounds[i];
    const shape = createShapeFromXZ(g.polygon);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.105 + i * 0.004, 0);
    groundsGeos.push(normalizeForMerge(geo));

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
    groundsMesh.name = 'ground_lawns';
    scene.add(groundsMesh);
    disposables.push(mergedGrounds, groundsMat);
    for (let i = 0; i < groundsGeos.length; i++) groundsGeos[i].dispose();
    trackedMaterials.push(groundsMat);
  } else {
    groundsMat.dispose();
  }

  // 4. Dirt zones (Y = 0.145)
  const dirtGeos = [];
  for (let i = 0; i < worldData.dirtZones.length; i++) {
    const d = worldData.dirtZones[i];
    if (!d.polygon || d.polygon.length < 3) continue;
    const shape = createShapeFromXZ(d.polygon);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.145 + i * 0.004, 0);
    dirtGeos.push(normalizeForMerge(geo));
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

  // 5. Kerbs along roads (Y = 0.185)
  const kerbGeos = [];
  for (let i = 0; i < worldData.roads.length; i++) {
    const r = worldData.roads[i];
    if (r.kerbs === false) continue;
    const kGeo = createPolylineRibbonGeometry(r.points, r.width + 0.7, 0.185 + i * 0.005, 0.14);
    if (kGeo) kerbGeos.push(normalizeForMerge(kGeo));
  }
  if (kerbGeos.length > 0) {
    const mergedKerbs = mergeGeometries(kerbGeos, false);
    const kerbMat = new THREE.MeshStandardMaterial({
      color: PALETTE.kerb,
      roughness: 0.88,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const kerbMesh = new THREE.Mesh(mergedKerbs, kerbMat);
    kerbMesh.receiveShadow = true;
    kerbMesh.name = 'ground_kerbs';
    scene.add(kerbMesh);
    disposables.push(mergedKerbs, kerbMat);
    for (let i = 0; i < kerbGeos.length; i++) kerbGeos[i].dispose();
    trackedMaterials.push(kerbMat);
  }

  // 6. Roads (Y = 0.240)
  const roadGeos = [];
  for (let i = 0; i < worldData.roads.length; i++) {
    const r = worldData.roads[i];
    const rGeo = createPolylineRibbonGeometry(r.points, r.width, 0.24 + i * 0.005, 0.14);
    if (rGeo) roadGeos.push(normalizeForMerge(rGeo));
  }
  const roadTexture = createRoadTexture(maxAniso);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: roadTexture,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    polygonOffsetUnits: -5,
  });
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

  // 7. Footpaths (Y = 0.300)
  let footpathMat = null;
  const footpathGeos = [];
  for (let i = 0; i < worldData.footpaths.length; i++) {
    const fp = worldData.footpaths[i];
    const fpGeo = createPolylineRibbonGeometry(fp.points, fp.width || 2.2, 0.3 + i * 0.005, 0.2);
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

  if (Array.isArray(worldData.footpaths)) {
    for (let i = worldData.footpaths.length - 1; i >= 0; i--) {
      const fp = worldData.footpaths[i];
      const pts = fp.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (fp.width || 2.2) * 0.5;
      const rSq = halfW * halfW;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) <= rSq) {
          return 0.3 + i * 0.005;
        }
      }
    }
  }

  if (Array.isArray(worldData.roads)) {
    for (let i = worldData.roads.length - 1; i >= 0; i--) {
      const r = worldData.roads[i];
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      const halfW = (r.width || 5.5) * 0.5;
      if (r.kerbs !== false) {
        const kerbHalf = halfW + 0.35;
        for (let s = 0; s < pts.length - 1; s++) {
          const dSq = distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]);
          if (dSq <= halfW * halfW) return 0.24 + i * 0.005;
          if (dSq <= kerbHalf * kerbHalf) return 0.185 + i * 0.005;
        }
      } else {
        for (let s = 0; s < pts.length - 1; s++) {
          if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) <= halfW * halfW) {
            return 0.24 + i * 0.005;
          }
        }
      }
    }
  }

  if (Array.isArray(worldData.dirtZones)) {
    for (let i = worldData.dirtZones.length - 1; i >= 0; i--) {
      const d = worldData.dirtZones[i];
      if (d.polygon && d.polygon.length >= 3 && pointInPolygon(x, z, d.polygon)) {
        return 0.145 + i * 0.004;
      }
    }
  }

  if (Array.isArray(worldData.grounds)) {
    for (let i = worldData.grounds.length - 1; i >= 0; i--) {
      const g = worldData.grounds[i];
      if (g.polygon && g.polygon.length >= 3 && pointInPolygon(x, z, g.polygon)) {
        return 0.105 + i * 0.004;
      }
    }
  }

  const streamPts = worldData.stream?.points;
  if (Array.isArray(streamPts) && streamPts.length >= 2) {
    const sw = (worldData.stream?.width || 3) * 0.5;
    const bw = sw + 0.75;
    for (let s = 0; s < streamPts.length - 1; s++) {
      const dSq = distSqToSegment(
        x,
        z,
        streamPts[s][0],
        streamPts[s][1],
        streamPts[s + 1][0],
        streamPts[s + 1][1],
      );
      if (dSq <= sw * sw) return 0.07;
      if (dSq <= bw * bw) return 0.035;
    }
  }

  return 0;
}
