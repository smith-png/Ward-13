import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';
import { normalizeForMerge } from './geometryUtils.js';

function createLampPoleGeo() {
  const parts = [];
  const base = new THREE.CylinderGeometry(0.18, 0.22, 0.45, 6);
  base.translate(0, 0.225, 0);
  parts.push(normalizeForMerge(base, PALETTE.lampPole));

  const pole = new THREE.CylinderGeometry(0.07, 0.12, 1.0, 6);
  pole.translate(0, 0.5, 0);
  parts.push(normalizeForMerge(pole, PALETTE.lampPole));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createLampHeadGeo() {
  const parts = [];
  const arm = new THREE.BoxGeometry(0.1, 0.08, 0.7);
  arm.translate(0, 0.08, 0.3);
  parts.push(normalizeForMerge(arm, PALETTE.lampPole));

  const hood = new THREE.CylinderGeometry(0.24, 0.18, 0.22, 7);
  hood.translate(0, 0, 0.62);
  parts.push(normalizeForMerge(hood, 0xffffff));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createBenchGeo() {
  const parts = [];
  const seat = new THREE.BoxGeometry(1.85, 0.09, 0.52);
  seat.translate(0, 0.44, 0);
  parts.push(normalizeForMerge(seat, PALETTE.benchWood));

  const back = new THREE.BoxGeometry(1.85, 0.38, 0.08);
  back.translate(0, 0.72, -0.22);
  parts.push(normalizeForMerge(back, PALETTE.benchWood));

  const legL = new THREE.BoxGeometry(0.12, 0.44, 0.48);
  legL.translate(-0.75, 0.22, 0);
  parts.push(normalizeForMerge(legL, PALETTE.benchFrame));

  const legR = new THREE.BoxGeometry(0.12, 0.44, 0.48);
  legR.translate(0.75, 0.22, 0);
  parts.push(normalizeForMerge(legR, PALETTE.benchFrame));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createBoundaryWallSegmentGeo() {
  const parts = [];
  const wall = new THREE.BoxGeometry(0.36, 1.65, 5.8);
  wall.translate(0, 0.825, 0);
  parts.push(normalizeForMerge(wall, PALETTE.boundaryWall));

  const coping = new THREE.BoxGeometry(0.46, 0.14, 5.9);
  coping.translate(0, 1.72, 0);
  parts.push(normalizeForMerge(coping, PALETTE.plinth));

  const pillar = new THREE.BoxGeometry(0.56, 1.95, 0.56);
  pillar.translate(0, 0.975, -2.9);
  parts.push(normalizeForMerge(pillar, PALETTE.gatePillar));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createGateUnitGeo() {
  const parts = [];
  const pillarL = new THREE.BoxGeometry(0.85, 3.3, 0.85);
  pillarL.translate(-3.8, 1.65, 0);
  parts.push(normalizeForMerge(pillarL, PALETTE.gatePillar));

  const pillarR = new THREE.BoxGeometry(0.85, 3.3, 0.85);
  pillarR.translate(3.8, 1.65, 0);
  parts.push(normalizeForMerge(pillarR, PALETTE.gatePillar));

  const capL = new THREE.BoxGeometry(1.05, 0.24, 1.05);
  capL.translate(-3.8, 3.42, 0);
  parts.push(normalizeForMerge(capL, PALETTE.plinth));

  const capR = new THREE.BoxGeometry(1.05, 0.24, 1.05);
  capR.translate(3.8, 3.42, 0);
  parts.push(normalizeForMerge(capR, PALETTE.plinth));

  const leafL = new THREE.BoxGeometry(0.1, 1.9, 2.8);
  leafL.translate(-3.35, 1.05, 1.5);
  parts.push(normalizeForMerge(leafL, PALETTE.gateMetal));

  const leafR = new THREE.BoxGeometry(0.1, 1.9, 2.8);
  leafR.translate(3.35, 1.05, 1.5);
  parts.push(normalizeForMerge(leafR, PALETTE.gateMetal));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createSignboardGeo() {
  const parts = [];
  const postL = new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6);
  postL.translate(-0.7, 1.2, 0);
  parts.push(normalizeForMerge(postL, PALETTE.signPost));

  const postR = new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6);
  postR.translate(0.7, 1.2, 0);
  parts.push(normalizeForMerge(postR, PALETTE.signPost));

  const board = new THREE.BoxGeometry(1.75, 0.85, 0.1);
  board.translate(0, 2.05, 0.02);
  parts.push(normalizeForMerge(board, PALETTE.signBoard));

  const frame = new THREE.BoxGeometry(1.85, 0.94, 0.06);
  frame.translate(0, 2.05, -0.025);
  parts.push(normalizeForMerge(frame, PALETTE.trim));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createGroundWaterTankGeo() {
  const parts = [];
  const legPositions = [
    [-0.85, -0.85],
    [0.85, -0.85],
    [-0.85, 0.85],
    [0.85, 0.85],
  ];
  for (let i = 0; i < legPositions.length; i++) {
    const leg = new THREE.BoxGeometry(0.22, 1.8, 0.22);
    leg.translate(legPositions[i][0], 0.9, legPositions[i][1]);
    parts.push(normalizeForMerge(leg, PALETTE.waterTankStand));
  }
  const deck = new THREE.BoxGeometry(2.2, 0.18, 2.2);
  deck.translate(0, 1.89, 0);
  parts.push(normalizeForMerge(deck, PALETTE.plinth));

  const tank = new THREE.CylinderGeometry(0.95, 0.95, 2.1, 10);
  tank.translate(0, 1.98 + 1.05, 0);
  parts.push(normalizeForMerge(tank, PALETTE.waterTankBody));

  const lid = new THREE.CylinderGeometry(0.45, 0.65, 0.22, 8);
  lid.translate(0, 4.19, 0);
  parts.push(normalizeForMerge(lid, PALETTE.trim));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createHedgeGeo() {
  const parts = [];
  const body = new THREE.BoxGeometry(0.85, 0.85, 3.2);
  body.translate(0, 0.425, 0);
  parts.push(normalizeForMerge(body, PALETTE.hedge));

  const crown = new THREE.BoxGeometry(0.72, 0.24, 3.05);
  crown.translate(0, 0.94, 0);
  parts.push(normalizeForMerge(crown, PALETTE.foliage));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createParkedBikeGeo() {
  const parts = [];
  const wheelF = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8);
  wheelF.rotateZ(Math.PI / 2);
  wheelF.translate(0, 0.32, 0.56);
  parts.push(normalizeForMerge(wheelF, 0x202428));

  const wheelB = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 8);
  wheelB.rotateZ(Math.PI / 2);
  wheelB.translate(0, 0.32, -0.56);
  parts.push(normalizeForMerge(wheelB, 0x202428));

  const frame = new THREE.BoxGeometry(0.14, 0.4, 1.15);
  frame.translate(0, 0.66, 0);
  parts.push(normalizeForMerge(frame, PALETTE.bikeFrame));

  const handle = new THREE.BoxGeometry(0.56, 0.08, 0.12);
  handle.translate(0, 0.98, 0.42);
  parts.push(normalizeForMerge(handle, 0x94a3b8));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createParkedCarGeo() {
  const parts = [];
  const chassis = new THREE.BoxGeometry(1.78, 0.64, 4.15);
  chassis.translate(0, 0.52, 0);
  parts.push(normalizeForMerge(chassis, 0xffffff));

  const cabin = new THREE.BoxGeometry(1.56, 0.56, 2.05);
  cabin.translate(0, 1.12, -0.2);
  parts.push(normalizeForMerge(cabin, 0xd8dee4));

  const glass = new THREE.BoxGeometry(1.6, 0.38, 1.85);
  glass.translate(0, 1.12, -0.2);
  parts.push(normalizeForMerge(glass, 0x2c3844));

  const wheels = [
    [-0.84, 1.25],
    [0.84, 1.25],
    [-0.84, -1.25],
    [0.84, -1.25],
  ];
  for (let i = 0; i < wheels.length; i++) {
    const w = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 8);
    w.rotateZ(Math.PI / 2);
    w.translate(wheels[i][0], 0.32, wheels[i][1]);
    parts.push(normalizeForMerge(w, 0x262a2e));
  }

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createBinGeo() {
  const geo = new THREE.CylinderGeometry(0.25, 0.2, 0.85, 8);
  geo.translate(0, 0.425, 0);
  const norm = normalizeForMerge(geo, PALETTE.bin);
  norm.computeBoundingBox();
  norm.computeBoundingSphere();
  return norm;
}

function createFlagpoleGeo() {
  const parts = [];
  const pole = new THREE.CylinderGeometry(0.06, 0.12, 10.5, 8);
  pole.translate(0, 5.25, 0);
  parts.push(normalizeForMerge(pole, PALETTE.flagpole));

  const flag = new THREE.BoxGeometry(2.0, 1.15, 0.06);
  flag.translate(1.0, 9.8, 0);
  parts.push(normalizeForMerge(flag, PALETTE.flag));

  const merged = mergeGeometries(parts, false);
  for (let i = 0; i < parts.length; i++) parts[i].dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

const STRUCTURAL_TYPES = new Set(['lampPost', 'boundaryWall', 'gate', 'waterTank', 'flagpole']);

export function createPropSharedResources() {
  const sharedPropMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.12,
  });

  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: PALETTE.lampHeadOff,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.4,
    metalness: 0.2,
  });

  const geometries = {
    lampPole: createLampPoleGeo(),
    lampHead: createLampHeadGeo(),
    bench: createBenchGeo(),
    boundaryWall: createBoundaryWallSegmentGeo(),
    gate: createGateUnitGeo(),
    signboard: createSignboardGeo(),
    waterTank: createGroundWaterTankGeo(),
    hedge: createHedgeGeo(),
    parkedBike: createParkedBikeGeo(),
    parkedCar: createParkedCarGeo(),
    bin: createBinGeo(),
    flagpole: createFlagpoleGeo(),
  };

  function dispose() {
    Object.values(geometries).forEach((g) => g.dispose());
    sharedPropMat.dispose();
    lampHeadMat.dispose();
  }

  return {
    sharedPropMat,
    lampHeadMat,
    geometries,
    trackedMaterials: [sharedPropMat, lampHeadMat],
    dispose,
  };
}

/**
 * Extract gate label targets, fastTravelTargets, and lamp records from worldData.props upfront.
 */
export function buildPropMetadata(propsData, scene) {
  const labelTargets = [];
  const fastTravelTargets = [];
  const lamps = [];

  for (let i = 0; i < (propsData?.length ?? 0); i++) {
    const p = propsData[i];
    if (p.type === 'gate') {
      const label = p.label || 'Gate';
      labelTargets.push({
        id: p.id,
        label,
        x: p.position[0],
        y: 4.1,
        z: p.position[2],
        isGate: true,
      });
      fastTravelTargets.push({
        id: p.id,
        label,
        category: 'Gate',
        x: p.position[0] - 4.5,
        z: p.position[2] + 4.5,
        yaw: 0,
      });
    } else if (p.type === 'lampPost') {
      const height = p.height || p.scale[1] || 5.2;
      const yaw = p.rotation[1] || 0;
      lamps.push({
        id: p.id,
        x: p.position[0],
        z: p.position[2],
        height,
        yaw,
        hoodX: p.position[0] + Math.sin(yaw) * 0.62,
        hoodY: (p.position[1] || 0) + height - 0.35,
        hoodZ: p.position[2] + Math.cos(yaw) * 0.62,
        isLit: false,
        explicitLit: false,
        light: null,
      });
    }
  }

  // Fixed reusable pool of shadowless PointLights (pre-added for 0 runtime shader recompiles, 0 shadows, 0 draw calls)
  const LAMP_POOL_SIZE = 4;
  const LAMP_RANGE_SQ = 38 * 38;
  const lampPool = [];
  for (let i = 0; i < LAMP_POOL_SIZE; i++) {
    const pt = new THREE.PointLight(0xffb25c, 0, 22, 1.45);
    pt.castShadow = false;
    pt.visible = true;
    scene.add(pt);
    lampPool.push(pt);
  }
  const bestSlots = new Array(LAMP_POOL_SIZE);
  const bestDistSq = new Float64Array(LAMP_POOL_SIZE);

  function updateNearbyLamps(camX, camZ, isNight) {
    if (!isNight || lamps.length === 0) {
      for (let i = 0; i < lampPool.length; i++) {
        lampPool[i].intensity = 0;
      }
      return;
    }

    for (let s = 0; s < LAMP_POOL_SIZE; s++) {
      bestSlots[s] = null;
      bestDistSq[s] = Infinity;
    }

    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      const dx = lamp.x - camX;
      const dz = lamp.z - camZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > LAMP_RANGE_SQ && !lamp.explicitLit) continue;

      // Prioritize explicitly lit lamps slightly, otherwise sort strictly by proximity
      const score = lamp.explicitLit ? dSq * 0.25 : dSq;
      if (score >= bestDistSq[LAMP_POOL_SIZE - 1]) continue;

      let insertIdx = LAMP_POOL_SIZE - 1;
      while (insertIdx > 0 && score < bestDistSq[insertIdx - 1]) {
        bestDistSq[insertIdx] = bestDistSq[insertIdx - 1];
        bestSlots[insertIdx] = bestSlots[insertIdx - 1];
        insertIdx--;
      }
      bestDistSq[insertIdx] = score;
      bestSlots[insertIdx] = lamp;
    }

    for (let s = 0; s < LAMP_POOL_SIZE; s++) {
      const lamp = bestSlots[s];
      const pt = lampPool[s];
      if (!lamp) {
        pt.intensity = 0;
        continue;
      }
      const dist = Math.hypot(lamp.x - camX, lamp.z - camZ);
      const fade = lamp.explicitLit
        ? 1.0 - THREE.MathUtils.smoothstep(dist, 34, 48)
        : 1.0 - THREE.MathUtils.smoothstep(dist, 26, 38);
      pt.position.set(lamp.hoodX, lamp.hoodY, lamp.hoodZ);
      pt.color.setHex(0xffb25c);
      pt.intensity = 34 * fade;
    }
  }

  function setLampLit(idOrIndex, enabled) {
    const idx =
      typeof idOrIndex === 'number'
        ? idOrIndex
        : lamps.findIndex((l) => l.id === idOrIndex);
    if (idx < 0 || idx >= lamps.length) return false;

    const lamp = lamps[idx];
    const next = Boolean(enabled);
    lamp.isLit = next;
    lamp.explicitLit = next;
    return lamp.isLit;
  }

  function disposeLamps() {
    for (let i = 0; i < lampPool.length; i++) {
      scene.remove(lampPool[i]);
      lampPool[i].dispose();
    }
    lampPool.length = 0;
  }

  return {
    lamps,
    labelTargets,
    fastTravelTargets,
    setLampLit,
    updateNearbyLamps,
    disposeLamps,
  };
}

