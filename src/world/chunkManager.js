import * as THREE from 'three';
import { buildChunkBuildings } from './buildings.js';
import { buildChunkTrees } from './trees.js';
import { buildChunkProps } from './props.js';
import { getHospitalDoorCenter } from './geometryUtils.js';

/**
 * Streams campus chunks lazily around the player with look-ahead prioritization,
 * background 1-chunk-per-frame time-sliced loading, 2-tier LOD (detailed vs low-poly),
 * and full disposal of distant chunks.
 */
export function createChunkManager(
  worldData,
  scene,
  sharedResources,
  assetLoader,
) {
  const { buildingShared, treeShared, propShared } = sharedResources;

  // 1. Index all world entries by chunkId
  const chunkRegistry = new Map();

  function ensureChunkRecord(chunkId, label = null, bounds = null) {
    let rec = chunkRegistry.get(chunkId);
    if (!rec) {
      rec = {
        id: chunkId,
        label: label || chunkId,
        bounds: bounds
          ? { ...bounds }
          : { xMin: Infinity, xMax: -Infinity, zMin: Infinity, zMax: -Infinity },
        box3: new THREE.Box3(),
        center: new THREE.Vector3(),
        buildings: [],
        trees: [],
        props: [],
        modelUrls: [],
      };
      chunkRegistry.set(chunkId, rec);
    }
    return rec;
  }

  for (let i = 0; i < (worldData.chunks?.length ?? 0); i++) {
    const c = worldData.chunks[i];
    ensureChunkRecord(c.id, c.label, c.bounds);
  }

  function expandBounds(rec, x, z, pad = 8) {
    const b = rec.bounds;
    if (x - pad < b.xMin) b.xMin = x - pad;
    if (x + pad > b.xMax) b.xMax = x + pad;
    if (z - pad < b.zMin) b.zMin = z - pad;
    if (z + pad > b.zMax) b.zMax = z + pad;
  }

  for (let i = 0; i < worldData.buildings.length; i++) {
    const b = worldData.buildings[i];
    const rec = ensureChunkRecord(b.chunkId);
    rec.buildings.push(b);
    expandBounds(rec, b.position[0], b.position[2], 20);
    if (b.model) rec.modelUrls.push(b.model);
  }

  const heroZone = getHospitalDoorCenter(worldData);
  const heroRadiusSq = heroZone.radius * heroZone.radius;

  for (let i = 0; i < (worldData.trees?.length ?? 0); i++) {
    const t = worldData.trees[i];
    if (Array.isArray(t.position)) {
      const dx = t.position[0] - heroZone.x;
      const dz = t.position[2] - heroZone.z;
      if (dx * dx + dz * dz <= heroRadiusSq) continue;
    }
    const rec = ensureChunkRecord(t.chunkId);
    rec.trees.push(t);
    expandBounds(rec, t.position[0], t.position[2], 8);
    if (t.model) rec.modelUrls.push(t.model);
  }

  for (let i = 0; i < (worldData.props?.length ?? 0); i++) {
    const p = worldData.props[i];
    const rec = ensureChunkRecord(p.chunkId);
    rec.props.push(p);
    expandBounds(rec, p.position[0], p.position[2], 8);
    if (p.model) rec.modelUrls.push(p.model);
  }

  // Filter out empty chunks and finalize THREE.Box3 for zero-allocation distance checks
  const allChunks = [];
  chunkRegistry.forEach((rec) => {
    if (rec.buildings.length === 0 && rec.trees.length === 0 && rec.props.length === 0) {
      return;
    }
    if (!Number.isFinite(rec.bounds.xMin)) {
      rec.bounds = { xMin: -20, xMax: 20, zMin: -20, zMax: 20 };
    }
    rec.box3.set(
      new THREE.Vector3(rec.bounds.xMin, 0, rec.bounds.zMin),
      new THREE.Vector3(rec.bounds.xMax, 24, rec.bounds.zMax),
    );
    rec.box3.getCenter(rec.center);
    allChunks.push(rec);
  });

  // 2. Streaming state
  const loadedChunks = new Map(); // chunkId -> loaded chunk state
  const loadQueue = [];
  const queuedSet = new Set();

  let treeDensity = 1.0;
  let propDensity = 1.0;
  let loadRadius = 145;
  let lodDistance = 75;
  const LOD_HYSTERESIS = 8;
  const disposeHysteresis = 35;
  const immediateRadius = 48;

  // Motion look-ahead state (zero allocations in update loop)
  let hasPrevPos = false;
  let prevPlayerX = 0;
  let prevPlayerZ = 0;
  let dirX = 0;
  let dirZ = 0;

  const playerVec = new THREE.Vector3();
  const aheadVec = new THREE.Vector3();

  function buildChunkNow(rec, distNow) {
    if (loadedChunks.has(rec.id)) return;

    const rootGroup = new THREE.Group();
    rootGroup.name = `world_chunk_${rec.id}`;

    const structuralGroup = new THREE.Group();
    structuralGroup.name = `chunk_${rec.id}_structural`;

    const lodNode = new THREE.LOD();
    lodNode.name = `chunk_${rec.id}_lod`;
    lodNode.autoUpdate = false;
    lodNode.position.set(rec.center.x, 0, rec.center.z);

    // Offset child detail/lowPoly groups back to world space since lodNode sits at rec.center
    const detailGroup = new THREE.Group();
    detailGroup.name = `chunk_${rec.id}_lod0_detail`;
    detailGroup.position.set(-rec.center.x, 0, -rec.center.z);

    const lowPolyGroup = new THREE.Group();
    lowPolyGroup.name = `chunk_${rec.id}_lod1_lowpoly`;
    lowPolyGroup.position.set(-rec.center.x, 0, -rec.center.z);

    lodNode.addLevel(detailGroup, 0);
    lodNode.addLevel(lowPolyGroup, lodDistance);

    const buildingHandle = buildChunkBuildings(
      rec.id,
      rec.buildings,
      buildingShared,
      assetLoader,
      detailGroup,
      lowPolyGroup,
    );

    const treeHandle = buildChunkTrees(
      rec.id,
      rec.trees,
      treeShared,
      assetLoader,
      treeDensity,
      structuralGroup,
    );

    const propHandle = buildChunkProps(
      rec.id,
      rec.props,
      propShared,
      assetLoader,
      propDensity,
      structuralGroup,
      detailGroup,
    );

    const useDetail = distNow <= lodDistance;
    detailGroup.visible = useDetail;
    lowPolyGroup.visible = !useDetail;

    rootGroup.add(structuralGroup, lodNode);
    scene.add(rootGroup);

    loadedChunks.set(rec.id, {
      rec,
      rootGroup,
      detailGroup,
      lowPolyGroup,
      useDetail,
      buildingHandle,
      treeHandle,
      propHandle,
    });
  }

  function disposeChunk(chunkId) {
    const loaded = loadedChunks.get(chunkId);
    if (!loaded) return;

    scene.remove(loaded.rootGroup);
    loaded.buildingHandle.dispose();
    loaded.treeHandle.dispose();
    loaded.propHandle.dispose();
    loadedChunks.delete(chunkId);
  }

  function enqueueChunk(rec) {
    if (loadedChunks.has(rec.id) || queuedSet.has(rec.id)) return;
    loadQueue.push(rec);
    queuedSet.add(rec.id);
    if (rec.modelUrls.length > 0 && assetLoader) {
      assetLoader.prefetch(rec.modelUrls);
    }
  }

  function update(playerX, playerZ, forceImmediate = false) {
    playerVec.set(playerX, 0, playerZ);

    // Track travel direction for look-ahead chunk streaming
    if (hasPrevPos) {
      const dx = playerX - prevPlayerX;
      const dz = playerZ - prevPlayerZ;
      const moveLen = Math.hypot(dx, dz);
      if (moveLen > 0.02) {
        const nx = dx / moveLen;
        const nz = dz / moveLen;
        dirX = dirX * 0.75 + nx * 0.25;
        dirZ = dirZ * 0.75 + nz * 0.25;
        const dLen = Math.hypot(dirX, dirZ) || 1;
        dirX /= dLen;
        dirZ /= dLen;
      }
    } else {
      hasPrevPos = true;
    }
    prevPlayerX = playerX;
    prevPlayerZ = playerZ;

    // Look 36 m ahead of the player so upcoming chunks load before becoming visible
    aheadVec.set(playerX + dirX * 36, 0, playerZ + dirZ * 36);

    const disposeRadius = loadRadius + disposeHysteresis;

    // 1. Dispose far chunks & update LOD on active chunks (8 m LOD hysteresis)
    loadedChunks.forEach((loaded, chunkId) => {
      const dist = loaded.rec.box3.distanceToPoint(playerVec);
      if (dist > disposeRadius) {
        disposeChunk(chunkId);
        return;
      }
      const nextDetail = loaded.useDetail
        ? dist <= lodDistance + LOD_HYSTERESIS
        : dist <= lodDistance;
      if (nextDetail !== loaded.useDetail) {
        loaded.useDetail = nextDetail;
        loaded.detailGroup.visible = nextDetail;
        loaded.lowPolyGroup.visible = !nextDetail;
      }
    });

    // 2. Scan chunks for immediate build, look-ahead prefetch, or background queue
    for (let i = 0; i < allChunks.length; i++) {
      const rec = allChunks[i];
      if (loadedChunks.has(rec.id)) continue;

      const dist = rec.box3.distanceToPoint(playerVec);
      const aheadDist = rec.box3.distanceToPoint(aheadVec);

      if (dist <= immediateRadius || (forceImmediate && dist <= loadRadius * 0.8)) {
        if (queuedSet.has(rec.id)) {
          queuedSet.delete(rec.id);
          const qIdx = loadQueue.indexOf(rec);
          if (qIdx !== -1) loadQueue.splice(qIdx, 1);
        }
        buildChunkNow(rec, dist);
      } else if (dist <= loadRadius || aheadDist <= loadRadius) {
        enqueueChunk(rec);
      } else if (dist <= loadRadius + 55 && rec.modelUrls.length > 0 && assetLoader) {
        // Warm GLB cache silently before chunk enters load radius
        assetLoader.prefetch(rec.modelUrls);
      }
    }

    // 3. Process background build queue (1 chunk per frame, closest to look-ahead point first)
    if (loadQueue.length > 0) {
      let bestIdx = 0;
      let bestScore = Infinity;
      for (let i = loadQueue.length - 1; i >= 0; i--) {
        const rec = loadQueue[i];
        const dist = rec.box3.distanceToPoint(playerVec);
        if (dist > disposeRadius) {
          // Dropped out of range before being built
          loadQueue.splice(i, 1);
          queuedSet.delete(rec.id);
          if (bestIdx > i) bestIdx--;
          continue;
        }
        const score = rec.box3.distanceToPoint(aheadVec);
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (loadQueue.length > 0 && bestIdx >= 0 && bestIdx < loadQueue.length) {
        const nextRec = loadQueue.splice(bestIdx, 1)[0];
        queuedSet.delete(nextRec.id);
        const dist = nextRec.box3.distanceToPoint(playerVec);
        buildChunkNow(nextRec, dist);
      }
    }
  }

  function setQuality({
    treeDensity: nextTree = treeDensity,
    propDensity: nextProp = propDensity,
    chunkBuildRadius = 2,
  }) {
    treeDensity = Math.max(0.1, Math.min(1.0, nextTree));
    propDensity = Math.max(0.1, Math.min(1.0, nextProp));

    if (chunkBuildRadius <= 1) {
      loadRadius = 100;
      lodDistance = 52;
    } else if (treeDensity < 0.8) {
      loadRadius = 125;
      lodDistance = 65;
    } else {
      loadRadius = 145;
      lodDistance = 75;
    }

    loadedChunks.forEach((loaded) => {
      loaded.treeHandle.updateDensity(treeDensity);
      loaded.propHandle.updateDensity(propDensity);
      const dist = loaded.rec.box3.distanceToPoint(playerVec);
      const nextDetail = dist <= lodDistance;
      if (nextDetail !== loaded.useDetail) {
        loaded.useDetail = nextDetail;
        loaded.detailGroup.visible = nextDetail;
        loaded.lowPolyGroup.visible = !nextDetail;
      }
    });
  }

  function getStats() {
    let detailChunks = 0;
    let lodChunks = 0;
    loadedChunks.forEach((loaded) => {
      if (loaded.useDetail) detailChunks++;
      else lodChunks++;
    });
    return {
      activeChunks: loadedChunks.size,
      totalChunks: allChunks.length,
      queuedChunks: loadQueue.length,
      detailChunks,
      lodChunks,
    };
  }

  function dispose() {
    const ids = Array.from(loadedChunks.keys());
    for (let i = 0; i < ids.length; i++) {
      disposeChunk(ids[i]);
    }
    loadQueue.length = 0;
    queuedSet.clear();
  }

  return {
    update,
    setQuality,
    getStats,
    dispose,
  };
}
