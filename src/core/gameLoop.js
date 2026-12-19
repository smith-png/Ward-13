import * as THREE from 'three';

export function createGameLoop({ renderer, isSoftwareGl, onFrame }) {
  let frameId = 0;
  let running = false;
  let contextLost = false;
  const clock = new THREE.Clock();

  function afterDraw(cb) {
    const gl = renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (!running || contextLost) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function scheduleNext() {
    if (!running || contextLost) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  function tick() {
    if (!running || contextLost) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    const elapsed = clock.elapsedTime;
    onFrame(dt, elapsed);
    scheduleNext();
  }

  function onContextLost(e) {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
  }

  function onContextRestored() {
    contextLost = false;
    clock.start();
    scheduleNext();
  }

  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  function start() {
    if (running) return;
    running = true;
    clock.start();
    tick();
  }

  function resetDelta() {
    clock.getDelta();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
  }

  function dispose() {
    stop();
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
  }

  return {
    start,
    resetDelta,
    stop,
    dispose,
  };
}
