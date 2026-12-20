import * as THREE from 'three';
import { BUDGET } from '../world/config.js';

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
  renderer.toneMappingExposure = 1.05;

  // Cap pixel ratio at BUDGET.maxPixelRatioMobile (1.5) and match an exact DPR button step
  const cappedDeviceDpr = isSoftwareGl
    ? 1
    : Math.min(window.devicePixelRatio || 1, BUDGET.maxPixelRatioMobile);
  let activePixelRatio =
    DPR_STEPS.find((step) => step <= cappedDeviceDpr + 0.001) ?? 0.5;

  renderer.setPixelRatio(activePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  // No real-time shadows from flashlight initially
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.touchAction = 'none';

  container.appendChild(renderer.domElement);

  function setPixelRatioStep(dpr) {
    activePixelRatio = dpr;
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  function getPixelRatioStep() {
    return activePixelRatio;
  }

  function resize(camera) {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
  }

  return {
    renderer,
    isSoftwareGl,
    setPixelRatioStep,
    getPixelRatioStep,
    resize,
  };
}
