import * as THREE from 'three';
import { BUDGET } from '../world/config.js';
import { visualBridge } from '../visuals/visualBridge.js';

export const DPR_STEPS = [1.5, 1.25, 1.0, 0.75, 0.5];

export function detectSoftwareGl() {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export function createRenderer(container) {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // Cap pixel ratio at BUDGET.maxPixelRatioMobile (1.5) and match an exact DPR button step
  const maxDeviceDpr = isSoftwareGl
    ? 1.0
    : Math.min(window.devicePixelRatio || 1, BUDGET.maxPixelRatioMobile);

  let activePixelRatio =
    DPR_STEPS.find((step) => step <= maxDeviceDpr + 0.001) ?? 0.5;

  renderer.setPixelRatio(activePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  // Minimal shadow map support (only flashlight on Medium/High at night; 0 shadow cost otherwise)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.touchAction = 'none';

  container.appendChild(renderer.domElement);

  // Route main Ward 13 scene frames through lightweight post-processing & visual animation bridge.
  // Non-main scenes (such as /fx test page) and offscreen render-target calls bypass untouched.
  const rawRender = renderer.render.bind(renderer);
  renderer.render = function ward13WrappedRender(scene, camera) {
    if (
      scene &&
      scene.userData &&
      scene.userData.__ward13MainScene === true &&
      renderer.getRenderTarget() === null
    ) {
      visualBridge.renderMainScene(scene, camera);
      return;
    }
    rawRender(scene, camera);
  };

  function setPixelRatioStep(dpr) {
    activePixelRatio = Math.min(dpr, BUDGET.maxPixelRatioMobile);
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    visualBridge.onResize();
  }

  function setTierDprCap(cap) {
    const clamped = Math.min(maxDeviceDpr, cap, BUDGET.maxPixelRatioMobile);
    const matched = DPR_STEPS.find((step) => step <= clamped + 0.001) ?? 0.5;
    setPixelRatioStep(matched);
    return activePixelRatio;
  }

  function getPixelRatioStep() {
    return activePixelRatio;
  }

  function resize(camera) {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    visualBridge.onResize();
  }

  const controller = {
    renderer,
    isSoftwareGl,
    setPixelRatioStep,
    setTierDprCap,
    getPixelRatioStep,
    resize,
  };

  visualBridge.registerRenderer(controller, rawRender);

  return controller;
}
