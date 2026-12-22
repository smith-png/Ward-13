import * as THREE from 'three';
import { BarkType, Billboard, LeafType, Tree, TreePreset } from '@dgreenheck/ez-tree';
import {
  distSqToSegment,
  getHospitalDoorCenter,
  isPointInOrNearPolygon,
} from './geometryUtils.js';
import { getGroundHeightAt } from './ground.js';
import { seededRand } from '../visuals/proceduralTextures.js';

export const TREE_LOD_NEAR_DIST = 30;
export const TREE_LOD_MID_DIST = 70;
const TREE_LOD_HYSTERESIS = 3.5;

const SPECIES_KEYS = ['neem', 'peepal', 'gulmohar'];

function clonePreset(name) {
  return JSON.parse(JSON.stringify(TreePreset[name]));
}

/**
 * Build high (0-30 m, <= 8k tris) and mid (30-70 m, <= 1.5k tris) TreeOptions
 * starting strictly from Oak / Ash presets (never Pine).
 */
function buildSpeciesOptionPair(speciesKey) {
  if (speciesKey === 'neem') {
    const hi = clonePreset('Ash Medium');
    hi.seed = 41207;
    hi.bark.type = BarkType.Oak;
    hi.branch.levels = 3;
    hi.branch.length = { 0: 36, 1: 27, 2: 17, 3: 6.0 };
    hi.branch.radius = { 0: 2.3, 1: 0.72, 2: 0.68, 3: 0.6 };
    hi.branch.angle = { 1: 60, 2: 46, 3: 38 };
    hi.branch.children = { 0: 6, 1: 3, 2: 2 };
    hi.branch.start = { 1: 0.68, 2: 0.34, 3: 0.18 };
    hi.branch.sections = { 0: 6, 1: 4, 2: 3, 3: 2 };
    hi.branch.segments = { 0: 8, 1: 5, 2: 4, 3: 3 };
    hi.branch.gnarliness = { 0: 0.03, 1: 0.08, 2: 0.08, 3: 0.06 };
    hi.branch.force = { direction: { x: 0, y: 1, z: 0 }, strength: -0.008 };
    hi.branch.taper = { 0: 0.58, 1: 0.58, 2: 0.68, 3: 0.75 };
    hi.leaves = {
      type: LeafType.Ash,
      billboard: Billboard.Double,
      angle: 45,
      count: 12,
      start: 0.22,
      size: 5.0,
      sizeVariance: 0.4,
      tint: 0xffffff,
      alphaTest: 0.5,
    };

    const mid = JSON.parse(JSON.stringify(hi));
    mid.branch.sections = { 0: 4, 1: 2, 2: 1, 3: 1 };
    mid.branch.segments = { 0: 5, 1: 3, 2: 3, 3: 3 };
    mid.branch.children = { 0: 5, 1: 2, 2: 1 };
    mid.leaves.count = 5;
    mid.leaves.size = 8.2;

    return {
      hi,
      mid,
      targetHeight: 9.0, // 8-10 m
      scaleClamp: [0.9, 1.1],
      foliageMode: 1,
      leafColor: 0xc2d0ba,
      barkColor: 0x917f6d,
    };
  }

  if (speciesKey === 'peepal') {
    const hi = clonePreset('Oak Large');
    hi.seed = 23399;
    hi.bark.type = BarkType.Oak;
    hi.branch.levels = 3;
    hi.branch.length = { 0: 36, 1: 33, 2: 20, 3: 7.0 };
    hi.branch.radius = { 0: 3.9, 1: 0.84, 2: 0.72, 3: 0.66 };
    hi.branch.angle = { 1: 64, 2: 44, 3: 34 };
    hi.branch.children = { 0: 6, 1: 3, 2: 2 };
    hi.branch.start = { 1: 0.66, 2: 0.3, 3: 0.16 };
    hi.branch.sections = { 0: 7, 1: 4, 2: 3, 3: 2 };
    hi.branch.segments = { 0: 9, 1: 5, 2: 4, 3: 3 };
    hi.branch.gnarliness = { 0: 0.03, 1: 0.08, 2: 0.08, 3: 0.05 };
    hi.branch.force = { direction: { x: 0, y: 1, z: 0 }, strength: -0.011 };
    hi.branch.taper = { 0: 0.62, 1: 0.54, 2: 0.66, 3: 0.75 };
    hi.leaves = {
      type: LeafType.Aspen,
      billboard: Billboard.Double,
      angle: 42,
      count: 12,
      start: 0.2,
      size: 5.6,
      sizeVariance: 0.4,
      tint: 0xffffff,
      alphaTest: 0.5,
    };

    const mid = JSON.parse(JSON.stringify(hi));
    mid.branch.sections = { 0: 4, 1: 2, 2: 1, 3: 1 };
    mid.branch.segments = { 0: 5, 1: 3, 2: 3, 3: 3 };
    mid.branch.children = { 0: 5, 1: 2, 2: 1 };
    mid.leaves.count = 5;
    mid.leaves.size = 9.0;

    return {
      hi,
      mid,
      targetHeight: 11.0, // 10-12 m
      scaleClamp: [0.91, 1.09],
      foliageMode: 2,
      leafColor: 0xd0d9c8,
      barkColor: 0x998977,
    };
  }

  // gulmohar (Oak Medium preset, wide flat umbrella crown, fine ash leaves, green only - no flowers)
  const hi = clonePreset('Oak Medium');
  hi.seed = 35729;
  hi.bark.type = BarkType.Willow;
  hi.branch.levels = 3;
  hi.branch.length = { 0: 36, 1: 31, 2: 18, 3: 5.5 };
  hi.branch.radius = { 0: 2.1, 1: 0.74, 2: 0.68, 3: 0.6 };
  hi.branch.angle = { 1: 68, 2: 36, 3: 30 };
  hi.branch.children = { 0: 6, 1: 3, 2: 2 };
  hi.branch.start = { 1: 0.74, 2: 0.42, 3: 0.25 };
  hi.branch.sections = { 0: 6, 1: 4, 2: 3, 3: 2 };
  hi.branch.segments = { 0: 8, 1: 5, 2: 4, 3: 3 };
  hi.branch.gnarliness = { 0: 0.02, 1: 0.05, 2: 0.06, 3: 0.04 };
  hi.branch.force = { direction: { x: 0, y: 1, z: 0 }, strength: -0.01 };
  hi.branch.taper = { 0: 0.58, 1: 0.56, 2: 0.68, 3: 0.75 };
  hi.leaves = {
    type: LeafType.Ash,
    billboard: Billboard.Double,
    angle: 55,
    count: 12,
    start: 0.28,
    size: 4.8,
    sizeVariance: 0.36,
    tint: 0xffffff,
    alphaTest: 0.5,
  };

  const mid = JSON.parse(JSON.stringify(hi));
  mid.branch.sections = { 0: 4, 1: 2, 2: 1, 3: 1 };
  mid.branch.segments = { 0: 5, 1: 3, 2: 3, 3: 3 };
  mid.branch.children = { 0: 5, 1: 2, 2: 1 };
  mid.leaves.count = 5;
  mid.leaves.size = 7.8;

  return {
    hi,
    mid,
    targetHeight: 8.0, // 7-9 m
    scaleClamp: [0.89, 1.12],
    foliageMode: 1,
    leafColor: 0xbfd0b4,
    barkColor: 0x8f8374,
  };
}

