import { signalSpots } from '../world/campusData.js';
import { unlockSignalMessages } from '../data/messages.js';

/**
 * Shared phone state for future presence attraction and UI/debug inspection.
 */
export const phoneState = {
  open: false,
  activeApp: 'home',
  screenOn: false,
  glow: 0,
  signalLevel: 0,
  torchOn: false,
};

let simulatedSignal = false;
let spotSignal = 0;
let spotCheckTimer = 0;
const visitedSpotIds = new Set();

export function syncPhoneGlow() {
  phoneState.screenOn = phoneState.open;
  phoneState.glow = phoneState.open || phoneState.torchOn ? 1 : 0;
}

export function setSimulatedSignal(enabled) {
  simulatedSignal = Boolean(enabled);
  phoneState.signalLevel = simulatedSignal || spotSignal ? 1 : 0;
  return phoneState.signalLevel;
}

export function toggleSimulatedSignal() {
  return setSimulatedSignal(!simulatedSignal);
}

export function isSimulatedSignal() {
  return simulatedSignal;
}

/**
 * Checks player [x, z] against campusData.signalSpots at most once every 0.25 s.
 * Unlocks signal messages on first visit to any spot.
 */
export function updateSignalSpots(px, pz, dt) {
  spotCheckTimer += dt;
  if (spotCheckTimer < 0.25) return phoneState.signalLevel;
  spotCheckTimer = 0;

  let insideSpot = null;
  for (let i = 0; i < signalSpots.length; i++) {
    const spot = signalSpots[i];
    const sx = spot.position[0];
    const sz = spot.position[1];
    const r = spot.radius ?? 6;
    const dx = px - sx;
    const dz = pz - sz;
    if (dx * dx + dz * dz <= r * r) {
      insideSpot = spot;
      break;
    }
  }

  if (insideSpot) {
    spotSignal = 1;
    if (!visitedSpotIds.has(insideSpot.id)) {
      visitedSpotIds.add(insideSpot.id);
      unlockSignalMessages();
    }
  } else {
    spotSignal = 0;
  }

  phoneState.signalLevel = simulatedSignal || spotSignal ? 1 : 0;
  return phoneState.signalLevel;
}
