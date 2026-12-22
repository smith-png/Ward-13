import * as THREE from 'three';
import { BUDGET } from '../world/config.js';

export function createUI(container, handlers) {
  const {
    initialEnvState,
    initialClockState,
    initialQualityState,
    initialPhoneSize = 100,
    initialLookSensitivity = 1.0,
    initialStickSize = 120,
    initialDeadZone = 0.1,
    initialPixelRatio,
    initialAutoQuality,
    initialShowLabels,
    initialVisibilityMarkers,
    initialMinimapVisible = true,
    initialMinimapLabels = true,
    initialShadowsEnabled = true,
    dprOptions,
    fastTravelTargets,
    labelTargets,
    onToggleMode,
    onToggleFog,
    onFogDensityChange,
    onFogBrightnessChange,
    onFlashlightStrengthChange,
    onSunStrengthChange,
    onToggleShowLabels,
    onToggleVisibilityMarkers,
    onToggleMinimap,
    onToggleMinimapLabels,
    onFastTravel,
    onToggleGameMode,
    onSetGameTime,
    onToggleSimulateSignal,
    onDrainFlashlight,
    onUnlockPlaceholderClue,
    onPhoneSizeChange,
    onLookSensitivityChange,
    onStickSizeChange,
    onDeadZoneChange,
    onTogglePhone,
    onToggleShadows,
    onSelectPixelRatio,
    onToggleAutoQuality,
    onSelectQualityMode,
    onToggleFlashlight,
    onStart,
  } = handlers;

  // Projected 2D label layer (above 3D canvas, behind HUD controls)
  const labelLayer = document.createElement('div');
  labelLayer.className = 'pointer-events-none fixed inset-0 z-[5] hidden overflow-hidden';
  container.appendChild(labelLayer);

  const labelItems = [];
  const projVec = new THREE.Vector3();
  const camPos = new THREE.Vector3();

  for (let i = 0; i < (labelTargets?.length ?? 0); i++) {
    const t = labelTargets[i];
    const el = document.createElement('div');
    el.className = t.isGate
      ? 'absolute top-0 left-0 whitespace-nowrap rounded border border-amber-400/50 bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 shadow'
      : 'absolute top-0 left-0 whitespace-nowrap rounded border border-white/20 bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-medium text-slate-100 shadow';
    el.textContent = t.label;
    el.style.display = 'none';
    labelLayer.appendChild(el);
    labelItems.push({ target: t, el, visible: false });
  }

  let labelsEnabled = Boolean(initialShowLabels);
  let hasStarted = false;

  const root = document.createElement('div');
  root.className =
    'pointer-events-none fixed inset-0 z-10 hidden flex-col justify-between pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:p-4';

  // Top bar: Left gear + debug panel | Right quick Day / Foggy Night switch
  const topBar = document.createElement('div');
  topBar.className = 'flex items-start justify-between gap-2';

  const topLeftWrap = document.createElement('div');
  topLeftWrap.className = 'flex flex-col items-start gap-2';

  const gearBtnRow = document.createElement('div');
  gearBtnRow.className = 'flex items-center gap-2';

  const gearBtn = document.createElement('button');
  gearBtn.type = 'button';
  gearBtn.setAttribute('data-ui-interactive', 'true');
  gearBtn.setAttribute('aria-label', 'Toggle debug panel');
  gearBtn.setAttribute('aria-expanded', 'false');
  gearBtn.className =
    'pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#070b18]/65 text-slate-200 active:bg-slate-800/85';
  gearBtn.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';

  // Compact toggleable debug overlay badge (FPS, Draw Calls, Triangles, Active Chunks)
  let debugOverlayVisible = true;
  const debugOverlay = document.createElement('div');
  debugOverlay.className =
    'pointer-events-none flex flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg border border-white/25 bg-[#070b18]/85 px-3 py-1.5 font-mono text-[14px] leading-tight font-bold tabular-nums text-slate-100 shadow-lg sm:text-[15px]';
  const ovFps = document.createElement('span');
  ovFps.className = 'font-bold text-emerald-400';
  ovFps.textContent = '-- FPS';
  const ovCalls = document.createElement('span');
  ovCalls.className = 'font-bold text-slate-200';
  ovCalls.textContent = `DC --/${BUDGET.maxDrawCalls}`;
  const ovTris = document.createElement('span');
  ovTris.className = 'font-bold text-slate-200';
  ovTris.textContent = `Tri --/${Math.round(BUDGET.maxTriangles / 1000)}k`;
  const ovChunks = document.createElement('span');
  ovChunks.className = 'font-bold text-sky-300';
  ovChunks.textContent = 'Chk --/--';
  debugOverlay.append(ovFps, ovCalls, ovTris, ovChunks);

  gearBtnRow.append(gearBtn, debugOverlay);

  const debugPanel = document.createElement('div');
  debugPanel.setAttribute('data-ui-interactive', 'true');
  debugPanel.className =
    'pointer-events-auto hidden max-h-[68vh] w-[268px] overflow-y-auto rounded-lg border border-white/15 bg-[#070b18]/88 p-2.5 text-xs text-slate-100 shadow-lg';

  gearBtn.addEventListener('click', () => {
    const isHidden = debugPanel.classList.toggle('hidden');
    gearBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  topLeftWrap.append(gearBtnRow, debugPanel);

  // Top-right Day / Foggy Night toggle button (positioned clear of the top-right minimap)
  let minimapVisible = Boolean(initialMinimapVisible);
  const modeQuickBtn = document.createElement('button');
  modeQuickBtn.type = 'button';
  modeQuickBtn.setAttribute('data-ui-interactive', 'true');

  function syncModeQuickOffset() {
    modeQuickBtn.style.marginRight = minimapVisible
      ? 'calc(clamp(110px, 14vmin, 150px) + 0.65rem)'
      : '0px';
  }
  syncModeQuickOffset();

  topBar.append(topLeftWrap, modeQuickBtn);

  // --- Debug Panel Rows ---

  // 1. FPS + Budget metrics row
  const fpsRow = document.createElement('div');
  fpsRow.className = 'mb-2 flex flex-col gap-1 border-b border-white/10 pb-1.5';

  const fpsTopLine = document.createElement('div');
  fpsTopLine.className = 'flex items-center justify-between gap-3';
  const fpsTitle = document.createElement('span');
  fpsTitle.className = 'font-medium text-slate-300';
  fpsTitle.textContent = 'FPS';

  const fpsMetrics = document.createElement('div');
  fpsMetrics.className = 'flex items-baseline gap-1.5 font-mono tabular-nums';

  const fpsValue = document.createElement('span');
  fpsValue.className = 'text-sm font-semibold text-emerald-400';
  fpsValue.textContent = '--';

  const fpsAvgValue = document.createElement('span');
  fpsAvgValue.className = 'text-[11px] text-slate-400';
  fpsAvgValue.textContent = '5s: --';

  fpsMetrics.append(fpsValue, fpsAvgValue);
  fpsTopLine.append(fpsTitle, fpsMetrics);

  const budgetLine = document.createElement('div');
  budgetLine.className = 'flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-300';
  const panelCallsVal = document.createElement('span');
  panelCallsVal.textContent = `DC: --/${BUDGET.maxDrawCalls}`;
  const panelTrisVal = document.createElement('span');
  panelTrisVal.textContent = `Tris: --/${Math.round(BUDGET.maxTriangles / 1000)}k`;
  const panelChunksVal = document.createElement('span');
  panelChunksVal.textContent = 'Chk: --/--';
  budgetLine.append(panelCallsVal, panelTrisVal, panelChunksVal);

  fpsRow.append(fpsTopLine, budgetLine);
  debugPanel.appendChild(fpsRow);

  // 2. Mode row inside debug panel (synced with top-right button)
  const modeRow = document.createElement('div');
  modeRow.className = 'mb-2 flex items-center justify-between gap-2';
  const modeLabel = document.createElement('span');
  modeLabel.className = 'text-slate-300';
  modeLabel.textContent = 'Time';
  const modeDebugBtn = document.createElement('button');
  modeDebugBtn.type = 'button';
  modeRow.append(modeLabel, modeDebugBtn);
  debugPanel.appendChild(modeRow);

  function renderModeButtons(envState) {
    const isNight = envState.mode === 'night';
    const text = isNight ? 'Foggy Night' : 'Day';
    modeQuickBtn.textContent = text;
    modeQuickBtn.className = isNight
      ? 'pointer-events-auto flex min-h-[36px] items-center rounded-lg border border-indigo-400/50 bg-[#0b1224]/80 px-3 font-mono text-[11px] font-semibold text-indigo-100 shadow active:bg-slate-800'
      : 'pointer-events-auto flex min-h-[36px] items-center rounded-lg border border-sky-300/60 bg-slate-900/75 px-3 font-mono text-[11px] font-semibold text-sky-100 shadow active:bg-slate-800';

    modeDebugBtn.textContent = text;
    modeDebugBtn.className = isNight
      ? 'h-7 min-w-[96px] rounded border border-indigo-400/50 bg-indigo-500/20 px-2 font-mono text-[11px] font-semibold text-indigo-100 active:bg-indigo-500/30'
      : 'h-7 min-w-[96px] rounded border border-sky-400/50 bg-sky-500/20 px-2 font-mono text-[11px] font-semibold text-sky-100 active:bg-sky-500/30';
  }

  // 2b. Fog: On/Off toggle inside gear panel (persisted in localStorage "ward13.fogEnabled")
  const fogRow = document.createElement('div');
  fogRow.className = 'mb-2 flex items-center justify-between gap-2';
  const fogLabel = document.createElement('span');
  fogLabel.className = 'text-slate-300';
  fogLabel.textContent = 'Fog';
  const fogBtn = document.createElement('button');
  fogBtn.type = 'button';
  fogBtn.setAttribute('data-fog-toggle', 'true');

  function renderFogBtn(enabled) {
    const isOn = enabled !== false;
    fogBtn.textContent = isOn ? 'Fog: On' : 'Fog: Off';
    fogBtn.className = isOn
      ? 'h-7 min-w-[78px] rounded border border-emerald-400/60 bg-emerald-500/20 px-2 font-mono text-[11px] font-semibold text-emerald-200 active:bg-emerald-500/30'
      : 'h-7 min-w-[78px] rounded border border-white/15 bg-slate-900 px-2 font-mono text-[11px] font-semibold text-slate-300 active:bg-slate-700';
  }

  renderFogBtn(initialEnvState.fogEnabled !== false);
  fogBtn.addEventListener('click', () => {
    if (typeof onToggleFog === 'function') {
      const envState = onToggleFog();
      syncEnvState(envState);
    }
  });
  fogRow.append(fogLabel, fogBtn);
  debugPanel.appendChild(fogRow);

  // 3. Show labels toggle
  const labelsRow = document.createElement('div');
  labelsRow.className = 'mb-2 flex items-center justify-between gap-2';
  const labelsText = document.createElement('span');
  labelsText.className = 'text-slate-300';
  labelsText.textContent = 'Show labels';
  const labelsBtn = document.createElement('button');
  labelsBtn.type = 'button';

  function renderToggleBtn(btn, enabled, activeColor = 'emerald') {
    btn.textContent = enabled ? 'ON' : 'OFF';
    if (!enabled) {
      btn.className =
        'h-7 min-w-[64px] rounded border border-white/15 bg-slate-900 px-2 font-mono text-[11px] font-semibold text-slate-300 active:bg-slate-700';
    } else if (activeColor === 'amber') {
      btn.className =
        'h-7 min-w-[64px] rounded border border-amber-400/50 bg-amber-500/20 px-2 font-mono text-[11px] font-semibold text-amber-200 active:bg-amber-500/30';
    } else {
      btn.className =
        'h-7 min-w-[64px] rounded border border-emerald-400/60 bg-emerald-500/20 px-2 font-mono text-[11px] font-semibold text-emerald-200 active:bg-emerald-500/30';
    }
  }

  renderToggleBtn(labelsBtn, labelsEnabled);
  labelsBtn.addEventListener('click', () => {
    labelsEnabled = onToggleShowLabels();
    renderToggleBtn(labelsBtn, labelsEnabled);
    lastLabelUpdate = 0;
    if (!labelsEnabled) {
      for (let i = 0; i < labelItems.length; i++) {
        if (labelItems[i].visible) {
          labelItems[i].el.style.display = 'none';
          labelItems[i].visible = false;
        }
      }
    }
  });
  labelsRow.append(labelsText, labelsBtn);
  debugPanel.appendChild(labelsRow);

  // 4. Visibility markers toggle
  const markersRow = document.createElement('div');
  markersRow.className = 'mb-2 flex items-center justify-between gap-2';
  const markersText = document.createElement('span');
  markersText.className = 'text-slate-300';
  markersText.textContent = 'Visibility poles';
  const markersBtn = document.createElement('button');
  markersBtn.type = 'button';
  renderToggleBtn(markersBtn, Boolean(initialVisibilityMarkers), 'amber');
  markersBtn.addEventListener('click', () => {
    const enabled = onToggleVisibilityMarkers();
    renderToggleBtn(markersBtn, enabled, 'amber');
  });
  markersRow.append(markersText, markersBtn);
  debugPanel.appendChild(markersRow);

  // 5. Fast travel dropdown
  const travelRow = document.createElement('div');
  travelRow.className = 'mb-2 flex flex-col gap-1 border-t border-white/10 pt-2';
  const travelLabel = document.createElement('label');
  travelLabel.className = 'text-[11px] text-slate-300';
  travelLabel.textContent = 'Fast travel (testing)';

  const travelSelect = document.createElement('select');
  travelSelect.className =
    'h-8 w-full rounded border border-white/15 bg-slate-900 px-1.5 text-[11px] text-slate-100';
  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = 'Jump to building / ground / gate...';
  travelSelect.appendChild(defaultOpt);

  for (let i = 0; i < (fastTravelTargets?.length ?? 0); i++) {
    const item = fastTravelTargets[i];
    const opt = document.createElement('option');
    opt.value = item.id;
    opt.textContent = `[${item.category}] ${item.label}`;
    travelSelect.appendChild(opt);
  }

  travelSelect.addEventListener('change', () => {
    const selectedId = travelSelect.value;
    if (!selectedId) return;
    const target = fastTravelTargets.find((t) => t.id === selectedId);
    if (target && onFastTravel) {
      onFastTravel(target);
    }
  });
  travelRow.append(travelLabel, travelSelect);
  debugPanel.appendChild(travelRow);

  // 6. Position readout & Copy button
  const posRow = document.createElement('div');
  posRow.className = 'mb-2 flex items-center justify-between gap-2';
  const posReadout = document.createElement('span');
  posReadout.className = 'font-mono text-[11px] tabular-nums text-slate-300';
  posReadout.textContent = 'x: --, z: --';

  const copyPosBtn = document.createElement('button');
  copyPosBtn.type = 'button';
  copyPosBtn.className =
    'h-7 rounded border border-white/15 bg-slate-900 px-2 font-mono text-[11px] font-semibold text-slate-200 active:bg-slate-700';
  copyPosBtn.textContent = 'Copy pos';

  let lastCoordText = '0.0, 0.0';
  let copyTimer = 0;

  copyPosBtn.addEventListener('click', () => {
    const textToCopy = lastCoordText;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore fallback failure
      }
      ta.remove();
    }
    copyPosBtn.textContent = 'Copied!';
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyPosBtn.textContent = 'Copy pos';
    }, 1200);
  });

  posRow.append(posReadout, copyPosBtn);
  debugPanel.appendChild(posRow);

  // 7. Sliders (Fog density, Fog brightness, Flashlight strength, Sun strength)
  const slidersBox = document.createElement('div');
  slidersBox.className = 'mb-2 flex flex-col gap-1.5 border-t border-white/10 pt-2';

  function createSliderRow(label, min, max, step, initialVal, formatFn, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'flex flex-col gap-0.5';

    const head = document.createElement('div');
    head.className = 'flex items-center justify-between text-[11px]';
    const title = document.createElement('span');
    title.className = 'text-slate-300';
    title.textContent = label;
    const valEl = document.createElement('span');
    valEl.className = 'font-mono tabular-nums text-slate-200';
    valEl.textContent = formatFn(initialVal);
    head.append(title, valEl);

    const inputEl = document.createElement('input');
    inputEl.type = 'range';
    inputEl.min = String(min);
    inputEl.max = String(max);
    inputEl.step = String(step);
    inputEl.value = String(initialVal);
    inputEl.className = 'h-4 w-full accent-sky-400';

    inputEl.addEventListener('input', () => {
      const next = onChange(parseFloat(inputEl.value));
      valEl.textContent = formatFn(next);
    });

    wrap.append(head, inputEl);
    slidersBox.appendChild(wrap);

    return {
      setValue(v) {
        inputEl.value = String(v);
        valEl.textContent = formatFn(v);
      },
    };
  }

  const fogDensityCtrl = createSliderRow(
    'Fog density',
    0,
    0.2,
    0.001,
    initialEnvState.fogDensity,
    (v) => v.toFixed(3),
    (v) => onFogDensityChange(v),
  );

  const fogBrightCtrl = createSliderRow(
    'Fog brightness',
    0.15,
    2.0,
    0.05,
    initialEnvState.fogBrightness,
    (v) => v.toFixed(2),
    (v) => onFogBrightnessChange(v),
  );

  const flashlightStrengthCtrl = createSliderRow(
    'Flashlight (night)',
    0.2,
    2.5,
    0.05,
    initialEnvState.flashlightStrength,
    (v) => `${v.toFixed(2)}x`,
    (v) => onFlashlightStrengthChange(v),
  );

  const sunStrengthCtrl = createSliderRow(
    'Sun (day)',
    0,
    3.0,
    0.05,
    initialEnvState.sunStrength,
    (v) => `${v.toFixed(2)}x`,
    (v) => onSunStrengthChange(v),
  );

  debugPanel.appendChild(slidersBox);

  // Sync mode toggles
  function handleModeToggle() {
    const envState = onToggleMode();
    syncEnvState(envState);
  }
  modeQuickBtn.addEventListener('click', handleModeToggle);
  modeDebugBtn.addEventListener('click', handleModeToggle);

  function syncEnvState(envState) {
    renderModeButtons(envState);
    renderFogBtn(envState.fogEnabled !== false);
    fogDensityCtrl.setValue(envState.fogDensity);
    fogBrightCtrl.setValue(envState.fogBrightness);
    flashlightStrengthCtrl.setValue(envState.flashlightStrength);
    sunStrengthCtrl.setValue(envState.sunStrength);
  }
  renderModeButtons(initialEnvState);

  // 8. Shadows toggle
  const shadowRow = document.createElement('div');
  shadowRow.className = 'mb-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2';
  const shadowLabel = document.createElement('span');
  shadowLabel.className = 'text-slate-300';
  shadowLabel.textContent = 'Shadows (night)';

  const shadowBtn = document.createElement('button');
  shadowBtn.type = 'button';
  renderToggleBtn(shadowBtn, Boolean(initialShadowsEnabled), 'amber');
  shadowBtn.addEventListener('click', () => {
    const enabled = onToggleShadows();
    renderToggleBtn(shadowBtn, enabled, 'amber');
  });

  shadowRow.append(shadowLabel, shadowBtn);
  debugPanel.appendChild(shadowRow);

  // 9. Pixel ratio row
  const prRow = document.createElement('div');
  prRow.className = 'mb-2 flex items-center justify-between gap-2';
  const prLabel = document.createElement('span');
  prLabel.className = 'text-slate-300';
  prLabel.textContent = 'DPR';

  const prButtonsWrap = document.createElement('div');
  prButtonsWrap.className = 'flex flex-wrap items-center justify-end gap-1';

  const prButtons = new Map();

  function setActivePixelRatio(activeValue) {
    prButtons.forEach((btn, val) => {
      const isActive = Math.abs(val - activeValue) < 0.01;
      btn.className = isActive
        ? 'h-7 rounded border border-sky-400/70 bg-sky-500/30 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-sky-100'
        : 'h-7 rounded border border-white/15 bg-slate-900 px-1.5 font-mono text-[10px] font-medium tabular-nums text-slate-300 active:bg-slate-700';
    });
  }

  for (let i = 0; i < dprOptions.length; i++) {
    const val = dprOptions[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = String(val);
    btn.addEventListener('click', () => {
      onSelectPixelRatio(val);
      setActivePixelRatio(val);
    });
    prButtons.set(val, btn);
    prButtonsWrap.appendChild(btn);
  }
  setActivePixelRatio(initialPixelRatio);

  prRow.append(prLabel, prButtonsWrap);
  debugPanel.appendChild(prRow);

  // 10. Auto Quality row + Debug Overlay toggle + World Quality selector
  const autoRow = document.createElement('div');
  autoRow.className = 'mb-2 flex items-center justify-between gap-2';
  const autoLabel = document.createElement('span');
  autoLabel.className = 'text-slate-300';
  autoLabel.textContent = 'Auto Quality (DPR)';

  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';
  renderToggleBtn(autoBtn, initialAutoQuality);
  autoBtn.addEventListener('click', () => {
    const enabled = onToggleAutoQuality();
    renderToggleBtn(autoBtn, enabled);
  });

  autoRow.append(autoLabel, autoBtn);
  debugPanel.appendChild(autoRow);

  const overlayToggleRow = document.createElement('div');
  overlayToggleRow.className = 'mb-2 flex items-center justify-between gap-2';
  const overlayLabel = document.createElement('span');
  overlayLabel.className = 'text-slate-300';
  overlayLabel.textContent = 'Debug overlay';
  const overlayBtn = document.createElement('button');
  overlayBtn.type = 'button';
  renderToggleBtn(overlayBtn, debugOverlayVisible);
  overlayBtn.addEventListener('click', () => {
    debugOverlayVisible = !debugOverlayVisible;
    debugOverlay.classList.toggle('hidden', !debugOverlayVisible);
    debugOverlay.classList.toggle('flex', debugOverlayVisible);
    renderToggleBtn(overlayBtn, debugOverlayVisible);
  });
  overlayToggleRow.append(overlayLabel, overlayBtn);
  debugPanel.appendChild(overlayToggleRow);

  const minimapToggleRow = document.createElement('div');
  minimapToggleRow.className = 'mb-2 flex items-center justify-between gap-2';
  const minimapLabel = document.createElement('span');
  minimapLabel.className = 'text-slate-300';
  minimapLabel.textContent = 'Minimap';
  const minimapBtn = document.createElement('button');
  minimapBtn.type = 'button';
  renderToggleBtn(minimapBtn, minimapVisible);
  minimapBtn.addEventListener('click', () => {
    minimapVisible = onToggleMinimap ? Boolean(onToggleMinimap()) : !minimapVisible;
    renderToggleBtn(minimapBtn, minimapVisible);
    syncModeQuickOffset();
  });
  minimapToggleRow.append(minimapLabel, minimapBtn);
  debugPanel.appendChild(minimapToggleRow);

  const minimapLabelsRow = document.createElement('div');
  minimapLabelsRow.className = 'mb-2 flex items-center justify-between gap-2';
  const minimapLabelsText = document.createElement('span');
  minimapLabelsText.className = 'text-slate-300';
  minimapLabelsText.textContent = 'Minimap labels';
  const minimapLabelsBtn = document.createElement('button');
  minimapLabelsBtn.type = 'button';
  let minimapLabelsVisible = Boolean(initialMinimapLabels);
  renderToggleBtn(minimapLabelsBtn, minimapLabelsVisible);
  minimapLabelsBtn.addEventListener('click', () => {
    minimapLabelsVisible = onToggleMinimapLabels
      ? Boolean(onToggleMinimapLabels())
      : !minimapLabelsVisible;
    renderToggleBtn(minimapLabelsBtn, minimapLabelsVisible);
  });
  minimapLabelsRow.append(minimapLabelsText, minimapLabelsBtn);
  debugPanel.appendChild(minimapLabelsRow);

  const worldQualRow = document.createElement('div');
  worldQualRow.className = 'flex items-center justify-between gap-2';
  const worldQualLabel = document.createElement('span');
  worldQualLabel.className = 'text-slate-300';
  worldQualLabel.textContent = 'World density';
  const worldQualBtnsWrap = document.createElement('div');
  worldQualBtnsWrap.className = 'flex items-center gap-1';

  const qualityOptions = [
    { id: 'auto', label: 'Auto' },
    { id: 'high', label: 'Hi' },
    { id: 'medium', label: 'Med' },
    { id: 'low', label: 'Lo' },
  ];
  const worldQualBtns = new Map();

  function setQualityState(qState) {
    const active = qState?.mode || 'auto';
    worldQualBtns.forEach((btn, id) => {
      const isActive = id === active;
      btn.className = isActive
        ? 'h-7 rounded border border-emerald-400/70 bg-emerald-500/25 px-1.5 font-mono text-[10px] font-semibold text-emerald-100'
        : 'h-7 rounded border border-white/15 bg-slate-900 px-1.5 font-mono text-[10px] font-medium text-slate-300 active:bg-slate-700';
    });
  }

  for (let i = 0; i < qualityOptions.length; i++) {
    const opt = qualityOptions[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      if (onSelectQualityMode) {
        const next = onSelectQualityMode(opt.id);
        setQualityState(next);
      }
    });
    worldQualBtns.set(opt.id, btn);
    worldQualBtnsWrap.appendChild(btn);
  }
  setQualityState(initialQualityState);
  worldQualRow.append(worldQualLabel, worldQualBtnsWrap);
  debugPanel.appendChild(worldQualRow);

  // 11. Phone & Clock section
  const phoneClockSection = document.createElement('div');
  phoneClockSection.className = 'mt-2 flex flex-col gap-1.5 border-t border-white/10 pt-2';

  const gameModeRow = document.createElement('div');
  gameModeRow.className = 'flex items-center justify-between gap-2';
  const gameModeLabel = document.createElement('span');
  gameModeLabel.className = 'text-slate-300';
  gameModeLabel.textContent = 'Game mode';
  const gameModeBtn = document.createElement('button');
  gameModeBtn.type = 'button';

  function renderGameModeBtn(mode) {
    const isStory = mode === 'story';
    gameModeBtn.textContent = isStory ? 'Story' : 'Free Roam';
    gameModeBtn.className = isStory
      ? 'h-7 min-w-[84px] rounded border border-amber-400/50 bg-amber-500/20 px-2 font-mono text-[11px] font-semibold text-amber-200'
      : 'h-7 min-w-[84px] rounded border border-white/15 bg-slate-900 px-2 font-mono text-[11px] font-semibold text-slate-300';
  }
  renderGameModeBtn(initialClockState?.mode || 'freeRoam');
  gameModeBtn.addEventListener('click', () => {
    const nextMode = onToggleGameMode();
    renderGameModeBtn(nextMode);
  });
  gameModeRow.append(gameModeLabel, gameModeBtn);
  phoneClockSection.appendChild(gameModeRow);

  const timeSliderCtrl = createSliderRow(
    'Game time',
    0,
    initialClockState?.maxMinutes ?? 480,
    1,
    initialClockState?.minutesElapsed ?? 0,
    (v) => {
      const whole = Math.floor(v);
      const total = (22 * 60 + whole) % 1440;
      return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
    },
    (v) => {
      const st = onSetGameTime(v);
      return st.minutesElapsed;
    },
  );
  // Move time slider from slidersBox into phoneClockSection
  const lastSliderNode = slidersBox.lastElementChild;
  if (lastSliderNode) {
    slidersBox.removeChild(lastSliderNode);
    phoneClockSection.appendChild(lastSliderNode);
  }

  createSliderRow(
    'Phone size',
    60,
    100,
    5,
    initialPhoneSize,
    (v) => `${Math.round(v)}%`,
    (v) => (onPhoneSizeChange ? onPhoneSizeChange(v) : v),
  );
  const phoneSizeSliderNode = slidersBox.lastElementChild;
  if (phoneSizeSliderNode) {
    slidersBox.removeChild(phoneSizeSliderNode);
    phoneClockSection.appendChild(phoneSizeSliderNode);
  }

  const simSigRow = document.createElement('div');
  simSigRow.className = 'flex items-center justify-between gap-2';
  const simSigLabel = document.createElement('span');
  simSigLabel.className = 'text-slate-300';
  simSigLabel.textContent = 'Simulate signal';
  const simSigBtn = document.createElement('button');
  simSigBtn.type = 'button';
  renderToggleBtn(simSigBtn, false);
  simSigBtn.addEventListener('click', () => {
    const sig = onToggleSimulateSignal();
    renderToggleBtn(simSigBtn, sig === 1);
  });
  simSigRow.append(simSigLabel, simSigBtn);
  phoneClockSection.appendChild(simSigRow);

  const actionBtnsRow = document.createElement('div');
  actionBtnsRow.className = 'grid grid-cols-2 gap-1.5';

  const drainBtn = document.createElement('button');
  drainBtn.type = 'button';
  drainBtn.className =
    'h-7 rounded border border-rose-400/35 bg-rose-500/15 px-1.5 font-mono text-[10px] font-semibold text-rose-200 active:bg-rose-500/30';
  drainBtn.textContent = 'Drain flashlight';
  drainBtn.addEventListener('click', () => {
    const st = onDrainFlashlight();
    updateFlashlightState(st.isOn, st.battery);
  });

  const clueBtn = document.createElement('button');
  clueBtn.type = 'button';
  clueBtn.className =
    'h-7 rounded border border-amber-400/35 bg-amber-500/15 px-1.5 font-mono text-[10px] font-semibold text-amber-200 active:bg-amber-500/30';
  clueBtn.textContent = 'Unlock clue';
  clueBtn.addEventListener('click', () => {
    const res = onUnlockPlaceholderClue();
    clueBtn.textContent = res.unlocked ? 'Clue added!' : 'All unlocked';
    window.setTimeout(() => {
      clueBtn.textContent = 'Unlock clue';
    }, 1000);
  });

  actionBtnsRow.append(drainBtn, clueBtn);
  phoneClockSection.appendChild(actionBtnsRow);

  const phoneStateRow = document.createElement('div');
  phoneStateRow.className =
    'flex items-center justify-between font-mono text-[10px] text-slate-300';
  const glowReadout = document.createElement('span');
  glowReadout.textContent = 'Glow: 0';
  const sigReadout = document.createElement('span');
  sigReadout.textContent = 'Signal: 0';
  phoneStateRow.append(glowReadout, sigReadout);
  phoneClockSection.appendChild(phoneStateRow);

  debugPanel.appendChild(phoneClockSection);

  // 12. Touch Controls section (Look sensitivity, Move stick size, Stick dead zone)
  const controlsSection = document.createElement('div');
  controlsSection.className = 'mt-2 flex flex-col gap-1.5 border-t border-white/10 pt-2';

  createSliderRow(
    'Look sensitivity',
    0.3,
    2.5,
    0.05,
    initialLookSensitivity,
    (v) => `${v.toFixed(2)}x`,
    (v) => (onLookSensitivityChange ? onLookSensitivityChange(v) : v),
  );
  const lookSensSliderNode = slidersBox.lastElementChild;
  if (lookSensSliderNode) {
    slidersBox.removeChild(lookSensSliderNode);
    controlsSection.appendChild(lookSensSliderNode);
  }

  createSliderRow(
    'Move stick size',
    80,
    180,
    5,
    initialStickSize,
    (v) => `${Math.round(v)}px`,
    (v) => (onStickSizeChange ? onStickSizeChange(v) : v),
  );
  const stickSizeSliderNode = slidersBox.lastElementChild;
  if (stickSizeSliderNode) {
    slidersBox.removeChild(stickSizeSliderNode);
    controlsSection.appendChild(stickSizeSliderNode);
  }

  createSliderRow(
    'Stick dead zone',
    0,
    0.35,
    0.01,
    initialDeadZone,
    (v) => v.toFixed(2),
    (v) => (onDeadZoneChange ? onDeadZoneChange(v) : v),
  );
  const deadZoneSliderNode = slidersBox.lastElementChild;
  if (deadZoneSliderNode) {
    slidersBox.removeChild(deadZoneSliderNode);
    controlsSection.appendChild(deadZoneSliderNode);
  }

  debugPanel.appendChild(controlsSection);

  // --- Bottom HUD row: Right Flashlight Control (left half uses dynamic nipplejs zone) ---
  const bottomRow = document.createElement('div');
  bottomRow.className = 'flex items-end justify-end gap-4 pb-2';

  // Right-side Flashlight Toggle + Battery Bar
  const lightBox = document.createElement('div');
  lightBox.setAttribute('data-ui-interactive', 'true');
  lightBox.className =
    'pointer-events-auto flex w-36 flex-col gap-1.5 rounded-lg border border-white/15 bg-[#070b18]/85 p-2 shadow-lg';

  const lightBtn = document.createElement('button');
  lightBtn.type = 'button';
  lightBtn.className =
    'font-horror-ui min-h-[44px] w-full rounded border border-white/15 bg-slate-900/80 px-3 text-[11px] tracking-wider text-slate-300/70 active:bg-slate-700';
  lightBtn.textContent = 'Light: OFF';

  const batteryMeta = document.createElement('div');
  batteryMeta.className =
    'font-horror-ui flex items-center justify-between text-[10px] tracking-wider text-slate-300/65';
  const batLabel = document.createElement('span');
  batLabel.textContent = 'Battery';
  const batPct = document.createElement('span');
  batPct.className = 'tabular-nums';
  batPct.textContent = '100%';
  batteryMeta.append(batLabel, batPct);

  const batteryTrack = document.createElement('div');
  batteryTrack.className = 'h-2 w-full overflow-hidden rounded-sm bg-slate-800';
  const batteryFill = document.createElement('div');
  batteryFill.className = 'h-full w-full bg-slate-400 transition-colors duration-150';
  batteryTrack.appendChild(batteryFill);

  lightBtn.addEventListener('click', () => {
    const state = onToggleFlashlight();
    updateFlashlightState(state.isOn, state.battery);
  });

  lightBox.append(lightBtn, batteryMeta, batteryTrack);

  // Small smartphone icon button near Light/Battery HUD (slides clear of open phone frame)
  const phoneBtn = document.createElement('button');
  phoneBtn.type = 'button';
  phoneBtn.setAttribute('data-ui-interactive', 'true');
  phoneBtn.setAttribute('aria-label', 'Toggle phone');
  phoneBtn.setAttribute('aria-pressed', 'false');
  phoneBtn.className =
    'phone-drawer-transition pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[calc(9.5rem+max(0.75rem,env(safe-area-inset-right)))] z-[19] flex h-11 w-11 items-center justify-center rounded-lg border border-sky-400/40 bg-[#070b18]/85 text-sky-100 shadow-lg active:bg-slate-800 sm:bottom-4 sm:right-[10.5rem]';
  phoneBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5"/><line x1="10" y1="18.5" x2="14" y2="18.5"/><circle cx="12" cy="5" r="0.6" fill="currentColor"/></svg>';

  let isPhoneOpen = false;
  let lastFrameWidth = 220;

  function syncPhoneBtnPosition() {
    if (isPhoneOpen) {
      phoneBtn.setAttribute('aria-pressed', 'true');
      phoneBtn.className =
        'phone-drawer-transition pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[19] flex h-11 w-11 items-center justify-center rounded-lg border border-sky-400/75 bg-sky-950/90 text-sky-100 shadow-lg active:bg-slate-800 sm:bottom-4';
      phoneBtn.style.right = `calc(${Math.max(120, Math.round(lastFrameWidth))}px + 1.35rem + env(safe-area-inset-right))`;
    } else {
      phoneBtn.setAttribute('aria-pressed', 'false');
      phoneBtn.className =
        'phone-drawer-transition pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[calc(9.5rem+max(0.75rem,env(safe-area-inset-right)))] z-[19] flex h-11 w-11 items-center justify-center rounded-lg border border-sky-400/40 bg-[#070b18]/85 text-sky-100 shadow-lg active:bg-slate-800 sm:bottom-4 sm:right-[10.5rem]';
      phoneBtn.style.right = '';
    }
  }

  function setPhoneOpenState(isOpen) {
    isPhoneOpen = Boolean(isOpen);
    syncPhoneBtnPosition();
  }

  function setPhoneFrameWidth(widthPx) {
    if (widthPx > 0) {
      lastFrameWidth = widthPx;
      if (isPhoneOpen) {
        syncPhoneBtnPosition();
      }
    }
  }

  phoneBtn.addEventListener('click', () => {
    const open = onTogglePhone();
    setPhoneOpenState(open);
  });

  bottomRow.append(lightBox);

  root.append(topBar, bottomRow, phoneBtn);
  container.appendChild(root);

  // Title screen overlay
  const titleOverlay = document.createElement('div');
  titleOverlay.setAttribute('data-ui-interactive', 'true');
  titleOverlay.className =
    'ward-vignette fixed inset-0 z-20 flex flex-col items-center justify-center gap-8 px-6 text-center';

  const titleHeading = document.createElement('h1');
  titleHeading.className =
    'font-horror-title ward-title-glow text-5xl tracking-[0.28em] sm:text-6xl';
  titleHeading.textContent = 'WARD 13';

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className =
    'font-horror-ui start-btn-pulse min-h-[52px] rounded border border-slate-300/20 bg-slate-950/40 px-10 py-3.5 text-sm tracking-[0.14em] text-slate-300/75 active:bg-slate-900/70';
  startBtn.textContent = 'Tap to start';

  startBtn.addEventListener('click', () => {
    hasStarted = true;
    titleOverlay.remove();
    labelLayer.classList.remove('hidden');
    root.classList.remove('hidden');
    root.classList.add('flex');
    if (onStart) onStart();
  });

  titleOverlay.append(titleHeading, startBtn);
  container.appendChild(titleOverlay);

  // FPS tracking: current (~250ms window) + trailing 5-second average
  const startTime = performance.now();
  let lastFpsSample = startTime;
  let intervalFrames = 0;
  let frameTimes = [];
  let frameHead = 0;

  function recordFrame(
    now,
    renderCalls = 0,
    renderTriangles = 0,
    activeChunks = 0,
    totalChunks = 0,
  ) {
    intervalFrames++;
    frameTimes.push(now);

    const elapsedMs = now - lastFpsSample;
    if (elapsedMs < 250) {
      return null;
    }

    const cutoff = now - 5000;
    while (frameHead < frameTimes.length && frameTimes[frameHead] < cutoff) {
      frameHead++;
    }
    if (frameHead > 256) {
      frameTimes = frameTimes.slice(frameHead);
      frameHead = 0;
    }

    const currentFps = Math.round((intervalFrames * 1000) / elapsedMs);
    const windowMs = Math.min(5000, Math.max(250, now - startTime));
    const avgFps5s = Math.round(((frameTimes.length - frameHead) * 1000) / windowMs);

    fpsValue.textContent = String(currentFps);
    fpsAvgValue.textContent = `5s: ${avgFps5s}`;

    if (currentFps >= 50) {
      fpsValue.className = 'text-sm font-semibold text-emerald-400';
      ovFps.className = 'font-bold text-emerald-400';
    } else if (currentFps >= 30) {
      fpsValue.className = 'text-sm font-semibold text-amber-400';
      ovFps.className = 'font-bold text-amber-400';
    } else {
      fpsValue.className = 'text-sm font-semibold text-rose-400';
      ovFps.className = 'font-bold text-rose-400';
    }

    const triK = Math.round(renderTriangles / 1000);
    const maxTriK = Math.round(BUDGET.maxTriangles / 1000);
    const callsOver = renderCalls > BUDGET.maxDrawCalls;
    const trisOver = renderTriangles > BUDGET.maxTriangles;

    ovFps.textContent = `${currentFps} FPS`;
    ovCalls.textContent = `DC ${renderCalls}/${BUDGET.maxDrawCalls}`;
    ovCalls.className = callsOver ? 'font-bold text-rose-400' : 'font-bold text-slate-200';
    ovTris.textContent = `Tri ${triK}k/${maxTriK}k`;
    ovTris.className = trisOver ? 'font-bold text-rose-400' : 'font-bold text-slate-200';
    ovChunks.textContent = `Chk ${activeChunks}/${totalChunks}`;

    panelCallsVal.textContent = `DC: ${renderCalls}/${BUDGET.maxDrawCalls}`;
    panelCallsVal.className = callsOver ? 'font-semibold text-rose-400' : 'text-slate-300';
    panelTrisVal.textContent = `Tri: ${triK}k/${maxTriK}k`;
    panelTrisVal.className = trisOver ? 'font-semibold text-rose-400' : 'text-slate-300';
    panelChunksVal.textContent = `Chk: ${activeChunks}/${totalChunks}`;

    intervalFrames = 0;
    lastFpsSample = now;
    return { currentFps, avgFps5s, elapsedMs };
  }

  let lastPosUpdate = 0;
  function updatePlayerPosition(x, z, now) {
    if (now - lastPosUpdate < 200) return;
    lastPosUpdate = now;
    const rx = x.toFixed(1);
    const rz = z.toFixed(1);
    lastCoordText = `${rx}, ${rz}`;
    posReadout.textContent = `x: ${rx}, z: ${rz}`;
  }

  const MAX_LABEL_DIST_SQ = 50 * 50;
  const MAX_VISIBLE_LABELS = 6;
  const LABEL_UPDATE_INTERVAL_MS = 100; // 10 Hz
  let lastLabelUpdate = 0;
  const labelScratch = labelItems.map((item) => ({
    item,
    distSq: -1,
    sx: 0,
    sy: 0,
    show: false,
  }));

  function updateLabels(camera, _isNight, now = performance.now()) {
    if (!hasStarted || !labelsEnabled) return;
    if (now - lastLabelUpdate < LABEL_UPDATE_INTERVAL_MS) return;
    lastLabelUpdate = now;

    const w = window.innerWidth;
    const h = window.innerHeight;
    camPos.copy(camera.position);

    let candidateCount = 0;
    for (let i = 0; i < labelItems.length; i++) {
      const slot = labelScratch[i];
      slot.show = false;
      slot.distSq = -1;
      const t = slot.item.target;
      const dx = t.x - camPos.x;
      const dz = t.z - camPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > MAX_LABEL_DIST_SQ) continue;

      projVec.set(t.x, t.y, t.z).project(camera);
      if (projVec.z >= 1 || projVec.z <= -1) continue;

      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h;
      if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) continue;

      slot.distSq = distSq;
      slot.sx = sx;
      slot.sy = sy;
      candidateCount++;
    }

    // Pick at most MAX_VISIBLE_LABELS (6) closest in-view candidates (zero heap allocation)
    if (candidateCount > 0) {
      const limit = Math.min(MAX_VISIBLE_LABELS, candidateCount);
      for (let pick = 0; pick < limit; pick++) {
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < labelScratch.length; i++) {
          const slot = labelScratch[i];
          if (slot.show || slot.distSq < 0) continue;
          if (slot.distSq < bestDist) {
            bestDist = slot.distSq;
            bestIdx = i;
          }
        }
        if (bestIdx >= 0) {
          labelScratch[bestIdx].show = true;
        }
      }
    }

    for (let i = 0; i < labelScratch.length; i++) {
      const slot = labelScratch[i];
      const item = slot.item;
      if (slot.show) {
        if (!item.visible) {
          item.el.style.display = 'block';
          item.visible = true;
        }
        item.el.style.transform = `translate3d(${Math.round(slot.sx)}px, ${Math.round(slot.sy)}px, 0) translate(-50%, -100%)`;
      } else if (item.visible) {
        item.el.style.display = 'none';
        item.visible = false;
      }
      slot.distSq = -1;
    }
  }

  let lastIsOn = null;
  let lastPct = -1;
  let lastLow = null;
  let lastEmpty = null;

  function updateFlashlightState(isOn, battery) {
    const pct = Math.ceil(battery * 100);
    const isLow = battery < 0.2;
    const isEmpty = battery <= 0;

    if (pct !== lastPct) {
      batPct.textContent = `${pct}%`;
      batteryFill.style.width = `${Math.max(0, Math.min(100, battery * 100))}%`;
      lastPct = pct;
    }

    if (isOn !== lastIsOn || isLow !== lastLow || isEmpty !== lastEmpty) {
      if (isEmpty) {
        lightBtn.textContent = 'Recharge';
        lightBtn.className =
          'font-horror-ui min-h-[44px] w-full rounded border border-rose-400/40 bg-rose-500/15 px-3 text-[11px] tracking-wider text-rose-200/80 active:bg-rose-500/25';
        batteryFill.className = 'h-full bg-rose-500';
      } else if (isOn) {
        lightBtn.textContent = 'Light: ON';
        lightBtn.className =
          'font-horror-ui min-h-[44px] w-full rounded border border-amber-400/40 bg-amber-500/15 px-3 text-[11px] tracking-wider text-amber-100/75 active:bg-amber-500/25';
        batteryFill.className = isLow ? 'h-full bg-rose-400' : 'h-full bg-amber-400';
      } else {
        lightBtn.textContent = 'Light: OFF';
        lightBtn.className =
          'font-horror-ui min-h-[44px] w-full rounded border border-white/15 bg-slate-900/80 px-3 text-[11px] tracking-wider text-slate-300/70 active:bg-slate-700';
        batteryFill.className = isLow ? 'h-full bg-rose-400' : 'h-full bg-slate-400';
      }
      lastIsOn = isOn;
      lastLow = isLow;
      lastEmpty = isEmpty;
    }
  }

  let lastDebugSync = 0;
  let lastDebugGlow = -1;
  let lastDebugSignal = -1;
  let lastDebugMinute = -1;

  function updatePhoneAndClockDebug(clockState, phoneSt, now) {
    if (phoneSt.glow !== lastDebugGlow) {
      lastDebugGlow = phoneSt.glow;
      glowReadout.textContent = `Glow: ${lastDebugGlow}`;
    }
    if (phoneSt.signalLevel !== lastDebugSignal) {
      lastDebugSignal = phoneSt.signalLevel;
      sigReadout.textContent = `Signal: ${lastDebugSignal}`;
    }
    if (now - lastDebugSync >= 250 && clockState.minutesElapsed !== lastDebugMinute) {
      lastDebugSync = now;
      lastDebugMinute = clockState.minutesElapsed;
      timeSliderCtrl.setValue(clockState.minutesElapsed);
    }
  }

  function dispose() {
    clearTimeout(copyTimer);
    labelLayer.remove();
    root.remove();
    titleOverlay.remove();
  }

  return {
    recordFrame,
    setActivePixelRatio,
    setQualityState,
    syncEnvState,
    setPhoneOpenState,
    setPhoneFrameWidth,
    updatePhoneAndClockDebug,
    updatePlayerPosition,
    updateLabels,
    updateFlashlightState,
    dispose,
  };
}
