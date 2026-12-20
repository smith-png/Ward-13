/**
 * Placeholder clues list for Phone v1 Clue Log.
 * Entries remain hidden until unlocked via `unlockClue(id)`.
 * Keep all placeholder text generic and fictional (no real names or incidents).
 */

export const clues = [
  {
    id: 'placeholder_clue_1',
    title: 'Placeholder Clue 1',
    location: 'Campus Grounds',
    text: 'Placeholder clue note 1 for testing the phone clue log.',
    unlocked: false,
  },
  {
    id: 'placeholder_clue_2',
    title: 'Placeholder Clue 2',
    location: 'Service Road',
    text: 'Placeholder clue note 2 for testing unlocked entries.',
    unlocked: false,
  },
];

export function getUnlockedClues() {
  return clues.filter((entry) => entry.unlocked);
}

export function unlockClue(id) {
  const entry = clues.find((item) => item.id === id);
  if (!entry) return { unlocked: false, entry: null };
  const changed = !entry.unlocked;
  entry.unlocked = true;
  return { unlocked: changed, entry };
}

export function unlockNextPlaceholderClue() {
  const locked = clues.find((item) => !item.unlocked);
  if (locked) {
    locked.unlocked = true;
    return { unlocked: true, entry: locked };
  }
  return { unlocked: false, entry: clues[0] || null };
}
