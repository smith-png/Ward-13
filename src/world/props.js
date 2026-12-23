import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, isWorkingLampId } from './config.js';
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
    vertexColors: true,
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
      const isWorking = isWorkingLampId(p.id);
      lamps.push({
        id: p.id,
        x: p.position[0],
        z: p.position[2],
        height,
        yaw,
        hoodX: p.position[0] + Math.sin(yaw) * 0.62,
        hoodY: (p.position[1] || 0) + height - 0.14,
        hoodZ: p.position[2] + Math.cos(yaw) * 0.62,
        isWorking,
        isLit: isWorking,
        explicitLit: isWorking,
        light: null,
      });
    }
  }

  // Fixed pool of 3 reusable SpotLights moved to nearest working lamps (only slot 0 casts shadows)
  const LAMP_POOL_SIZE = 3;
  const LAMP_SPOT_COLOR = 0xdce8ff;
  const LAMP_SPOT_RANGE = 22;
  const LAMP_SPOT_ANGLE = Math.PI / 3; // 60 degrees
  const LAMP_SPOT_PENUMBRA = 0.6;
  const LAMP_SPOT_DECAY = 1.5;
  const LAMP_SPOT_INTENSITY = 55;
  const LAMP_RANGE_SQ = 46 * 46;
  const FADE_SPEED = 4.0;

  const spotPool = [];
  const slots = [];
  for (let i = 0; i < LAMP_POOL_SIZE; i++) {
    const spot = new THREE.SpotLight(
      LAMP_SPOT_COLOR,
      0,
      LAMP_SPOT_RANGE,
      LAMP_SPOT_ANGLE,
      LAMP_SPOT_PENUMBRA,
      LAMP_SPOT_DECAY,
    );
    spot.castShadow = i === 0;
    if (i === 0) {
      spot.shadow.mapSize.set(512, 512);
      spot.shadow.camera.near = 0.6;
      spot.shadow.camera.far = LAMP_SPOT_RANGE;
      spot.shadow.bias = -0.0006;
      spot.shadow.normalBias = 0.04;
    }
    spot.visible = true;
    scene.add(spot);
    scene.add(spot.target);
    spotPool.push(spot);
    slots.push({ lamp: null, targetLamp: null, weight: 0 });
  }

  const desired = new Array(LAMP_POOL_SIZE);
  const desiredDistSq = new Float64Array(LAMP_POOL_SIZE);
  const assignedDesired = new Uint8Array(LAMP_POOL_SIZE);
  const assignedSlots = new Uint8Array(LAMP_POOL_SIZE);
  let hasInitialized = false;
  let lastCamX = 0;
  let lastCamZ = 0;

  function placeSpotAtLamp(spot, lamp) {
    spot.position.set(lamp.hoodX, lamp.hoodY, lamp.hoodZ);
    spot.target.position.set(
      lamp.hoodX + Math.sin(lamp.yaw) * 0.05,
      Math.max(0, lamp.hoodY - 5.0),
      lamp.hoodZ + Math.cos(lamp.yaw) * 0.05,
    );
    spot.target.updateMatrixWorld();
  }

  function updateNearbyLamps(camX, camZ, isNight, dt = 0.016) {
    spotPool[0].castShadow = Boolean(isNight && lamps.length > 0);
    if (!isNight || lamps.length === 0) {
      for (let i = 0; i < LAMP_POOL_SIZE; i++) {
        spotPool[i].intensity = 0;
        slots[i].lamp = null;
        slots[i].targetLamp = null;
        slots[i].weight = 0;
      }
      hasInitialized = false;
      return;
    }

    const stepDt = THREE.MathUtils.clamp(Number(dt) || 0.016, 0.001, 0.1);
    const snap =
      !hasInitialized || Math.hypot(camX - lastCamX, camZ - lastCamZ) > 25;
    hasInitialized = true;
    lastCamX = camX;
    lastCamZ = camZ;

    for (let s = 0; s < LAMP_POOL_SIZE; s++) {
      desired[s] = null;
      desiredDistSq[s] = Infinity;
    }

    for (let i = 0; i < lamps.length; i++) {
      const lamp = lamps[i];
      if (!lamp.isLit) continue;
      const dx = lamp.x - camX;
      const dz = lamp.z - camZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > LAMP_RANGE_SQ) continue;
      if (dSq >= desiredDistSq[LAMP_POOL_SIZE - 1]) continue;

      let insertIdx = LAMP_POOL_SIZE - 1;
      while (insertIdx > 0 && dSq < desiredDistSq[insertIdx - 1]) {
        desiredDistSq[insertIdx] = desiredDistSq[insertIdx - 1];
        desired[insertIdx] = desired[insertIdx - 1];
        insertIdx--;
      }
      desiredDistSq[insertIdx] = dSq;
      desired[insertIdx] = lamp;
    }

    if (snap) {
      for (let s = 0; s < LAMP_POOL_SIZE; s++) {
        slots[s].lamp = desired[s];
        slots[s].targetLamp = desired[s];
        slots[s].weight = desired[s] ? 1 : 0;
        if (desired[s]) placeSpotAtLamp(spotPool[s], desired[s]);
      }
    } else {
      for (let s = 0; s < LAMP_POOL_SIZE; s++) {
        assignedDesired[s] = 0;
        assignedSlots[s] = 0;
        slots[s].targetLamp = null;
      }

      // Slot 0 (shadow-caster) uses 6 m hysteresis before swapping away from a top-3 lamp
      const currentShadowLamp = slots[0].lamp;
      let keepSlot0Idx = -1;
      if (currentShadowLamp && desired[0]) {
        for (let k = 0; k < LAMP_POOL_SIZE; k++) {
          if (desired[k] === currentShadowLamp) {
            const curDist = Math.hypot(currentShadowLamp.x - camX, currentShadowLamp.z - camZ);
            const bestDist = Math.sqrt(desiredDistSq[0]);
            if (curDist - bestDist < 6.0) {
              keepSlot0Idx = k;
            }
            break;
          }
        }
      }

      if (keepSlot0Idx >= 0) {
        slots[0].targetLamp = desired[keepSlot0Idx];
        assignedDesired[keepSlot0Idx] = 1;
        assignedSlots[0] = 1;
      } else if (desired[0]) {
        slots[0].targetLamp = desired[0];
        assignedDesired[0] = 1;
        assignedSlots[0] = 1;
      }

      // If slot 0 is about to steal a lamp currently held by slot s > 0, defer changing slot s
      // until slot 0 finishes fading out its old lamp so the target lamp never dips to 0.
      const deferOldOwnerOfDesired0 =
        slots[0].targetLamp &&
        slots[0].lamp !== slots[0].targetLamp &&
        slots[0].lamp !== null;

      // Keep remaining desired lamps in their existing non-shadow slots where possible
      for (let s = 1; s < LAMP_POOL_SIZE; s++) {
        const cur = slots[s].lamp;
        if (!cur) continue;
        if (deferOldOwnerOfDesired0 && cur === slots[0].targetLamp) {
          slots[s].targetLamp = cur;
          assignedSlots[s] = 1;
          continue;
        }
        for (let k = 0; k < LAMP_POOL_SIZE; k++) {
          if (!assignedDesired[k] && desired[k] === cur) {
            slots[s].targetLamp = cur;
            assignedDesired[k] = 1;
            assignedSlots[s] = 1;
            break;
          }
        }
      }

      // Fill any leftover slots with leftover desired lamps
      for (let s = 0; s < LAMP_POOL_SIZE; s++) {
        if (assignedSlots[s]) continue;
        for (let k = 0; k < LAMP_POOL_SIZE; k++) {
          if (!assignedDesired[k] && desired[k]) {
            slots[s].targetLamp = desired[k];
            assignedDesired[k] = 1;
            assignedSlots[s] = 1;
            break;
          }
        }
      }

      // Fade out old lamp before moving spot, then fade in target lamp
      for (let s = 0; s < LAMP_POOL_SIZE; s++) {
        const slot = slots[s];
        if (slot.lamp !== slot.targetLamp) {
          if (slot.lamp) {
            slot.weight = Math.max(0, slot.weight - FADE_SPEED * stepDt);
          } else {
            slot.weight = 0;
          }
          if (slot.weight <= 0.001) {
            slot.lamp = slot.targetLamp;
            slot.weight = 0;
            if (slot.lamp) placeSpotAtLamp(spotPool[s], slot.lamp);
          }
        } else if (slot.lamp) {
          slot.weight = Math.min(1, slot.weight + FADE_SPEED * stepDt);
        } else {
          slot.weight = 0;
        }
      }
    }

    for (let s = 0; s < LAMP_POOL_SIZE; s++) {
      const slot = slots[s];
      const spot = spotPool[s];
      if (!slot.lamp || slot.weight <= 0.001) {
        spot.intensity = 0;
        continue;
      }
      // Crossfade down smoothly if slot 0 is actively fading up onto the same lamp
      let handoffScale = 1.0;
      if (s > 0 && slots[0].lamp === slot.lamp) {
        handoffScale = Math.max(0, 1.0 - slots[0].weight);
      }
      const dist = Math.hypot(slot.lamp.x - camX, slot.lamp.z - camZ);
      const distFade = 1.0 - THREE.MathUtils.smoothstep(dist, 24, 44);
      spot.intensity = LAMP_SPOT_INTENSITY * distFade * slot.weight * handoffScale;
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
    for (let i = 0; i < spotPool.length; i++) {
      scene.remove(spotPool[i]);
      scene.remove(spotPool[i].target);
      spotPool[i].dispose();
    }
    spotPool.length = 0;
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
 * Render all standard (non-model) campus props globally via 1 merged structural mesh +
 * 1 InstancedMesh per prop type (plus 1 global lamp-head InstancedMesh) so the entire
 * campus renders in <= 8 prop draw calls instead of ~35 per-chunk draw calls.
 */
export function createCampusProps(worldData, scene, shared) {
  const group = new THREE.Group();
  group.name = 'ward13_campus_props';
  scene.add(group);

  const propsData = Array.isArray(worldData.props) ? worldData.props : [];
  const byType = new Map();
  for (let i = 0; i < propsData.length; i++) {
    const p = propsData[i];
    if (p.model) continue;
    if (!byType.has(p.type)) byType.set(p.type, []);
    byType.get(p.type).push(p);
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const disposables = [];
  const scalableBatches = [];
  const structuralGeos = [];

  const lampsList = byType.get('lampPost');
  if (lampsList && lampsList.length > 0) {
    const headGeo = shared.geometries.lampHead.clone();
    const litArray = new Float32Array(lampsList.length);
    for (let i = 0; i < lampsList.length; i++) {
      litArray[i] = isWorkingLampId(lampsList[i].id) ? 1.0 : 0.0;
    }
    headGeo.setAttribute('aW13LampLit', new THREE.InstancedBufferAttribute(litArray, 1));
    disposables.push(headGeo);

    const headMesh = new THREE.InstancedMesh(headGeo, shared.lampHeadMat, lampsList.length);
    headMesh.name = 'campus_lamp_heads';
    headMesh.frustumCulled = true;

    for (let i = 0; i < lampsList.length; i++) {
      const l = lampsList[i];
      const h = l.height || l.scale?.[1] || 5.2;
      const yaw = l.rotation?.[1] || 0;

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

    group.add(headMesh);
    disposables.push(headMesh);
  }

  byType.forEach((list, type) => {
    if (type === 'lampPost' || list.length === 0) return;
    const geo = shared.geometries[type];
    if (!geo) return;

    if (STRUCTURAL_TYPES.has(type)) {
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        dummy.position.set(item.position[0], item.position[1] || 0, item.position[2]);
        dummy.rotation.set(item.rotation?.[0] || 0, item.rotation?.[1] || 0, item.rotation?.[2] || 0);
        dummy.scale.set(item.scale?.[0] || 1, item.scale?.[1] || 1, item.scale?.[2] || 1);
        dummy.updateMatrix();
        const cloned = geo.clone();
        cloned.applyMatrix4(dummy.matrix);
        structuralGeos.push(cloned);
      }
      return;
    }

    list.sort((a, b) => (a.priority ?? 0.5) - (b.priority ?? 0.5));

    const mesh = new THREE.InstancedMesh(geo, shared.sharedPropMat, list.length);
    mesh.name = `campus_prop_${type}`;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;

    const hasColor = type === 'parkedCar';
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      dummy.position.set(item.position[0], item.position[1] || 0, item.position[2]);
      dummy.rotation.set(item.rotation?.[0] || 0, item.rotation?.[1] || 0, item.rotation?.[2] || 0);
      dummy.scale.set(item.scale?.[0] || 1, item.scale?.[1] || 1, item.scale?.[2] || 1);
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

    group.add(mesh);
    disposables.push(mesh);
    scalableBatches.push({ mesh, list });
  });

  if (structuralGeos.length > 0) {
    const mergedStructural = mergeGeometries(structuralGeos, false);
    for (let i = 0; i < structuralGeos.length; i++) structuralGeos[i].dispose();
    mergedStructural.computeBoundingBox();
    mergedStructural.computeBoundingSphere();

    const structuralMesh = new THREE.Mesh(mergedStructural, shared.sharedPropMat);
    structuralMesh.name = 'campus_props_structural';
    structuralMesh.castShadow = false;
    structuralMesh.receiveShadow = true;
    structuralMesh.frustumCulled = true;
    group.add(structuralMesh);
    disposables.push(mergedStructural);
  }

  function setDensity(nextDensity) {
    const clamped = Math.max(0.1, Math.min(1.0, nextDensity));
    for (let b = 0; b < scalableBatches.length; b++) {
      const batch = scalableBatches[b];
      let count = 0;
      for (let i = 0; i < batch.list.length; i++) {
        if ((batch.list[i].priority ?? 0.5) <= clamped) count++;
      }
      batch.mesh.count = count;
      batch.mesh.visible = count > 0;
    }
  }

  function dispose() {
    scene.remove(group);
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  }

  return {
    setDensity,
    dispose,
  };
}

/**
 * Chunk prop hook retained only for optional custom GLB prop overrides (p.model);
 * standard props are rendered globally via createCampusProps().
 */
export function buildChunkProps(
  _chunkId,
  propsInChunk,
  _shared,
  assetLoader,
  densityMultiplier,
  structuralParent,
  detailParent,
) {
  const modelHandles = [];
  if (Array.isArray(propsInChunk) && assetLoader) {
    for (let i = 0; i < propsInChunk.length; i++) {
      const p = propsInChunk[i];
      if (!p.model || p.priority > densityMultiplier) continue;
      const targetGroup = STRUCTURAL_TYPES.has(p.type) ? structuralParent : detailParent;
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
