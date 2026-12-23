import * as THREE from 'three';
import { BUDGET, QUALITY_PRESETS } from './config.js';
import {
  computePolygonCenter,
  getHospitalDoorCenter,
  isPointInOrNearPolygon,
  samplePolylineWithDir,
} from './geometryUtils.js';
import { buildGroundLayers } from './ground.js';
import { createAssetLoader } from './assetLoader.js';
import {
  buildBuildingColliders,
  buildBuildingLabelTargets,
  createBuildingSharedResources,
} from './buildings.js';
import { createCampusTrees, createTreeSharedResources } from './trees.js';
import {
  buildPropColliders,
  buildPropMetadata,
  createCampusProps,
  createPropSharedResources,
} from './props.js';
import { createChunkManager } from './chunkManager.js';
import { createMaterialSystem } from '../visuals/materials.js';
import { createSceneDressing } from '../visuals/dressing.js';
import { createHeroFoliage } from '../visuals/heroFoliage.js';
import { createHeroAtmosphere } from '../visuals/heroAtmosphere.js';
import { visualBridge } from '../visuals/visualBridge.js';

function isInsideOrNearAnyBuilding(px, pz, buildings, margin = 2.6) {
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (isPointInOrNearPolygon(px, pz, b.footprint, margin)) return true;
    if (Array.isArray(b.wings)) {
      for (let w = 0; w < b.wings.length; w++) {
        if (isPointInOrNearPolygon(px, pz, b.wings[w].footprint, margin)) return true;
      }
    }
  }
  return false;
}

