import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUDGET, PALETTE } from './config.js';
import {
  createRng,
  distSqToSegment,
  hashCoords,
  isPointInOrNearPolygon,
  normalizeForMerge,
  samplePolylineWithDir,
} from './geometryUtils.js';

const SPECIES_LIST = ['broad', 'tall', 'round', 'palm'];

function buildTrunkSegment(rBottom, rTop, height, radialSegments = 6) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, height, radialSegments);
  geo.translate(0, height * 0.5, 0);
  return normalizeForMerge(geo, PALETTE.trunk);
}

/**
 * Build 4 species x 2 variants (8 total low-poly stylised tree geometries, 8-15 m real height, thick trunks).
 * Each returned geometry is centered at bottom (0, 0, 0) and merges trunk + foliage with vertex colors.
 */
function createTreeVariantGeometries() {
  const variants = new Map();
  const baseFoliage = PALETTE.foliage;

  // 1. BROAD CANOPY (10.5 - 12.0 m tall)
  {
    // Broad v0: thick flared trunk + 2 limbs + 3 wide spreading low-poly lobes
    const parts = [];
    parts.push(buildTrunkSegment(0.56, 0.34, 4.6, 7));

    const limb1 = new THREE.CylinderGeometry(0.16, 0.24, 3.0, 5);
    limb1.rotateZ(0.48);
    limb1.translate(-0.9, 4.8, 0.2);
    parts.push(normalizeForMerge(limb1, PALETTE.trunk));

    const limb2 = new THREE.CylinderGeometry(0.15, 0.23, 2.8, 5);
    limb2.rotateZ(-0.44);
    limb2.rotateY(0.6);
    limb2.translate(0.95, 4.7, -0.25);
    parts.push(normalizeForMerge(limb2, PALETTE.trunk));

    const cMain = new THREE.DodecahedronGeometry(3.4, 0);
    cMain.scale(1.25, 0.72, 1.2);
    cMain.translate(0, 7.6, 0);
    parts.push(normalizeForMerge(cMain, baseFoliage));

    const cLeft = new THREE.DodecahedronGeometry(2.5, 0);
    cLeft.scale(1.15, 0.68, 1.1);
    cLeft.translate(-2.2, 6.6, 0.7);
    parts.push(normalizeForMerge(cLeft, baseFoliage));

    const cRight = new THREE.DodecahedronGeometry(2.4, 0);
    cRight.scale(1.15, 0.7, 1.1);
    cRight.translate(2.1, 6.4, -0.8);
    parts.push(normalizeForMerge(cRight, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('broad_0', merged);
  }
  {
    // Broad v1: umbrella spreading canopy
    const parts = [];
    parts.push(buildTrunkSegment(0.52, 0.32, 5.0, 7));

    const tier1 = new THREE.CylinderGeometry(3.6, 4.3, 2.4, 8);
    tier1.translate(0, 6.7, 0);
    parts.push(normalizeForMerge(tier1, baseFoliage));

    const tier2 = new THREE.CylinderGeometry(2.1, 3.5, 2.1, 8);
    tier2.translate(0, 8.7, 0);
    parts.push(normalizeForMerge(tier2, baseFoliage));

    const topCap = new THREE.DodecahedronGeometry(1.9, 0);
    topCap.scale(1.2, 0.58, 1.2);
    topCap.translate(0, 9.8, 0);
    parts.push(normalizeForMerge(topCap, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('broad_1', merged);
  }

  // 2. TALL SLIM (12.0 - 14.2 m tall)
  {
    // Tall v0: 3-tier narrow cypress/ashoka cones
    const parts = [];
    parts.push(buildTrunkSegment(0.42, 0.22, 4.2, 6));

    const c1 = new THREE.ConeGeometry(2.1, 4.8, 7);
    c1.translate(0, 5.6, 0);
    parts.push(normalizeForMerge(c1, baseFoliage));

    const c2 = new THREE.ConeGeometry(1.75, 4.4, 7);
    c2.translate(0, 8.2, 0);
    parts.push(normalizeForMerge(c2, baseFoliage));

    const c3 = new THREE.ConeGeometry(1.25, 3.8, 7);
    c3.translate(0, 10.9, 0);
    parts.push(normalizeForMerge(c3, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('tall_0', merged);
  }
  {
    // Tall v1: slender columnar spindle crown
    const parts = [];
    parts.push(buildTrunkSegment(0.38, 0.2, 4.0, 6));

    const spindle = new THREE.IcosahedronGeometry(1.85, 0);
    spindle.scale(0.95, 2.75, 0.95);
    spindle.translate(0, 8.6, 0);
    parts.push(normalizeForMerge(spindle, baseFoliage));

    const tip = new THREE.ConeGeometry(1.0, 2.8, 6);
    tip.translate(0, 12.6, 0);
    parts.push(normalizeForMerge(tip, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('tall_1', merged);
  }

  // 3. ROUND CANOPY (9.5 - 11.2 m tall)
  {
    // Round v0: classic neem/mango rounded faceted crown
    const parts = [];
    parts.push(buildTrunkSegment(0.45, 0.28, 4.1, 7));

    const mainCrown = new THREE.DodecahedronGeometry(3.0, 0);
    mainCrown.scale(1.02, 0.95, 1.02);
    mainCrown.translate(0, 7.1, 0);
    parts.push(normalizeForMerge(mainCrown, baseFoliage));

    const sideLobe = new THREE.DodecahedronGeometry(1.85, 0);
    sideLobe.translate(1.5, 6.1, 0.8);
    parts.push(normalizeForMerge(sideLobe, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('round_0', merged);
  }
  {
    // Round v1: twin-lobed sturdy round tree
    const parts = [];
    parts.push(buildTrunkSegment(0.44, 0.27, 4.3, 7));

    const lobeA = new THREE.IcosahedronGeometry(2.6, 0);
    lobeA.scale(1.05, 0.92, 1.05);
    lobeA.translate(-0.75, 6.9, 0.2);
    parts.push(normalizeForMerge(lobeA, baseFoliage));

    const lobeB = new THREE.DodecahedronGeometry(2.25, 0);
    lobeB.translate(1.05, 7.4, -0.45);
    parts.push(normalizeForMerge(lobeB, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('round_1', merged);
  }

  // 4. PALM-LIKE (10.5 - 12.2 m tall)
  {
    // Palm v0: gently curved segmented thick trunk + 6 radial drooping fronds
    const parts = [];
    const segs = [
      { rB: 0.36, rT: 0.31, h: 3.4, x: 0, y: 0, tilt: 0.04 },
      { rB: 0.31, rT: 0.26, h: 3.4, x: 0.14, y: 3.3, tilt: 0.08 },
      { rB: 0.26, rT: 0.21, h: 3.4, x: 0.4, y: 6.55, tilt: 0.1 },
    ];
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      const g = new THREE.CylinderGeometry(seg.rT, seg.rB, seg.h, 6);
      g.translate(0, seg.h * 0.5, 0);
      g.rotateZ(-seg.tilt);
      g.translate(seg.x, seg.y, 0);
      parts.push(normalizeForMerge(g, PALETTE.trunk));
    }

    const crownX = 0.72;
    const crownY = 9.85;
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const frond = new THREE.BoxGeometry(0.92, 0.12, 3.6);
      frond.translate(0, 0, 1.7);
      frond.rotateX(0.32);
      frond.rotateY(ang);
      frond.translate(crownX, crownY, 0);
      parts.push(normalizeForMerge(frond, baseFoliage));
    }
    const tuft = new THREE.DodecahedronGeometry(0.75, 0);
    tuft.translate(crownX, crownY + 0.3, 0);
    parts.push(normalizeForMerge(tuft, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('palm_0', merged);
  }
  {
    // Palm v1: taller 7-frond layered royal palm
    const parts = [];
    const seg1 = new THREE.CylinderGeometry(0.3, 0.38, 5.6, 6);
    seg1.translate(0, 2.8, 0);
    parts.push(normalizeForMerge(seg1, PALETTE.trunk));

    const seg2 = new THREE.CylinderGeometry(0.21, 0.3, 5.6, 6);
    seg2.translate(0, 2.8, 0);
    seg2.rotateZ(-0.07);
    seg2.translate(0, 5.5, 0);
    parts.push(normalizeForMerge(seg2, PALETTE.trunk));

    const crownX = 0.38;
    const crownY = 11.0;
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2;
      const droop = f % 2 === 0 ? 0.22 : 0.48;
      const frond = new THREE.BoxGeometry(0.85, 0.12, 3.9);
      frond.translate(0, 0, 1.85);
      frond.rotateX(droop);
      frond.rotateY(ang);
      frond.translate(crownX, crownY, 0);
      parts.push(normalizeForMerge(frond, baseFoliage));
    }
    const spire = new THREE.ConeGeometry(0.45, 1.6, 5);
    spire.translate(crownX, crownY + 0.75, 0);
    parts.push(normalizeForMerge(spire, baseFoliage));

    const merged = mergeGeometries(parts, false);
    for (let i = 0; i < parts.length; i++) parts[i].dispose();
    merged.computeBoundingSphere();
    variants.set('palm_1', merged);
  }

  return variants;
}

function isClearForTree(x, z, worldData) {
  const wb = worldData.worldBounds;
  if (x < wb.xMin + 6 || x > wb.xMax - 6 || z < wb.zMin + 6 || z > wb.zMax - 6) return false;

  const sp = worldData.spawn?.position;
  if (sp && Math.hypot(x - sp[0], z - sp[1]) < 6.5) return false;

  // Keep clear of buildings and wings
  for (let i = 0; i < worldData.buildings.length; i++) {
    const b = worldData.buildings[i];
    if (isPointInOrNearPolygon(x, z, b.footprint, 3.2)) return false;
    if (Array.isArray(b.wings)) {
      for (let w = 0; w < b.wings.length; w++) {
        if (isPointInOrNearPolygon(x, z, b.wings[w].footprint, 3.2)) return false;
      }
    }
  }

  // Keep clear of roads, footpaths, and stream
  for (let i = 0; i < worldData.roads.length; i++) {
    const r = worldData.roads[i];
    const clearSq = Math.pow(r.width * 0.5 + 2.1, 2);
    for (let j = 0; j < r.points.length - 1; j++) {
      const a = r.points[j];
      const c = r.points[j + 1];
      if (distSqToSegment(x, z, a[0], a[1], c[0], c[1]) < clearSq) return false;
    }
  }

  for (let i = 0; i < worldData.footpaths.length; i++) {
    const fp = worldData.footpaths[i];
    const clearSq = Math.pow((fp.width || 2.2) * 0.5 + 1.6, 2);
    for (let j = 0; j < fp.points.length - 1; j++) {
      const a = fp.points[j];
      const c = fp.points[j + 1];
      if (distSqToSegment(x, z, a[0], a[1], c[0], c[1]) < clearSq) return false;
    }
  }

  const streamPts = worldData.stream?.points || [];
  const streamClearSq = Math.pow((worldData.stream?.width || 3) * 0.5 + 2.2, 2);
  for (let j = 0; j < streamPts.length - 1; j++) {
    const a = streamPts[j];
    const c = streamPts[j + 1];
    if (distSqToSegment(x, z, a[0], a[1], c[0], c[1]) < streamClearSq) return false;
  }

  return true;
}

/**
 * Deterministically generate all tree placements from rules in props.json -> trees,
 * bucketed into 60 m world chunks.
 */
function generateTreePlacementsByChunk(worldData) {
  const cfg = worldData.treesConfig || {};
  const rng = createRng(cfg.seed ?? 130313);
  const minSpacing = Math.max(3.0, Number(cfg.minSpacing) || 5.0);
  const minSpacingSq = minSpacing * minSpacing;
  const chunkSize = BUDGET.chunkSize;

  // Spatial grid for fast O(1) spacing checks
  const cellGrid = new Map();
  const allTrees = [];
  const chunkBuckets = new Map();

  function getCellKey(x, z) {
    return `${Math.floor(x / minSpacing)}_${Math.floor(z / minSpacing)}`;
  }

  function tryPlace(x, z, speciesList) {
    if (!isClearForTree(x, z, worldData)) return false;

    const gx = Math.floor(x / minSpacing);
    const gz = Math.floor(z / minSpacing);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const bucket = cellGrid.get(`${gx + ox}_${gz + oz}`);
        if (!bucket) continue;
        for (let k = 0; k < bucket.length; k++) {
          const other = bucket[k];
          const dx = other.x - x;
          const dz = other.z - z;
          if (dx * dx + dz * dz < minSpacingSq) return false;
        }
      }
    }

    const pool = Array.isArray(speciesList) && speciesList.length > 0 ? speciesList : SPECIES_LIST;
    const species = pool[Math.floor(rng() * pool.length)];
    const variant = rng() < 0.5 ? 0 : 1;
    const scale = 0.8 + rng() * 0.4; // 0.8 - 1.2 -> 8 to 15 m real height
    const yaw = rng() * Math.PI * 2;
    const tint = 0.84 + rng() * 0.3;
    const tintG = tint * (0.95 + rng() * 0.12);
    const priority = rng();

    const item = {
      x: Number(x.toFixed(2)),
      z: Number(z.toFixed(2)),
      variantKey: `${species}_${variant}`,
      scale,
      yaw,
      tintR: tint,
      tintG,
      tintB: tint * 0.92,
      priority,
    };

    allTrees.push(item);
    const key = getCellKey(x, z);
    if (!cellGrid.has(key)) cellGrid.set(key, []);
    cellGrid.get(key).push(item);

    const cx = Math.floor(x / chunkSize);
    const cz = Math.floor(z / chunkSize);
    const chunkKey = `${cx},${cz}`;
    if (!chunkBuckets.has(chunkKey)) {
      chunkBuckets.set(chunkKey, { cx, cz, items: [] });
    }
    chunkBuckets.get(chunkKey).items.push(item);
    return true;
  }

  // Rule 1: Along roads and footpaths
  const alongRoads = Array.isArray(cfg.alongRoads) ? cfg.alongRoads : [];
  for (let rIdx = 0; rIdx < alongRoads.length; rIdx++) {
    const rule = alongRoads[rIdx];
    const spacing = Math.max(8, Number(rule.spacing) || 24);
    const jitter = Number(rule.jitter) || 2.0;
    const targets = [...worldData.roads, ...worldData.footpaths].filter(
      (item) => !rule.roadIds || rule.roadIds.includes(item.id),
    );
    for (let t = 0; t < targets.length; t++) {
      const road = targets[t];
      const baseOffset = road.width * 0.5 + (Number(rule.sideOffset) || 4.0);
      const samples = samplePolylineWithDir(road.points, spacing, 0, spacing * 0.4);
      for (let s = 0; s < samples.length; s++) {
        const pt = samples[s];
        const sides = rule.bothSides ? [1, -1] : [rng() > 0.5 ? 1 : -1];
        for (let si = 0; si < sides.length; si++) {
          const d = baseOffset + rng() * jitter;
          const x = pt.x + pt.nx * sides[si] * d + (rng() - 0.5) * 1.4;
          const z = pt.z + pt.nz * sides[si] * d + (rng() - 0.5) * 1.4;
          tryPlace(x, z, rule.species);
        }
      }
    }
  }

  // Rule 2: Around grounds
  const aroundGrounds = Array.isArray(cfg.aroundGrounds) ? cfg.aroundGrounds : [];
  for (let gRuleIdx = 0; gRuleIdx < aroundGrounds.length; gRuleIdx++) {
    const rule = aroundGrounds[gRuleIdx];
    const spacing = Math.max(8, Number(rule.spacing) || 17);
    const [minOff, maxOff] = rule.offsetRange || [-1.5, 3.0];
    const grounds = worldData.grounds.filter(
      (g) => !rule.groundIds || rule.groundIds.includes(g.id),
    );

    for (let gi = 0; gi < grounds.length; gi++) {
      const poly = grounds[gi].polygon;
      let cx = 0;
      let cz = 0;
      for (let i = 0; i < poly.length; i++) {
        cx += poly[i][0];
        cz += poly[i][1];
      }
      cx /= poly.length;
      cz /= poly.length;

      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const edgeLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(2, Math.floor(edgeLen / spacing));
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.25 + rng() * 0.5) / steps;
          const px = a[0] + (b[0] - a[0]) * t;
          const pz = a[1] + (b[1] - a[1]) * t;
          const dx = px - cx;
          const dz = pz - cz;
          const d = Math.hypot(dx, dz) || 1;
          const off = minOff + rng() * (maxOff - minOff);
          tryPlace(px + (dx / d) * off, pz + (dz / d) * off, rule.species);
        }
      }
    }
  }

  // Rule 3: Clusters (e.g. groves near hostels / buildings)
  const clusters = Array.isArray(cfg.clusters) ? cfg.clusters : [];
  for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
    const cl = clusters[cIdx];
    const count = Math.max(1, Number(cl.count) || 10);
    const radius = Math.max(4, Number(cl.radius) || 15);
    const attempts = count * 3;
    let placedInCluster = 0;
    for (let k = 0; k < attempts && placedInCluster < count; k++) {
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * radius;
      const x = cl.center[0] + Math.cos(ang) * dist;
      const z = cl.center[1] + Math.sin(ang) * dist;
      if (tryPlace(x, z, cl.species)) {
        placedInCluster++;
      }
    }
  }

  return { chunkBuckets, totalTrees: allTrees.length };
}

export function createTreeManager(worldData, scene) {
  const variantGeos = createTreeVariantGeometries();
  const treeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });

  const { chunkBuckets, totalTrees } = generateTreePlacementsByChunk(worldData);
  const loadedChunks = new Map(); // chunkKey -> { cx, cz, group, meshes: InstancedMesh[] }

  let densityMultiplier = 1.0;
  let buildRadius = BUDGET.chunkBuildRadius;
  const disposeRadius = BUDGET.chunkDisposeRadius;
  let lastPlayerChunkX = null;
  let lastPlayerChunkZ = null;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  function buildChunk(chunkKey, bucket) {
    const items = bucket.items;
    const byVariant = new Map();

    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      if (t.priority > densityMultiplier) continue;
      if (!byVariant.has(t.variantKey)) byVariant.set(t.variantKey, []);
      byVariant.get(t.variantKey).push(t);
    }

    const group = new THREE.Group();
    group.name = `tree_chunk_${chunkKey}`;
    const meshes = [];

    // Deterministic chunk-local RNG seed if needed
    const chunkSeed = hashCoords(bucket.cx, bucket.cz, 77);
    void chunkSeed;

    byVariant.forEach((list, variantKey) => {
      const geo = variantGeos.get(variantKey);
      if (!geo || list.length === 0) return;

      const mesh = new THREE.InstancedMesh(geo, treeMat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0, t.yaw, 0);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        color.setRGB(t.tintR, t.tintG, t.tintB);
        mesh.setColorAt(i, color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();

      group.add(mesh);
      meshes.push(mesh);
    });

    scene.add(group);
    loadedChunks.set(chunkKey, { cx: bucket.cx, cz: bucket.cz, group, meshes });
  }

  function disposeChunk(chunkKey) {
    const entry = loadedChunks.get(chunkKey);
    if (!entry) return;
    scene.remove(entry.group);
    for (let i = 0; i < entry.meshes.length; i++) {
      entry.meshes[i].dispose();
    }
    loadedChunks.delete(chunkKey);
  }

  function rebuildAllLoaded() {
    const keys = Array.from(loadedChunks.keys());
    for (let i = 0; i < keys.length; i++) {
      disposeChunk(keys[i]);
    }
    if (lastPlayerChunkX !== null && lastPlayerChunkZ !== null) {
      update(
        (lastPlayerChunkX + 0.5) * BUDGET.chunkSize,
        (lastPlayerChunkZ + 0.5) * BUDGET.chunkSize,
        true,
      );
    }
  }

  function update(playerX, playerZ, force = false) {
    const pcx = Math.floor(playerX / BUDGET.chunkSize);
    const pcz = Math.floor(playerZ / BUDGET.chunkSize);
    if (!force && pcx === lastPlayerChunkX && pcz === lastPlayerChunkZ) {
      return;
    }
    lastPlayerChunkX = pcx;
    lastPlayerChunkZ = pcz;

    // 1. Dispose tiles more than 3 chunks away
    for (const [chunkKey, entry] of loadedChunks.entries()) {
      const dist = Math.max(Math.abs(entry.cx - pcx), Math.abs(entry.cz - pcz));
      if (dist > disposeRadius) {
        disposeChunk(chunkKey);
      }
    }

    // 2. Build tiles within `buildRadius` (default 2) chunks of the player
    for (let dx = -buildRadius; dx <= buildRadius; dx++) {
      for (let dz = -buildRadius; dz <= buildRadius; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx},${cz}`;
        if (!loadedChunks.has(key)) {
          const bucket = chunkBuckets.get(key);
          if (bucket) {
            buildChunk(key, bucket);
          }
        }
      }
    }
  }

  function setQuality(nextDensity, nextBuildRadius = BUDGET.chunkBuildRadius) {
    const d = Math.max(0.1, Math.min(1.0, nextDensity));
    const r = Math.max(1, Math.min(2, nextBuildRadius));
    if (Math.abs(d - densityMultiplier) > 0.01 || r !== buildRadius) {
      densityMultiplier = d;
      buildRadius = r;
      rebuildAllLoaded();
    }
  }

  function dispose() {
    const keys = Array.from(loadedChunks.keys());
    for (let i = 0; i < keys.length; i++) {
      disposeChunk(keys[i]);
    }
    variantGeos.forEach((geo) => geo.dispose());
    treeMat.dispose();
  }

  return {
    update,
    setQuality,
    dispose,
    trackedMaterials: [treeMat],
    getStats() {
      return {
        totalCandidates: totalTrees,
        activeChunks: loadedChunks.size,
      };
    },
  };
}
