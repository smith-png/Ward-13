/**
 * Placeholder messages and voice notes for Phone v1.
 * `source: 'saved'` messages start unlocked.
 * `source: 'signal'` messages unlock when `unlockSignalMessages()` is called.
 * Keep all text generic and fictional (no story content yet).
 */

export const messages = [
  {
    id: 'msg_saved_1',
    sender: 'Placeholder Contact A',
    text: 'Placeholder message 1 (saved).',
    source: 'saved',
    unlocked: true,
    hasVoiceNote: false,
  },
  {
    id: 'msg_saved_2',
    sender: 'Placeholder Contact B',
    text: 'Placeholder message 2 (saved voice note).',
    source: 'saved',
    unlocked: true,
    hasVoiceNote: true,
  },
  {
    id: 'msg_signal_1',
    sender: 'Placeholder Signal Sender',
    text: 'Placeholder message 1 (signal).',
    source: 'signal',
    unlocked: false,
    hasVoiceNote: false,
  },
];

export function getVisibleMessages() {
  return messages.filter((msg) => msg.unlocked);
}

export function unlockSignalMessages() {
  let newlyUnlocked = 0;
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].source === 'signal' && !messages[i].unlocked) {
      messages[i].unlocked = true;
      newlyUnlocked++;
    }
  }
  return newlyUnlocked > 0;
}
