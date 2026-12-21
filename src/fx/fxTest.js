import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createRenderer } from '../core/renderer.js';
import { createGameLoop } from '../core/gameLoop.js';
import { createOrb } from './OrbFX.js';
import { createScope } from './ScopeFX.js';

function createDeskSurfaceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181c24';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed dark laminate grain
  for (let i = 0; i < 420; i++) {
    const y = (i * 19) % 256;
    const x = (i * 47) % 256;
    const w = 24 + (i % 48);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, w, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function createLabFloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0a0e16';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(130, 155, 190, 0.08)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 1, 126, 126);
  ctx.strokeRect(1, 129, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  return tex;
}

function buildLabEnvironment(scene) {
  const envGroup = new THREE.Group();
  envGroup.name = 'FxTestBench';

  // Dark tiled lab floor
  const floorTex = createLabFloorTexture();
  const floorGeo = new THREE.PlaneGeometry(18, 18);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.88,
    metalness: 0.06,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  envGroup.add(floorMesh);

  // Dark laboratory desk/table (top at y = 0.78)
  const deskTex = createDeskSurfaceTexture();
  const deskTopGeo = new THREE.BoxGeometry(2.55, 0.055, 1.08);
  const deskTopMat = new THREE.MeshStandardMaterial({
    map: deskTex,
    roughness: 0.56,
    metalness: 0.12,
  });
  const deskTop = new THREE.Mesh(deskTopGeo, deskTopMat);
  deskTop.position.set(0, 0.7525, 0);
  deskTop.receiveShadow = true;
  envGroup.add(deskTop);

  // Desk metal frame legs
  const legGeo = new THREE.BoxGeometry(0.055, 0.725, 0.055);
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x1e242e,
    roughness: 0.45,
    metalness: 0.55,
  });
  const legOffsets = [
    [-1.16, 0.3625, 0.44],
    [1.16, 0.3625, 0.44],
    [-1.16, 0.3625, -0.44],
    [1.16, 0.3625, -0.44],
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(lx, ly, lz);
    envGroup.add(leg);
  }

  scene.add(envGroup);

  return {
    dispose() {
      floorGeo.dispose();
      floorMat.dispose();
      floorTex.dispose();
      deskTopGeo.dispose();
      deskTopMat.dispose();
      deskTex.dispose();
      legGeo.dispose();
      legMat.dispose();
    },
  };
}

function makeButton(label, active = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.className = active
    ? 'rounded border border-teal-400/60 bg-teal-500/20 px-2 py-1 text-[11px] font-medium text-teal-100 transition-colors'
    : 'rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors';
  return btn;
}

function setActiveGroup(buttons, activeKey) {
  for (const [key, btn] of Object.entries(buttons)) {
    const isActive = key === activeKey;
    btn.className = isActive
      ? 'rounded border border-pink-400/65 bg-pink-500/25 px-2 py-1 text-[11px] font-medium text-pink-100 transition-colors'
      : 'rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors';
  }
}

function setActiveScopeGroup(buttons, activeKey) {
  for (const [key, btn] of Object.entries(buttons)) {
    const isActive = key === activeKey;
    btn.className = isActive
      ? 'rounded border border-teal-400/65 bg-teal-500/25 px-2 py-1 text-[11px] font-medium text-teal-100 transition-colors'
      : 'rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white transition-colors';
  }
}

