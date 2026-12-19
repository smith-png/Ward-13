export function createUI(container, handlers) {
  const {
    initialFogDensity,
    initialPixelRatio,
    initialAutoQuality,
    dprOptions,
    onFogStep,
    onToggleShadows,
    onSelectPixelRatio,
    onToggleAutoQuality,
    onToggleFlashlight,
    onJoystickMove,
    onStart,
  } = handlers;

  const root = document.createElement('div');
  root.className =
    'pointer-events-none fixed inset-0 z-10 hidden flex-col justify-between pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] sm:p-4';

  // Top-left gear toggle + collapsible Debug Panel (hidden by default)
  const topLeftWrap = document.createElement('div');
  topLeftWrap.className = 'flex flex-col items-start gap-2';

  const gearBtn = document.createElement('button');
  gearBtn.type = 'button';
  gearBtn.setAttribute('data-ui-interactive', 'true');
  gearBtn.setAttribute('aria-label', 'Toggle debug panel');
  gearBtn.setAttribute('aria-expanded', 'false');
  gearBtn.className =
    'pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#070b18]/55 text-slate-300 active:bg-slate-800/80';
  gearBtn.innerHTML =
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';

  const debugPanel = document.createElement('div');
  debugPanel.setAttribute('data-ui-interactive', 'true');
  debugPanel.className =
    'pointer-events-auto hidden w-fit max-w-[260px] rounded-lg border border-white/15 bg-[#070b18]/85 p-2.5 text-xs text-slate-100 shadow-lg';

  gearBtn.addEventListener('click', () => {
    const isHidden = debugPanel.classList.toggle('hidden');
    gearBtn.setAttribute('aria-expanded', String(!isHidden));
  });

  topLeftWrap.append(gearBtn, debugPanel);

  // FPS row: current + 5s average
  const fpsRow = document.createElement('div');
  fpsRow.className = 'mb-2 flex items-center justify-between gap-3 border-b border-white/10 pb-1.5';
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
  fpsRow.append(fpsTitle, fpsMetrics);
  debugPanel.appendChild(fpsRow);

  // Fog density row
  const fogRow = document.createElement('div');
  fogRow.className = 'mb-2 flex items-center justify-between gap-2';
  const fogLabel = document.createElement('span');
  fogLabel.className = 'text-slate-300';
  fogLabel.textContent = 'Fog';

  const fogControls = document.createElement('div');
  fogControls.className = 'flex items-center gap-1';

  const fogDownBtn = document.createElement('button');
  fogDownBtn.type = 'button';
  fogDownBtn.className =
    'h-8 w-8 rounded border border-white/15 bg-slate-900 font-mono text-sm font-semibold text-slate-100 active:bg-slate-700';
  fogDownBtn.textContent = '-';
  fogDownBtn.setAttribute('aria-label', 'Decrease fog density');

  const fogValSpan = document.createElement('span');
  fogValSpan.className = 'w-11 text-center font-mono text-[11px] tabular-nums text-slate-200';
  fogValSpan.textContent = initialFogDensity.toFixed(3);

  const fogUpBtn = document.createElement('button');
  fogUpBtn.type = 'button';
  fogUpBtn.className =
    'h-8 w-8 rounded border border-white/15 bg-slate-900 font-mono text-sm font-semibold text-slate-100 active:bg-slate-700';
  fogUpBtn.textContent = '+';
  fogUpBtn.setAttribute('aria-label', 'Increase fog density');

  fogDownBtn.addEventListener('click', () => {
    const next = onFogStep(-0.01);
    fogValSpan.textContent = next.toFixed(3);
  });
  fogUpBtn.addEventListener('click', () => {
    const next = onFogStep(0.01);
    fogValSpan.textContent = next.toFixed(3);
  });

  fogControls.append(fogDownBtn, fogValSpan, fogUpBtn);
  fogRow.append(fogLabel, fogControls);
  debugPanel.appendChild(fogRow);

  // Flashlight shadows toggle
  const shadowRow = document.createElement('div');
  shadowRow.className = 'mb-2 flex items-center justify-between gap-2';
  const shadowLabel = document.createElement('span');
  shadowLabel.className = 'text-slate-300';
  shadowLabel.textContent = 'Shadows';

  const shadowBtn = document.createElement('button');
  shadowBtn.type = 'button';
  shadowBtn.className =
    'h-8 min-w-[68px] rounded border border-white/15 bg-slate-900 px-2.5 font-mono text-[11px] font-semibold text-slate-300 active:bg-slate-700';
  shadowBtn.textContent = 'OFF';
  shadowBtn.addEventListener('click', () => {
    const enabled = onToggleShadows();
    shadowBtn.textContent = enabled ? 'ON' : 'OFF';
    shadowBtn.className = enabled
      ? 'h-8 min-w-[68px] rounded border border-amber-400/50 bg-amber-500/20 px-2.5 font-mono text-[11px] font-semibold text-amber-200 active:bg-amber-500/30'
      : 'h-8 min-w-[68px] rounded border border-white/15 bg-slate-900 px-2.5 font-mono text-[11px] font-semibold text-slate-300 active:bg-slate-700';
  });

  shadowRow.append(shadowLabel, shadowBtn);
  debugPanel.appendChild(shadowRow);

  // Pixel ratio row
  const prRow = document.createElement('div');
  prRow.className = 'mb-2 flex items-center justify-between gap-2';
  const prLabel = document.createElement('span');
  prLabel.className = 'text-slate-300';
  prLabel.textContent = 'DPR';

  const prButtonsWrap = document.createElement('div');
  prButtonsWrap.className = 'flex items-center gap-1';

  const prButtons = new Map();

  function setActivePixelRatio(activeValue) {
    prButtons.forEach((btn, val) => {
      const isActive = Math.abs(val - activeValue) < 0.01;
      btn.className = isActive
        ? 'h-8 rounded border border-sky-400/70 bg-sky-500/30 px-2 font-mono text-[11px] font-semibold tabular-nums text-sky-100'
        : 'h-8 rounded border border-white/15 bg-slate-900 px-2 font-mono text-[11px] font-medium tabular-nums text-slate-300 active:bg-slate-700';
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

  // Auto Quality row
  const autoRow = document.createElement('div');
  autoRow.className = 'flex items-center justify-between gap-2';
  const autoLabel = document.createElement('span');
  autoLabel.className = 'text-slate-300';
  autoLabel.textContent = 'Auto Quality';

  const autoBtn = document.createElement('button');
  autoBtn.type = 'button';

  function renderAutoBtn(enabled) {
    autoBtn.textContent = enabled ? 'ON' : 'OFF';
    autoBtn.className = enabled
      ? 'h-8 min-w-[68px] rounded border border-emerald-400/60 bg-emerald-500/20 px-2.5 font-mono text-[11px] font-semibold text-emerald-200 active:bg-emerald-500/30'
      : 'h-8 min-w-[68px] rounded border border-white/15 bg-slate-900 px-2.5 font-mono text-[11px] font-semibold text-slate-300 active:bg-slate-700';
  }
  renderAutoBtn(initialAutoQuality);

  autoBtn.addEventListener('click', () => {
    const enabled = onToggleAutoQuality();
    renderAutoBtn(enabled);
  });

  autoRow.append(autoLabel, autoBtn);
  debugPanel.appendChild(autoRow);

  // Bottom HUD row: Left Joystick + Right Flashlight Control
  const bottomRow = document.createElement('div');
  bottomRow.className = 'flex items-end justify-between gap-4 pb-2';

  // Left on-screen joystick
  const joystickZone = document.createElement('div');
  joystickZone.setAttribute('data-ui-interactive', 'true');
  joystickZone.className =
    'pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border border-white/20 bg-[#070b18]/65';
  joystickZone.setAttribute('aria-label', 'Movement joystick');

  const joystickThumb = document.createElement('div');
  joystickThumb.className =
    'pointer-events-none h-11 w-11 rounded-full border border-white/35 bg-slate-200/25 shadow';
  joystickZone.appendChild(joystickThumb);

  const maxKnobDist = 36;
  let joyTouchId = null;
  let joyPointerMouse = false;

  function updateJoystickFromPoint(clientX, clientY) {
    const rect = joystickZone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxKnobDist) {
      dx = (dx / dist) * maxKnobDist;
      dy = (dy / dist) * maxKnobDist;
    }
    joystickThumb.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    onJoystickMove(dx / maxKnobDist, -dy / maxKnobDist);
  }

  function resetJoystick() {
    joyTouchId = null;
    joyPointerMouse = false;
    joystickThumb.style.transform = 'translate3d(0px, 0px, 0)';
    onJoystickMove(0, 0);
  }

  joystickZone.addEventListener(
    'touchstart',
    (e) => {
      if (joyTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        joyTouchId = t.identifier;
        updateJoystickFromPoint(t.clientX, t.clientY);
        e.preventDefault();
      }
    },
    { passive: false },
  );

  function onJoyTouchMove(e) {
    if (joyTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId) {
        updateJoystickFromPoint(t.clientX, t.clientY);
        e.preventDefault();
        break;
      }
    }
  }
  window.addEventListener('touchmove', onJoyTouchMove, { passive: false });

  function onJoyTouchEnd(e) {
    if (joyTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId) {
        resetJoystick();
        break;
      }
    }
  }
  window.addEventListener('touchend', onJoyTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onJoyTouchEnd, { passive: true });

  // Mouse fallback on joystick for desktop testing
  joystickZone.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    joyPointerMouse = true;
    updateJoystickFromPoint(e.clientX, e.clientY);
  });
  function onJoyPointerMove(e) {
    if (joyPointerMouse && e.pointerType === 'mouse') {
      updateJoystickFromPoint(e.clientX, e.clientY);
    }
  }
  function onJoyPointerUp(e) {
    if (joyPointerMouse && e.pointerType === 'mouse') {
      resetJoystick();
    }
  }
  window.addEventListener('pointermove', onJoyPointerMove);
  window.addEventListener('pointerup', onJoyPointerUp);

  // Right-side Flashlight Toggle + Battery Bar
  const lightBox = document.createElement('div');
  lightBox.setAttribute('data-ui-interactive', 'true');
  lightBox.className =
    'pointer-events-auto flex w-36 flex-col gap-1.5 rounded-lg border border-white/15 bg-[#070b18]/85 p-2 shadow-lg';

  const lightBtn = document.createElement('button');
  lightBtn.type = 'button';
  lightBtn.className =
    'font-horror-ui min-h-[44px] w-full rounded border border-amber-400/40 bg-amber-500/15 px-3 text-[11px] tracking-wider text-amber-100/75 active:bg-amber-500/25';
  lightBtn.textContent = 'Light: ON';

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
  batteryFill.className = 'h-full w-full bg-amber-400 transition-colors duration-150';
  batteryTrack.appendChild(batteryFill);

  lightBtn.addEventListener('click', () => {
    const state = onToggleFlashlight();
    updateFlashlightState(state.isOn, state.battery);
  });

  lightBox.append(lightBtn, batteryMeta, batteryTrack);
  bottomRow.append(joystickZone, lightBox);

  root.append(topLeftWrap, bottomRow);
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
    titleOverlay.remove();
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

  function recordFrame(now) {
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

    if (currentFps >= 30) {
      fpsValue.className = 'text-sm font-semibold text-emerald-400';
    } else if (currentFps >= 20) {
      fpsValue.className = 'text-sm font-semibold text-amber-400';
    } else {
      fpsValue.className = 'text-sm font-semibold text-rose-400';
    }

    intervalFrames = 0;
    lastFpsSample = now;
    return { currentFps, avgFps5s, elapsedMs };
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

  function dispose() {
    window.removeEventListener('touchmove', onJoyTouchMove);
    window.removeEventListener('touchend', onJoyTouchEnd);
    window.removeEventListener('touchcancel', onJoyTouchEnd);
    window.removeEventListener('pointermove', onJoyPointerMove);
    window.removeEventListener('pointerup', onJoyPointerUp);
    root.remove();
    titleOverlay.remove();
  }

  return {
    recordFrame,
    setActivePixelRatio,
    updateFlashlightState,
    dispose,
  };
}
