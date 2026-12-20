const UPDATE_INTERVAL_MS = 1000 / 15; // 15 Hz
const VIEW_RADIUS_METRES = 120;
const MAX_STATIC_DIM_PX = 1800;

function tracePolygon(ctx, points, offsetX, offsetZ, scale) {
  if (!Array.isArray(points) || points.length < 3) return false;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const px = (points[i][0] - offsetX) * scale;
    const py = (points[i][1] - offsetZ) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  return true;
}

function tracePolyline(ctx, points, offsetX, offsetZ, scale) {
  if (!Array.isArray(points) || points.length < 2) return false;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const px = (points[i][0] - offsetX) * scale;
    const py = (points[i][1] - offsetZ) * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  return true;
}

function buildStaticLayer(worldData) {
  const bounds = worldData?.worldBounds || {
    xMin: -450,
    xMax: 450,
    zMin: -350,
    zMax: 300,
  };
  const xMin = Number.isFinite(bounds.xMin) ? bounds.xMin : -450;
  const xMax = Number.isFinite(bounds.xMax) ? bounds.xMax : 450;
  const zMin = Number.isFinite(bounds.zMin) ? bounds.zMin : -350;
  const zMax = Number.isFinite(bounds.zMax) ? bounds.zMax : 300;

  const worldW = Math.max(100, xMax - xMin);
  const worldH = Math.max(100, zMax - zMin);
  const maxSpan = Math.max(worldW, worldH);
  const pxPerMetre = Math.min(2, MAX_STATIC_DIM_PX / maxSpan);

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(256, Math.ceil(worldW * pxPerMetre));
  canvas.height = Math.max(256, Math.ceil(worldH * pxPerMetre));
  const ctx = canvas.getContext('2d');

  // 1. Grounds (soft green areas)
  const grounds = worldData?.grounds || [];
  ctx.fillStyle = 'rgba(72, 134, 78, 0.36)';
  ctx.strokeStyle = 'rgba(116, 186, 122, 0.28)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < grounds.length; i++) {
    if (tracePolygon(ctx, grounds[i]?.polygon, xMin, zMin, pxPerMetre)) {
      ctx.fill();
      ctx.stroke();
    }
  }

  // 2. Stream (subtle waterway reference if present)
  const stream = worldData?.stream;
  if (stream?.points?.length >= 2) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = Math.max(2, (stream.width || 3) * pxPerMetre);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (tracePolyline(ctx, stream.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  // 3. Roads (lines)
  const roads = worldData?.roads || [];
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < roads.length; i++) {
    const road = roads[i];
    ctx.lineWidth = Math.max(2, (road.width || 6) * pxPerMetre);
    if (tracePolyline(ctx, road.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  // 4. Footpaths (lines)
  const footpaths = worldData?.footpaths || [];
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < footpaths.length; i++) {
    const fp = footpaths[i];
    ctx.lineWidth = Math.max(1.25, (fp.width || 2.2) * pxPerMetre);
    if (tracePolyline(ctx, fp.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  // 5. Buildings (filled shapes, no text labels)
  const buildings = worldData?.buildings || [];
  ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (tracePolygon(ctx, b.footprint, xMin, zMin, pxPerMetre)) {
      ctx.fill();
      ctx.stroke();
    }
    const wings = b.wings || [];
    for (let w = 0; w < wings.length; w++) {
      if (tracePolygon(ctx, wings[w].footprint, xMin, zMin, pxPerMetre)) {
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  return {
    canvas,
    xMin,
    zMin,
    pxPerMetre,
  };
}

export function createMinimap(parent, worldData) {
  const staticLayer = buildStaticLayer(worldData);

  const wrapper = document.createElement('div');
  wrapper.className =
    'pointer-events-none fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-[15] hidden h-[22vmin] w-[22vmin] overflow-hidden rounded-full border border-white/25 bg-[#070b18]/80 shadow-lg sm:top-4 sm:right-4';

  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  const ctx = canvas.getContext('2d');
  wrapper.appendChild(canvas);
  parent.appendChild(wrapper);

  let enabled = true;
  let started = false;
  let lastDrawMs = 0;
  let backingSize = 0;

  function syncVisibility() {
    const show = started && enabled;
    wrapper.classList.toggle('hidden', !show);
    if (show) {
      lastDrawMs = 0;
    }
  }

  function ensureCanvasSize() {
    const cssSize = Math.round(wrapper.clientWidth);
    if (cssSize <= 0) return 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetSize = Math.max(64, Math.round(cssSize * dpr));
    if (Math.abs(targetSize - backingSize) > 2) {
      backingSize = targetSize;
      canvas.width = backingSize;
      canvas.height = backingSize;
    }
    return backingSize;
  }

  function draw(pose, now = performance.now()) {
    if (!started || !enabled) return;
    if (now - lastDrawMs < UPDATE_INTERVAL_MS) return;

    const size = ensureCanvasSize();
    if (size <= 0) return;
    lastDrawMs = now;

    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = cx - 1;
    const mapScale = radius / (VIEW_RADIUS_METRES * staticLayer.pxPerMetre);
    const playerStaticX = (pose.x - staticLayer.xMin) * staticLayer.pxPerMetre;
    const playerStaticY = (pose.z - staticLayer.zMin) * staticLayer.pxPerMetre;

    ctx.clearRect(0, 0, size, size);

    // Clip to circular minimap boundary
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Soft dark ground fill
    ctx.fillStyle = 'rgba(7, 11, 24, 0.92)';
    ctx.fillRect(0, 0, size, size);

    // Rotate pre-rendered static campus around the player so player forward points UP
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pose.yaw);
    ctx.scale(mapScale, mapScale);
    ctx.translate(-playerStaticX, -playerStaticY);
    ctx.drawImage(staticLayer.canvas, 0, 0);
    ctx.restore();

    // Subtle distance guide ring (60 m)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = Math.max(1, size * 0.006);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Player arrow fixed at centre pointing UP
    const arrowLen = Math.max(6, size * 0.055);
    const arrowHalfW = arrowLen * 0.68;
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = Math.max(1.2, size * 0.01);
    ctx.beginPath();
    ctx.moveTo(cx, cy - arrowLen);
    ctx.lineTo(cx + arrowHalfW, cy + arrowLen * 0.72);
    ctx.lineTo(cx, cy + arrowLen * 0.25);
    ctx.lineTo(cx - arrowHalfW, cy + arrowLen * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // North ("N") marker along the inner rim (upright text)
    const badgeOffsetR = radius - Math.max(10, size * 0.09);
    const nx = cx + Math.sin(pose.yaw) * badgeOffsetR;
    const ny = cy - Math.cos(pose.yaw) * badgeOffsetR;
    const badgeR = Math.max(7, size * 0.068);

    ctx.fillStyle = 'rgba(7, 11, 24, 0.9)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = Math.max(1, size * 0.008);
    ctx.beginPath();
    ctx.arc(nx, ny, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const fontSize = Math.max(9, Math.round(size * 0.085));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#fbbf24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }

  function setStarted(isStarted) {
    started = Boolean(isStarted);
    syncVisibility();
  }

  function setVisible(isVisible) {
    enabled = Boolean(isVisible);
    syncVisibility();
    return enabled;
  }

  function isVisible() {
    return enabled;
  }

  function dispose() {
    wrapper.remove();
  }

  return {
    draw,
    setStarted,
    setVisible,
    isVisible,
    dispose,
  };
}
