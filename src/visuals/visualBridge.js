import { VISUAL_CONFIG } from '../world/config.js';
import { createPostProcessor } from './postProcess.js';
import { createQualityController } from './qualityController.js';
import { createVisualOverlay } from './visualOverlay.js';

/**
 * Runtime visual coordinator connecting renderer, environment, world, flashlight,
 * post-processing, quality tiers, and the Before/After HUD without modifying
 * gameplay, controls, phone UI, minimap, or joystick code.
 */
function createVisualBridge() {
  let rendererCtrl = null;
  let renderer = null;
  let rawRender = null;
  let environment = null;
  let world = null;
  let flashlight = null;
  let postProcess = null;
  let overlay = null;

  let elapsed = 0;
  let lastFrameMs = 0;
  let lastOverlayUpdateMs = 0;

  const qualityCtrl = createQualityController({
    getRendererCtrl: () => rendererCtrl,
    getWorld: () => world,
    getEnvironment: () => environment,
    getFlashlight: () => flashlight,
    getPostProcess: () => postProcess,
    onTierChange: (tier, legacy) => {
      overlay?.setActiveTier(tier, legacy);
    },
    onLowFpsSuggest: (suggestion) => {
      overlay?.showLowFpsPrompt(suggestion);
    },
  });

  function ensureOverlay() {
    if (overlay || typeof document === 'undefined') return;
    overlay = createVisualOverlay({
      onSelectTier: (tierId) => {
        if (qualityCtrl.isLegacyVisuals()) {
          qualityCtrl.setLegacyVisuals(false);
        }
        qualityCtrl.applyTier(tierId);
      },
      onToggleLegacy: () => {
        qualityCtrl.setLegacyVisuals(!qualityCtrl.isLegacyVisuals());
      },
    });
    overlay.setActiveTier(qualityCtrl.getTierConfig(), qualityCtrl.isLegacyVisuals());
  }

  function ensurePostProcess() {
    if (postProcess || !renderer || !rawRender) return;
    postProcess = createPostProcessor(renderer, rawRender);
    postProcess.setVisualTier(qualityCtrl.getTierConfig());
    postProcess.setLegacyMode(qualityCtrl.isLegacyVisuals());
    if (environment) {
      postProcess.setEnvironmentMode(environment.getState().isNight);
    }
  }

  function syncModeFromEnvironment(envSync) {
    const isNight = Boolean(envSync?.isNight);
    if (flashlight && typeof flashlight.setEnvironmentMode === 'function') {
      flashlight.setEnvironmentMode(isNight);
    }
    if (flashlight && typeof flashlight.setFogEnabled === 'function') {
      flashlight.setFogEnabled(envSync?.fogEnabled !== false);
    }
    if (postProcess) {
      postProcess.setEnvironmentMode(isNight);
    }
    const tier = qualityCtrl.getTierConfig();
    if (flashlight && typeof flashlight.setTierShadowsAllowed === 'function') {
      flashlight.setTierShadowsAllowed(Boolean(tier.flashlightShadows && !qualityCtrl.isLegacyVisuals()));
    }
  }

  function registerRenderer(ctrl, rawRenderFn) {
    rendererCtrl = ctrl;
    renderer = ctrl.renderer;
    rawRender = rawRenderFn;
    // Apply tier DPR cap right away (still respects BUDGET.maxPixelRatioMobile)
    const tier = qualityCtrl.getTierConfig();
    if (typeof ctrl.setTierDprCap === 'function') {
      ctrl.setTierDprCap(tier.maxDpr);
    }
  }

  function registerEnvironment(env) {
    environment = env;
    ensureOverlay();
    qualityCtrl.syncAllSubsystems();
    syncModeFromEnvironment(env.getState());
  }

  function registerWorld(w) {
    world = w;
    qualityCtrl.syncAllSubsystems();
  }

  function registerFlashlight(fl) {
    flashlight = fl;
    if (environment) {
      syncModeFromEnvironment(environment.getState());
    }
  }

  function onEnvironmentApply(envSync) {
    syncModeFromEnvironment(envSync);
  }

  function onResize() {
    if (postProcess) {
      postProcess.resize();
    }
  }

  function setPresenceProximity(value) {
    if (postProcess) {
      postProcess.setPresenceProximity(value);
    }
  }

  function renderMainScene(scene, camera) {
    ensurePostProcess();
    ensureOverlay();

    const now = performance.now();
    const rawDt = lastFrameMs > 0 ? (now - lastFrameMs) * 0.001 : 0.016;
    const isFreshFrame = rawDt >= 0.001;
    if (isFreshFrame) {
      lastFrameMs = now;
    }
    const dt = isFreshFrame ? Math.min(rawDt, 0.1) : 0;

    if (dt > 0) {
      elapsed += dt;
      const dpr = rendererCtrl ? rendererCtrl.getPixelRatioStep() : 1;
      if (environment && typeof environment.update === 'function') {
        environment.update(elapsed, camera, flashlight, dpr);
      }
      if (world && typeof world.updateVisuals === 'function') {
        world.updateVisuals(elapsed, camera);
      }
    }

    // Optional unseen-presence proximity hook (Stage 6 or external callers)
    const sceneProximity =
      typeof scene.userData?.presenceProximity === 'number'
        ? scene.userData.presenceProximity
        : typeof window !== 'undefined' && typeof window.__ward13PresenceProximity === 'number'
          ? window.__ward13PresenceProximity
          : null;
    if (sceneProximity !== null && postProcess) {
      postProcess.setPresenceProximity(sceneProximity);
    }

    const stats = postProcess
      ? postProcess.render(scene, camera, elapsed)
      : (() => {
          rawRender(scene, camera);
          return {
            sceneDrawCalls: renderer.info.render.calls,
            sceneTriangles: renderer.info.render.triangles,
            postPasses: 0,
            totalDrawCalls: renderer.info.render.calls,
          };
        })();

    if (dt > 0) {
      qualityCtrl.tick(dt, stats);
      if (now - lastOverlayUpdateMs > 250) {
        lastOverlayUpdateMs = now;
        overlay?.updateStats(qualityCtrl.formatComparison(stats));
      }
    }
  }

  function dispose() {
    postProcess?.dispose();
    postProcess = null;
    overlay?.dispose();
    overlay = null;
    environment = null;
    world = null;
    flashlight = null;
  }

  // Expose lightweight runtime tuning / Stage 6 presence hook on window
  if (typeof window !== 'undefined') {
    window.__ward13Visuals = {
      config: VISUAL_CONFIG,
      setTier: (id) => qualityCtrl.applyTier(id),
      getTier: () => qualityCtrl.getTierId(),
      setLegacyMode: (on) => qualityCtrl.setLegacyVisuals(on),
      setPresenceProximity,
      getStats: () =>
        postProcess ? qualityCtrl.formatComparison(postProcess.getRenderStats()) : null,
    };
  }

  return {
    registerRenderer,
    registerEnvironment,
    registerWorld,
    registerFlashlight,
    onEnvironmentApply,
    onResize,
    setPresenceProximity,
    renderMainScene,
    qualityCtrl,
    dispose,
  };
}

export const visualBridge = createVisualBridge();
