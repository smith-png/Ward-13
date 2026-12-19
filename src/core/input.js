const TOUCH_LOOK_SENS = 0.0045;
const MOUSE_LOOK_SENS = 0.0032;

export function createInput(domElement) {
  const keys = Object.create(null);
  let joyX = 0;
  let joyY = 0;

  let pendingYaw = 0;
  let pendingPitch = 0;

  // Mobile right-half touch look state
  let lookTouchId = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  // Desktop mouse drag-to-look state
  let mouseDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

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

        pendingYaw -= dx * TOUCH_LOOK_SENS;
        pendingPitch -= dy * TOUCH_LOOK_SENS;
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
      pendingYaw -= e.movementX * MOUSE_LOOK_SENS;
      pendingPitch -= e.movementY * MOUSE_LOOK_SENS;
      return;
    }
    if (!mouseDragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    pendingYaw -= dx * MOUSE_LOOK_SENS;
    pendingPitch -= dy * MOUSE_LOOK_SENS;
  }

  function onPointerUp(e) {
    if (e.pointerType === 'mouse') {
      mouseDragging = false;
    }
  }

  function onContextMenu(e) {
    e.preventDefault();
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
  window.addEventListener('contextmenu', onContextMenu);

  function setJoystickInput(nx, ny) {
    joyX = nx;
    joyY = ny;
  }

  function getMoveInput() {
    let right = joyX;
    let forward = joyY;

    if (keys.KeyW || keys.ArrowUp) forward += 1;
    if (keys.KeyS || keys.ArrowDown) forward -= 1;
    if (keys.KeyD || keys.ArrowRight) right += 1;
    if (keys.KeyA || keys.ArrowLeft) right -= 1;

    return { right, forward };
  }

  function consumeLookDelta() {
    const yaw = pendingYaw;
    const pitch = pendingPitch;
    pendingYaw = 0;
    pendingPitch = 0;
    return { yaw, pitch };
  }

  function resetLookDelta() {
    pendingYaw = 0;
    pendingPitch = 0;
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
    window.removeEventListener('contextmenu', onContextMenu);
  }

  return {
    setJoystickInput,
    getMoveInput,
    consumeLookDelta,
    resetLookDelta,
    dispose,
  };
}