function findSafeTeleportSpot(targetX, targetZ, worldData, polygon = null) {
  const wb = worldData.worldBounds;
  let baseRadius = 5.0;
  if (polygon) {
    let maxD = 0;
    for (let i = 0; i < polygon.length; i++) {
      const d = Math.hypot(polygon[i][0] - targetX, polygon[i][1] - targetZ);
      if (d > maxD) maxD = d;
    }
    for (let r = 6; r <= maxD + 10; r += 4) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const cx = targetX + Math.cos(ang) * r;
        const cz = targetZ + Math.sin(ang) * r;
        if (
          cx > wb.xMin + 4 &&
          cx < wb.xMax - 4 &&
          cz > wb.zMin + 4 &&
          cz < wb.zMax - 4 &&
          !isInsideOrNearAnyBuilding(cx, cz, worldData.buildings, 2.5)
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
    if (!isInsideOrNearAnyBuilding(cx, cz, worldData.buildings, 2.5)) {
      return {
        x: cx,
        z: cz,
        yaw: Math.atan2(-(targetX - cx), -(targetZ - cz)),
      };
    }
  }
  return { x: targetX, z: targetZ + 6, yaw: 0 };
}

export function createWorld(worldData, scene, renderer, RAPIER, physicsWorld, environment) {
  const disposables = [];
  const trackedMaterials = [];
  const color = new THREE.Color();
  const dummy = new THREE.Object3D();

  // 1. Ground layers (grass, stream, grounds, dirt, kerb, road, footpath) + Rapier floor
  const groundRes = buildGroundLayers(worldData, scene, renderer, RAPIER, physicsWorld);
  disposables.push(...groundRes.disposables);
  trackedMaterials.push(...groundRes.trackedMaterials);

  // 2. Shared resources + procedural PBR library + cached GLB asset loader + static Rapier colliders
  const heroZone = getHospitalDoorCenter(worldData);
  const materialSystem = createMaterialSystem(heroZone);

  const assetLoader = createAssetLoader();
  const buildingShared = createBuildingSharedResources({
    rainStreakMap: materialSystem.pbrLib.rainStreakMap,
  });
  const treeShared = createTreeSharedResources();
  const propShared = createPropSharedResources();

  trackedMaterials.push(
    ...buildingShared.trackedMaterials,
    ...treeShared.trackedMaterials,
    ...propShared.trackedMaterials,
  );

  // 2b. Procedural material palette, height fog, wall AO, wet roads, lit/non-flickering windows & wind sway
  materialSystem.enhanceWorldMaterials({
    groundRes,
    buildingShared,
    treeShared,
    propShared,
  });

  buildBuildingColliders(worldData.buildings, RAPIER, physicsWorld);
  buildPropColliders(worldData.props, RAPIER, physicsWorld);

  const buildingLabels = buildBuildingLabelTargets(worldData.buildings);
  const propMeta = buildPropMetadata(worldData.props, scene);

  // 2c. Cheap instanced scene dressing + Hero Zone plants, mist, lamp cones & campus Indian broadleaf trees
  const sceneDressing = createSceneDressing(worldData, scene, materialSystem, {
    groundRes,
    propMeta,
  });
  const campusTrees = createCampusTrees(worldData, scene, materialSystem);
  trackedMaterials.push(...campusTrees.trackedMaterials);
  const campusProps = createCampusProps(worldData, scene, propShared);
  const heroFoliage = createHeroFoliage(worldData, scene, materialSystem);
  const heroAtmosphere = createHeroAtmosphere(
    worldData,
    scene,
    renderer,
  );

  // 3. Chunk streaming manager (buildings + custom models + props with LOD & background loading)
  const chunkManager = createChunkManager(
    worldData,
    scene,
    { buildingShared, treeShared, propShared },
    assetLoader,
  );

  const labelTargets = [...buildingLabels, ...propMeta.labelTargets];
  const fastTravelTargets = [];

  for (let i = 0; i < worldData.buildings.length; i++) {
    const b = worldData.buildings[i];
    const center = computePolygonCenter(b.footprint);
    const spot = findSafeTeleportSpot(center.x, center.z, worldData, b.footprint);
    fastTravelTargets.push({
      id: b.id,
      label: b.name || b.label || b.id,
      category: 'Building',
      x: spot.x,
      z: spot.z,
      yaw: spot.yaw,
    });
  }
  fastTravelTargets.push(...groundRes.fastTravelTargets, ...propMeta.fastTravelTargets);

  // 4. Visibility Markers: thin tall poles every 10 m along main_road (off by default)
  let visibilityMarkersMesh = null;
  const mainRoad = worldData.roads.find((r) => r.id === 'main_road') || worldData.roads[0];
  if (mainRoad) {
    const markerSamples = samplePolylineWithDir(
      mainRoad.points,
      10,
      (mainRoad.width || 6) * 0.5 + 0.8,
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
      visibilityMarkersMesh.computeBoundingBox();
      visibilityMarkersMesh.computeBoundingSphere();
      scene.add(visibilityMarkersMesh);
      disposables.push(markerGeo, markerMat);
    }
  }

  if (environment) {
    environment.bindMaterials({
      groundMat: groundRes.groundMat,
      groundsMat: groundRes.groundsMat,
      roadMat: groundRes.roadMat,
      bridgeMat: groundRes.bridgeMat,
      footpathMat: groundRes.footpathMat,
      lampHeadMat: propShared.lampHeadMat,
    });
    if (typeof environment.setOnApply === 'function') {
      environment.setOnApply((envSync) => {
        materialSystem.syncEnvironment(envSync);
        sceneDressing.setEnvironmentMode(envSync);
        heroAtmosphere.setEnvironmentMode(envSync);
      });
    }
  }

  // Quality & Budget controller
  let qualityMode = 'auto';
  let autoStepIndex = 0;
  const AUTO_STEPS = [
    { treeDensity: 1.0, propDensity: 1.0, chunkBuildRadius: 2, label: 'Auto (High)' },
    { treeDensity: 0.75, propDensity: 0.75, chunkBuildRadius: 2, label: 'Auto (Med+)' },
    { treeDensity: 0.5, propDensity: 0.55, chunkBuildRadius: 2, label: 'Auto (Med)' },
    { treeDensity: 0.35, propDensity: 0.4, chunkBuildRadius: 1, label: 'Auto (Low)' },
  ];
  let overBudgetStreak = 0;

  function applyEffectiveQuality() {
    if (qualityMode === 'auto') {
      const step = AUTO_STEPS[autoStepIndex];
      chunkManager.setQuality(step);
      campusTrees.setDensity(step.treeDensity);
      campusProps.setDensity(step.propDensity);
    } else {
      const preset = QUALITY_PRESETS[qualityMode] || QUALITY_PRESETS.high;
      chunkManager.setQuality(preset);
      campusTrees.setDensity(preset.treeDensity);
      campusProps.setDensity(preset.propDensity);
    }
  }

  function setQualityMode(nextMode) {
    if (nextMode !== 'auto' && !QUALITY_PRESETS[nextMode]) return qualityMode;
    qualityMode = nextMode;
    autoStepIndex = 0;
    overBudgetStreak = 0;
    applyEffectiveQuality();
    return getQualityState();
  }

  function setVisualTier(tier) {
    materialSystem.setVisualTier(tier);
    sceneDressing.setVisualTier(tier);
    heroFoliage.setVisualTier(tier);
    heroAtmosphere.setVisualTier(tier);
    if (tier.worldQuality && QUALITY_PRESETS[tier.worldQuality]) {
      setQualityMode(tier.worldQuality);
    }
  }

  function setLegacyMode(isLegacy) {
    materialSystem.setLegacyMode(isLegacy);
    sceneDressing.setLegacyMode(isLegacy);
    heroFoliage.setLegacyMode(isLegacy);
    heroAtmosphere.setLegacyMode(isLegacy);
  }

  function enforceBudget(drawCalls, triangles) {
    if (qualityMode !== 'auto') return false;
    const over = drawCalls > BUDGET.maxDrawCalls || triangles > BUDGET.maxTriangles;
    if (over) {
      overBudgetStreak++;
      if (overBudgetStreak >= 3 && autoStepIndex < AUTO_STEPS.length - 1) {
        autoStepIndex++;
        overBudgetStreak = 0;
        applyEffectiveQuality();
        return true;
      }
    } else {
      overBudgetStreak = 0;
    }
    return false;
  }

  function stepDownQuality() {
    if (qualityMode === 'auto') {
      if (autoStepIndex < AUTO_STEPS.length - 1) {
        autoStepIndex++;
        overBudgetStreak = 0;
        applyEffectiveQuality();
        return true;
      }
      return false;
    }
    if (qualityMode === 'high') {
      setQualityMode('medium');
      return true;
    }
    if (qualityMode === 'medium') {
      setQualityMode('low');
      return true;
    }
    return false;
  }

  function getQualityState() {
    if (qualityMode === 'auto') {
      const step = AUTO_STEPS[autoStepIndex];
      return {
        mode: 'auto',
        label: step.label,
        treeDensity: step.treeDensity,
        propDensity: step.propDensity,
      };
    }
    const preset = QUALITY_PRESETS[qualityMode];
    return {
      mode: qualityMode,
      label: preset.label,
      treeDensity: preset.treeDensity,
      propDensity: preset.propDensity,
    };
  }

  const sp = worldData.spawn?.position || [0, 0];
  chunkManager.update(sp[0], sp[1], true);
  campusTrees.update(sp[0], sp[1], null, true);

  function update(playerX, playerZ, forceImmediate = false) {
    chunkManager.update(playerX, playerZ, forceImmediate);
    if (forceImmediate) {
      campusTrees.update(playerX, playerZ, null, true);
    }
  }

  function updateVisuals(elapsed, camera) {
    materialSystem.update(elapsed);
    sceneDressing.update(elapsed, camera);
    heroFoliage.update(elapsed, camera);
    heroAtmosphere.update(elapsed);
    campusTrees.update(sp[0], sp[1], camera);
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
    const modelMats = assetLoader.getTrackedMaterials();
    for (let i = 0; i < modelMats.length; i++) {
      modelMats[i].needsUpdate = true;
    }
  }

  function dispose() {
    chunkManager.dispose();
    campusProps.dispose();
    campusTrees.dispose();
    heroAtmosphere.dispose();
    heroFoliage.dispose();
    sceneDressing.dispose();
    materialSystem.dispose();
    propMeta.disposeLamps();
    buildingShared.dispose();
    treeShared.dispose();
    propShared.dispose();
    assetLoader.dispose();
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  const worldApi = {
    worldData,
    labelTargets,
    fastTravelTargets,
    lamps: propMeta.lamps,
    setLampLit: propMeta.setLampLit,
    setQualityMode,
    setVisualTier,
    setLegacyMode,
    stepDownQuality,
    getQualityState,
    enforceBudget,
    update,
    updateVisuals,
    setVisibilityMarkersVisible,
    getVisibilityMarkersVisible,
    markMaterialsNeedsUpdate,
    dispose,
    getStats() {
      return {
        buildingCount: worldData.buildings.length,
        treeCount: campusTrees.getStats().totalTrees,
        treeStats: campusTrees.getStats(),
        propCount: worldData.props?.length ?? 0,
        ...chunkManager.getStats(),
        ...assetLoader.getStats(),
      };
    },
  };

  visualBridge.registerWorld(worldApi);

  return worldApi;
}