function generateScaledEzTree(opts, targetHeight) {
  const tree = new Tree();
  tree.loadFromJson(opts);

  const barkGeo = tree.branchesMesh.geometry;
  const leafGeo = tree.leavesMesh.geometry;
  const srcBarkMat = tree.branchesMesh.material;
  const srcLeafMat = tree.leavesMesh.material;

  const barkMaps = {
    map: srcBarkMat.map || null,
    normalMap: srcBarkMat.normalMap || null,
    roughnessMap: srcBarkMat.roughnessMap || null,
    aoMap: srcBarkMat.aoMap || null,
  };
  const leafMap = srcLeafMat.map || null;

  srcBarkMat.dispose();
  srcLeafMat.dispose();

  barkGeo.computeBoundingBox();
  leafGeo.computeBoundingBox();
  const rawBox = barkGeo.boundingBox.clone().union(leafGeo.boundingBox);
  const rawH = Math.max(0.01, rawBox.max.y - rawBox.min.y);
  const scale = targetHeight / rawH;

  barkGeo.scale(scale, scale, scale);
  leafGeo.scale(scale, scale, scale);

  barkGeo.computeBoundingBox();
  leafGeo.computeBoundingBox();
  const minY = barkGeo.boundingBox.min.y;
  if (Math.abs(minY) > 0.001) {
    barkGeo.translate(0, -minY, 0);
    leafGeo.translate(0, -minY, 0);
    barkGeo.computeBoundingBox();
    leafGeo.computeBoundingBox();
  }

  barkGeo.computeBoundingSphere();

  // Bend leaf normals outward from the crown centre with an upward bias so each crown
  // shades as a single rounded mass rather than flat crossed quads.
  const lPos = leafGeo.attributes.position;
  const lNorm = leafGeo.attributes.normal;
  if (lPos && lNorm && leafGeo.boundingBox) {
    const lBox = leafGeo.boundingBox;
    const cx = (lBox.min.x + lBox.max.x) * 0.5;
    const cy = (lBox.min.y + lBox.max.y) * 0.5;
    const cz = (lBox.min.z + lBox.max.z) * 0.5;
    const spanY = Math.max(0.5, lBox.max.y - lBox.min.y);
    const upBias = spanY * 0.35;
    for (let i = 0; i < lPos.count; i++) {
      const dx = lPos.getX(i) - cx;
      const dy = lPos.getY(i) - cy + upBias;
      const dz = lPos.getZ(i) - cz;
      const len = Math.hypot(dx, dy, dz) || 1;
      lNorm.setXYZ(i, dx / len, dy / len, dz / len);
    }
    lNorm.needsUpdate = true;
  }

  leafGeo.computeBoundingSphere();

  const bounds = barkGeo.boundingBox.clone().union(leafGeo.boundingBox);
  return {
    barkGeo,
    leafGeo,
    barkMaps,
    leafMap,
    bounds,
    barkTris: barkGeo.index ? barkGeo.index.count / 3 : barkGeo.attributes.position.count / 3,
    leafTris: leafGeo.index ? leafGeo.index.count / 3 : leafGeo.attributes.position.count / 3,
  };
}