/**
 * Build static Rapier colliders for boundary walls upfront.
 */
export function buildPropColliders(propsData, RAPIER, physicsWorld) {
  if (!RAPIER || !physicsWorld) return;
  for (let i = 0; i < (propsData?.length ?? 0); i++) {
    const p = propsData[i];
    if (p.type !== 'boundaryWall') continue;
    const yaw = p.rotation[1] || 0;
    const body = physicsWorld.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(p.position[0], 0.9, p.position[2])
        .setRotation({ x: 0, y: Math.sin(yaw * 0.5), z: 0, w: Math.cos(yaw * 0.5) }),
    );
    physicsWorld.createCollider(RAPIER.ColliderDesc.cuboid(0.22, 0.9, 2.9), body);
  }
}

/**
 * Build per-chunk instanced props (split into structural always-visible props and detail LOD0 props)
 * plus any custom GLB-backed prop entries.
 */
export function buildChunkProps(
  chunkId,
  propsInChunk,
  shared,
  assetLoader,
  densityMultiplier,
  structuralParent,
  detailParent,
) {
  const meshes = [];
  const modelHandles = [];
  const scalableBatches = [];

  if (!propsInChunk || propsInChunk.length === 0) {
    return {
      updateDensity() {},
      dispose() {},
    };
  }

  const byType = new Map();
  for (let i = 0; i < propsInChunk.length; i++) {
    const p = propsInChunk[i];
    const targetGroup = STRUCTURAL_TYPES.has(p.type) ? structuralParent : detailParent;

    if (p.model && assetLoader) {
      modelHandles.push(
        assetLoader.attachModel(
          p.model,
          targetGroup,
          {
            position: p.position,
            rotation: p.rotation,
            scale: p.scale,
          },
          {
            name: `prop_model_${p.id}`,
            castShadow: false,
            receiveShadow: true,
            fallbackSize: [1.5, 1.5, 1.5],
          },
        ),
      );
      continue;
    }

    if (!byType.has(p.type)) byType.set(p.type, []);
    byType.get(p.type).push(p);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const structuralGeos = [];
  const staticGeosToDispose = [];

  // Lamp posts: bake poles into merged structural prop mesh, keep emissive heads instanced
  const lampsList = byType.get('lampPost');
  if (lampsList && lampsList.length > 0) {
    const headMesh = new THREE.InstancedMesh(shared.geometries.lampHead, shared.lampHeadMat, lampsList.length);
    headMesh.name = `chunk_${chunkId}_lamp_heads`;
    headMesh.frustumCulled = true;

    for (let i = 0; i < lampsList.length; i++) {
      const l = lampsList[i];
      const h = l.height || l.scale[1] || 5.2;
      const yaw = l.rotation[1] || 0;

      dummy.position.set(l.position[0], l.position[1] || 0, l.position[2]);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      const poleGeo = shared.geometries.lampPole.clone();
      poleGeo.applyMatrix4(dummy.matrix);
      structuralGeos.push(poleGeo);

      dummy.position.set(l.position[0], (l.position[1] || 0) + h, l.position[2]);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);

      color.setHex(0xffffff);
      headMesh.setColorAt(i, color);
    }

    headMesh.instanceMatrix.needsUpdate = true;
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    headMesh.computeBoundingBox();
    headMesh.computeBoundingSphere();

    structuralParent.add(headMesh);
    meshes.push(headMesh);
  }

  byType.forEach((list, type) => {
    if (type === 'lampPost' || list.length === 0) return;
    const geo = shared.geometries[type];
    if (!geo) return;

    const isStructural = STRUCTURAL_TYPES.has(type);
    if (isStructural) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        dummy.position.set(item.position[0], item.position[1] || 0, item.position[2]);
        dummy.rotation.set(item.rotation[0] || 0, item.rotation[1] || 0, item.rotation[2] || 0);
        dummy.scale.set(item.scale[0] || 1, item.scale[1] || 1, item.scale[2] || 1);
        dummy.updateMatrix();
        const cloned = geo.clone();
        cloned.applyMatrix4(dummy.matrix);
        structuralGeos.push(cloned);
      }
      return;
    }

    list.sort((a, b) => a.priority - b.priority);

    const mesh = new THREE.InstancedMesh(geo, shared.sharedPropMat, list.length);
    mesh.name = `chunk_${chunkId}_prop_${type}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;

    const hasColor = type === 'parkedCar';
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      dummy.position.set(item.position[0], item.position[1] || 0, item.position[2]);
      dummy.rotation.set(item.rotation[0] || 0, item.rotation[1] || 0, item.rotation[2] || 0);
      dummy.scale.set(item.scale[0] || 1, item.scale[1] || 1, item.scale[2] || 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (hasColor) {
        color.setHex(item.color ?? 0x5a6470);
        mesh.setColorAt(i, color);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingBox();
    mesh.computeBoundingSphere();

    let visibleCount = 0;
    for (let i = 0; i < list.length; i++) {
      if (list[i].priority <= densityMultiplier) visibleCount++;
    }
    mesh.count = visibleCount;
    scalableBatches.push({ mesh, list });

    detailParent.add(mesh);
    meshes.push(mesh);
  });

  if (structuralGeos.length > 0) {
    const mergedStructural = mergeGeometries(structuralGeos, false);
    for (let i = 0; i < structuralGeos.length; i++) structuralGeos[i].dispose();
    mergedStructural.computeBoundingBox();
    mergedStructural.computeBoundingSphere();

    const structuralMesh = new THREE.Mesh(mergedStructural, shared.sharedPropMat);
    structuralMesh.name = `chunk_${chunkId}_props_structural`;
    structuralMesh.castShadow = false;
    structuralMesh.receiveShadow = true;
    structuralMesh.frustumCulled = true;
    structuralParent.add(structuralMesh);
    staticGeosToDispose.push(mergedStructural);
  }

  function updateDensity(nextDensity) {
    for (let b = 0; b < scalableBatches.length; b++) {
      const batch = scalableBatches[b];
      let count = 0;
      for (let i = 0; i < batch.list.length; i++) {
        if (batch.list[i].priority <= nextDensity) count++;
      }
      batch.mesh.count = count;
    }
  }

  function dispose() {
    for (let i = 0; i < modelHandles.length; i++) {
      modelHandles[i].dispose();
    }
    for (let i = 0; i < staticGeosToDispose.length; i++) {
      staticGeosToDispose[i].dispose();
    }
    staticGeosToDispose.length = 0;
    for (let i = 0; i < meshes.length; i++) {
      meshes[i].dispose();
    }
    meshes.length = 0;
  }

  return {
    updateDensity,
    dispose,
  };
}
