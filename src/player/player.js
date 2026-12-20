import * as THREE from 'three';
import { EYE_HEIGHT } from '../world/config.js';

const PLAYER_RADIUS = 0.42;
const CAPSULE_HALF_HEIGHT = 0.48; // Total height = 2*0.48 + 2*0.42 = 1.80m
const CAPSULE_CENTER_Y = CAPSULE_HALF_HEIGHT + PLAYER_RADIUS; // 0.90m (feet at y = 0)
const EYE_OFFSET_FROM_CENTER = EYE_HEIGHT - CAPSULE_CENTER_Y; // 0.70m
const MOVE_SPEED = 5.2;
const GRAVITY = -18.0;
const MAX_FALL_SPEED = -20.0;
const MAX_PITCH = 1.35; // ~77 deg
const CONTROLLER_OFFSET = 0.02;
const AUTOSTEP_MAX_HEIGHT = 0.35;
const AUTOSTEP_MIN_WIDTH = 0.25;
const SNAP_TO_GROUND_DIST = 0.35;

function resolveSpawn(spawnConfig) {
  const FACING_YAW = {
    north: 0,
    'north-west': Math.PI / 4,
    west: Math.PI / 2,
    'south-west': (3 * Math.PI) / 4,
    south: Math.PI,
    'south-east': (-3 * Math.PI) / 4,
    east: -Math.PI / 2,
    'north-east': -Math.PI / 4,
  };
  const x = Array.isArray(spawnConfig?.position) ? spawnConfig.position[0] : (spawnConfig?.x ?? 0);
  const z = Array.isArray(spawnConfig?.position) ? spawnConfig.position[1] : (spawnConfig?.z ?? 0);
  const yaw =
    typeof spawnConfig?.yaw === 'number'
      ? spawnConfig.yaw
      : (FACING_YAW[spawnConfig?.facing] ?? 0);
  return { x, z, yaw };
}

export function createPlayer(camera, input, RAPIER, physicsWorld, spawnConfig = { position: [0, 0], facing: 'north' }) {
  camera.rotation.order = 'YXZ';

  const initial = resolveSpawn(spawnConfig);
  let yaw = initial.yaw;
  let pitch = -0.04;
  let verticalVelocity = 0;

  // Rapier kinematic character body + capsule collider
  const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
    initial.x,
    CAPSULE_CENTER_Y,
    initial.z,
  );
  const body = physicsWorld.createRigidBody(bodyDesc);
  const collider = physicsWorld.createCollider(
    RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, PLAYER_RADIUS),
    body,
  );

  const controller = physicsWorld.createCharacterController(CONTROLLER_OFFSET);
  controller.setUp({ x: 0, y: 1, z: 0 });
  controller.setSlideEnabled(true);
  controller.enableAutostep(AUTOSTEP_MAX_HEIGHT, AUTOSTEP_MIN_WIDTH, false);
  controller.enableSnapToGround(SNAP_TO_GROUND_DIST);

  // Subtle head bob state
  let bobPhase = 0;
  let bobAmp = 0;

  // Pre-allocated movement vectors (zero GC in loop)
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const desired = { x: 0, y: 0, z: 0 };
  const nextPos = { x: 0, y: 0, z: 0 };

  function syncCamera(bobY = 0, bobRoll = 0) {
    const t = body.translation();
    camera.position.set(t.x, t.y + EYE_OFFSET_FROM_CENTER + bobY, t.z);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.rotation.z = bobRoll;
  }

  function teleportTo(x, z, nextYaw) {
    verticalVelocity = 0;
    bobAmp = 0;
    if (typeof nextYaw === 'number') {
      yaw = nextYaw;
    }
    pitch = -0.04;
    const pos = { x, y: CAPSULE_CENTER_Y, z };
    body.setTranslation(pos, true);
    body.setNextKinematicTranslation(pos);
    physicsWorld.step();
    syncCamera(0, 0);
  }

  function getPosition() {
    const t = body.translation();
    return { x: t.x, z: t.z };
  }

  syncCamera(0, 0);

  function update(dt) {
    const look = input.consumeLookDelta();
    if (look.yaw !== 0 || look.pitch !== 0) {
      yaw += look.yaw;
      pitch = THREE.MathUtils.clamp(pitch + look.pitch, -MAX_PITCH, MAX_PITCH);
    }

    const move = input.getMoveInput();
    let moveRight = move.right;
    let moveForward = move.forward;
    const magSq = moveRight * moveRight + moveForward * moveForward;
    let moveFactor = 0;

    desired.x = 0;
    desired.z = 0;

    if (magSq > 1e-4) {
      let mag = Math.sqrt(magSq);
      if (mag > 1) {
        moveRight /= mag;
        moveForward /= mag;
        mag = 1;
      }
      moveFactor = mag;

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);

      forward.set(-sinYaw, 0, -cosYaw);
      right.set(cosYaw, 0, -sinYaw);

      const step = MOVE_SPEED * dt;
      desired.x = (forward.x * moveForward + right.x * moveRight) * step;
      desired.z = (forward.z * moveForward + right.z * moveRight) * step;
    }

    // Apply gravity so snap-to-ground and step-downs work seamlessly
    if (controller.computedGrounded() && verticalVelocity < 0) {
      verticalVelocity = -0.5;
    } else {
      verticalVelocity = Math.max(MAX_FALL_SPEED, verticalVelocity + GRAVITY * dt);
    }
    desired.y = verticalVelocity * dt;

    controller.computeColliderMovement(collider, desired);
    const corrected = controller.computedMovement();
    const cur = body.translation();

    nextPos.x = cur.x + corrected.x;
    nextPos.y = cur.y + corrected.y;
    nextPos.z = cur.z + corrected.z;
    body.setNextKinematicTranslation(nextPos);
    physicsWorld.step();

    const horizMoved = Math.hypot(corrected.x, corrected.z);
    const actualMoveFactor = dt > 1e-4
      ? Math.min(1, horizMoved / (MOVE_SPEED * dt)) * (moveFactor > 0 ? 1 : 0)
      : 0;
    if (actualMoveFactor > 0.05) {
      bobPhase += dt * (8.5 + 2.5 * actualMoveFactor);
    }

    const bobBlend = 1 - Math.exp(-10 * dt);
    bobAmp += (actualMoveFactor - bobAmp) * bobBlend;
    const bobY = Math.sin(bobPhase) * 0.045 * bobAmp;
    const bobRoll = Math.cos(bobPhase * 0.5) * 0.008 * bobAmp;

    syncCamera(bobY, bobRoll);
  }

  function getYaw() {
    return yaw;
  }

  function dispose() {
    physicsWorld.removeCharacterController(controller);
  }

  return {
    update,
    teleportTo,
    getPosition,
    getYaw,
    dispose,
  };
}
