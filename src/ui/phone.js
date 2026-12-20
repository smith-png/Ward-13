import { getUnlockedClues } from '../data/clues.js';
import { getVisibleMessages } from '../data/messages.js';
import { phoneState, syncPhoneGlow } from '../player/phoneState.js';

const MAX_PHOTOS = 20;
const GRID_SLOTS = 9;

const APP_ICONS = {
  camera:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  gallery:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  clues:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
  messages:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  clock:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  torch:
    '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6c0 2-2 2-2 4v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V10c0-2-2-2-2-4V2h12z"/><line x1="6" y1="6" x2="18" y2="6"/><line x1="12" y1="12" x2="12" y2="14"/></svg>',
};

const APPS = [
  { id: 'camera', label: 'Camera', accent: 'border-sky-400/35 bg-sky-500/20 text-sky-200' },
  { id: 'gallery', label: 'Gallery', accent: 'border-indigo-400/35 bg-indigo-500/20 text-indigo-200' },
  { id: 'clues', label: 'Clues', accent: 'border-amber-400/35 bg-amber-500/20 text-amber-200' },
  { id: 'messages', label: 'Messages', accent: 'border-cyan-400/35 bg-cyan-500/20 text-cyan-200' },
  { id: 'clock', label: 'Clock', accent: 'border-slate-400/35 bg-slate-500/20 text-slate-200' },
  { id: 'torch', label: 'Torch', accent: 'border-yellow-400/35 bg-yellow-500/20 text-yellow-200' },
];

