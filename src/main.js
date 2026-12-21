import './index.css';
import '@fontsource/im-fell-english-sc';
import '@fontsource/special-elite';
import { renderPhoneBlockPage } from './phoneBlock.js';

const PLAY_BYPASS_KEY = 'ward13_play_bypass';

function hasPlayBypass() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('play') === '1') {
      window.sessionStorage.setItem(PLAY_BYPASS_KEY, '1');
      return true;
    }
    return window.sessionStorage.getItem(PLAY_BYPASS_KEY) === '1';
  } catch {
    return window.location.search.includes('play=1');
  }
}

function isMobRoute() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return path === '/mob' || path.endsWith('/mob');
}

function isFxRoute() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  return (
    path === '/fx' ||
    path.endsWith('/fx') ||
    window.location.hash === '#/fx' ||
    window.location.search.includes('fx=1')
  );
}

function isPhoneDevice() {
  const isTouch =
    (navigator.maxTouchPoints || 0) > 0 ||
    'ontouchstart' in window ||
    Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  const shortSide = Math.min(
    window.screen?.width || window.innerWidth,
    window.screen?.height || window.innerHeight,
  );
  return isTouch && shortSide < 600;
}

const viewport = document.getElementById('viewport');
const bypass = hasPlayBypass();

if (isFxRoute()) {
  import('./fx/fxTest.js')
    .then((mod) => mod.startFxTest())
    .catch((err) => {
      console.error('Failed to initialize FX Lab:', err);
    });
} else if (isMobRoute() || (isPhoneDevice() && !bypass)) {
  renderPhoneBlockPage(viewport);
} else {
  import('./game.js')
    .then((mod) => mod.startGame())
    .catch((err) => {
      console.error('Failed to initialize Ward 13:', err);
    });
}
