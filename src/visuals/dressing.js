import * as THREE from 'three';
import { PALETTE, VISUAL_CONFIG } from '../world/config.js';
import {
  distSqToSegment,
  getHospitalDoorCenter,
  isPointInOrNearPolygon,
  samplePolylineWithDir,
} from '../world/geometryUtils.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createPuddleAlphaTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.14, s * 0.5, s * 0.5, s * 0.48);
  g.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.72)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(s * 0.5, s * 0.5, s * 0.46, s * 0.36, 0.25, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLitterTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const rng = seededRand(812);
  ctx.clearRect(0, 0, s, s);
  const colors = ['#594b36', '#4a3d2b', '#6d6247', '#524535', '#7f8079'];
  for (let i = 0; i < 18; i++) {
    const x = 18 + rng() * (s - 36);
    const y = 18 + rng() * (s - 36);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI * 2);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    ctx.fillRect(-5, -2.5, 6 + rng() * 6, 3 + rng() * 3.5);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHaloTexture() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(s * 0.5, s * 0.5, 1, s * 0.5, s * 0.5, s * 0.5);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
  g.addColorStop(0.25, 'rgba(255, 255, 255, 0.42)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.12)');
  g.addColorStop(0.82, 'rgba(255, 255, 255, 0.02)');
  g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignboardTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b303f';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#9aa8b2';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#c8d2d9';
  ctx.fillRect(28, 36, 154, 12);
  ctx.fillStyle = '#8fa0ab';
  ctx.fillRect(28, 62, 118, 10);
  ctx.fillRect(28, 84, 84, 8);
  ctx.fillStyle = '#d4aa6a';
  ctx.beginPath();
  ctx.moveTo(204, 48);
  ctx.lineTo(226, 64);
  ctx.lineTo(204, 80);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function isNearAnyBuilding(x, z, buildings, margin = 2.0) {
  if (!Array.isArray(buildings)) return false;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (b.footprint && isPointInOrNearPolygon(x, z, b.footprint, margin)) return true;
  }
  return false;
}

function findSurfaceYByMaterial(scene, targetMat, fallbackY) {
  if (!scene || !targetMat) return fallbackY;
  let foundY = null;
  scene.traverse((obj) => {
    if (foundY !== null || !obj.isMesh || obj.material !== targetMat) return;
    if (obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      if (obj.geometry.boundingBox) {
        foundY = obj.position.y + obj.geometry.boundingBox.max.y;
      }
    }
  });
  return foundY !== null ? foundY : fallbackY;
}

