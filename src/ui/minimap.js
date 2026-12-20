const UPDATE_INTERVAL_MS = 1000 / 15; // 15 Hz
const VIEW_RADIUS_METRES = 120;
const MAX_STATIC_DIM_PX = 1800;
const MAX_MAP_LABELS = 5;

const NAMED_MINIMAP_LABELS = {
  college: 'College',
  hospital: 'Hospital',
  central_canteen: 'Central Canteen',
  pulse_cafe: 'Pulse Cafe',
  apex_house: 'Apex House',
  meridien_house: 'Meridien House',
  engineering_college: 'Engineering College',
  dental_college: 'Dental College',
  nursing_college: 'Nursing College',
  ayurvedic_college: 'Ayurvedic College',
  pharmacy_college_1: 'Pharmacy College 1',
  pharmacy_college_2: 'Pharmacy College 2',
};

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

function computePolygonCenter(points) {
  if (!Array.isArray(points) || points.length === 0) return null;
  let sumX = 0;
  let sumZ = 0;
  for (let i = 0; i < points.length; i++) {
    sumX += points[i][0];
    sumZ += points[i][1];
  }
  return {
    x: sumX / points.length,
    z: sumZ / points.length,
  };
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
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Stroke width matches fill colour (~1 final px) to close anti-aliasing seams between polygons
  const seamCloseWidth = Math.max(1.5, pxPerMetre * 1.15);

  // 1. Ground polygons first (fill + same-colour stroke)
  const grounds = worldData?.grounds || [];
  const groundColor = '#253e2b';
  ctx.fillStyle = groundColor;
  ctx.strokeStyle = groundColor;
  ctx.lineWidth = seamCloseWidth;
  for (let i = 0; i < grounds.length; i++) {
    if (tracePolygon(ctx, grounds[i]?.polygon, xMin, zMin, pxPerMetre)) {
      ctx.fill();
      ctx.stroke();
    }
  }

  // Optional subtle waterway
  const stream = worldData?.stream;
  if (stream?.points?.length >= 2) {
    ctx.strokeStyle = '#2b4d63';
    ctx.lineWidth = Math.max(2, (stream.width || 3) * pxPerMetre);
    if (tracePolyline(ctx, stream.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  // 2. Roads & Footpaths
  const roads = worldData?.roads || [];
  ctx.strokeStyle = '#4a5668';
  for (let i = 0; i < roads.length; i++) {
    const road = roads[i];
    ctx.lineWidth = Math.max(2.2, (road.width || 6) * pxPerMetre);
    if (tracePolyline(ctx, road.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  const footpaths = worldData?.footpaths || [];
  ctx.strokeStyle = '#6c7a8e';
  for (let i = 0; i < footpaths.length; i++) {
    const fp = footpaths[i];
    ctx.lineWidth = Math.max(1.4, (fp.width || 2.2) * pxPerMetre);
    if (tracePolyline(ctx, fp.points, xMin, zMin, pxPerMetre)) {
      ctx.stroke();
    }
  }

  // 3. Buildings on top (fill + same-colour stroke so main footprint and wings have zero seams)
  const buildings = worldData?.buildings || [];
  const buildingColor = '#93a1b2';
  ctx.fillStyle = buildingColor;
  ctx.strokeStyle = buildingColor;
  ctx.lineWidth = seamCloseWidth;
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

function buildBuildingLabels(worldData) {
  const buildings = worldData?.buildings || [];
  const labels = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const id = String(b.id || '');
    const displayText = NAMED_MINIMAP_LABELS[id];
    if (!displayText) continue;
    const center = computePolygonCenter(b.footprint);
    if (!center) continue;
    labels.push({
      id,
      text: displayText,
      x: center.x,
      z: center.z,
      halfW: 0,
      halfH: 6,
      dist: 0,
      sx: 0,
      sy: 0,
    });
  }
  return labels;
}

export function createMinimap(parent, worldData) {
  const staticLayer = buildStaticLayer(worldData);
  const labelEntries = buildBuildingLabels(worldData);

  const wrapper = document.createElement('div');
  wrapper.style.boxShadow =
    '0 4px 16px rgba(0, 0, 0, 0.65), 0 0 12px rgba(100, 130, 175, 0.14)';
  wrapper.className =
    'pointer-events-none fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-[15] hidden h-[clamp(110px,14vmin,150px)] w-[clamp(110px,14vmin,150px)] rounded-full sm:top-4 sm:right-4';

  const canvas = document.createElement('canvas');
  canvas.className = 'block h-full w-full';
  const ctx = canvas.getContext('2d');
  wrapper.appendChild(canvas);
  parent.appendChild(wrapper);

  let enabled = true;
  let labelsEnabled = true;
  let started = false;
  let lastDrawMs = 0;
  let cachedCssSize = 0;
  let cachedDpr = 0;
  let labelWidthsMeasured = false;

  // Reusable scratch buffers for zero per-frame allocations
  const candidates = [];
  const acceptedBoxes = [];
  for (let i = 0; i < MAX_MAP_LABELS; i++) {
    acceptedBoxes.push({ x1: 0, y1: 0, x2: 0, y2: 0 });
  }

  function syncVisibility() {
    const show = started && enabled;
    wrapper.classList.toggle('hidden', !show);
    if (show) {
      lastDrawMs = 0;
    }
  }

  function ensureCanvasSize() {
    const cssSize = wrapper.clientWidth;
    if (cssSize <= 0) return 0;
    const dpr = window.devicePixelRatio || 1;
    if (Math.abs(cssSize - cachedCssSize) > 0.5 || Math.abs(dpr - cachedDpr) > 0.01) {
      cachedCssSize = cssSize;
      cachedDpr = dpr;
      canvas.width = Math.max(64, Math.round(cssSize * dpr));
      canvas.height = Math.max(64, Math.round(cssSize * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      labelWidthsMeasured = false;
    }
    return cachedCssSize;
  }

  function ensureLabelMetrics() {
    if (labelWidthsMeasured) return;
    ctx.font = '9px "Special Elite", monospace';
    for (let i = 0; i < labelEntries.length; i++) {
      const entry = labelEntries[i];
      entry.halfW = ctx.measureText(entry.text).width * 0.5 + 3;
      entry.halfH = 6.5;
    }
    labelWidthsMeasured = true;
  }

  function drawLabels(pose, cx, cy, clipR, pxPerCss) {
    if (!labelsEnabled || labelEntries.length === 0) return;

    ensureLabelMetrics();
    const cosY = Math.cos(pose.yaw);
    const sinY = Math.sin(pose.yaw);

    candidates.length = 0;
    for (let i = 0; i < labelEntries.length; i++) {
      const entry = labelEntries[i];
      const dx = entry.x - pose.x;
      const dz = entry.z - pose.z;
      const dist = Math.hypot(dx, dz);
      if (dist > VIEW_RADIUS_METRES - 6) continue;

      const rx = dx * cosY - dz * sinY;
      const ry = dx * sinY + dz * cosY;
      entry.dist = dist;
      entry.sx = cx + rx * pxPerCss;
      entry.sy = cy + ry * pxPerCss;
      candidates.push(entry);
    }

    if (candidates.length === 0) return;

    // Sort nearest-first in-place
    for (let i = 1; i < candidates.length; i++) {
      const key = candidates[i];
      let j = i - 1;
      while (j >= 0 && candidates[j].dist > key.dist) {
        candidates[j + 1] = candidates[j];
        j--;
      }
      candidates[j + 1] = key;
    }

    ctx.font = '9px "Special Elite", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(5, 8, 20, 0.92)';
    ctx.fillStyle = '#e2e8f0';
    ctx.lineWidth = 2.6;

    const fadeStartR = clipR * 0.72;
    let acceptedCount = 0;

    for (let i = 0; i < candidates.length && acceptedCount < MAX_MAP_LABELS; i++) {
      const item = candidates[i];
      const bx1 = item.sx - item.halfW;
      const by1 = item.sy - item.halfH;
      const bx2 = item.sx + item.halfW;
      const by2 = item.sy + item.halfH;

      let overlaps = false;
      for (let k = 0; k < acceptedCount; k++) {
        const box = acceptedBoxes[k];
        if (bx1 < box.x2 && bx2 > box.x1 && by1 < box.y2 && by2 > box.y1) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const slot = acceptedBoxes[acceptedCount];
      slot.x1 = bx1;
      slot.y1 = by1;
      slot.x2 = bx2;
      slot.y2 = by2;
      acceptedCount++;

      const radialPx = item.dist * pxPerCss;
      let alpha = 1;
      if (radialPx > fadeStartR) {
        const t = Math.min(1, (radialPx - fadeStartR) / Math.max(1, clipR - fadeStartR));
        alpha = Math.max(0.12, 1 - t * 0.88);
      }

      ctx.globalAlpha = alpha;
      ctx.strokeText(item.text, item.sx, item.sy);
      ctx.fillText(item.text, item.sx, item.sy);
    }

    ctx.globalAlpha = 1;
  }

  function draw(pose, now = performance.now()) {
    if (!started || !enabled) return;
    if (now - lastDrawMs < UPDATE_INTERVAL_MS) return;

    const cssSize = ensureCanvasSize();
    if (cssSize <= 0) return;
    lastDrawMs = now;

    const cx = cssSize * 0.5;
    const cy = cssSize * 0.5;
    const outerR = cx - 1;
    const ringThickness = 4;
    const clipR = outerR - ringThickness - 0.5;
    const ringR = clipR + ringThickness * 0.5;

    const pxPerCss = clipR / VIEW_RADIUS_METRES;
    const staticScale = pxPerCss / staticLayer.pxPerMetre;
    const playerStaticX = (pose.x - staticLayer.xMin) * staticLayer.pxPerMetre;
    const playerStaticY = (pose.z - staticLayer.zMin) * staticLayer.pxPerMetre;

    ctx.clearRect(0, 0, cssSize, cssSize);

    // Smooth circular clip once per frame
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, clipR, 0, Math.PI * 2);
    ctx.clip();

    // Soft dark ground fill
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, cssSize, cssSize);

    // Pre-rendered static map rotated with player heading (forward = UP)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pose.yaw);
    ctx.scale(staticScale, staticScale);
    ctx.translate(-playerStaticX, -playerStaticY);
    ctx.drawImage(staticLayer.canvas, 0, 0);
    ctx.restore();

    // Subtle mid-range circle guide (60 m)
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, clipR * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // Player heading view cone
    const coneRadius = Math.max(18, clipR * 0.42);
    const coneGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coneRadius);
    coneGrad.addColorStop(0, 'rgba(226, 232, 240, 0.24)');
    coneGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, coneRadius, -Math.PI * 0.5 - 0.44, -Math.PI * 0.5 + 0.44);
    ctx.closePath();
    ctx.fill();

    // Building labels (upright, nearest-5, non-overlapping, faded near rim)
    drawLabels(pose, cx, cy, clipR, pxPerCss);

    // Centred player arrow pointing UP
    const arrowLen = 6;
    const arrowHalfW = 4.2;
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#070b14';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(cx, cy - arrowLen);
    ctx.lineTo(cx + arrowHalfW, cy + arrowLen * 0.72);
    ctx.lineTo(cx, cy + arrowLen * 0.28);
    ctx.lineTo(cx - arrowHalfW, cy + arrowLen * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft dark inner shadow for recessed depth
    const innerShadow = ctx.createRadialGradient(cx, cy, clipR * 0.72, cx, cy, clipR);
    innerShadow.addColorStop(0, 'rgba(2, 4, 10, 0)');
    innerShadow.addColorStop(1, 'rgba(2, 4, 10, 0.62)');
    ctx.fillStyle = innerShadow;
    ctx.beginPath();
    ctx.arc(cx, cy, clipR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Layered metallic bezel drawn ON TOP of the clip so edges are clean
    // 1. Main muted cold metallic ring (~4 px thick)
    const ringGrad = ctx.createLinearGradient(0, 0, cssSize, cssSize);
    ringGrad.addColorStop(0, '#505d72');
    ringGrad.addColorStop(0.5, '#343f50');
    ringGrad.addColorStop(1, '#242c39');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = ringThickness;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Outer thin dark edge
    ctx.strokeStyle = 'rgba(4, 7, 15, 0.94)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Inner thin highlight line
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, clipR + 0.35, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Tiny "N" notch seated right on the ring, rotating with the map
    const nx = cx + Math.sin(pose.yaw) * ringR;
    const ny = cy - Math.cos(pose.yaw) * ringR;
    const notchR = 6;
    ctx.fillStyle = '#0f1624';
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(nx, ny, notchR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#cbd5e1';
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

  function setLabelsVisible(isVisible) {
    labelsEnabled = Boolean(isVisible);
    lastDrawMs = 0;
    return labelsEnabled;
  }

  function areLabelsVisible() {
    return labelsEnabled;
  }

  function dispose() {
    wrapper.remove();
  }

  return {
    draw,
    setStarted,
    setVisible,
    isVisible,
    setLabelsVisible,
    areLabelsVisible,
    dispose,
  };
}
