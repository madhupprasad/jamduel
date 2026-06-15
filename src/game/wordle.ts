import type { Mark } from '../types.js';

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;

// Score a guess against the answer, honouring duplicate letters correctly.
//
// The subtle case: answer "ALLOY", guess "LULLS". A naive pass that marks any
// matching letter as 'present' would light up too many L's. Real Wordle gives
// each answer-letter to exactly one guess position, preferring exact matches.
//
// Two passes:
//   1. Mark exact-position matches as 'hit' and consume those letters from a
//      pool of the answer's letters.
//   2. For the rest, mark 'present' only if the letter is still left in the
//      pool (and consume it), else 'miss'.
export function score(guess: string, answer: string): Mark[] {
  const g = guess.toLowerCase();
  const a = answer.toLowerCase();
  const marks: Mark[] = new Array(g.length).fill('miss');

  // pool = letters of the answer still available to be matched
  const pool = new Map<string, number>();
  for (const ch of a) pool.set(ch, (pool.get(ch) ?? 0) + 1);

  // pass 1: exact hits
  for (let i = 0; i < g.length; i++) {
    if (g[i] === a[i]) {
      marks[i] = 'hit';
      pool.set(g[i]!, pool.get(g[i]!)! - 1);
    }
  }

  // pass 2: present-but-misplaced, drawing from what the hits left behind
  for (let i = 0; i < g.length; i++) {
    if (marks[i] === 'hit') continue;
    const left = pool.get(g[i]!) ?? 0;
    if (left > 0) {
      marks[i] = 'present';
      pool.set(g[i]!, left - 1);
    }
  }

  return marks;
}

export function isSolved(marks: Mark[]): boolean {
  return marks.length === WORD_LENGTH && marks.every((m) => m === 'hit');
}
