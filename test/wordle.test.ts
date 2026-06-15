import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../src/game/wordle.js';

test('all letters correct', () => {
  assert.deepEqual(score('crane', 'crane'), ['hit', 'hit', 'hit', 'hit', 'hit']);
});

test('no letters in common', () => {
  assert.deepEqual(score('crane', 'spilt'), ['miss', 'miss', 'miss', 'miss', 'miss']);
});

test('duplicate guess letters do not over-count (alloy / lulls)', () => {
  // answer ALLOY has two Ls. Guess LULLS has three. One L is exact (index 2);
  // exactly one of the remaining Ls is "present", the rest miss.
  assert.deepEqual(score('lulls', 'alloy'), ['present', 'miss', 'hit', 'miss', 'miss']);
});

test('exact matches consume letters before present (tease / stare)', () => {
  assert.deepEqual(score('tease', 'stare'), ['present', 'miss', 'hit', 'present', 'hit']);
});

test('extra guess copies of a single answer letter miss (eerie / abide)', () => {
  // ABIDE has one E; the only E that scores is the exact one at index 4.
  assert.deepEqual(score('eerie', 'abide'), ['miss', 'miss', 'miss', 'present', 'hit']);
});
