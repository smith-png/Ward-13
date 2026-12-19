import * as THREE from 'three';

const EYE_HEIGHT = 1.7;
const PLAYER_RADIUS = 0.45;
const MOVE_SPEED = 5.2;
const WORLD_LIMIT = 98.5;
const MAX_PITCH = 1.35; // ~77 deg
const TOUCH_LOOK_SENS = 0.0045;
const MOUSE_LOOK_SENS = 0.0032;

export function createPlayer(camera, domElement) {
  camera.rotation.order = 'YXZ';
  camera.position.set(0, EYE_HEIGHT, 0);

  let posX = 0;
  let posZ = 0;
  let yaw = 0;
  let pitch = -0.04;

  // Input states
  const keys = Object.create(null);
  let joyX = 0;
  let joyY = 0;

  // Mobile right-half touch look state
  let lookTouchId = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  // Desktop mouse drag-to-look state
  let mouseDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Subtle head bob state
  let bobPhase = 0;
  let bobAmp = 0;

  // Pre-allocated movement vectors (zero GC in loop)
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();

  function onKeyDown(e) {
    keys[e.code] = true;
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  function onTouchStart(e) {
    if (e.target && e.target.closest && e.target.closest('[data-ui-interactive]')) {
      return;
    }
    const halfWidth = window.innerWidth * 0.5;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (lookTouchId === null && t.clientX >= halfWidth) {
        lookTouchId = t.identifier;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;
        break;
      }
    }
  }

  function onTouchMove(e) {
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lastTouchX;
        const dy = t.clientY - lastTouchY;
        lastTouchX = t.clientX;
        lastTouchY = t.clientY;

        yaw -= dx * TOUCH_LOOK_SENS;
        pitch = THREE.MathUtils.clamp(
          pitch - dy * TOUCH_LOOK_SENS,
          -MAX_PITCH,
          MAX_PITCH,
        );
        e.preventDefault();
        break;
      }
    }
  }

  function onTouchEnd(e) {
    if (lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === lookTouchId) {
        lookTouchId = null;
        break;
      }
    }
  }

  function onPointerDown(e) {
    if (e.pointerType !== 'mouse') return;
    if (e.target !== domElement) return;
    mouseDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }

  function onPointerMove(e) {
    if (e.pointerType !== 'mouse') return;
    if (document.pointerLockElement === domElement) {
      yaw -= e.movementX * MOUSE_LOOK_SENS;
      pitch = THREE.MathUtils.clamp(
        pitch - e.movementY * MOUSE_LOOK_SENS,
        -MAX_PITCH,
        MAX_PITCH,
      );
      return;
    }
    if (!mouseDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    yaw -= dx * MOUSE_LOOK_SENS;
    pitch = THREE.MathUtils.clamp(
      pitch - dy * MOUSE_LOOK_SENS,
      -MAX_PITCH,
      MAX_PITCH,
    );
  }

  function onPointerUp(e) {
    if (e.pointerType === 'mouse') {
      mouseDragging = false;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: false });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  function setJoystickInput(nx, ny) {
    joyX = nx;
    joyY = ny;
  }

  function resolveCollisions(colliders) {
    if (posX < -WORLD_LIMIT) posX = -WORLD_LIMIT;
    else if (posX > WORLD_LIMIT) posX = WORLD_LIMIT;
    if (posZ < -WORLD_LIMIT) posZ = -WORLD_LIMIT;
    else if (posZ > WORLD_LIMIT) posZ = WORLD_LIMIT;

    const rSq = PLAYER_RADIUS * PLAYER_RADIUS;

    for (let i = 0; i < colliders.length; i++) {
      const box = colliders[i];
      const closestX = posX < box.minX ? box.minX : posX > box.maxX ? box.maxX : posX;
      const closestZ = posZ < box.minZ ? box.minZ : posZ > box.maxZ ? box.maxZ : posZ;

      const dx = posX - closestX;
      const dz = posZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < rSq) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = PLAYER_RADIUS - dist;
          posX += (dx / dist) * overlap;
          posZ += (dz / dist) * overlap;
        } else {
          // Center inside AABB: push out along shallowest axis
          const leftPen = posX - box.minX;
          const rightPen = box.maxX - posX;
          const topPen = posZ - box.minZ;
          const bottomPen = box.maxZ - posZ;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) posX = box.minX - PLAYER_RADIUS;
          else if (minPen === rightPen) posX = box.maxX + PLAYER_RADIUS;
          else if (minPen === topPen) posZ = box.minZ - PLAYER_RADIUS;
          else posZ = box.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }

  function update(dt, colliders) {
    let moveRight = joyX;
    let moveForward = joyY;

    if (keys.KeyW || keys.ArrowUp) moveForward += 1;
    if (keys.KeyS || keys.ArrowDown) moveForward -= 1;
    if (keys.KeyD || keys.ArrowRight) moveRight += 1;
    if (keys.KeyA || keys.ArrowLeft) moveRight -= 1;

    const magSq = moveRight * moveRight + moveForward * moveForward;
    let moveFactor = 0;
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
      posX += (forward.x * moveForward + right.x * moveRight) * step;
      posZ += (forward.z * moveForward + right.z * moveRight) * step;

      resolveCollisions(colliders);
      bobPhase += dt * (8.5 + 2.5 * moveFactor);
    }

    const bobBlend = 1 - Math.exp(-10 * dt);
    bobAmp += (moveFactor - bobAmp) * bobBlend;
    const bobY = Math.sin(bobPhase) * 0.045 * bobAmp;
    const bobRoll = Math.cos(bobPhase * 0.5) * 0.008 * bobAmp;

    camera.position.set(posX, EYE_HEIGHT + bobY, posZ);
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.rotation.z = bobRoll;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    domElement.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
  }

  return {
    setJoystickInput,
    update,
    dispose,
  };
}
