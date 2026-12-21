import { VISUAL_CONFIG } from '../world/config.js';

const STORAGE_KEY = 'ward13_visual_quality_tier';
const TIER_ORDER = ['low', 'medium', 'high'];

export function createQualityController({
  getRendererCtrl,
  getWorld,
  getEnvironment,
  getFlashlight,
  getPostProcess,
  onTierChange = null,
  onLowFpsSuggest = null,
}) {
  const saved = (() => {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      return v && VISUAL_CONFIG.qualityTiers[v] ? v : null;
    } catch {
      return null;
    }
  })();

  let activeTierId = saved || VISUAL_CONFIG.defaultQualityTier || 'medium';
  let legacyVisuals = false;

  let smoothFps = 60;
  let lowFpsAccumulator = 0;
  let suggestCooldown = 0;
  let suggestionDismissed = false;

  const beforeSnapshot = {
    fps: VISUAL_CONFIG.baseline.fps,
    triangles: VISUAL_CONFIG.baseline.triangles,
    drawCalls: VISUAL_CONFIG.baseline.drawCalls,
    source: 'baseline',
  };

  const comparisonResult = {
    tierId: activeTierId,
    tierLabel: 'Medium',
    legacyVisuals: false,
    beforeText: '',
    afterText: '',
    afterFps: 60,
    afterTris: 0,
    afterDc: 0,
  };

  function getTierConfig(id = activeTierId) {
    return VISUAL_CONFIG.qualityTiers[id] || VISUAL_CONFIG.qualityTiers.medium;
  }

  function syncFlashlightShadows(tier) {
    const fl = getFlashlight?.();
    const env = getEnvironment?.();
    if (!fl) return;
    const allowByTier = Boolean(tier.flashlightShadows && !legacyVisuals);
    if (typeof fl.setTierShadowsAllowed === 'function') {
      fl.setTierShadowsAllowed(allowByTier);
    }
    if (env && typeof fl.setShadowsEnabled === 'function') {
      const envState = env.getState();
      fl.setShadowsEnabled(Boolean(envState.allowShadows && allowByTier));
    }
  }

  function applyTier(id, { persist = true } = {}) {
    if (!VISUAL_CONFIG.qualityTiers[id]) return getTierConfig();
    activeTierId = id;
    const tier = getTierConfig(id);

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, id);
      } catch {
        // Ignore storage errors in restricted WebViews
      }
    }

    const rendererCtrl = getRendererCtrl?.();
    const world = getWorld?.();
    const environment = getEnvironment?.();
    const postProcess = getPostProcess?.();

    if (rendererCtrl && typeof rendererCtrl.setTierDprCap === 'function') {
      rendererCtrl.setTierDprCap(tier.maxDpr);
    }
    if (environment && typeof environment.setVisualTier === 'function') {
      environment.setVisualTier(tier);
    }
    if (world && typeof world.setVisualTier === 'function') {
      world.setVisualTier(tier);
    }
    if (postProcess && typeof postProcess.setVisualTier === 'function') {
      postProcess.setVisualTier(tier);
    }
    syncFlashlightShadows(tier);

    lowFpsAccumulator = 0;
    suggestionDismissed = false;

    if (typeof onTierChange === 'function') {
      onTierChange(tier, legacyVisuals);
    }
    return tier;
  }

  function syncAllSubsystems() {
    applyTier(activeTierId, { persist: false });
    if (legacyVisuals) {
      setLegacyVisuals(true);
    }
  }

  function dropOneTier() {
    const idx = TIER_ORDER.indexOf(activeTierId);
    if (idx <= 0) return null;
    return applyTier(TIER_ORDER[idx - 1]);
  }

  function setLegacyVisuals(enabled) {
    legacyVisuals = Boolean(enabled);
    const environment = getEnvironment?.();
    const world = getWorld?.();
    const postProcess = getPostProcess?.();

    if (environment && typeof environment.setLegacyMode === 'function') {
      environment.setLegacyMode(legacyVisuals);
    }
    if (world && typeof world.setLegacyMode === 'function') {
      world.setLegacyMode(legacyVisuals);
    }
    if (postProcess && typeof postProcess.setLegacyMode === 'function') {
      postProcess.setLegacyMode(legacyVisuals);
    }
    syncFlashlightShadows(getTierConfig());

    if (typeof onTierChange === 'function') {
      onTierChange(getTierConfig(), legacyVisuals);
    }
    return legacyVisuals;
  }

  function tick(dt, currentStats = null) {
    if (dt <= 0 || dt > 0.5) return;
    const instFps = 1 / dt;
    smoothFps = smoothFps * 0.92 + instFps * 0.08;

    if (legacyVisuals && currentStats) {
      beforeSnapshot.fps = Math.round(smoothFps);
      beforeSnapshot.triangles = currentStats.sceneTriangles ?? beforeSnapshot.triangles;
      beforeSnapshot.drawCalls = currentStats.sceneDrawCalls ?? beforeSnapshot.drawCalls;
      beforeSnapshot.source = 'live-legacy';
    }

    const cfg = VISUAL_CONFIG.lowFpsAssist;
    if (!cfg.enabled) return;

    if (suggestCooldown > 0) {
      suggestCooldown -= dt;
      return;
    }

    const idx = TIER_ORDER.indexOf(activeTierId);
    if (idx <= 0 || suggestionDismissed || legacyVisuals) {
      lowFpsAccumulator = 0;
      return;
    }

    if (smoothFps < cfg.thresholdFps) {
      lowFpsAccumulator += dt;
      if (lowFpsAccumulator >= cfg.holdSeconds) {
        lowFpsAccumulator = 0;
        suggestCooldown = cfg.cooldownSeconds;
        const suggestedTierId = TIER_ORDER[idx - 1];
        if (typeof onLowFpsSuggest === 'function') {
          onLowFpsSuggest({
            currentTier: getTierConfig(activeTierId),
            suggestedTier: getTierConfig(suggestedTierId),
            fps: Math.round(smoothFps),
            accept: () => applyTier(suggestedTierId),
            dismiss: () => {
              suggestionDismissed = true;
            },
          });
        }
      }
    } else {
      lowFpsAccumulator = Math.max(0, lowFpsAccumulator - dt * 0.5);
    }
  }

  function formatComparison(liveRenderStats) {
    const afterFps = Math.round(smoothFps);
    const afterTris = liveRenderStats?.sceneTriangles ?? 0;
    const afterDc = liveRenderStats?.totalDrawCalls ?? liveRenderStats?.sceneDrawCalls ?? 0;
    const trisK = (n) => `${(n / 1000).toFixed(1)}k`;
    const tier = getTierConfig();

    comparisonResult.tierId = activeTierId;
    comparisonResult.tierLabel = legacyVisuals ? 'Legacy' : tier.label;
    comparisonResult.legacyVisuals = legacyVisuals;
    comparisonResult.beforeText = `Before: ${beforeSnapshot.fps} FPS | ${trisK(beforeSnapshot.triangles)} tris | ${beforeSnapshot.drawCalls} DC`;
    comparisonResult.afterText = `After (${comparisonResult.tierLabel}): ${afterFps} FPS | ${trisK(afterTris)} tris | ${afterDc} DC`;
    comparisonResult.afterFps = afterFps;
    comparisonResult.afterTris = afterTris;
    comparisonResult.afterDc = afterDc;
    return comparisonResult;
  }

  return {
    TIER_ORDER,
    getTierConfig,
    getTierId: () => activeTierId,
    applyTier,
    syncAllSubsystems,
    dropOneTier,
    setLegacyVisuals,
    isLegacyVisuals: () => legacyVisuals,
    tick,
    formatComparison,
  };
}
