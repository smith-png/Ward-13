import nipplejs from 'nipplejs';

const BASE_TOUCH_LOOK_SENS = 0.0045;
const MOUSE_LOOK_SENS = 0.0032;

const UI_TARGET_SELECTOR = '[data-ui-interactive], button, input, select, textarea, a';

export function createInput(domElement, overlayContainer, initialOptions = {}) {
  const keys = Object.create(null);

  let joyX = 0;
  let joyY = 0;
  let stickActive = false;

  let pendingYaw = 0;
  let pendingPitch = 0;

  let controlsEnabled = Boolean(initialOptions.enabled);
  let lookSensitivity = Number.isFinite(initialOptions.lookSensitivity)
    ? Math.max(0.3, Math.min(2.5, initialOptions.lookSensitivity))
    : 1.0;
  let stickSize = Number.isFinite(initialOptions.stickSize)
    ? Math.max(80, Math.min(180, Math.round(initialOptions.stickSize)))
    : 120;
  let deadZone = Number.isFinite(initialOptions.deadZone)
    ? Math.max(0, Math.min(0.35, initialOptions.deadZone))
    : 0.1;

  // Pre-allocated return objects (zero per-frame allocations)
  const moveOutput = { right: 0, forward: 0 };
  const lookOutput = { yaw: 0, pitch: 0 };

  // Mobile right-half touch look state tracked by pointerId
  let lookPointerId = null;
  let lastTouchX = 0;
  let lastTouchY = 0;

  // Desktop mouse drag-to-look state
  let mouseDragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  // Left-half dynamic nipplejs zone (sits above canvas z-0, below HUD z-10 & title z-20)
  const moveZone = document.createElement('div');
  moveZone.className = 'ward-move-zone fixed top-0 bottom-0 left-0 z-[4] w-1/2';
  moveZone.style.pointerEvents = controlsEnabled ? 'auto' : 'none';
  overlayContainer.appendChild(moveZone);

  let nippleManager = null;

  function handleStickStart() {
    stickActive = true;
    joyX = 0;
    joyY = 0;
  }

  function handleStickMove(_evt, data) {
    if (!controlsEnabled || !data || !data.vector) {
      joyX = 0;
      joyY = 0;
      return;
    }
    const rawX = data.vector.x;
    const rawY = data.vector.y;
    const mag = Math.hypot(rawX, rawY);

    if (mag <= deadZone || deadZone >= 0.99) {
      joyX = 0;
      joyY = 0;
      return;
    }

    const clampedMag = mag > 1 ? 1 : mag;
    const scaledMag = (clampedMag - deadZone) / (1 - deadZone);
    const ratio = scaledMag / mag;
    joyX = rawX * ratio;
    joyY = rawY * ratio;
  }

  function handleStickEnd() {
    stickActive = false;
    joyX = 0;
    joyY = 0;
  }

  function destroyNippleManager() {
    if (nippleManager) {
      nippleManager.off('start', handleStickStart);
      nippleManager.off('move', handleStickMove);
      nippleManager.off('end', handleStickEnd);
      nippleManager.off('removed', handleStickEnd);
      nippleManager.destroy();
      nippleManager = null;
    }
    stickActive = false;
    joyX = 0;
    joyY = 0;
  }

  function createNippleManager() {
    destroyNippleManager();
    nippleManager = nipplejs.create({
      zone: moveZone,
      mode: 'dynamic',
      size: stickSize,
      threshold: 0.05,
      fadeTime: 120,
      multitouch: false,
      maxNumberOfNipples: 1,
      dynamicPage: true,
      shape: 'circle',
      color: 'rgba(203, 213, 225, 0.5)',
    });
    nippleManager.on('start', handleStickStart);
    nippleManager.on('move', handleStickMove);
    nippleManager.on('end', handleStickEnd);
    nippleManager.on('removed', handleStickEnd);
  }

  createNippleManager();

  function isInteractiveTarget(target) {
    return Boolean(target && target.closest && target.closest(UI_TARGET_SELECTOR));
  }

  function onKeyDown(e) {
    keys[e.code] = true;
  }

  function onKeyUp(e) {
    keys[e.code] = false;
  }

  function onPointerDown(e) {
    if (!controlsEnabled) {
      if (e.target === moveZone || moveZone.contains(e.target)) {
        e.stopPropagation();
      }
      return;
    }
    if (isInteractiveTarget(e.target)) return;

    if (e.pointerType === 'mouse') {
      if (e.target === moveZone || moveZone.contains(e.target)) {
        e.stopPropagation();
        mouseDragging = true;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;
        return;
      }
      if (e.target !== domElement) return;
      mouseDragging = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      return;
    }

    // Touch / pen look on the right half of the screen (tracked strictly by pointerId)
    if (lookPointerId === null && e.clientX >= window.innerWidth * 0.5) {
      lookPointerId = e.pointerId;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
    }
  }

  function onPointerMove(e) {
    if (!controlsEnabled) return;

    if (e.pointerType === 'mouse') {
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
      return;
    }

    if (lookPointerId !== null && e.pointerId === lookPointerId) {
      const dx = e.clientX - lastTouchX;
      const dy = e.clientY - lastTouchY;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;

      const sens = BASE_TOUCH_LOOK_SENS * lookSensitivity;
      pendingYaw -= dx * sens;
      pendingPitch -= dy * sens;
    }
  }

  function onPointerUpOrCancel(e) {
    if (e.pointerType === 'mouse') {
      mouseDragging = false;
      return;
    }
    if (lookPointerId !== null && e.pointerId === lookPointerId) {
      lookPointerId = null;
    }
  }

  // Prevent browser scroll, pull-to-refresh, or pinch-zoom during active gameplay outside UI controls
  function onTouchMoveGuard(e) {
    if (!controlsEnabled) return;
    if (isInteractiveTarget(e.target)) return;
    e.preventDefault();
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  function resetAll() {
    joyX = 0;
    joyY = 0;
    lookPointerId = null;
    mouseDragging = false;
    pendingYaw = 0;
    pendingPitch = 0;
    for (const k in keys) {
      keys[k] = false;
    }
    if (stickActive) {
      createNippleManager();
    }
  }

  function onWindowBlur() {
    resetAll();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      resetAll();
    }
  }

  function onOrientationOrResize() {
    joyX = 0;
    joyY = 0;
    lookPointerId = null;
    mouseDragging = false;
    if (stickActive) {
      createNippleManager();
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointerdown', onPointerDown, true);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUpOrCancel);
  window.addEventListener('pointercancel', onPointerUpOrCancel);
  window.addEventListener('touchmove', onTouchMoveGuard, { passive: false });
  window.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onWindowBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('orientationchange', onOrientationOrResize);
  window.addEventListener('resize', onOrientationOrResize);

  function setControlsEnabled(enabled) {
    controlsEnabled = Boolean(enabled);
    moveZone.style.pointerEvents = controlsEnabled ? 'auto' : 'none';
    if (!controlsEnabled) {
      resetAll();
    }
  }

  function setLookSensitivity(val) {
    lookSensitivity = Math.max(0.3, Math.min(2.5, Number(val) || 1.0));
    return lookSensitivity;
  }

  function setStickSize(px) {
    const nextSize = Math.max(80, Math.min(180, Math.round(Number(px) || 120)));
    if (nextSize !== stickSize) {
      stickSize = nextSize;
      createNippleManager();
    }
    return stickSize;
  }

  function setDeadZone(val) {
    const parsed = Number(val);
    deadZone = Number.isFinite(parsed) ? Math.max(0, Math.min(0.35, parsed)) : 0.1;
    return deadZone;
  }

  function getMoveInput() {
    let right = joyX;
    let forward = joyY;

    if (controlsEnabled) {
      if (keys.KeyW || keys.ArrowUp) forward += 1;
      if (keys.KeyS || keys.ArrowDown) forward -= 1;
      if (keys.KeyD || keys.ArrowRight) right += 1;
      if (keys.KeyA || keys.ArrowLeft) right -= 1;
    }

    moveOutput.right = right;
    moveOutput.forward = forward;
    return moveOutput;
  }

  function consumeLookDelta() {
    lookOutput.yaw = pendingYaw;
    lookOutput.pitch = pendingPitch;
    pendingYaw = 0;
    pendingPitch = 0;
    return lookOutput;
  }

  function resetLookDelta() {
    pendingYaw = 0;
    pendingPitch = 0;
  }

  function dispose() {
    destroyNippleManager();
    moveZone.remove();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUpOrCancel);
    window.removeEventListener('pointercancel', onPointerUpOrCancel);
    window.removeEventListener('touchmove', onTouchMoveGuard);
    window.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('orientationchange', onOrientationOrResize);
    window.removeEventListener('resize', onOrientationOrResize);
  }

  return {
    getMoveInput,
    consumeLookDelta,
    resetLookDelta,
    resetAll,
    setControlsEnabled,
    setLookSensitivity,
    setStickSize,
    setDeadZone,
    dispose,
  };
}