export function createPhoneUI(parent, handlers) {
  const {
    initialScale = 1,
    onRequestPhotoCapture,
    onToggleTorch,
    getFlashlightState,
    getClockState,
    onVisibilityChange,
    onFrameSizeChange,
  } = handlers;

  const photos = [];
  let nextPhotoNum = 1;
  let selectedPhotoId = null;
  let hideTimer = 0;
  let sizeScale = Math.max(0.6, Math.min(1, Number(initialScale) || 1));
  let isLargeMode = false;

  // Subtle centred 3:4 crop guide over the real 3D world while Camera app is active
  const worldCropGuide = document.createElement('div');
  worldCropGuide.className =
    'pointer-events-none fixed inset-0 z-[12] hidden items-center justify-center';
  worldCropGuide.innerHTML =
    '<div class="relative aspect-[3/4] h-[78vh] max-w-[84vw]">' +
    '<div class="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-white/50"></div>' +
    '<div class="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-white/50"></div>' +
    '<div class="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-white/50"></div>' +
    '<div class="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-white/50"></div>' +
    '</div>';
  parent.appendChild(worldCropGuide);

  function syncWorldCropGuide() {
    const show = phoneState.open && phoneState.activeApp === 'camera';
    worldCropGuide.classList.toggle('hidden', !show);
    worldCropGuide.classList.toggle('flex', show);
  }

  // Outer bottom-right smartphone frame (9:14 aspect ratio, slides up/down)
  const shell = document.createElement('div');
  shell.setAttribute('data-ui-interactive', 'true');
  shell.className =
    'phone-frame phone-drawer-transition pointer-events-auto fixed right-[max(0.75rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-[16] hidden translate-y-[calc(100%+28px)] flex-col overflow-visible border border-slate-500/45 bg-[#121721] transition-transform duration-200 ease-out';
  shell.style.setProperty('--phone-scale', String(sizeScale));

  // Hardware side buttons along the right outer edge (volume + power)
  const volumeBtnBar = document.createElement('div');
  volumeBtnBar.className =
    'pointer-events-none absolute top-[21%] -right-[3px] h-[11%] w-[3px] rounded-r-sm bg-slate-400/75';
  const powerBtnBar = document.createElement('div');
  powerBtnBar.className =
    'pointer-events-none absolute top-[36%] -right-[3px] h-[6.5%] w-[3px] rounded-r-sm bg-slate-300/80';

  // Top-edge Magnify button
  const magnifyBtn = document.createElement('button');
  magnifyBtn.type = 'button';
  magnifyBtn.setAttribute('data-ui-interactive', 'true');
  magnifyBtn.setAttribute('aria-label', 'Toggle large phone view');
  magnifyBtn.setAttribute('aria-pressed', 'false');
  magnifyBtn.className =
    'absolute -top-[22px] left-[13%] z-30 flex h-[22px] min-w-[34px] items-center justify-center rounded-t-md border border-b-0 border-slate-500/50 bg-[#181f2c] px-2 text-slate-200 shadow active:bg-slate-700';

  function renderMagnifyIcon() {
    magnifyBtn.setAttribute('aria-pressed', String(isLargeMode));
    magnifyBtn.innerHTML = isLargeMode
      ? '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>'
      : '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>';
  }
  renderMagnifyIcon();

  function notifyFrameLayout() {
    requestAnimationFrame(() => {
      if (onFrameSizeChange) {
        onFrameSizeChange(shell.offsetWidth);
      }
    });
  }

  function toggleMagnify() {
    isLargeMode = !isLargeMode;
    shell.classList.toggle('phone-frame-large', isLargeMode);
    renderMagnifyIcon();
    notifyFrameLayout();
    return isLargeMode;
  }

  magnifyBtn.addEventListener('click', () => {
    toggleMagnify();
  });

  // Inner rounded screen
  const screen = document.createElement('div');
  screen.className =
    'phone-screen phone-wallpaper relative flex h-full w-full flex-col overflow-hidden text-slate-100';

  // Small punch-hole front camera dot at top centre of screen
  const cameraDot = document.createElement('div');
  cameraDot.className =
    'pointer-events-none absolute top-1.5 left-1/2 z-30 h-2 w-2 -translate-x-1/2 rounded-full bg-[#020408] ring-1 ring-slate-600/60';

  // Brief camera white flash overlay (CSS only, does NOT light the world)
  const flashOverlay = document.createElement('div');
  flashOverlay.className =
    'pointer-events-none absolute inset-0 z-40 bg-white opacity-0 transition-opacity duration-150';

  // 1. Compact Android Status Bar (Time left + Signal right; clean, no glitch)
  const statusBar = document.createElement('div');
  statusBar.className =
    'relative z-10 flex h-7 shrink-0 items-center justify-between px-3 text-[11px] font-medium text-slate-200';

  const statusTime = document.createElement('span');
  statusTime.className = 'tabular-nums tracking-tight';
  statusTime.textContent = '22:00';

  const statusSignalWrap = document.createElement('div');
  statusSignalWrap.className = 'flex items-center gap-1 text-[11px]';
  const statusSignalIcon = document.createElement('span');
  statusSignalIcon.className = 'font-bold text-rose-400';
  statusSignalIcon.textContent = '×';
  const statusSignalText = document.createElement('span');
  statusSignalText.className = 'text-slate-300';
  statusSignalText.textContent = 'No signal';
  statusSignalWrap.append(statusSignalIcon, statusSignalText);

  statusBar.append(statusTime, statusSignalWrap);

  // 2. Main App Content Area
  const bodyWrap = document.createElement('div');
  bodyWrap.className = 'relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden';

  // Sub-app header bar with top-left back arrow (←)
  const appHeader = document.createElement('div');
  appHeader.className =
    'hidden shrink-0 items-center justify-between border-b border-white/10 bg-black/25 px-2.5 py-1.5';

  const appLeftGroup = document.createElement('div');
  appLeftGroup.className = 'flex items-center gap-1.5';

  const headerBackBtn = document.createElement('button');
  headerBackBtn.type = 'button';
  headerBackBtn.setAttribute('aria-label', 'Back');
  headerBackBtn.className =
    'flex h-7 w-7 items-center justify-center rounded-md text-slate-200 active:bg-white/10';
  headerBackBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>';
  headerBackBtn.addEventListener('click', () => {
    if (phoneState.activeApp === 'gallery' && selectedPhotoId !== null) {
      selectedPhotoId = null;
      renderGallery();
      return;
    }
    openApp('home');
  });

  const appTitle = document.createElement('span');
  appTitle.className = 'text-[13px] font-semibold tracking-tight text-slate-100';

  appLeftGroup.append(headerBackBtn, appTitle);

  const appCounter = document.createElement('span');
  appCounter.className = 'text-[11px] tabular-nums text-slate-400';
  appHeader.append(appLeftGroup, appCounter);

  const appScroll = document.createElement('div');
  appScroll.className = 'flex min-h-0 flex-1 flex-col overflow-y-auto p-2.5';

  bodyWrap.append(appHeader, appScroll);

  // --- Home Screen (3x3 Android grid, ~64px SVG icons, 3 reserved empty slots) ---
  const homeView = document.createElement('div');
  homeView.className = 'grid grid-cols-3 place-items-center gap-x-2 gap-y-3 pt-2';

  for (let i = 0; i < APPS.length; i++) {
    const app = APPS[i];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'flex w-full flex-col items-center gap-1.5 rounded-2xl py-1 active:bg-white/10';

    const badge = document.createElement('span');
    badge.className = `phone-app-tile flex items-center justify-center rounded-2xl border shadow-sm ${app.accent}`;
    badge.innerHTML = APP_ICONS[app.id] || '';

    const lbl = document.createElement('span');
    lbl.className = 'w-full truncate text-center text-[11px] font-medium text-slate-200';
    lbl.textContent = app.label;

    btn.append(badge, lbl);
    btn.addEventListener('click', () => openApp(app.id));
    homeView.appendChild(btn);
  }

  for (let slot = APPS.length; slot < GRID_SLOTS; slot++) {
    const emptySlot = document.createElement('div');
    emptySlot.setAttribute('aria-hidden', 'true');
    emptySlot.className = 'pointer-events-none flex w-full flex-col items-center gap-1.5 py-1';
    const placeholderTile = document.createElement('span');
    placeholderTile.className = 'phone-app-tile opacity-0';
    const placeholderLabel = document.createElement('span');
    placeholderLabel.className = 'text-[11px] opacity-0';
    placeholderLabel.textContent = '\u00a0';
    emptySlot.append(placeholderTile, placeholderLabel);
    homeView.appendChild(emptySlot);
  }

  // --- App 1: Camera View (portrait 3:4 viewfinder + round shutter) ---
  const cameraView = document.createElement('div');
  cameraView.className = 'hidden h-full flex-col items-center justify-between gap-2 py-1';

  const viewfinder = document.createElement('div');
  viewfinder.className =
    'relative flex aspect-[3/4] min-h-0 w-full max-w-[210px] flex-1 flex-col items-center justify-center rounded-xl border border-sky-400/35 bg-slate-950/60 p-3 text-center';
  viewfinder.innerHTML =
    '<div class="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 border-t-2 border-l-2 border-sky-300/65"></div>' +
    '<div class="pointer-events-none absolute top-2.5 right-2.5 h-3.5 w-3.5 border-t-2 border-r-2 border-sky-300/65"></div>' +
    '<div class="pointer-events-none absolute bottom-2.5 left-2.5 h-3.5 w-3.5 border-b-2 border-l-2 border-sky-300/65"></div>' +
    '<div class="pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 border-b-2 border-r-2 border-sky-300/65"></div>' +
    '<div class="h-4 w-4 rounded-full border border-sky-300/50"></div>';

  const camHint = document.createElement('p');
  camHint.className = 'mt-2 text-[11px] font-medium text-slate-200';
  camHint.textContent = 'Centred 3:4 portrait';
  const camLastInfo = document.createElement('p');
  camLastInfo.className = 'mt-0.5 text-[11px] tabular-nums text-slate-400';
  camLastInfo.textContent = '0 / 20 saved';
  viewfinder.append(camHint, camLastInfo);

  const shutterBtn = document.createElement('button');
  shutterBtn.type = 'button';
  shutterBtn.setAttribute('aria-label', 'Take photo');
  shutterBtn.className =
    'flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-white/15 p-1 active:scale-95';
  shutterBtn.innerHTML = '<span class="h-full w-full rounded-full bg-white"></span>';
  shutterBtn.addEventListener('click', () => {
    if (onRequestPhotoCapture) onRequestPhotoCapture();
  });

  cameraView.append(viewfinder, shutterBtn);

  // --- App 2: Gallery View (portrait 3:4 thumbnails) ---
  const galleryView = document.createElement('div');
  galleryView.className = 'hidden flex-col gap-2';

  const galleryEmpty = document.createElement('p');
  galleryEmpty.className = 'py-8 text-center text-xs text-slate-400';
  galleryEmpty.textContent = 'No photos taken yet.';

  const galleryGrid = document.createElement('div');
  galleryGrid.className = 'grid grid-cols-2 gap-1.5';

  const galleryDetail = document.createElement('div');
  galleryDetail.className = 'hidden flex-col gap-2';
  const detailImg = document.createElement('img');
  detailImg.className =
    'mx-auto aspect-[3/4] max-h-[260px] w-auto rounded-lg border border-white/15 bg-black object-contain';
  detailImg.alt = 'Captured photo';
  const detailMeta = document.createElement('div');
  detailMeta.className = 'text-center text-[11px] tabular-nums text-slate-300';
  const detailBtns = document.createElement('div');
  detailBtns.className = 'flex items-center gap-2';
  const detailBackBtn = document.createElement('button');
  detailBackBtn.type = 'button';
  detailBackBtn.className =
    'flex-1 rounded-lg border border-white/20 bg-slate-800 py-1.5 text-[11px] font-medium text-slate-100 active:bg-slate-700';
  detailBackBtn.textContent = 'Grid';
  detailBackBtn.addEventListener('click', () => {
    selectedPhotoId = null;
    renderGallery();
  });
  const detailDeleteBtn = document.createElement('button');
  detailDeleteBtn.type = 'button';
  detailDeleteBtn.className =
    'flex-1 rounded-lg border border-rose-400/40 bg-rose-500/20 py-1.5 text-[11px] font-medium text-rose-200 active:bg-rose-500/35';
  detailDeleteBtn.textContent = 'Delete';
  detailDeleteBtn.addEventListener('click', () => {
    if (selectedPhotoId !== null) {
      const idx = photos.findIndex((p) => p.id === selectedPhotoId);
      if (idx !== -1) photos.splice(idx, 1);
      selectedPhotoId = null;
      renderGallery();
    }
  });
  detailBtns.append(detailBackBtn, detailDeleteBtn);
  galleryDetail.append(detailImg, detailMeta, detailBtns);

  galleryView.append(galleryEmpty, galleryGrid, galleryDetail);

  // --- App 4: Clue Log View ---
  const cluesView = document.createElement('div');
  cluesView.className = 'hidden flex-col gap-2';

  // --- App 5: Messages & Voice Notes View ---
  const messagesView = document.createElement('div');
  messagesView.className = 'hidden flex-col gap-2';

  // --- App 6: Clock & Night Timer View ---
  const clockView = document.createElement('div');
  clockView.className = 'hidden h-full flex-col items-center justify-center gap-2 py-4 text-center';
  const clockBig = document.createElement('div');
  clockBig.className = 'text-4xl font-bold tracking-wider text-slate-100 tabular-nums';
  clockBig.textContent = '22:00';
  const clockModeBadge = document.createElement('div');
  clockModeBadge.className = 'text-[11px] font-medium uppercase tracking-wider text-slate-400';
  const clockNightTimer = document.createElement('div');
  clockNightTimer.className =
    'mt-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200';
  clockView.append(clockBig, clockModeBadge, clockNightTimer);

  // --- App 7: Torch View ---
  const torchView = document.createElement('div');
  torchView.className = 'hidden h-full flex-col items-center justify-center gap-3 py-3 text-center';
  const torchStatusMsg = document.createElement('p');
  torchStatusMsg.className = 'text-xs font-medium text-amber-200';
  const torchSubMsg = document.createElement('p');
  torchSubMsg.className = 'text-[11px] text-slate-400';
  torchSubMsg.textContent = 'Emergency phone LED (short range, no battery drain).';
  const torchBtn = document.createElement('button');
  torchBtn.type = 'button';
  torchBtn.className =
    'min-h-[42px] w-full rounded-xl border border-white/20 bg-slate-800 text-xs font-semibold text-slate-100 active:bg-slate-700';
  torchBtn.addEventListener('click', () => {
    if (onToggleTorch) onToggleTorch();
    renderTorchView();
  });
  torchView.append(torchStatusMsg, torchBtn, torchSubMsg);

  appScroll.append(
    homeView,
    cameraView,
    galleryView,
    cluesView,
    messagesView,
    clockView,
    torchView,
  );

  // 3. Bottom thin Android home-gesture pill bar
  const navBar = document.createElement('div');
  navBar.className = 'relative z-10 flex h-6 shrink-0 items-center justify-center bg-transparent';

  const homePillBtn = document.createElement('button');
  homePillBtn.type = 'button';
  homePillBtn.setAttribute('aria-label', 'Home');
  homePillBtn.className = 'flex h-6 w-28 items-center justify-center rounded-full active:opacity-60';
  homePillBtn.innerHTML = '<span class="h-1 w-20 rounded-full bg-slate-200/65"></span>';
  homePillBtn.addEventListener('click', () => {
    if (phoneState.activeApp !== 'home') {
      selectedPhotoId = null;
      openApp('home');
    } else {
      close();
    }
  });

  navBar.appendChild(homePillBtn);

  screen.append(cameraDot, flashOverlay, statusBar, bodyWrap, navBar);
  shell.append(volumeBtnBar, powerBtnBar, magnifyBtn, screen);
  parent.appendChild(shell);

  // --- View Renderers ---

  function hideAllViews() {
    homeView.classList.add('hidden');
    cameraView.classList.add('hidden');
    cameraView.classList.remove('flex');
    galleryView.classList.add('hidden');
    galleryView.classList.remove('flex');
    cluesView.classList.add('hidden');
    cluesView.classList.remove('flex');
    messagesView.classList.add('hidden');
    messagesView.classList.remove('flex');
    clockView.classList.add('hidden');
    clockView.classList.remove('flex');
    torchView.classList.add('hidden');
    torchView.classList.remove('flex');
  }

  function renderGallery() {
    appCounter.textContent = `${photos.length}/${MAX_PHOTOS}`;
    if (photos.length === 0) {
      galleryEmpty.classList.remove('hidden');
      galleryGrid.classList.add('hidden');
      galleryDetail.classList.add('hidden');
      galleryDetail.classList.remove('flex');
      return;
    }

    galleryEmpty.classList.add('hidden');
    if (selectedPhotoId !== null) {
      const p = photos.find((item) => item.id === selectedPhotoId);
      if (p) {
        galleryGrid.classList.add('hidden');
        galleryDetail.classList.remove('hidden');
        galleryDetail.classList.add('flex');
        detailImg.src = p.dataUrl;
        detailMeta.textContent = `${p.timestamp} · x:${p.x}, z:${p.z} · ${p.heading}°`;
        return;
      }
      selectedPhotoId = null;
    }

    galleryDetail.classList.add('hidden');
    galleryDetail.classList.remove('flex');
    galleryGrid.classList.remove('hidden');
    galleryGrid.innerHTML = '';

    for (let i = photos.length - 1; i >= 0; i--) {
      const p = photos[i];
      const card = document.createElement('button');
      card.type = 'button';
      card.className =
        'relative overflow-hidden rounded-lg border border-white/15 bg-black text-left active:opacity-80';
      const img = document.createElement('img');
      img.src = p.dataUrl;
      img.alt = `Photo ${p.id}`;
      img.className = 'aspect-[3/4] w-full object-cover';
      const stamp = document.createElement('span');
      stamp.className =
        'absolute right-1 bottom-1 rounded bg-black/75 px-1.5 py-0.5 text-[11px] tabular-nums text-slate-200';
      stamp.textContent = p.timestamp;
      card.append(img, stamp);
      card.addEventListener('click', () => {
        selectedPhotoId = p.id;
        renderGallery();
      });
      galleryGrid.appendChild(card);
    }
  }

  function renderClues() {
    const unlocked = getUnlockedClues();
    appCounter.textContent = `${unlocked.length} found`;
    cluesView.innerHTML = '';
    if (unlocked.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'py-8 text-center text-xs text-slate-400';
      empty.textContent = 'Nothing found yet';
      cluesView.appendChild(empty);
      return;
    }
    for (let i = 0; i < unlocked.length; i++) {
      const c = unlocked[i];
      const card = document.createElement('div');
      card.className = 'rounded-lg border border-amber-400/25 bg-slate-900/80 p-2.5';
      const title = document.createElement('div');
      title.className = 'text-xs font-semibold text-amber-200';
      title.textContent = c.title;
      const loc = document.createElement('div');
      loc.className = 'text-[11px] text-slate-400';
      loc.textContent = c.location;
      const body = document.createElement('p');
      body.className = 'mt-1 text-[11px] leading-snug text-slate-200';
      body.textContent = c.text;
      card.append(title, loc, body);
      cluesView.appendChild(card);
    }
  }

  function renderMessages() {
    const visible = getVisibleMessages();
    appCounter.textContent = `${visible.length} msgs`;
    messagesView.innerHTML = '';

    for (let i = 0; i < visible.length; i++) {
      const m = visible[i];
      const card = document.createElement('div');
      card.className = 'rounded-lg border border-white/15 bg-slate-900/80 p-2.5';

      const head = document.createElement('div');
      head.className = 'flex items-center justify-between gap-2';
      const sender = document.createElement('span');
      sender.className = 'text-xs font-semibold text-cyan-200';
      sender.textContent = m.sender;
      const badge = document.createElement('span');
      badge.className =
        m.source === 'signal'
          ? 'rounded bg-emerald-500/20 px-1.5 py-0.5 text-[11px] text-emerald-200'
          : 'rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-300';
      badge.textContent = m.source;
      head.append(sender, badge);

      const text = document.createElement('p');
      text.className = 'mt-1 text-[11px] leading-snug text-slate-200';
      text.textContent = m.text;

      card.append(head, text);

      if (m.hasVoiceNote) {
        const voiceBtn = document.createElement('button');
        voiceBtn.type = 'button';
        voiceBtn.className =
          'mt-1.5 rounded-md border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 active:bg-cyan-500/30';
        voiceBtn.textContent = '▶ Play voice note';
        voiceBtn.addEventListener('click', () => {
          console.log('audio later');
          voiceBtn.textContent = '▶ audio later';
        });
        card.appendChild(voiceBtn);
      }

      messagesView.appendChild(card);
    }
  }

  function renderClockView(clockState) {
    clockBig.textContent = clockState.timeString;
    clockModeBadge.textContent = clockState.mode === 'story' ? 'Mode: Story' : 'Mode: Free Roam';
    if (clockState.mode === 'story') {
      clockNightTimer.classList.remove('hidden');
      clockNightTimer.textContent = clockState.dawnReached
        ? 'Dawn reached (06:00)'
        : clockState.dawnCountdown;
    } else {
      clockNightTimer.classList.add('hidden');
    }
  }

  function renderTorchView() {
    const fl = getFlashlightState ? getFlashlightState() : { battery: 1, torchOn: false };
    if (fl.battery > 0) {
      torchStatusMsg.textContent = 'Flashlight still working';
      torchBtn.disabled = true;
      torchBtn.textContent = 'Torch: OFF (Flashlight ready)';
      torchBtn.className =
        'min-h-[42px] w-full cursor-not-allowed rounded-xl border border-white/10 bg-slate-900 text-[11px] font-medium text-slate-500';
    } else {
      torchBtn.disabled = false;
      torchStatusMsg.textContent = fl.torchOn ? 'Phone Torch is ON' : 'Flashlight dead — Torch ready';
      torchBtn.textContent = fl.torchOn ? 'Turn Torch OFF' : 'Turn Torch ON';
      torchBtn.className = fl.torchOn
        ? 'min-h-[42px] w-full rounded-xl border border-amber-400/60 bg-amber-500/25 text-xs font-semibold text-amber-100 active:bg-amber-500/35'
        : 'min-h-[42px] w-full rounded-xl border border-white/25 bg-slate-800 text-xs font-semibold text-slate-100 active:bg-slate-700';
    }
  }

  function openApp(appId) {
    const resolvedId = APPS.some((a) => a.id === appId) ? appId : 'home';
    phoneState.activeApp = resolvedId;
    hideAllViews();
    syncWorldCropGuide();

    if (resolvedId === 'home') {
      appHeader.classList.add('hidden');
      appHeader.classList.remove('flex');
      homeView.classList.remove('hidden');
      return;
    }

    const appMeta = APPS.find((a) => a.id === resolvedId);
    appTitle.textContent = appMeta ? appMeta.label : resolvedId;
    appCounter.textContent = '';
    appHeader.classList.remove('hidden');
    appHeader.classList.add('flex');

    if (resolvedId === 'camera') {
      cameraView.classList.remove('hidden');
      cameraView.classList.add('flex');
      camLastInfo.textContent = `${photos.length} / ${MAX_PHOTOS} saved`;
    } else if (resolvedId === 'gallery') {
      galleryView.classList.remove('hidden');
      galleryView.classList.add('flex');
      renderGallery();
    } else if (resolvedId === 'clues') {
      cluesView.classList.remove('hidden');
      cluesView.classList.add('flex');
      renderClues();
    } else if (resolvedId === 'messages') {
      messagesView.classList.remove('hidden');
      messagesView.classList.add('flex');
      renderMessages();
    } else if (resolvedId === 'clock') {
      clockView.classList.remove('hidden');
      clockView.classList.add('flex');
      if (getClockState) renderClockView(getClockState());
    } else if (resolvedId === 'torch') {
      torchView.classList.remove('hidden');
      torchView.classList.add('flex');
      renderTorchView();
    }
  }

  function open() {
    clearTimeout(hideTimer);
    phoneState.open = true;
    syncPhoneGlow();
    shell.style.display = 'flex';
    shell.classList.remove('hidden');
    requestAnimationFrame(() => {
      shell.classList.remove('translate-y-[calc(100%+28px)]');
      shell.classList.add('translate-y-0');
      if (onFrameSizeChange) onFrameSizeChange(shell.offsetWidth);
    });
    openApp(phoneState.activeApp || 'home');
    if (onVisibilityChange) onVisibilityChange(true);
  }

  function close() {
    clearTimeout(hideTimer);
    phoneState.open = false;
    syncPhoneGlow();
    syncWorldCropGuide();
    shell.classList.remove('translate-y-0');
    shell.classList.add('translate-y-[calc(100%+28px)]');
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    hideTimer = window.setTimeout(() => {
      if (!phoneState.open) {
        shell.style.display = 'none';
      }
    }, reduced ? 0 : 210);
    if (onVisibilityChange) onVisibilityChange(false);
  }

  function toggleOpen() {
    if (phoneState.open) close();
    else open();
    return phoneState.open;
  }

  function setSizeScale(nextScale) {
    sizeScale = Math.max(0.6, Math.min(1, Number(nextScale) || 1));
    shell.style.setProperty('--phone-scale', String(sizeScale));
    notifyFrameLayout();
    return sizeScale;
  }

  function addCapturedPhoto(dataUrl, meta) {
    // Brief white flash inside phone screen only (does not light the world)
    flashOverlay.classList.remove('opacity-0');
    flashOverlay.classList.add('opacity-90');
    window.setTimeout(() => {
      flashOverlay.classList.remove('opacity-90');
      flashOverlay.classList.add('opacity-0');
    }, 110);

    if (photos.length >= MAX_PHOTOS) {
      photos.shift();
    }
    const record = {
      id: nextPhotoNum++,
      dataUrl,
      timestamp: meta.timestamp,
      x: meta.x,
      z: meta.z,
      heading: meta.heading,
      clueId: null,
    };
    photos.push(record);
    camLastInfo.textContent = `${photos.length} / ${MAX_PHOTOS} saved`;
    if (phoneState.open && phoneState.activeApp === 'gallery') {
      renderGallery();
    }
  }

  // Cached values so we perform zero unnecessary DOM writes while open, and ZERO DOM work while closed
  let lastTimeText = '';
  let lastSignalVal = -1;
  let lastBatteryDead = null;
  let lastTorchState = null;

  function update(_now, clockState, _pose, flState) {
    if (!phoneState.open) return;

    if (clockState.timeString !== lastTimeText) {
      lastTimeText = clockState.timeString;
      statusTime.textContent = lastTimeText;
    }

    if (phoneState.signalLevel !== lastSignalVal) {
      lastSignalVal = phoneState.signalLevel;
      if (lastSignalVal === 1) {
        statusSignalIcon.className = 'font-bold text-emerald-400';
        statusSignalIcon.textContent = '▮';
        statusSignalText.textContent = 'Weak signal';
      } else {
        statusSignalIcon.className = 'font-bold text-rose-400';
        statusSignalIcon.textContent = '×';
        statusSignalText.textContent = 'No signal';
      }
    }

    if (phoneState.activeApp === 'clock') {
      renderClockView(clockState);
    } else if (phoneState.activeApp === 'torch') {
      const dead = flState.battery <= 0;
      if (dead !== lastBatteryDead || flState.torchOn !== lastTorchState) {
        lastBatteryDead = dead;
        lastTorchState = flState.torchOn;
        renderTorchView();
      }
    }
  }

  function refreshActiveDataViews() {
    if (!phoneState.open) return;
    if (phoneState.activeApp === 'clues') renderClues();
    else if (phoneState.activeApp === 'messages') renderMessages();
    else if (phoneState.activeApp === 'torch') renderTorchView();
    else if (phoneState.activeApp === 'clock' && getClockState) renderClockView(getClockState());
  }

  function onWindowResize() {
    if (phoneState.open) {
      notifyFrameLayout();
    }
  }
  window.addEventListener('resize', onWindowResize);

  function dispose() {
    clearTimeout(hideTimer);
    window.removeEventListener('resize', onWindowResize);
    worldCropGuide.remove();
    shell.remove();
  }

  return {
    open,
    close,
    toggleOpen,
    setSizeScale,
    toggleMagnify,
    addCapturedPhoto,
    update,
    refreshActiveDataViews,
    dispose,
  };
}