export function createSceneDressing(
  worldData,
  scene,
  materialSystem,
  { groundRes = null, propMeta = null } = {},
) {
  const cfg = VISUAL_CONFIG.dressing;
  const rng = seededRand(1313);
  const group = new THREE.Group();
  group.name = 'ward13_scene_dressing';
  scene.add(group);

  const disposables = [];
  const densityBatches = [];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  const roads = Array.isArray(worldData.roads) ? worldData.roads : [];
  const footpaths = Array.isArray(worldData.footpaths) ? worldData.footpaths : [];
  const streamPts = Array.isArray(worldData.stream?.points) ? worldData.stream.points : [];
  const buildings = Array.isArray(worldData.buildings) ? worldData.buildings : [];
  const props = Array.isArray(worldData.props) ? worldData.props : [];
  const trees = Array.isArray(worldData.trees) ? worldData.trees : [];

  function isOnRoadOrCanal(x, z, roadPad = 0.5, canalHalf = 6.2) {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      const lim = (r.width || 6.5) * 0.5 + roadPad;
      const lSq = lim * lim;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) < lSq) {
          return true;
        }
      }
    }
    for (let i = 0; i < footpaths.length; i++) {
      const f = footpaths[i];
      const pts = f.points;
      if (!pts || pts.length < 2) continue;
      const lim = (f.width || 2.2) * 0.5 + roadPad;
      const lSq = lim * lim;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) < lSq) {
          return true;
        }
      }
    }
    const cSq = canalHalf * canalHalf;
    for (let s = 0; s < streamPts.length - 1; s++) {
      if (
        distSqToSegment(
          x,
          z,
          streamPts[s][0],
          streamPts[s][1],
          streamPts[s + 1][0],
          streamPts[s + 1][1],
        ) < cSq
      ) {
        return true;
      }
    }
    return false;
  }

  // Read exact surface elevations from built ground meshes to avoid floating or z-fighting
  const roadSurfaceY = findSurfaceYByMaterial(scene, groundRes?.roadMat, 0.11);
  const groundSurfaceY = findSurfaceYByMaterial(scene, groundRes?.groundMat, 0.0);

  const roadSamples = [];
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i];
    if (!r.points || r.points.length < 2) continue;
    const samples = samplePolylineWithDir(r.points, 9, 0);
    for (let j = 0; j < samples.length; j++) {
      roadSamples.push({
        x: samples[j].x,
        z: samples[j].z,
        width: r.width || 5.5,
      });
    }
  }

  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const isInHeroZone = (x, z) => {
    const dx = x - heroZone.x;
    const dz = z - heroZone.z;
    return dx * dx + dz * dz <= heroRadiusSq;
  };

  // --- 1. REFLECTIVE PUDDLE DECALS (1 InstancedMesh) ---
  const puddleTex = createPuddleAlphaTexture();
  disposables.push(puddleTex);
  const puddleCount = Math.min(cfg.maxPuddles, roadSamples.length);
  let puddleMat = null;
  if (puddleCount > 0) {
    const puddleGeo = new THREE.CircleGeometry(1, 8);
    puddleGeo.rotateX(-Math.PI / 2);
    puddleMat = new THREE.MeshStandardMaterial({
      color: 0x162936,
      alphaMap: puddleTex,
      transparent: true,
      opacity: 0.72,
      roughness: 0.06,
      metalness: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const puddleMesh = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleCount);
    puddleMesh.name = 'ward13_puddles';
    puddleMesh.receiveShadow = true;

    const step = Math.max(1, Math.floor(roadSamples.length / puddleCount));
    let placed = 0;
    for (let i = 0; i < roadSamples.length && placed < puddleCount; i += step) {
      const s = roadSamples[i];
      const lateral = (rng() - 0.5) * Math.max(1.2, s.width * 0.52);
      const px = s.x + lateral;
      const pz = s.z + (rng() - 0.5) * 2.2;
      if (isInHeroZone(px, pz) || isNearAnyBuilding(px, pz, buildings, 1.4)) continue;

      dummy.position.set(px, roadSurfaceY + 0.015, pz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(1.1 + rng() * 1.6, 1, 0.8 + rng() * 1.15);
      dummy.updateMatrix();
      puddleMesh.setMatrixAt(placed++, dummy.matrix);
    }
    puddleMesh.count = placed;
    puddleMesh.instanceMatrix.needsUpdate = true;
    puddleMesh.computeBoundingBox();
    puddleMesh.computeBoundingSphere();
    group.add(puddleMesh);
    disposables.push(puddleGeo, puddleMat);
    densityBatches.push({ mesh: puddleMesh, maxCount: placed });
  }

  // --- 2. SCATTERED LEAVES & LITTER DECALS (1 InstancedMesh) ---
  const litterTex = createLitterTexture();
  disposables.push(litterTex);
  const litterGeo = new THREE.PlaneGeometry(1.4, 1.4);
  litterGeo.rotateX(-Math.PI / 2);
  const litterMat = new THREE.MeshStandardMaterial({
    map: litterTex,
    alphaTest: 0.3,
    roughness: 0.94,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const litterMesh = new THREE.InstancedMesh(litterGeo, litterMat, cfg.maxLitterDecals);
  litterMesh.name = 'ward13_litter_decals';
  let litterPlaced = 0;

  for (let i = 0; i < trees.length && litterPlaced < cfg.maxLitterDecals; i += 2) {
    const t = trees[i];
    if (!t.position) continue;
    const ang = rng() * Math.PI * 2;
    const dist = 1.6 + rng() * 3.8;
    const lx = t.position[0] + Math.cos(ang) * dist;
    const lz = t.position[2] + Math.sin(ang) * dist;
    if (isNearAnyBuilding(lx, lz, buildings, 1.0) || isOnRoadOrCanal(lx, lz, 0.3, 6.2)) continue;

    dummy.position.set(lx, groundSurfaceY + 0.025, lz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sc = 0.75 + rng() * 0.9;
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    litterMesh.setMatrixAt(litterPlaced++, dummy.matrix);
  }
  litterMesh.count = litterPlaced;
  litterMesh.instanceMatrix.needsUpdate = true;
  litterMesh.computeBoundingBox();
  litterMesh.computeBoundingSphere();
  group.add(litterMesh);
  disposables.push(litterGeo, litterMat);
  densityBatches.push({ mesh: litterMesh, maxCount: litterPlaced });

  // --- 3. SWAYING LOW-POLY BUSHES & CAMPUS ROCKS (2 InstancedMesh batches) ---
  const bushGeo = new THREE.DodecahedronGeometry(0.68, 0);
  bushGeo.scale(1.25, 0.78, 1.25);
  bushGeo.translate(0, 0.42, 0);
  const bushMat = new THREE.MeshStandardMaterial({
    color: PALETTE.hedge,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  if (materialSystem) {
    materialSystem.patchMaterial(bushMat, {
      surface: null,
      detailStrength: 0.0,
      windSway: true,
      swayStartY: 0.08,
      swayEndY: 1.0,
      aoStrength: 0.36,
      applyWallAo: true,
    });
  }
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, cfg.maxBushes);
  bushMesh.name = 'ward13_bushes';
  bushMesh.receiveShadow = true;

  let bushesPlaced = 0;
  for (let i = 0; i < trees.length && bushesPlaced < cfg.maxBushes; i += 3) {
    const t = trees[i];
    if (!t.position) continue;
    const ang = rng() * Math.PI * 2;
    const dist = 2.2 + rng() * 4.5;
    const bx = t.position[0] + Math.cos(ang) * dist;
    const bz = t.position[2] + Math.sin(ang) * dist;
    if (
      isInHeroZone(bx, bz) ||
      isNearAnyBuilding(bx, bz, buildings, 2.2) ||
      isOnRoadOrCanal(bx, bz, 0.7, 6.5)
    ) {
      continue;
    }

    dummy.position.set(bx, groundSurfaceY, bz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    const sx = 0.75 + rng() * 0.85;
    const sy = 0.7 + rng() * 0.75;
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(bushesPlaced, dummy.matrix);
    tmpColor.setHex(PALETTE.hedge).multiplyScalar(0.82 + rng() * 0.3);
    bushMesh.setColorAt(bushesPlaced, tmpColor);
    bushesPlaced++;
  }
  bushMesh.count = bushesPlaced;
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.computeBoundingBox();
  bushMesh.computeBoundingSphere();
  group.add(bushMesh);
  disposables.push(bushGeo, bushMat);
  densityBatches.push({ mesh: bushMesh, maxCount: bushesPlaced });

  const rockGeo = new THREE.DodecahedronGeometry(0.36, 0);
  rockGeo.scale(1.3, 0.65, 1.05);
  rockGeo.translate(0, 0.16, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x5c6268,
    roughness: 0.94,
    metalness: 0.04,
    flatShading: true,
  });
  if (materialSystem) {
    materialSystem.patchMaterial(rockMat, {
      surface: 'concrete',
      scale: 0.55,
      detailStrength: 0.35,
      aoStrength: 0.25,
      applyWallAo: true,
    });
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, cfg.maxRocks);
  rockMesh.name = 'ward13_rocks';

  let rocksPlaced = 0;
  for (let i = 1; i < trees.length && rocksPlaced < cfg.maxRocks; i += 4) {
    const t = trees[i];
    if (!t.position) continue;
    const ang = rng() * Math.PI * 2;
    const dist = 1.9 + rng() * 4.0;
    const rx = t.position[0] + Math.cos(ang) * dist;
    const rz = t.position[2] + Math.sin(ang) * dist;
    if (
      isInHeroZone(rx, rz) ||
      isNearAnyBuilding(rx, rz, buildings, 1.8) ||
      isOnRoadOrCanal(rx, rz, 0.6, 6.2)
    ) {
      continue;
    }

    dummy.position.set(rx, groundSurfaceY, rz);
    dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.3);
    const sc = 0.65 + rng() * 1.1;
    dummy.scale.set(sc, sc * (0.65 + rng() * 0.5), sc);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(rocksPlaced++, dummy.matrix);
  }
  rockMesh.count = rocksPlaced;
  rockMesh.instanceMatrix.needsUpdate = true;
  rockMesh.computeBoundingBox();
  rockMesh.computeBoundingSphere();
  group.add(rockMesh);
  disposables.push(rockGeo, rockMat);
  densityBatches.push({ mesh: rockMesh, maxCount: rocksPlaced });

  // --- 4. CAMPUS SIGNBOARDS (2 InstancedMesh batches: posts + boards) ---
  const signTex = createSignboardTexture();
  disposables.push(signTex);
  const signPostGeo = new THREE.CylinderGeometry(0.045, 0.055, 2.35, 6);
  signPostGeo.translate(0, 1.175, 0);
  const signPostMat = new THREE.MeshStandardMaterial({
    color: PALETTE.signPost,
    roughness: 0.55,
    metalness: 0.45,
  });
  const signBoardGeo = new THREE.BoxGeometry(1.15, 0.56, 0.06);
  signBoardGeo.translate(0, 2.15, 0);
  const signBoardMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.68,
    metalness: 0.12,
    emissive: 0x264458,
    emissiveIntensity: 0.14,
  });

  const signCount = Math.min(cfg.maxSignboards, Math.max(0, Math.floor(roadSamples.length / 6)));
  if (signCount > 0) {
    const signPosts = new THREE.InstancedMesh(signPostGeo, signPostMat, signCount);
    const signBoards = new THREE.InstancedMesh(signBoardGeo, signBoardMat, signCount);
    signPosts.name = 'ward13_sign_posts';
    signBoards.name = 'ward13_sign_boards';

    const step = Math.max(1, Math.floor(roadSamples.length / signCount));
    let placed = 0;
    for (let i = 2; i < roadSamples.length - 1 && placed < signCount; i += step) {
      const s = roadSamples[i];
      const next = roadSamples[i + 1];
      const yaw = Math.atan2(next.x - s.x, next.z - s.z);
      const side = placed % 2 === 0 ? 1 : -1;
      const offset = s.width * 0.5 + 1.15;
      const sx = s.x + Math.cos(yaw) * offset * side;
      const sz = s.z - Math.sin(yaw) * offset * side;
      if (isNearAnyBuilding(sx, sz, buildings, 1.8) || isOnRoadOrCanal(sx, sz, 0.45, 6.2)) continue;

      dummy.position.set(sx, groundSurfaceY, sz);
      dummy.rotation.set(0, yaw + (side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      signPosts.setMatrixAt(placed, dummy.matrix);
      signBoards.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    signPosts.count = placed;
    signBoards.count = placed;
    signPosts.instanceMatrix.needsUpdate = true;
    signBoards.instanceMatrix.needsUpdate = true;
    signPosts.computeBoundingBox();
    signPosts.computeBoundingSphere();
    signBoards.computeBoundingBox();
    signBoards.computeBoundingSphere();
    group.add(signPosts, signBoards);
    disposables.push(signPostGeo, signPostMat, signBoardGeo, signBoardMat);
    densityBatches.push({ mesh: signPosts, maxCount: placed });
    densityBatches.push({ mesh: signBoards, maxCount: placed });
  }

  // --- 5. STREETLAMP HALOS (1 InstancedMesh) + MERGED SAGGING POWER LINES (1 LineSegments) ---
  const lampPositions = [];
  const lampSeen = new Set();
  const addLampPos = (x, y, z) => {
    const key = `${Math.round(x * 2)}_${Math.round(z * 2)}`;
    if (lampSeen.has(key)) return;
    lampSeen.add(key);
    lampPositions.push([x, y, z]);
  };

  if (Array.isArray(propMeta?.lamps)) {
    for (let i = 0; i < propMeta.lamps.length; i++) {
      const l = propMeta.lamps[i];
      if (typeof l.x === 'number' && typeof l.z === 'number') {
        addLampPos(l.x, (l.y || 0) + 5.2, l.z);
      } else if (Array.isArray(l.position)) {
        addLampPos(l.position[0], (l.position[1] || 0) + 5.2, l.position[2]);
      }
    }
  }
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    const type = String(p.type || p.kind || p.id || '').toLowerCase();
    if (type.includes('lamp') || type.includes('light')) {
      if (Array.isArray(p.position)) {
        addLampPos(p.position[0], (p.position[1] || 0) + 5.2, p.position[2]);
      }
    }
  }

  // Merged overhead catenary power lines between nearby lamps (1 draw call)
  if (lampPositions.length >= 2) {
    const lineVerts = [];
    const usedPairs = new Set();
    let spans = 0;
    const segments = 5;

    for (let i = 0; i < lampPositions.length && spans < cfg.maxPowerLineSpans; i++) {
      const a = lampPositions[i];
      let bestJ = -1;
      let bestDistSq = 28 * 28;
      for (let j = i + 1; j < lampPositions.length; j++) {
        const b = lampPositions[j];
        const dx = b[0] - a[0];
        const dz = b[2] - a[2];
        const dSq = dx * dx + dz * dz;
        if (dSq > 16 && dSq < bestDistSq) {
          bestDistSq = dSq;
          bestJ = j;
        }
      }
      if (bestJ >= 0) {
        const key = `${i}_${bestJ}`;
        if (!usedPairs.has(key)) {
          usedPairs.add(key);
          const b = lampPositions[bestJ];
          const sag = Math.min(1.15, Math.sqrt(bestDistSq) * 0.045);
          for (let s = 0; s < segments; s++) {
            const t0 = s / segments;
            const t1 = (s + 1) / segments;
            const sag0 = 4 * t0 * (1 - t0) * sag;
            const sag1 = 4 * t1 * (1 - t1) * sag;
            lineVerts.push(
              THREE.MathUtils.lerp(a[0], b[0], t0),
              THREE.MathUtils.lerp(a[1], b[1], t0) - sag0,
              THREE.MathUtils.lerp(a[2], b[2], t0),
              THREE.MathUtils.lerp(a[0], b[0], t1),
              THREE.MathUtils.lerp(a[1], b[1], t1) - sag1,
              THREE.MathUtils.lerp(a[2], b[2], t1),
            );
          }
          spans++;
        }
      }
    }

    if (lineVerts.length > 0) {
      const wireGeo = new THREE.BufferGeometry();
      wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      const wireMat = new THREE.LineBasicMaterial({
        color: 0x1b242c,
        transparent: true,
        opacity: 0.72,
      });
      const wires = new THREE.LineSegments(wireGeo, wireMat);
      wires.name = 'ward13_power_lines';
      group.add(wires);
      disposables.push(wireGeo, wireMat);
    }
  }

  // Warm sodium foggy streetlight halos (visible at night only, 1 draw call, 0 real-time lights)
  let haloMesh = null;
  const flickeringLampIndices = [];
  if (lampPositions.length > 0) {
    const haloTex = createHaloTexture();
    disposables.push(haloTex);
    const haloGeo = new THREE.PlaneGeometry(cfg.lampHaloSize, cfg.lampHaloSize);
    const haloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: 0xffb25c,
      transparent: true,
      opacity: cfg.lampHaloOpacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });

    haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, lampPositions.length);
    haloMesh.name = 'ward13_lamp_halos';
    haloMesh.visible = false;
    haloMesh.renderOrder = 3;

    for (let i = 0; i < lampPositions.length; i++) {
      const lp = lampPositions[i];
      dummy.position.set(lp[0], lp[1] - 0.15, lp[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      haloMesh.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(0xffffff);
      haloMesh.setColorAt(i, tmpColor);

      if (rng() < VISUAL_CONFIG.animation.lampFlickerRate) {
        flickeringLampIndices.push({ index: i, phase: rng() * 50, speed: 6 + rng() * 14 });
      }
    }
    haloMesh.instanceMatrix.needsUpdate = true;
    if (haloMesh.instanceColor) haloMesh.instanceColor.needsUpdate = true;
    haloMesh.computeBoundingBox();
    haloMesh.computeBoundingSphere();
    group.add(haloMesh);
    disposables.push(haloGeo, haloMat);
  }

  let halosEnabled = true;
  let isNightMode = false;
  let envFogEnabled = true;
  let legacyMode = !cfg.enabled;
  let lastBillboardUpdate = -1;

  const _quat = new THREE.Quaternion();
  const _pos = new THREE.Vector3();
  const _scale = new THREE.Vector3(1, 1, 1);
  const _mat = new THREE.Matrix4();

  function syncVisibility() {
    group.visible = cfg.enabled && !legacyMode;
    if (haloMesh) {
      haloMesh.visible =
        cfg.enabled && !legacyMode && halosEnabled && isNightMode && envFogEnabled;
    }
  }

  function setEnvironmentMode(isNightOrSync, fogEnabledArg) {
    if (typeof isNightOrSync === 'object' && isNightOrSync !== null) {
      isNightMode = Boolean(isNightOrSync.isNight);
      envFogEnabled = isNightOrSync.fogEnabled !== false;
    } else {
      isNightMode = Boolean(isNightOrSync);
      if (fogEnabledArg !== undefined) {
        envFogEnabled = Boolean(fogEnabledArg);
      }
    }
    if (puddleMat) {
      puddleMat.color.setHex(isNightMode ? 0x132634 : 0x5c6970);
      puddleMat.opacity = isNightMode ? 0.78 : 0.45;
    }
    syncVisibility();
  }

  function setVisualTier(tier) {
    halosEnabled = Boolean(tier.lampHalos);
    const dens = THREE.MathUtils.clamp(tier.dressingDensity ?? 1.0, 0.1, 1.0);
    for (let i = 0; i < densityBatches.length; i++) {
      const b = densityBatches[i];
      b.mesh.count = Math.max(0, Math.round(b.maxCount * dens));
    }
    syncVisibility();
  }

  function setLegacyMode(isLegacy) {
    legacyMode = Boolean(isLegacy);
    syncVisibility();
  }

  function update(elapsed, camera) {
    if (camera && propMeta && typeof propMeta.updateNearbyLamps === 'function') {
      propMeta.updateNearbyLamps(
        camera.position.x,
        camera.position.z,
        cfg.enabled && !legacyMode && isNightMode,
      );
    }
    if (!cfg.enabled || legacyMode || !haloMesh || !haloMesh.visible || !camera) return;

    if (elapsed - lastBillboardUpdate > 0.05) {
      lastBillboardUpdate = elapsed;
      _quat.copy(camera.quaternion);
      for (let i = 0; i < lampPositions.length; i++) {
        const lp = lampPositions[i];
        _pos.set(lp[0], lp[1] - 0.15, lp[2]);
        _mat.compose(_pos, _quat, _scale);
        haloMesh.setMatrixAt(i, _mat);
      }
      haloMesh.instanceMatrix.needsUpdate = true;
    }

    if (flickeringLampIndices.length > 0 && haloMesh.instanceColor) {
      for (let i = 0; i < flickeringLampIndices.length; i++) {
        const f = flickeringLampIndices[i];
        const wave = Math.sin(elapsed * f.speed + f.phase) * Math.sin(elapsed * 2.3 + f.phase);
        const level = wave < -0.45 ? 0.2 : 0.85 + 0.15 * Math.sin(elapsed * 3.1 + f.phase);
        tmpColor.setRGB(level, level * 0.73, level * 0.4);
        haloMesh.setColorAt(f.index, tmpColor);
      }
      haloMesh.instanceColor.needsUpdate = true;
    }
  }

  function dispose() {
    scene.remove(group);
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  syncVisibility();

  return {
    setEnvironmentMode,
    setVisualTier,
    setLegacyMode,
    update,
    dispose,
  };
}