/**
 * Orthographic 256px silhouette billboard baked directly from the generated tree geometry
 * so > 70 m trees match the exact height, crown spread, bare trunk & species foliage.
 */
function bakeTreeBillboardTexture(barkGeo, leafGeo, bounds, speciesKey) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const spanX = Math.max(0.5, bounds.max.x - bounds.min.x);
  const spanY = Math.max(0.5, bounds.max.y - bounds.min.y);
  const padX = 6;
  const padY = 4;
  const drawW = size - padX * 2;
  const drawH = size - padY * 2;

  const toCanvasX = (x) => padX + ((x - bounds.min.x) / spanX) * drawW;
  const toCanvasY = (y) => size - padY - ((y - bounds.min.y) / spanY) * drawH;

  // 1. Project bark geometry triangles (back-to-front by Z)
  const bPos = barkGeo.attributes.position;
  const bNorm = barkGeo.attributes.normal;
  const bIdx = barkGeo.index;
  const barkTris = [];
  if (bPos && bIdx) {
    for (let i = 0; i < bIdx.count; i += 3) {
      const i0 = bIdx.getX(i);
      const i1 = bIdx.getX(i + 1);
      const i2 = bIdx.getX(i + 2);
      const avgZ = (bPos.getZ(i0) + bPos.getZ(i1) + bPos.getZ(i2)) / 3;
      barkTris.push({ i0, i1, i2, avgZ });
    }
    barkTris.sort((a, b) => a.avgZ - b.avgZ);

    for (let k = 0; k < barkTris.length; k++) {
      const { i0, i1, i2 } = barkTris[k];
      const nz = bNorm ? (bNorm.getZ(i0) + bNorm.getZ(i1) + bNorm.getZ(i2)) / 3 : 0.4;
      const ny = bNorm ? (bNorm.getY(i0) + bNorm.getY(i1) + bNorm.getY(i2)) / 3 : 0.2;
      const shade = THREE.MathUtils.clamp(0.58 + nz * 0.26 + ny * 0.16, 0.36, 1.0);
      const r = Math.round(78 * shade);
      const g = Math.round(64 * shade);
      const b = Math.round(52 * shade);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.strokeStyle = `rgb(${r},${g},${b})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(toCanvasX(bPos.getX(i0)), toCanvasY(bPos.getY(i0)));
      ctx.lineTo(toCanvasX(bPos.getX(i1)), toCanvasY(bPos.getY(i1)));
      ctx.lineTo(toCanvasX(bPos.getX(i2)), toCanvasY(bPos.getY(i2)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // 2. Project leaf quads (sorted back-to-front) as crisp species-matched foliage tufts
  const lPos = leafGeo.attributes.position;
  const lIdx = leafGeo.index;
  const rng = seededRand(speciesKey === 'peepal' ? 9201 : speciesKey === 'gulmohar' ? 9301 : 9101);
  if (lPos && lIdx) {
    const quads = [];
    for (let i = 0; i < lIdx.count; i += 6) {
      const a = lIdx.getX(i);
      const b = lIdx.getX(i + 1);
      const c = lIdx.getX(i + 2);
      const d = lIdx.getX(i + 5);
      const cx = (lPos.getX(a) + lPos.getX(b) + lPos.getX(c) + lPos.getX(d)) * 0.25;
      const cy = (lPos.getY(a) + lPos.getY(b) + lPos.getY(c) + lPos.getY(d)) * 0.25;
      const cz = (lPos.getZ(a) + lPos.getZ(b) + lPos.getZ(c) + lPos.getZ(d)) * 0.25;
      const radPx = Math.max(
        4,
        Math.hypot(
          toCanvasX(lPos.getX(c)) - toCanvasX(lPos.getX(a)),
          toCanvasY(lPos.getY(c)) - toCanvasY(lPos.getY(a)),
        ) * 0.42,
      );
      quads.push({ cx: toCanvasX(cx), cy: toCanvasY(cy), cz, radPx });
    }
    quads.sort((p, q) => p.cz - q.cz);

    const tones =
      speciesKey === 'peepal'
        ? ['#4e5442', '#555b47', '#5a604c', '#5f6650']
        : speciesKey === 'gulmohar'
          ? ['#50624c', '#566a53', '#5b7057', '#61775d']
          : ['#51624f', '#586a55', '#5d705b', '#637760'];

    const leafCountPerQuad = speciesKey === 'peepal' ? 4 : 5;
    for (let q = 0; q < quads.length; q++) {
      const item = quads[q];
      for (let k = 0; k < leafCountPerQuad; k++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * item.radPx * 0.55;
        const lx = item.cx + Math.cos(ang) * dist;
        const ly = item.cy + Math.sin(ang) * dist;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.beginPath();
        if (speciesKey === 'peepal') {
          const r = 2.6 + rng() * 2.4;
          ctx.ellipse(lx, ly, r * 0.95, r * 1.15, ang, 0, Math.PI * 2);
        } else {
          const len = 3.2 + rng() * 2.6;
          const wid = 1.4 + rng() * 1.2;
          ctx.ellipse(lx, ly, len, wid, ang, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function mapWorldVariantToSpecies(rawVariant) {
  switch (rawVariant) {
    case 'broad_0':
    case 'broad_1':
      return 'peepal';
    case 'round_1':
    case 'palm_0':
    case 'palm_1':
      return 'gulmohar';
    case 'tall_0':
    case 'tall_1':
    case 'round_0':
    default:
      return 'neem';
  }
}

/**
 * Compute the 9 deterministic Hero Zone tree placements around the Hospital main door,
 * preserving exact world coordinates.
 */
function buildHeroTreePlacements(worldData) {
  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const buildings = Array.isArray(worldData.buildings) ? worldData.buildings : [];
  const footpaths = Array.isArray(worldData.footpaths) ? worldData.footpaths : [];
  const roads = Array.isArray(worldData.roads) ? worldData.roads : [];
  const parkingZones = Array.isArray(worldData.parkingZones) ? worldData.parkingZones : [];
  const props = Array.isArray(worldData.props) ? worldData.props : [];

  function isClearGround(x, z, minWall, minPath, minProp) {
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
        species: SPECIES_KEYS[treeSpots.length % SPECIES_KEYS.length],
        x: tx,
        y: getGroundHeightAt(tx, tz, worldData),
        z: tz,
        yaw: treeRng() * Math.PI * 2,
        scale: 0.92 + treeRng() * 0.16,
        priority: 0,
        tint: [0.92, 0.96, 0.9],
      });
      if (treeSpots.length >= 9) break;
    }
    if (treeSpots.length >= 9) break;
  }
  return treeSpots;
}

/**
 * Unified campus-wide Indian broadleaf tree system (Neem, Peepal, Gulmohar).
 * Generates each variant once with @dgreenheck/ez-tree and renders via global InstancedMesh LODs:
 * - 0-30 m: detailed ez-tree (<= 8,000 tris)
 * - 30-70 m: coarse ez-tree (<= 1,500 tris)
 * - > 70 m: orthographic billboard of the same tree (2 tris)
 * Worst-case total tree draw calls across entire scene: <= 18 (max 15 main + max 3 shadow <= 20).
 */
export function createCampusTrees(worldData, scene, materialSystem) {
  const group = new THREE.Group();
  group.name = 'ward13_campus_trees';
  scene.add(group);

  const disposables = [];
  const trackedMaterials = [];

  // 1. Collect all tree placements (campus worldData.trees + exact Hero Zone spots)
  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;
  const placementsBySpecies = {
    neem: [],
    peepal: [],
    gulmohar: [],
  };

  const heroSpots = buildHeroTreePlacements(worldData);
  for (let i = 0; i < heroSpots.length; i++) {
    placementsBySpecies[heroSpots[i].species].push({
      ...heroSpots[i],
      lodTier: 2,
    });
  }

  const worldTrees = Array.isArray(worldData.trees) ? worldData.trees : [];
  for (let i = 0; i < worldTrees.length; i++) {
    const t = worldTrees[i];
    if (t.model) continue; // Handled by GLB chunk loader if ever added
    const px = t.position?.[0] ?? 0;
    const py = t.position?.[1] ?? 0;
    const pz = t.position?.[2] ?? 0;
    const dx = px - heroZone.x;
    const dz = pz - heroZone.z;
    if (dx * dx + dz * dz <= heroRadiusSq) continue;

    const species = mapWorldVariantToSpecies(t.variant);
    const rawScale = Array.isArray(t.scale) ? t.scale[0] ?? 1 : 1;
    const clampRange =
      species === 'peepal' ? [0.91, 1.09] : species === 'gulmohar' ? [0.89, 1.12] : [0.9, 1.1];
    const scale = THREE.MathUtils.clamp(rawScale, clampRange[0], clampRange[1]);

    placementsBySpecies[species].push({
      species,
      x: px,
      y: py,
      z: pz,
      yaw: Array.isArray(t.rotation) ? t.rotation[1] ?? 0 : 0,
      scale,
      priority: typeof t.priority === 'number' ? t.priority : 0.5,
      tint: Array.isArray(t.tint) ? t.tint : [0.9, 0.95, 0.88],
      lodTier: 2,
    });
  }

  // 2. Generate 3 species variants once and build global InstancedMesh pools
  const variants = [];
  const variantStats = {};

  for (let v = 0; v < SPECIES_KEYS.length; v++) {
    const speciesKey = SPECIES_KEYS[v];
    const specCfg = buildSpeciesOptionPair(speciesKey);
    const hi = generateScaledEzTree(specCfg.hi, specCfg.targetHeight);
    const mid = generateScaledEzTree(specCfg.mid, specCfg.targetHeight);

    const bbWidth = Math.max(
      hi.bounds.max.x - hi.bounds.min.x,
      hi.bounds.max.z - hi.bounds.min.z,
    ) * 0.96;
    const bbHeight = hi.bounds.max.y - hi.bounds.min.y;
    const bbGeo = new THREE.PlaneGeometry(bbWidth, bbHeight, 2, 2);
    bbGeo.translate(0, bbHeight * 0.5, 0);
    {
      const lBox = hi.leafGeo.boundingBox || hi.bounds;
      const cy = (lBox.min.y + lBox.max.y) * 0.5;
      const spanY = Math.max(0.5, lBox.max.y - lBox.min.y);
      const upBias = spanY * 0.35;
      const bPos = bbGeo.attributes.position;
      const bNorm = bbGeo.attributes.normal;
      for (let i = 0; i < bPos.count; i++) {
        const dx = bPos.getX(i);
        const dy = bPos.getY(i) - cy + upBias;
        const dz = bbWidth * 0.42;
        const len = Math.hypot(dx, dy, dz) || 1;
        bNorm.setXYZ(i, dx / len, dy / len, dz / len);
      }
      bNorm.needsUpdate = true;
    }
    const bbTex = bakeTreeBillboardTexture(hi.barkGeo, hi.leafGeo, hi.bounds, speciesKey);

    const barkMat = new THREE.MeshStandardMaterial({
      name: `tree_bark_${speciesKey}`,
      color: specCfg.barkColor,
      map: hi.barkMaps.map,
      normalMap: hi.barkMaps.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: hi.barkMaps.roughnessMap,
      aoMap: hi.barkMaps.aoMap,
      aoMapIntensity: 0.55,
      roughness: 0.94,
      metalness: 0.01,
    });

    const leafMat = new THREE.MeshStandardMaterial({
      name: `tree_leaves_${speciesKey}`,
      color: specCfg.leafColor,
      map: hi.leafMap,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.01,
    });

    const bbMat = new THREE.MeshStandardMaterial({
      name: `tree_billboard_${speciesKey}`,
      color: 0xffffff,
      map: bbTex,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.01,
    });

    if (materialSystem) {
      materialSystem.patchMaterial(barkMat, {
        surface: null,
        detailStrength: 0.0,
        windSway: true,
        swayStartY: 1.8,
        swayEndY: specCfg.targetHeight,
        aoStrength: 0.25,
        applyWallAo: true,
      });
      materialSystem.patchMaterial(leafMat, {
        surface: null,
        detailStrength: 0.0,
        windSway: true,
        swayStartY: 1.8,
        swayEndY: specCfg.targetHeight,
        aoStrength: 0.14,
        applyWallAo: false,
        foliageMode: specCfg.foliageMode,
        doubleSideNoFlip: true,
        leafFill: true,
      });
      materialSystem.patchMaterial(bbMat, {
        surface: null,
        detailStrength: 0.0,
        windSway: false,
        aoStrength: 0.14,
        applyWallAo: false,
        doubleSideNoFlip: true,
        leafFill: true,
      });
    }

    const list = placementsBySpecies[speciesKey];
    const cap = Math.max(1, list.length);

    const barkHiMesh = new THREE.InstancedMesh(hi.barkGeo, barkMat, cap);
    barkHiMesh.name = `trees_${speciesKey}_hi_bark`;
    barkHiMesh.castShadow = true;
    barkHiMesh.receiveShadow = true;
    barkHiMesh.frustumCulled = true;

    const leafHiMesh = new THREE.InstancedMesh(hi.leafGeo, leafMat, cap);
    leafHiMesh.name = `trees_${speciesKey}_hi_leaves`;
    leafHiMesh.castShadow = false;
    leafHiMesh.receiveShadow = true;
    leafHiMesh.frustumCulled = true;

    const barkMidMesh = new THREE.InstancedMesh(mid.barkGeo, barkMat, cap);
    barkMidMesh.name = `trees_${speciesKey}_mid_bark`;
    barkMidMesh.castShadow = false;
    barkMidMesh.receiveShadow = true;
    barkMidMesh.frustumCulled = true;

    const leafMidMesh = new THREE.InstancedMesh(mid.leafGeo, leafMat, cap);
    leafMidMesh.name = `trees_${speciesKey}_mid_leaves`;
    leafMidMesh.castShadow = false;
    leafMidMesh.receiveShadow = true;
    leafMidMesh.frustumCulled = true;

    const bbMesh = new THREE.InstancedMesh(bbGeo, bbMat, cap);
    bbMesh.name = `trees_${speciesKey}_billboard`;
    bbMesh.castShadow = false;
    bbMesh.receiveShadow = true;
    bbMesh.frustumCulled = true;

    barkHiMesh.count = 0;
    leafHiMesh.count = 0;
    barkMidMesh.count = 0;
    leafMidMesh.count = 0;
    bbMesh.count = 0;

    group.add(barkHiMesh, leafHiMesh, barkMidMesh, leafMidMesh, bbMesh);

    disposables.push(
      hi.barkGeo,
      hi.leafGeo,
      mid.barkGeo,
      mid.leafGeo,
      bbGeo,
      bbTex,
      barkMat,
      leafMat,
      bbMat,
      barkHiMesh,
      leafHiMesh,
      barkMidMesh,
      leafMidMesh,
      bbMesh,
    );
    trackedMaterials.push(barkMat, leafMat, bbMat);

    variantStats[speciesKey] = {
      count: list.length,
      hiTris: Math.round(hi.barkTris + hi.leafTris),
      hiBarkTris: Math.round(hi.barkTris),
      hiLeafTris: Math.round(hi.leafTris),
      midTris: Math.round(mid.barkTris + mid.leafTris),
      midBarkTris: Math.round(mid.barkTris),
      midLeafTris: Math.round(mid.leafTris),
      billboardTris: bbGeo.index ? bbGeo.index.count / 3 : 8,
    };

    variants.push({
      key: speciesKey,
      list,
      barkHiMesh,
      leafHiMesh,
      barkMidMesh,
      leafMidMesh,
      bbMesh,
      bbList: [],
    });
  }

  let treeDensity = 1.0;
  let dirtyLayout = true;
  let lastAssignX = Infinity;
  let lastAssignZ = Infinity;

  const _tmpMat = new THREE.Matrix4();
  const _tmpPos = new THREE.Vector3();
  const _tmpQuat = new THREE.Quaternion();
  const _tmpScale = new THREE.Vector3();
  const _euler = new THREE.Euler();
  const _color = new THREE.Color();

  function setInstanceTransformAndColor(meshA, meshB, idx, item, tintMul, faceYaw) {
    _tmpPos.set(item.x, item.y, item.z);
    _euler.set(0, faceYaw, 0);
    _tmpQuat.setFromEuler(_euler);
    _tmpScale.set(item.scale, item.scale, item.scale);
    _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
    meshA.setMatrixAt(idx, _tmpMat);
    if (meshB) meshB.setMatrixAt(idx, _tmpMat);

    const r = THREE.MathUtils.clamp((item.tint?.[0] ?? 0.92) * tintMul, 0.72, 1.02);
    const g = THREE.MathUtils.clamp((item.tint?.[1] ?? 0.96) * tintMul, 0.74, 1.04);
    const b = THREE.MathUtils.clamp((item.tint?.[2] ?? 0.88) * tintMul, 0.7, 1.0);
    _color.setRGB(r, g, b);
    meshA.setColorAt(idx, _color);
    if (meshB) meshB.setColorAt(idx, _color);
  }

  function rebuildBuckets(refX, refZ) {
    lastAssignX = refX;
    lastAssignZ = refZ;
    dirtyLayout = false;

    for (let v = 0; v < variants.length; v++) {
      const vr = variants[v];
      let hiCount = 0;
      let midCount = 0;
      let bbCount = 0;
      vr.bbList.length = 0;

      for (let i = 0; i < vr.list.length; i++) {
        const item = vr.list[i];
        if (item.priority > treeDensity) continue;

        const dist = Math.hypot(item.x - refX, item.z - refZ);
        let tier = item.lodTier;
        if (tier === 0) {
          if (dist > TREE_LOD_MID_DIST + TREE_LOD_HYSTERESIS) tier = 2;
          else if (dist > TREE_LOD_NEAR_DIST + TREE_LOD_HYSTERESIS) tier = 1;
        } else if (tier === 1) {
          if (dist <= TREE_LOD_NEAR_DIST) tier = 0;
          else if (dist > TREE_LOD_MID_DIST + TREE_LOD_HYSTERESIS) tier = 2;
        } else {
          if (dist <= TREE_LOD_NEAR_DIST) tier = 0;
          else if (dist <= TREE_LOD_MID_DIST) tier = 1;
        }
        item.lodTier = tier;

        if (tier === 0) {
          setInstanceTransformAndColor(vr.barkHiMesh, vr.leafHiMesh, hiCount, item, 0.98, item.yaw);
          hiCount++;
        } else if (tier === 1) {
          setInstanceTransformAndColor(vr.barkMidMesh, vr.leafMidMesh, midCount, item, 0.98, item.yaw);
          midCount++;
        } else {
          const faceYaw = Math.atan2(refX - item.x, refZ - item.z);
          setInstanceTransformAndColor(vr.bbMesh, null, bbCount, item, 0.98, faceYaw);
          vr.bbList.push(item);
          bbCount++;
        }
      }

      vr.barkHiMesh.count = hiCount;
      vr.leafHiMesh.count = hiCount;
      vr.barkHiMesh.visible = hiCount > 0;
      vr.leafHiMesh.visible = hiCount > 0;
      if (hiCount > 0) {
        vr.barkHiMesh.instanceMatrix.needsUpdate = true;
        vr.leafHiMesh.instanceMatrix.needsUpdate = true;
        if (vr.barkHiMesh.instanceColor) vr.barkHiMesh.instanceColor.needsUpdate = true;
        if (vr.leafHiMesh.instanceColor) vr.leafHiMesh.instanceColor.needsUpdate = true;
        vr.barkHiMesh.computeBoundingSphere();
        vr.leafHiMesh.computeBoundingSphere();
      }

      vr.barkMidMesh.count = midCount;
      vr.leafMidMesh.count = midCount;
      vr.barkMidMesh.visible = midCount > 0;
      vr.leafMidMesh.visible = midCount > 0;
      if (midCount > 0) {
        vr.barkMidMesh.instanceMatrix.needsUpdate = true;
        vr.leafMidMesh.instanceMatrix.needsUpdate = true;
        if (vr.barkMidMesh.instanceColor) vr.barkMidMesh.instanceColor.needsUpdate = true;
        if (vr.leafMidMesh.instanceColor) vr.leafMidMesh.instanceColor.needsUpdate = true;
        vr.barkMidMesh.computeBoundingSphere();
        vr.leafMidMesh.computeBoundingSphere();
      }

      vr.bbMesh.count = bbCount;
      vr.bbMesh.visible = bbCount > 0;
      if (bbCount > 0) {
        vr.bbMesh.instanceMatrix.needsUpdate = true;
        if (vr.bbMesh.instanceColor) vr.bbMesh.instanceColor.needsUpdate = true;
        vr.bbMesh.computeBoundingSphere();
      }
    }
  }

  function updateBillboardOrientations(camX, camZ) {
    for (let v = 0; v < variants.length; v++) {
      const vr = variants[v];
      if (!vr.bbMesh.visible || vr.bbList.length === 0) continue;
      for (let i = 0; i < vr.bbList.length; i++) {
        const item = vr.bbList[i];
        const faceYaw = Math.atan2(camX - item.x, camZ - item.z);
        _tmpPos.set(item.x, item.y, item.z);
        _euler.set(0, faceYaw, 0);
        _tmpQuat.setFromEuler(_euler);
        _tmpScale.set(item.scale, item.scale, item.scale);
        _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
        vr.bbMesh.setMatrixAt(i, _tmpMat);
      }
      vr.bbMesh.instanceMatrix.needsUpdate = true;
    }
  }

  function update(refX, refZ, camera = null, force = false) {
    const cx = camera ? camera.position.x : refX;
    const cz = camera ? camera.position.z : refZ;
    const movedSq = (cx - lastAssignX) * (cx - lastAssignX) + (cz - lastAssignZ) * (cz - lastAssignZ);
    if (force || dirtyLayout || movedSq > 2.25) {
      rebuildBuckets(cx, cz);
    } else if (camera) {
      updateBillboardOrientations(cx, cz);
    }
  }

  function setDensity(nextDensity) {
    const clamped = Math.max(0.1, Math.min(1.0, nextDensity));
    if (Math.abs(clamped - treeDensity) > 0.001) {
      treeDensity = clamped;
      dirtyLayout = true;
    }
  }

  function getStats() {
    let activeDrawCalls = 0;
    let activeTriangles = 0;
    for (let v = 0; v < variants.length; v++) {
      const vr = variants[v];
      const st = variantStats[vr.key];
      if (vr.barkHiMesh.visible) {
        activeDrawCalls++;
        activeTriangles += vr.barkHiMesh.count * st.hiBarkTris;
      }
      if (vr.leafHiMesh.visible) {
        activeDrawCalls++;
        activeTriangles += vr.leafHiMesh.count * st.hiLeafTris;
      }
      if (vr.barkMidMesh.visible) {
        activeDrawCalls++;
        activeTriangles += vr.barkMidMesh.count * st.midBarkTris;
      }
      if (vr.leafMidMesh.visible) {
        activeDrawCalls++;
        activeTriangles += vr.leafMidMesh.count * st.midLeafTris;
      }
      if (vr.bbMesh.visible) {
        activeDrawCalls++;
        activeTriangles += vr.bbMesh.count * st.billboardTris;
      }
    }
    return {
      variants: variantStats,
      activeDrawCalls,
      activeTriangles,
      totalTrees:
        placementsBySpecies.neem.length +
        placementsBySpecies.peepal.length +
        placementsBySpecies.gulmohar.length,
    };
  }

  function dispose() {
    scene.remove(group);
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    trackedMaterials,
    update,
    setDensity,
    getStats,
    dispose,
  };
}

export function createTreeSharedResources() {
  return {
    trackedMaterials: [],
    dispose() {},
  };
}

/**
 * Chunk tree hook retained only for optional custom GLB tree overrides (t.model);
 * standard campus & hero trees are rendered globally via createCampusTrees().
 */
export function buildChunkTrees(
  _chunkId,
  treesInChunk,
  _shared,
  assetLoader,
  densityMultiplier,
  parentGroup,
) {
  const modelHandles = [];
  if (Array.isArray(treesInChunk) && assetLoader) {
    for (let i = 0; i < treesInChunk.length; i++) {
      const t = treesInChunk[i];
      if (!t.model || t.priority > densityMultiplier) continue;
      modelHandles.push(
        assetLoader.attachModel(
          t.model,
          parentGroup,
          {
            position: t.position,
            rotation: t.rotation,
            scale: t.scale,
          },
          {
            name: `tree_model_${t.id}`,
            castShadow: true,
            receiveShadow: true,
          },
        ),
      );
    }
  }

  return {
    updateDensity() {},
    dispose() {
      for (let i = 0; i < modelHandles.length; i++) {
        modelHandles[i].dispose();
      }
    },
  };
}
