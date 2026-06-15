// Starter word list. Swap for a full 5-letter answer/allowed pair before launch.
// ANSWERS = words that can be the daily secret. ALLOWED = everything accepted
// as a guess (superset of ANSWERS).
export const ANSWERS = [
  'alloy', 'crane', 'plumb', 'ghost', 'wryly', 'flock', 'vexed', 'jumpy',
  'brisk', 'mango', 'olive', 'truck', 'delta', 'pixel', 'zebra', 'quilt',
  'frost', 'amber', 'noble', 'climb',
];

const ALLOWED = new Set<string>([
  ...ANSWERS,
  // a few extra valid guesses that aren't answers
  'audio', 'lulls', 'tares', 'roate', 'slate', 'crate', 'adieu', 'soare',
  'raise', 'arose', 'stare', 'trace', 'salet', 'least',
]);

export function isValidWord(word: string): boolean {
  return ALLOWED.has(word.toLowerCase());
}

// Deterministic daily word: every duel created on the same IST day shares one
// secret, which is what makes "daily" duels comparable and a leaderboard fair.
export function wordForDay(dayKey: string): string {
  let h = 0;
  for (let i = 0; i < dayKey.length; i++) {
    h = (h * 31 + dayKey.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(h) % ANSWERS.length;
  return ANSWERS[idx]!;
}
