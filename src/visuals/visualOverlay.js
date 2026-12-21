/**
 * Compact Visual Quality drawer (Low / Medium / High + Legacy A/B + Before/After telemetry)
 * and Low-FPS tier-drop toast. Positioned top-center so it never collides with the top-left
 * debug panel, top-right minimap, bottom-right phone UI, or left-half touch joystick.
 */

export function createVisualOverlay({ onSelectTier, onToggleLegacy }) {
  if (typeof document === 'undefined') {
    return {
      setActiveTier() {},
      updateStats() {},
      showLowFpsPrompt() {},
      dispose() {},
    };
  }

  const root = document.createElement('div');
  root.className = 'w13-visual-hud';

  const pillBtn = document.createElement('button');
  pillBtn.type = 'button';
  pillBtn.className = 'w13-visual-pill font-horror-ui';
  pillBtn.textContent = 'Visuals: Medium';

  const panel = document.createElement('div');
  panel.className = 'w13-visual-panel';
  panel.hidden = true;

  const tierRow = document.createElement('div');
  tierRow.className = 'w13-visual-row';

  const tierButtons = new Map();
  const tiers = [
    { id: 'low', label: 'Low' },
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
  ];

  const stopTouch = (e) => {
    e.stopPropagation();
  };

  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'w13-visual-tier-btn';
    btn.textContent = t.label;
    btn.dataset.tier = t.id;
    btn.addEventListener('pointerdown', stopTouch);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelectTier?.(t.id);
    });
    tierRow.appendChild(btn);
    tierButtons.set(t.id, btn);
  }

  const actionRow = document.createElement('div');
  actionRow.className = 'w13-visual-row w13-visual-row-actions';

  const legacyBtn = document.createElement('button');
  legacyBtn.type = 'button';
  legacyBtn.className = 'w13-visual-aux-btn';
  legacyBtn.textContent = 'A/B Legacy: Off';
  legacyBtn.addEventListener('pointerdown', stopTouch);
  legacyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggleLegacy?.();
  });

  const pinStatsBtn = document.createElement('button');
  pinStatsBtn.type = 'button';
  pinStatsBtn.className = 'w13-visual-aux-btn';
  pinStatsBtn.textContent = 'Pin Stats: Off';

  actionRow.appendChild(legacyBtn);
  actionRow.appendChild(pinStatsBtn);

  const statsBox = document.createElement('div');
  statsBox.className = 'w13-visual-stats';

  const beforeLine = document.createElement('div');
  beforeLine.className = 'w13-visual-stat-before';
  const afterLine = document.createElement('div');
  afterLine.className = 'w13-visual-stat-after';

  statsBox.appendChild(beforeLine);
  statsBox.appendChild(afterLine);

  // Separate compact pinned readout shown below pill only when pinned
  const pinnedBox = document.createElement('div');
  pinnedBox.className = 'w13-visual-pinned';
  pinnedBox.hidden = true;
  const pinnedBefore = document.createElement('div');
  pinnedBefore.className = 'w13-visual-stat-before';
  const pinnedAfter = document.createElement('div');
  pinnedAfter.className = 'w13-visual-stat-after';
  pinnedBox.appendChild(pinnedBefore);
  pinnedBox.appendChild(pinnedAfter);

  panel.appendChild(tierRow);
  panel.appendChild(actionRow);
  panel.appendChild(statsBox);

  root.appendChild(pillBtn);
  root.appendChild(panel);
  root.appendChild(pinnedBox);

  let isPinned = false;
  pinStatsBtn.addEventListener('pointerdown', stopTouch);
  pinStatsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    isPinned = !isPinned;
    pinStatsBtn.textContent = `Pin Stats: ${isPinned ? 'On' : 'Off'}`;
    pinStatsBtn.classList.toggle('is-active', isPinned);
    pinnedBox.hidden = !isPinned || !panel.hidden;
  });

  pillBtn.addEventListener('pointerdown', stopTouch);
  pillBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    pinnedBox.hidden = !isPinned || !panel.hidden;
  });

  panel.addEventListener('pointerdown', stopTouch);
  document.body.appendChild(root);

  let toastEl = null;

  function setActiveTier(tier, legacyVisuals = false) {
    pillBtn.textContent = legacyVisuals
      ? 'Visuals: Legacy'
      : `Visuals: ${tier.label}`;
    tierButtons.forEach((btn, id) => {
      btn.classList.toggle('is-active', !legacyVisuals && id === tier.id);
    });
    legacyBtn.textContent = `A/B Legacy: ${legacyVisuals ? 'On' : 'Off'}`;
    legacyBtn.classList.toggle('is-active', legacyVisuals);
  }

  function updateStats(info) {
    if (!panel.hidden) {
      beforeLine.textContent = info.beforeText;
      afterLine.textContent = info.afterText;
    } else if (isPinned) {
      pinnedBefore.textContent = info.beforeText;
      pinnedAfter.textContent = info.afterText;
    }
  }

  function showLowFpsPrompt({ suggestedTier, fps, accept, dismiss }) {
    if (toastEl) {
      toastEl.remove();
      toastEl = null;
    }
    const bar = document.createElement('div');
    bar.className = 'w13-fps-toast';
    bar.addEventListener('pointerdown', stopTouch);

    const msg = document.createElement('span');
    msg.textContent = `Low FPS (${fps}) — drop visuals to ${suggestedTier.label}?`;

    const yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.className = 'w13-fps-toast-accept';
    yesBtn.textContent = `Use ${suggestedTier.label}`;
    yesBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      accept?.();
      bar.remove();
      toastEl = null;
    });

    const noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.className = 'w13-fps-toast-dismiss';
    noBtn.textContent = 'Keep';
    noBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss?.();
      bar.remove();
      toastEl = null;
    });

    bar.appendChild(msg);
    bar.appendChild(yesBtn);
    bar.appendChild(noBtn);
    document.body.appendChild(bar);
    toastEl = bar;
  }

  function dispose() {
    if (toastEl) {
      toastEl.remove();
      toastEl = null;
    }
    root.remove();
  }

  return {
    setActiveTier,
    updateStats,
    showLowFpsPrompt,
    dispose,
  };
}
