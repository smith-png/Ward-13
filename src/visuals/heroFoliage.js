import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { VISUAL_CONFIG } from '../world/config.js';
import {
  distSqToPolygonEdges,
  distSqToSegment,
  ensureOutwardRingXZ,
  getHospitalDoorCenter,
  isPointInOrNearPolygon,
  pointInPolygon,
  samplePolylineWithDir,
} from '../world/geometryUtils.js';
import { getGroundHeightAt } from '../world/ground.js';
import { seededRand } from './proceduralTextures.js';

function createLeafClusterTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rng = seededRand(4409);

  // Subtle central woody twigs
  ctx.strokeStyle = '#3a2f24';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.5);
    ctx.lineTo(s * 0.5 + Math.cos(a) * s * 0.3, s * 0.5 + Math.sin(a) * s * 0.3);
    ctx.stroke();
  }

  // Crisp overlapping dark woodland leaf silhouettes (alphaTest 0.5 friendly)
  const tones = ['#233622', '#2b4029', '#31492d', '#1e2f1e', '#3a5131'];
  for (let i = 0; i < 54; i++) {
    const r = Math.pow(rng(), 0.6) * s * 0.39;
    const ang = rng() * Math.PI * 2;
    const lx = s * 0.5 + Math.cos(ang) * r;
    const ly = s * 0.5 + Math.sin(ang) * r;
    const leafLen = 18 + rng() * 18;
    const leafW = 8 + rng() * 7;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(ang + (rng() - 0.5) * 1.1);
    ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.45, 0);
    ctx.quadraticCurveTo(0, -leafW, leafLen * 0.55, 0);
    ctx.quadraticCurveTo(0, leafW, -leafLen * 0.45, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle dark midrib
    ctx.strokeStyle = '#162315';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.35, 0);
    ctx.lineTo(leafLen * 0.4, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function createTreeBillboardTexture(variantIdx) {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rng = seededRand(5100 + variantIdx * 97);

  // Recursive silhouette matching the 4-level fractal branching style
  const drawBranch = (x, y, ang, len, thick, depth) => {
    const nx = x + Math.sin(ang) * len;
    const ny = y - Math.cos(ang) * len;
    ctx.strokeStyle = '#36291e';
    ctx.lineWidth = Math.max(1.5, thick);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();

    if (depth >= 3) {
      for (let k = 0; k < 7; k++) {
        const px = nx + (rng() - 0.5) * 26;
        const py = ny + (rng() - 0.5) * 22;
        ctx.fillStyle = k % 2 === 0 ? '#243723' : '#2e452b';
        ctx.beginPath();
        ctx.ellipse(px, py, 9 + rng() * 7, 6 + rng() * 5, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const childCount = depth === 0 ? 3 : rng() > 0.45 ? 3 : 2;
    for (let i = 0; i < childCount; i++) {
      const spread = (i - (childCount - 1) * 0.5) * (0.48 + rng() * 0.22);
      drawBranch(nx, ny, ang + spread, len * (0.68 + rng() * 0.1), thick * 0.62, depth + 1);
    }
  };

  drawBranch(s * 0.5, s * 0.98, (rng() - 0.5) * 0.08, s * 0.28, 12, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function createGrassTuftTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rng = seededRand(6111);

  const colors = ['#2a3c25', '#34472c', '#3c4d30', '#485233', '#23311f'];
  for (let i = 0; i < 24; i++) {
    const bx = s * 0.5 + (rng() - 0.5) * s * 0.44;
    const h = s * (0.45 + rng() * 0.46);
    const lean = (bx - s * 0.5) * 0.45 + (rng() - 0.5) * 42;
    const w = 5 + rng() * 5;

    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    ctx.beginPath();
    ctx.moveTo(bx - w, s);
    ctx.quadraticCurveTo(bx + lean * 0.4, s - h * 0.55, bx + lean, s - h);
    ctx.quadraticCurveTo(bx + w + lean * 0.35, s - h * 0.45, bx + w, s);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function createFernTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rng = seededRand(6222);

  // Central rachis stem
  ctx.strokeStyle = '#2d3f25';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s);
  ctx.quadraticCurveTo(s * 0.52, s * 0.48, s * 0.49, s * 0.08);
  ctx.stroke();

  const pinnaePairs = 14;
  for (let i = 0; i < pinnaePairs; i++) {
    const t = i / (pinnaePairs - 1);
    const py = THREE.MathUtils.lerp(s * 0.9, s * 0.12, t);
    const span = Math.sin(Math.pow(1 - t * 0.88, 0.72) * Math.PI * 0.75) * s * 0.38 + 10;
    for (let side = -1; side <= 1; side += 2) {
      ctx.fillStyle = i % 2 === 0 ? '#273b24' : '#31472c';
      ctx.beginPath();
      ctx.moveTo(s * 0.5, py + 4);
      ctx.quadraticCurveTo(
        s * 0.5 + side * span * 0.6,
        py - 10 - rng() * 4,
        s * 0.5 + side * span,
        py - 6,
      );
      ctx.quadraticCurveTo(s * 0.5 + side * span * 0.55, py + 6, s * 0.5, py + 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function createShrubTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const rng = seededRand(6333);

  ctx.strokeStyle = '#33291f';
  ctx.lineWidth = 4;
  for (let b = 0; b < 5; b++) {
    const tx = s * 0.25 + b * s * 0.12 + (rng() - 0.5) * 16;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s);
    ctx.lineTo(tx, s * (0.28 + rng() * 0.24));
    ctx.stroke();
  }

  const colors = ['#20321f', '#283d25', '#31482c', '#263822'];
  for (let i = 0; i < 65; i++) {
    const lx = s * 0.5 + (rng() - 0.5) * s * 0.72;
    const ly = s * 0.56 + (rng() - 0.5) * s * 0.62;
    if (ly > s * 0.94) continue;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rng() * Math.PI * 2);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    ctx.beginPath();
    ctx.ellipse(0, 0, 12 + rng() * 11, 7 + rng() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function buildCrossedCardClusterGeo(centerPos, cardSize) {
  const parts = [];
  const angles = [0, Math.PI / 3, (Math.PI * 2) / 3];
  for (let i = 0; i < angles.length; i++) {
    const p = new THREE.PlaneGeometry(cardSize, cardSize * 0.92);
    p.rotateX((i - 1) * 0.22);
    p.rotateY(angles[i]);
    p.translate(centerPos.x, centerPos.y, centerPos.z);
    parts.push(p);
  }
  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  return merged;
}

/**
 * Recursive 4-level branching fractal tree builder (seeded, 2-3 tapered children per branch,
 * world-scale branch UVs, crossed leaf-cluster cards, < 6k triangles).
 */
function buildFractalTreeVariant(seed) {
  const rng = seededRand(seed);
  const barkParts = [];
  const leafParts = [];

  const tmpDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const perpA = new THREE.Vector3();
  const perpB = new THREE.Vector3();

  function recurse(origin, dir, length, radiusBase, depth) {
    const radiusTop = radiusBase * (depth === 3 ? 0.42 : 0.64);
    const radialSegs = depth === 0 ? 7 : depth === 1 ? 6 : depth === 2 ? 5 : 4;

    const cyl = new THREE.CylinderGeometry(radiusTop, radiusBase, length, radialSegs, 1, false);
    cyl.translate(0, length * 0.5, 0);

    // Scale cylinder UVs cleanly by branch circumference & length (no visible stretching)
    const uvAttr = cyl.getAttribute('uv');
    const uScale = Math.max(0.5, (Math.PI * 2 * ((radiusBase + radiusTop) * 0.5)) * 1.1);
    const vScale = Math.max(0.5, length * 0.65);
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * uScale, uvAttr.getY(i) * vScale);
    }

    const q = new THREE.Quaternion().setFromUnitVectors(upVec, dir);
    const m = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));
    cyl.applyMatrix4(m);
    const nonIdx = cyl.index ? cyl.toNonIndexed() : cyl;
    if (nonIdx !== cyl) cyl.dispose();
    barkParts.push(nonIdx);

    const endPos = origin.clone().addScaledVector(dir, length);

    if (depth === 2) {
      const midPos = origin.clone().addScaledVector(dir, length * 0.65);
      leafParts.push(buildCrossedCardClusterGeo(midPos, 1.55 + rng() * 0.45));
    }

    if (depth >= 3) {
      leafParts.push(buildCrossedCardClusterGeo(endPos, 1.8 + rng() * 0.65));
      return;
    }

    // Spawn 2-3 child branches deterministically
    const children = depth === 0 ? 3 : rng() > 0.45 ? 3 : 2;
    perpA.crossVectors(dir, Math.abs(dir.y) < 0.9 ? upVec : new THREE.Vector3(1, 0, 0)).normalize();
    perpB.crossVectors(dir, perpA).normalize();

    const baseAzimuth = rng() * Math.PI * 2;
    for (let c = 0; c < children; c++) {
      const az = baseAzimuth + (c / children) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      const spread = (depth === 0 ? 0.52 : 0.62) + rng() * 0.28;
      tmpDir
        .copy(dir)
        .multiplyScalar(Math.cos(spread))
        .addScaledVector(perpA, Math.cos(az) * Math.sin(spread))
        .addScaledVector(perpB, Math.sin(az) * Math.sin(spread));
      // Gentle upward phototropism bias
      tmpDir.y += 0.16;
      tmpDir.normalize();

      const spawnOrigin = origin.clone().addScaledVector(dir, length * (0.78 + rng() * 0.2));
      const nextLen = length * (0.66 + rng() * 0.12);
      const nextRad = radiusTop * (0.82 + rng() * 0.12);
      recurse(spawnOrigin, tmpDir.clone(), nextLen, nextRad, depth + 1);
    }
  }

  const trunkDir = new THREE.Vector3((rng() - 0.5) * 0.08, 1, (rng() - 0.5) * 0.08).normalize();
  recurse(new THREE.Vector3(0, -0.05, 0), trunkDir, 3.3 + rng() * 0.5, 0.34 + rng() * 0.05, 0);

  const barkGeo = mergeGeometries(barkParts, false);
  for (let i = 0; i < barkParts.length; i++) barkParts[i].dispose();
  barkGeo.computeBoundingBox();
  barkGeo.computeBoundingSphere();

  const leafGeo = mergeGeometries(leafParts, false);
  for (let i = 0; i < leafParts.length; i++) leafParts[i].dispose();
  leafGeo.computeBoundingBox();
  leafGeo.computeBoundingSphere();

  return { barkGeo, leafGeo };
}

function buildCrossedPlantGeo(cardCount, width, height, spreadRadius = 0.08) {
  const parts = [];
  for (let i = 0; i < cardCount; i++) {
    const p = new THREE.PlaneGeometry(width, height);
    p.translate(0, height * 0.5 - 0.02, 0);
    p.rotateX((i % 2 === 0 ? 1 : -1) * 0.16);
    p.rotateY((i / cardCount) * Math.PI);
    if (spreadRadius > 0) {
      const a = (i / cardCount) * Math.PI * 2;
      p.translate(Math.cos(a) * spreadRadius, 0, Math.sin(a) * spreadRadius);
    }
    parts.push(p);
  }
  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Hero Zone (40 m radius around Hospital main door) foliage system:
 * - Step 4: 3 instanced 4-level fractal tree variants, alphaTest 0.5 leaves, billboards > 30 m, subtle wind
 * - Step 5: Instanced alpha-cut grass tufts, ferns, and shrubs along wall bases & path edges, fading out by 25 m
 */
export function createHeroFoliage(worldData, scene, materialSystem) {
  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const group = new THREE.Group();
  group.name = 'ward13_hero_foliage';
  scene.add(group);

  const disposables = [];
  const buildings = Array.isArray(worldData.buildings) ? worldData.buildings : [];
  const footpaths = Array.isArray(worldData.footpaths) ? worldData.footpaths : [];
  const roads = Array.isArray(worldData.roads) ? worldData.roads : [];
  const parkingZones = Array.isArray(worldData.parkingZones) ? worldData.parkingZones : [];
  const props = Array.isArray(worldData.props) ? worldData.props : [];

  function isClearGround(x, z, minWall = 1.0, minPath = 0.25, minProp = 1.2) {
    const dx = x - heroZone.x;
    const dz = z - heroZone.z;
    if (dx * dx + dz * dz > heroRadiusSq) return false;

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.footprint && isPointInOrNearPolygon(x, z, b.footprint, minWall)) return false;
      if (Array.isArray(b.wings)) {
        for (let w = 0; w < b.wings.length; w++) {
          if (b.wings[w].footprint && isPointInOrNearPolygon(x, z, b.wings[w].footprint, minWall)) {
            return false;
          }
        }
      }
    }

    for (let i = 0; i < footpaths.length; i++) {
      const f = footpaths[i];
      const pts = f.points;
      if (!pts || pts.length < 2) continue;
      const limit = (f.width || 2.2) * 0.5 + minPath;
      const lSq = limit * limit;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) < lSq) {
          return false;
        }
      }
    }

    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const pts = r.points;
      if (!pts || pts.length < 2) continue;
      const limit = (r.width || 5.5) * 0.5 + minPath + 0.35;
      const lSq = limit * limit;
      for (let s = 0; s < pts.length - 1; s++) {
        if (distSqToSegment(x, z, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]) < lSq) {
          return false;
        }
      }
    }

    for (let i = 0; i < parkingZones.length; i++) {
      const pk = parkingZones[i];
      const px = x - pk.center[0];
      const pz = z - pk.center[1];
      const c = Math.cos(-(pk.yaw || 0));
      const s = Math.sin(-(pk.yaw || 0));
      const lx = px * c - pz * s;
      const lz = px * s + pz * c;
      if (
        Math.abs(lx) < (pk.width || 10) * 0.5 + minPath &&
        Math.abs(lz) < (pk.depth || 6) * 0.5 + minPath
      ) {
        return false;
      }
    }

    const pSq = minProp * minProp;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!Array.isArray(p.position)) continue;
      const pdx = x - p.position[0];
      const pdz = z - p.position[2];
      if (pdx * pdx + pdz * pdz < pSq) return false;
    }

    return true;
  }

  // --- STEP 4: 3 INSTANCED FRACTAL TREE VARIANTS + BILLBOARDS > 30 M ---
  const barkTexSet = materialSystem?.pbrLib?.bark || null;
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkTexSet?.map || null,
    normalMap: barkTexSet?.normalMap || null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: barkTexSet?.roughnessMap || null,
    roughness: 0.92,
    metalness: 0.02,
  });

  const leafClusterTex = createLeafClusterTexture();
  disposables.push(leafClusterTex);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafClusterTex,
    alphaTest: 0.5,
    transparent: false,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.01,
  });

  if (materialSystem) {
    materialSystem.patchMaterial(barkMat, {
      surface: null,
      detailStrength: 0,
      windSway: true,
      swayStartY: 2.2,
      swayEndY: 8.5,
      aoStrength: 0.28,
      applyWallAo: true,
    });
    materialSystem.patchMaterial(leafMat, {
      surface: null,
      detailStrength: 0,
      windSway: true,
      swayStartY: 2.0,
      swayEndY: 8.5,
      aoStrength: 0.16,
      applyWallAo: false,
    });
  }

  // Place deterministic hero trees in clear forecourt / side spots within 40 m
  const treeSpots = [];
  const treeRng = seededRand(1304);
  for (let a = 0; a < 36; a++) {
    for (let r = 11; r <= 37; r += 4) {
      const ang = (a / 36) * Math.PI * 2;
      const tx = heroZone.x + Math.cos(ang) * r + (treeRng() - 0.5) * 1.4;
      const tz = heroZone.z + Math.sin(ang) * r + (treeRng() - 0.5) * 1.4;
      if (!isClearGround(tx, tz, 4.5, 3.0, 3.0)) continue;
      if (treeSpots.some((s) => Math.hypot(s.x - tx, s.z - tz) < 10.5)) continue;
      treeSpots.push({
        x: tx,
        y: getGroundHeightAt(tx, tz, worldData),
        z: tz,
        yaw: treeRng() * Math.PI * 2,
        scale: 0.92 + treeRng() * 0.24,
        variant: treeSpots.length % 3,
      });
      if (treeSpots.length >= 9) break;
    }
    if (treeSpots.length >= 9) break;
  }

  const treeVariants = [];
  const bbGeo = new THREE.PlaneGeometry(6.8, 8.6);
  bbGeo.translate(0, 4.3, 0);
  disposables.push(bbGeo, barkMat, leafMat);

  const perVariantPlacements = [[], [], []];
  for (let i = 0; i < treeSpots.length; i++) {
    perVariantPlacements[treeSpots[i].variant].push(treeSpots[i]);
  }

  const dummy = new THREE.Object3D();
  for (let v = 0; v < 3; v++) {
    const placements = perVariantPlacements[v];
    const { barkGeo, leafGeo } = buildFractalTreeVariant(7001 + v * 173);
    const bbTex = createTreeBillboardTexture(v);
    const bbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bbTex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0,
    });
    if (materialSystem) {
      materialSystem.patchMaterial(bbMat, {
        surface: null,
        detailStrength: 0,
        windSway: false,
        aoStrength: 0.16,
        applyWallAo: false,
      });
    }

    const cap = Math.max(1, placements.length);
    const barkMesh = new THREE.InstancedMesh(barkGeo, barkMat, cap);
    barkMesh.name = `hero_tree_bark_${v}`;
    barkMesh.castShadow = true;
    barkMesh.receiveShadow = true;
    barkMesh.frustumCulled = true;

    const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, cap);
    leafMesh.name = `hero_tree_leaves_${v}`;
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    leafMesh.frustumCulled = true;

    const bbMesh = new THREE.InstancedMesh(bbGeo, bbMat, cap);
    bbMesh.name = `hero_tree_billboard_${v}`;
    bbMesh.castShadow = false;
    bbMesh.receiveShadow = true;
    bbMesh.frustumCulled = true;
    bbMesh.count = 0;

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scale, p.scale, p.scale);
      dummy.updateMatrix();
      barkMesh.setMatrixAt(i, dummy.matrix);
      leafMesh.setMatrixAt(i, dummy.matrix);
    }
    barkMesh.count = placements.length;
    leafMesh.count = placements.length;
    barkMesh.instanceMatrix.needsUpdate = true;
    leafMesh.instanceMatrix.needsUpdate = true;
    barkMesh.computeBoundingSphere();
    leafMesh.computeBoundingSphere();

    group.add(barkMesh, leafMesh, bbMesh);
    disposables.push(barkGeo, leafGeo, bbTex, bbMat);
    treeVariants.push({ placements, barkMesh, leafMesh, bbMesh, lastSplitKey: '' });
  }

  // --- STEP 5: INSTANCED ALPHA-CUT GRASS TUFTS, FERNS & SHRUBS (FADE BY 25 M) ---
  function patchFade25mPlantMaterial(mat) {
    mat.onBeforeCompile = (shader) => {
      if (materialSystem?.sharedUniforms) {
        Object.assign(shader.uniforms, materialSystem.sharedUniforms);
      } else {
        shader.uniforms.uW13Time = { value: 0 };
        shader.uniforms.uW13WindStrength = { value: VISUAL_CONFIG.animation.windStrength };
        shader.uniforms.uW13WindSpeed = { value: VISUAL_CONFIG.animation.windSpeed };
        shader.uniforms.uW13HeightFogColor = { value: new THREE.Color(0x10181c) };
        shader.uniforms.uW13HeightFogDensity = { value: 0 };
        shader.uniforms.uW13HeightFogFalloff = { value: 0.34 };
        shader.uniforms.uW13HeightFogBase = { value: 0 };
        shader.uniforms.uW13LegacyMode = { value: 0 };
      }

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
        uniform float uW13Time;
        uniform float uW13WindStrength;
        uniform float uW13WindSpeed;
        uniform float uW13LegacyMode;
        varying float vPlantFade;
        varying vec3 vW13WorldPos;
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 pOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          pOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #else
          pOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        #endif
        float camDist = distance(cameraPosition.xz, pOrigin.xz);
        vPlantFade = 1.0 - smoothstep(18.0, 25.0, camDist);
        transformed *= mix(0.0, 1.0, vPlantFade);
        if (uW13WindStrength > 0.0001 && uW13LegacyMode < 0.5) {
          float swayMask = smoothstep(0.04, 0.72, position.y);
          float ph = uW13Time * (uW13WindSpeed * 1.45) + pOrigin.x * 0.43 + pOrigin.z * 0.37;
          transformed.x += sin(ph) * uW13WindStrength * 0.28 * swayMask;
          transformed.z += cos(ph * 0.85) * uW13WindStrength * 0.22 * swayMask;
        }
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 pWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pWp = instanceMatrix * pWp;
        #endif
        vW13WorldPos = (modelMatrix * pWp).xyz;
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uW13HeightFogColor;
        uniform float uW13HeightFogDensity;
        uniform float uW13HeightFogFalloff;
        uniform float uW13HeightFogBase;
        uniform float uW13LegacyMode;
        varying float vPlantFade;
        varying vec3 vW13WorldPos;
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `float dynamicCutoff = mix(0.99, alphaTest, clamp(vPlantFade, 0.0, 1.0));
        if (vPlantFade <= 0.02 || diffuseColor.a < dynamicCutoff) discard;
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          if (uW13LegacyMode < 0.5 && uW13HeightFogDensity > 0.0001) {
            float w13H = max(0.0, vW13WorldPos.y - uW13HeightFogBase);
            float hFall = exp(-w13H * uW13HeightFogFalloff);
            float gArg = vFogDepth * uW13HeightFogDensity * hFall;
            float groundMist = clamp(1.0 - exp(-gArg * gArg), 0.0, 0.88);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uW13HeightFogColor, groundMist);
          }
        #endif
        `,
      );
    };
    mat.customProgramCacheKey = () => 'w13_hero_plant_v1';
    mat.needsUpdate = true;
    return mat;
  }

  const grassTex = createGrassTuftTexture();
  const fernTex = createFernTexture();
  const shrubTex = createShrubTexture();
  disposables.push(grassTex, fernTex, shrubTex);

  const grassGeo = buildCrossedPlantGeo(3, 0.62, 0.44, 0.04);
  const fernGeo = buildCrossedPlantGeo(4, 0.82, 0.52, 0.06);
  const shrubGeo = buildCrossedPlantGeo(4, 1.12, 0.86, 0.14);

  const grassMat = patchFade25mPlantMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: grassTex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const fernMat = patchFade25mPlantMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: fernTex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const shrubMat = patchFade25mPlantMaterial(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: shrubTex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.01,
    }),
  );
  disposables.push(grassGeo, fernGeo, shrubGeo, grassMat, fernMat, shrubMat);

  // Collect wall-base and path-edge candidate slots in Hero Zone
  const plantRng = seededRand(5519);
  const grassSpots = [];
  const fernSpots = [];
  const shrubSpots = [];

  const pushPlantSpot = (x, z, kind, minScale, maxScale) => {
    if (!isClearGround(x, z, 0.24, 0.14, 0.85)) return;
    const sc = minScale + plantRng() * (maxScale - minScale);
    const entry = {
      x,
      y: getGroundHeightAt(x, z, worldData),
      z,
      yaw: plantRng() * Math.PI * 2,
      sx: sc * (0.9 + plantRng() * 0.24),
      sy: sc * (0.85 + plantRng() * 0.3),
    };
    if (kind === 'grass') grassSpots.push(entry);
    else if (kind === 'fern') fernSpots.push(entry);
    else shrubSpots.push(entry);
  };

  // A. Hospital & Hero wall bases
  for (let bIdx = 0; bIdx < buildings.length; bIdx++) {
    const b = buildings[bIdx];
    const rings = [b.footprint, ...(Array.isArray(b.wings) ? b.wings.map((w) => w.footprint) : [])];
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      if (!rings[rIdx] || rings[rIdx].length < 3) continue;
      const ring = ensureOutwardRingXZ(rings[rIdx]);
      if (distSqToPolygonEdges(heroZone.x, heroZone.z, ring) > (heroZone.radius + 4) ** 2) continue;

      for (let e = 0; e < ring.length; e++) {
        const a = ring[e];
        const c = ring[(e + 1) % ring.length];
        const dx = c[0] - a[0];
        const dz = c[1] - a[1];
        const len = Math.hypot(dx, dz);
        if (len < 1.5) continue;

        let nx = dz / len;
        let nz = -dx / len;
        const midX = (a[0] + c[0]) * 0.5;
        const midZ = (a[1] + c[1]) * 0.5;
        if (pointInPolygon(midX + nx * 0.4, midZ + nz * 0.4, ring)) {
          nx = -nx;
          nz = -nz;
        }

        const step = 1.15;
        for (let d = 0.8; d < len - 0.8; d += step) {
          const t = (d + (plantRng() - 0.5) * 0.45) / len;
          const bx = a[0] + dx * t;
          const bz = a[1] + dz * t;
          if (Math.hypot(bx - heroZone.x, bz - heroZone.z) > heroZone.radius) continue;
          // Leave door threshold completely unobstructed
          if (Math.hypot(bx - heroZone.x, bz - heroZone.z) < 2.9) continue;

          const outDist = 0.34 + plantRng() * 0.52;
          const px = bx + nx * outDist;
          const pz = bz + nz * outDist;
          const roll = plantRng();
          if (roll < 0.55) pushPlantSpot(px, pz, 'grass', 0.85, 1.35);
          else if (roll < 0.82) pushPlantSpot(px, pz, 'fern', 0.85, 1.25);
          else pushPlantSpot(px, pz, 'shrub', 0.85, 1.22);
        }
      }
    }
  }

  // B. Path edges inside Hero Zone (never on path)
  for (let i = 0; i < footpaths.length; i++) {
    const fp = footpaths[i];
    const halfW = (fp.width || 2.2) * 0.5;
    const samples = samplePolylineWithDir(fp.points, 1.05, 0, 0.5);
    for (let s = 0; s < samples.length; s++) {
      const sp = samples[s];
      if (Math.hypot(sp.x - heroZone.x, sp.z - heroZone.z) > heroZone.radius) continue;
      for (let side = -1; side <= 1; side += 2) {
        if (plantRng() > 0.72) continue;
        const offset = halfW + 0.24 + plantRng() * 0.55;
        const px = sp.x + sp.nx * offset * side;
        const pz = sp.z + sp.nz * offset * side;
        const roll = plantRng();
        if (roll < 0.62) pushPlantSpot(px, pz, 'grass', 0.8, 1.28);
        else if (roll < 0.88) pushPlantSpot(px, pz, 'fern', 0.82, 1.2);
        else pushPlantSpot(px, pz, 'shrub', 0.8, 1.15);
      }
    }
  }

  const plantBatches = [];
  function createPlantBatch(name, geo, mat, spots, maxCap) {
    const count = Math.min(spots.length, maxCap);
    if (count === 0) return;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;

    const tmpColor = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const p = spots[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.sx, p.sy, p.sx);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const v = 0.82 + plantRng() * 0.3;
      tmpColor.setRGB(v * 0.96, v, v * 0.92);
      mesh.setColorAt(i, tmpColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    plantBatches.push({ mesh, maxCount: count });
  }

  createPlantBatch('hero_plants_grass', grassGeo, grassMat, grassSpots, 150);
  createPlantBatch('hero_plants_ferns', fernGeo, fernMat, fernSpots, 70);
  createPlantBatch('hero_plants_shrubs', shrubGeo, shrubMat, shrubSpots, 40);

  let legacyMode = false;
  let densityScale = 1.0;

  function applyDensity() {
    for (let i = 0; i < plantBatches.length; i++) {
      const b = plantBatches[i];
      b.mesh.count = Math.max(0, Math.round(b.maxCount * densityScale));
    }
  }

  function setVisualTier(tier) {
    densityScale = THREE.MathUtils.clamp(tier.dressingDensity ?? 1.0, 0.25, 1.0);
    applyDensity();
  }

  function setLegacyMode(isLegacy) {
    legacyMode = Boolean(isLegacy);
    group.visible = !legacyMode;
  }

  const _tmpMat = new THREE.Matrix4();
  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpScale = new THREE.Vector3();
  const _euler = new THREE.Euler();

  function update(elapsed, camera) {
    if (legacyMode || !camera) return;
    const camX = camera.position.x;
    const camZ = camera.position.z;

    for (let v = 0; v < treeVariants.length; v++) {
      const variant = treeVariants[v];
      let hiIdx = 0;
      let bbIdx = 0;
      let splitKey = '';

      for (let i = 0; i < variant.placements.length; i++) {
        const p = variant.placements[i];
        const dist = Math.hypot(p.x - camX, p.z - camZ);
        if (dist <= 30.0) {
          splitKey += '1';
          _posSet(_tmpPos, p.x, p.y, p.z);
          _euler.set(0, p.yaw, 0);
          _tmpQuat.setFromEuler(_euler);
          _tmpScale.set(p.scale, p.scale, p.scale);
          _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
          variant.barkMesh.setMatrixAt(hiIdx, _tmpMat);
          variant.leafMesh.setMatrixAt(hiIdx, _tmpMat);
          hiIdx++;
        } else {
          splitKey += '0';
          const faceYaw = Math.atan2(camX - p.x, camZ - p.z);
          _posSet(_tmpPos, p.x, p.y, p.z);
          _euler.set(0, faceYaw, 0);
          _tmpQuat.setFromEuler(_euler);
          _tmpScale.set(p.scale, p.scale, p.scale);
          _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
          variant.bbMesh.setMatrixAt(bbIdx, _tmpMat);
          bbIdx++;
        }
      }

      variant.barkMesh.count = hiIdx;
      variant.leafMesh.count = hiIdx;
      variant.bbMesh.count = bbIdx;
      const splitChanged = splitKey !== variant.lastSplitKey;
      variant.lastSplitKey = splitKey;

      if (hiIdx > 0 && splitChanged) {
        variant.barkMesh.instanceMatrix.needsUpdate = true;
        variant.leafMesh.instanceMatrix.needsUpdate = true;
        variant.barkMesh.computeBoundingSphere();
        variant.leafMesh.computeBoundingSphere();
      }
      if (bbIdx > 0) {
        variant.bbMesh.instanceMatrix.needsUpdate = true;
        if (splitChanged) variant.bbMesh.computeBoundingSphere();
      }
    }
  }

  function _posSet(vec, x, y, z) {
    vec.set(x, y, z);
  }

  function dispose() {
    scene.remove(group);
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    setVisualTier,
    setLegacyMode,
    update,
    dispose,
  };
}