export function startFxTest() {
  const viewport = document.getElementById('viewport');
  viewport.innerHTML = '';

  const canvasMount = document.createElement('div');
  canvasMount.className = 'absolute inset-0 overflow-hidden';
  viewport.appendChild(canvasMount);

  const display = createRenderer(canvasMount);
  const { renderer, isSoftwareGl } = display;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050814);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    50,
    window.innerWidth / window.innerHeight,
    0.1,
    80,
  );

  function resetCameraFraming() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    if (aspect < 1.0) {
      camera.position.set(0, 1.7, 3.25);
    } else {
      camera.position.set(0, 1.44, 2.35);
    }
    controls.target.set(0, 1.04, 0.04);
    controls.update();
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 0.7;
  controls.maxDistance = 6.5;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minPolarAngle = 0.15;
  resetCameraFraming();

  // Subtle horror-lab lighting (keeps dark mood while letting casing & desk read clearly)
  const hemiLight = new THREE.HemisphereLight(0x7392bf, 0x0c1018, 0.48);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xd9e3f2, 0.85);
  keyLight.position.set(2.4, 4.0, 2.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x4c6b94, 0.35);
  rimLight.position.set(-2.5, 2.2, -2.0);
  scene.add(rimLight);

  const bench = buildLabEnvironment(scene);

  // Asset A: Floating Orb (left side, floating above table height)
  const orb = createOrb({
    color: 0xff45a8,
    secondaryColor: 0xc97bff,
    quality: 'medium',
    scale: 0.48,
    speed: 1.0,
    fogInfluence: 0.0,
    pointLight: true,
    pixelRatio: display.getPixelRatioStep(),
  });
  orb.group.position.set(-0.62, 1.24, 0.04);
  scene.add(orb.group);

  // Asset B: CRT Oscilloscope (right side, resting flush on desk at y = 0.78)
  const scope = createScope({
    quality: 'medium',
    pointLight: true,
    fogInfluence: 0.0,
  });
  scope.group.position.set(0.54, 0.78, 0.02);
  scope.group.rotation.y = -0.18;
  scene.add(scope.group);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // --- UI Overlay (Top-left stats + Collapsible Bottom Dock) ---
  const topBar = document.createElement('div');
  topBar.className =
    'pointer-events-auto absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2';

  const statsBox = document.createElement('div');
  statsBox.className =
    'flex items-center gap-3 rounded-lg border border-slate-700/80 bg-[#080c16]/90 px-3 py-1.5 text-xs text-slate-200 shadow-lg';

  const titleSpan = document.createElement('span');
  titleSpan.className = 'font-semibold tracking-wide text-slate-100';
  titleSpan.textContent = 'Ward 13 · FX Lab';

  const metricsSpan = document.createElement('span');
  metricsSpan.className = 'font-mono text-[11px] text-teal-300';
  metricsSpan.textContent = 'FPS -- | Draws -- | Tris --';

  statsBox.append(titleSpan, metricsSpan);

  const navActions = document.createElement('div');
  navActions.className = 'flex items-center gap-2';

  const togglePanelBtn = makeButton('Hide Panel', false);
  const backLink = document.createElement('a');
  backLink.href = './';
  backLink.textContent = '← Game';
  backLink.className =
    'rounded border border-slate-700/80 bg-[#080c16]/90 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-slate-500 hover:text-white';

  navActions.append(togglePanelBtn, backLink);
  topBar.append(statsBox, navActions);
  viewport.appendChild(topBar);

  // Bottom Control Dock
  const dockWrap = document.createElement('div');
  dockWrap.className =
    'pointer-events-auto absolute bottom-3 left-1/2 z-20 w-[min(940px,96vw)] -translate-x-1/2 rounded-xl border border-slate-700/80 bg-[#080c16]/92 p-2.5 text-slate-200 shadow-2xl transition-transform duration-200';

  const dockTopRow = document.createElement('div');
  dockTopRow.className =
    'mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-1.5 text-[11px]';

  const hintText = document.createElement('span');
  hintText.className = 'text-slate-400';
  hintText.textContent = 'Drag to orbit · Pinch/scroll to zoom · Two-finger pan';

  const sceneBtns = document.createElement('div');
  sceneBtns.className = 'flex items-center gap-1.5';

  let lightsOn = true;
  let fogOn = false;
  const lightsBtn = makeButton('Point Lights: ON', true);
  const fogBtn = makeButton('Heavy Fog: OFF', false);
  const resetCamBtn = makeButton('Reset View', false);

  lightsBtn.addEventListener('click', () => {
    lightsOn = !lightsOn;
    orb.setPointLightEnabled(lightsOn);
    scope.setPointLightEnabled(lightsOn);
    lightsBtn.textContent = lightsOn ? 'Point Lights: ON' : 'Point Lights: OFF';
    lightsBtn.className = lightsOn
      ? 'rounded border border-teal-400/60 bg-teal-500/20 px-2 py-1 text-[11px] font-medium text-teal-100'
      : 'rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300';
  });

  fogBtn.addEventListener('click', () => {
    fogOn = !fogOn;
    scene.fog = fogOn ? new THREE.FogExp2(0x0d1522, 0.24) : null;
    scene.background = new THREE.Color(fogOn ? 0x0d1522 : 0x050814);
    fogBtn.textContent = fogOn ? 'Heavy Fog: ON' : 'Heavy Fog: OFF';
    fogBtn.className = fogOn
      ? 'rounded border border-amber-400/60 bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-100'
      : 'rounded border border-slate-700/80 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300';
  });

  resetCamBtn.addEventListener('click', resetCameraFraming);

  sceneBtns.append(lightsBtn, fogBtn, resetCamBtn);
  dockTopRow.append(hintText, sceneBtns);

  // Two-column controls grid
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-2.5 md:grid-cols-2';

  // --- Left: Floating Orb Panel ---
  const orbCard = document.createElement('div');
  orbCard.className = 'rounded-lg border border-pink-500/25 bg-slate-900/60 p-2';

  const orbHeader = document.createElement('div');
  orbHeader.className = 'mb-1.5 flex items-center justify-between';
  const orbTitle = document.createElement('span');
  orbTitle.className = 'text-xs font-semibold text-pink-300';
  orbTitle.textContent = 'Floating Orb (Particle Swarm)';
  const orbInfo = document.createElement('span');
  orbInfo.className = 'font-mono text-[10px] text-slate-400';
  orbInfo.textContent = '1500 pts · 3 draws';
  orbHeader.append(orbTitle, orbInfo);

  // Phase buttons
  const phaseRow = document.createElement('div');
  phaseRow.className = 'mb-1.5 flex flex-wrap items-center gap-1';
  const phaseButtons = {};
  for (const p of ['auto', 'swirl', 'bloom', 'disc', 'dissolve']) {
    const label = p.charAt(0).toUpperCase() + p.slice(1);
    const btn = makeButton(label, p === 'auto');
    btn.addEventListener('click', () => {
      orb.setPhase(p);
      setActiveGroup(phaseButtons, p);
    });
    phaseButtons[p] = btn;
    phaseRow.appendChild(btn);
  }
  setActiveGroup(phaseButtons, 'auto');

  // Quality & Color row
  const orbMidRow = document.createElement('div');
  orbMidRow.className = 'mb-1.5 flex flex-wrap items-center justify-between gap-1.5';

  const tierRow = document.createElement('div');
  tierRow.className = 'flex items-center gap-1';
  const tierButtons = {};
  const tierLabels = { low: '800', medium: '1500', high: '2500' };
  for (const tier of ['low', 'medium', 'high']) {
    const btn = makeButton(tierLabels[tier], tier === 'medium');
    btn.addEventListener('click', () => {
      orb.setQuality(tier);
      setActiveGroup(tierButtons, tier);
      const st = orb.getStats();
      orbInfo.textContent = `${st.particles} pts · ${st.drawCalls} draws`;
    });
    tierButtons[tier] = btn;
    tierRow.appendChild(btn);
  }
  setActiveGroup(tierButtons, 'medium');

  const colorWrap = document.createElement('div');
  colorWrap.className = 'flex items-center gap-1.5 text-[11px] text-slate-300';
  const colorLabel = document.createElement('span');
  colorLabel.textContent = 'Color';
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = '#ff45a8';
  colorInput.className = 'h-6 w-8 cursor-pointer rounded border border-slate-600 bg-transparent p-0';
  colorInput.addEventListener('input', () => {
    orb.setColors(colorInput.value);
  });
  colorWrap.append(colorLabel, colorInput);

  orbMidRow.append(tierRow, colorWrap);

  // Speed & Intensity sliders
  const orbSliders = document.createElement('div');
  orbSliders.className = 'grid grid-cols-2 gap-2 text-[11px] text-slate-300';

  const speedLabel = document.createElement('label');
  speedLabel.className = 'flex flex-col gap-0.5';
  const speedText = document.createElement('span');
  speedText.textContent = 'Speed: 1.0x';
  const speedRange = document.createElement('input');
  speedRange.type = 'range';
  speedRange.min = '0.2';
  speedRange.max = '2.5';
  speedRange.step = '0.1';
  speedRange.value = '1.0';
  speedRange.className = 'accent-pink-400';
  speedRange.addEventListener('input', () => {
    const v = Number(speedRange.value);
    orb.setSpeed(v);
    speedText.textContent = `Speed: ${v.toFixed(1)}x`;
  });
  speedLabel.append(speedText, speedRange);

  const intLabel = document.createElement('label');
  intLabel.className = 'flex flex-col gap-0.5';
  const intText = document.createElement('span');
  intText.textContent = 'Intensity: 1.00';
  const intRange = document.createElement('input');
  intRange.type = 'range';
  intRange.min = '0';
  intRange.max = '1';
  intRange.step = '0.05';
  intRange.value = '1';
  intRange.className = 'accent-pink-400';
  intRange.addEventListener('input', () => {
    const v = Number(intRange.value);
    orb.setIntensity(v);
    intText.textContent = `Intensity: ${v.toFixed(2)}`;
  });
  intLabel.append(intText, intRange);

  orbSliders.append(speedLabel, intLabel);
  orbCard.append(orbHeader, phaseRow, orbMidRow, orbSliders);

  // --- Right: CRT Oscilloscope Panel ---
  const scopeCard = document.createElement('div');
  scopeCard.className = 'rounded-lg border border-teal-500/25 bg-slate-900/60 p-2';

  const scopeHeader = document.createElement('div');
  scopeHeader.className = 'mb-1.5 flex items-center justify-between';
  const scopeTitle = document.createElement('span');
  scopeTitle.className = 'text-xs font-semibold text-teal-300';
  scopeTitle.textContent = 'CRT Oscilloscope (XY Vector)';
  const scopeInfo = document.createElement('span');
  scopeInfo.className = 'font-mono text-[10px] text-slate-400';
  scopeInfo.textContent = '256px · 3 draws';
  scopeHeader.append(scopeTitle, scopeInfo);

  const patternRow = document.createElement('div');
  patternRow.className = 'mb-1.5 flex flex-wrap items-center gap-1';
  const patternButtons = {};
  const patternLabels = {
    auto: 'Auto',
    snowflake: 'Snowflake',
    tiled: 'Tiled',
    figure: 'Figure',
    waves: 'Waves',
  };
  for (const pat of ['auto', 'snowflake', 'tiled', 'figure', 'waves']) {
    const btn = makeButton(patternLabels[pat], pat === 'auto');
    btn.addEventListener('click', () => {
      scope.setPattern(pat);
      setActiveScopeGroup(patternButtons, pat);
    });
    patternButtons[pat] = btn;
    patternRow.appendChild(btn);
  }
  setActiveScopeGroup(patternButtons, 'auto');

  const scopeMidRow = document.createElement('div');
  scopeMidRow.className = 'mb-1.5 flex flex-wrap items-center justify-between gap-2';

  let scopePowered = true;
  const powerBtn = makeButton('Power: ON', true);
  powerBtn.addEventListener('click', () => {
    scopePowered = !scopePowered;
    scope.setPowered(scopePowered);
    powerBtn.textContent = scopePowered ? 'Power: ON' : 'Power: OFF';
    powerBtn.className = scopePowered
      ? 'rounded border border-emerald-400/60 bg-emerald-500/20 px-2 py-1 text-[11px] font-medium text-emerald-100'
      : 'rounded border border-rose-500/50 bg-rose-950/50 px-2 py-1 text-[11px] font-medium text-rose-200';
  });

  const qualRow = document.createElement('div');
  qualRow.className = 'flex items-center gap-1';
  const qualButtons = {};
  for (const [qKey, qLabel] of [
    ['medium', '256px'],
    ['high', '512px'],
  ]) {
    const btn = makeButton(qLabel, qKey === 'medium');
    btn.addEventListener('click', () => {
      scope.setQuality(qKey);
      setActiveScopeGroup(qualButtons, qKey);
      const st = scope.getStats();
      scopeInfo.textContent = `${st.canvasSize}px · ${st.drawCalls} draws`;
    });
    qualButtons[qKey] = btn;
    qualRow.appendChild(btn);
  }
  setActiveScopeGroup(qualButtons, 'medium');

  scopeMidRow.append(powerBtn, qualRow);

  const noiseLabel = document.createElement('label');
  noiseLabel.className = 'flex flex-col gap-0.5 text-[11px] text-slate-300';
  const noiseText = document.createElement('span');
  noiseText.textContent = 'Signal Noise: 0.00';
  const noiseRange = document.createElement('input');
  noiseRange.type = 'range';
  noiseRange.min = '0';
  noiseRange.max = '1';
  noiseRange.step = '0.02';
  noiseRange.value = '0';
  noiseRange.className = 'accent-teal-400';
  noiseRange.addEventListener('input', () => {
    const v = Number(noiseRange.value);
    scope.setNoise(v);
    noiseText.textContent = `Signal Noise: ${v.toFixed(2)}`;
  });
  noiseLabel.append(noiseText, noiseRange);

  scopeCard.append(scopeHeader, patternRow, scopeMidRow, noiseLabel);

  grid.append(orbCard, scopeCard);
  dockWrap.append(dockTopRow, grid);
  viewport.appendChild(dockWrap);

  let panelCollapsed = false;
  togglePanelBtn.addEventListener('click', () => {
    panelCollapsed = !panelCollapsed;
    dockWrap.style.transform = panelCollapsed ? 'translate(-50%, calc(100% + 24px))' : 'translate(-50%, 0)';
    togglePanelBtn.textContent = panelCollapsed ? 'Show Panel' : 'Hide Panel';
  });

  function onResize() {
    display.resize(camera);
  }
  window.addEventListener('resize', onResize);

  let frameCounter = 0;
  let fpsTimer = 0;
  let currentFps = 0;

  const loop = createGameLoop({
    renderer,
    isSoftwareGl,
    onFrame(dt, elapsed) {
      controls.update();
      orb.update(dt, elapsed);
      scope.update(dt, elapsed);

      renderer.render(scene, camera);

      frameCounter++;
      fpsTimer += dt;
      if (fpsTimer >= 0.4) {
        currentFps = Math.round(frameCounter / fpsTimer);
        frameCounter = 0;
        fpsTimer = 0;
        const calls = renderer.info.render.calls;
        const tris = renderer.info.render.triangles;
        metricsSpan.textContent = `FPS ${currentFps} | Draws ${calls} | Tris ${tris}`;
      }
    },
  });

  loop.start();

  return function disposeFxTest() {
    loop.dispose();
    window.removeEventListener('resize', onResize);
    controls.dispose();
    orb.dispose();
    scope.dispose();
    bench.dispose();
    envTex.dispose();
    renderer.dispose();
  };
}
