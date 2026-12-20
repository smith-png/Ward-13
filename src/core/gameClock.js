/**
 * Game clock module for Ward 13.
 * Starts at 22:00, advances 1 game minute per 1 real second, stops at 06:00 (dawn).
 */

const START_HOUR = 22;
const NIGHT_MINUTES = 8 * 60; // 22:00 -> 06:00 = 480 minutes

export function createGameClock() {
  let minutesElapsed = 0; // 0 = 22:00, 480 = 06:00
  let dawnReached = false;
  let mode = 'freeRoam'; // 'freeRoam' | 'story'

  function update(dt) {
    if (dawnReached) return;
    // 1 real second = 1 game minute
    minutesElapsed += dt;
    if (minutesElapsed >= NIGHT_MINUTES) {
      minutesElapsed = NIGHT_MINUTES;
      dawnReached = true;
    }
  }

  function setTimeMinutes(elapsedMin) {
    minutesElapsed = Math.max(0, Math.min(NIGHT_MINUTES, Number(elapsedMin) || 0));
    dawnReached = minutesElapsed >= NIGHT_MINUTES;
    return getState();
  }

  function setMode(nextMode) {
    if (nextMode === 'freeRoam' || nextMode === 'story') {
      mode = nextMode;
    }
    return mode;
  }

  function toggleMode() {
    mode = mode === 'freeRoam' ? 'story' : 'freeRoam';
    return mode;
  }

  function getTimeString() {
    const wholeMinutes = Math.floor(minutesElapsed);
    const totalDayMinutes = (START_HOUR * 60 + wholeMinutes) % 1440;
    const hh = String(Math.floor(totalDayMinutes / 60)).padStart(2, '0');
    const mm = String(totalDayMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function getMinutesToDawn() {
    return Math.max(0, Math.ceil(NIGHT_MINUTES - minutesElapsed));
  }

  function getDawnCountdownString() {
    const mins = getMinutesToDawn();
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    return `Dawn in ${hh}:${mm}`;
  }

  function getState() {
    return {
      minutesElapsed: Math.floor(minutesElapsed),
      maxMinutes: NIGHT_MINUTES,
      timeString: getTimeString(),
      minutesToDawn: getMinutesToDawn(),
      dawnCountdown: getDawnCountdownString(),
      dawnReached,
      mode,
    };
  }

  return {
    update,
    setTimeMinutes,
    setMode,
    toggleMode,
    getTimeString,
    getMinutesToDawn,
    getDawnCountdownString,
    getState,
  };
}
