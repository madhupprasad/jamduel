import { ALLOWED_WORDS } from './wordlist.js';

// Daily answers: a curated set of common, fair 5-letter words. The secret word
// is drawn from here so the daily duel is never an obscure dictionary entry.
// Guesses are validated against the much larger ALLOWED_WORDS (the full
// dictionary) so players can still try any real word.
export const ANSWERS: readonly string[] = [
  'alloy', 'crane', 'plumb', 'ghost', 'flock', 'brisk', 'mango', 'olive',
  'truck', 'delta', 'pixel', 'zebra', 'quilt', 'frost', 'amber', 'noble',
  'climb', 'about', 'above', 'abuse', 'actor', 'acute', 'admit', 'adopt',
  'adult', 'after', 'again', 'agent', 'agree', 'ahead', 'alarm', 'album',
  'alert', 'alike', 'alive', 'allow', 'alone', 'along', 'alter', 'angel',
  'anger', 'angle', 'angry', 'apart', 'apple', 'apply', 'arena', 'argue',
  'arise', 'array', 'aside', 'asset', 'audio', 'audit', 'avoid', 'award',
  'aware', 'badly', 'baker', 'bases', 'basic', 'beach', 'began', 'begin',
  'being', 'below', 'bench', 'birth', 'black', 'blade', 'blame', 'blank',
  'blast', 'blind', 'block', 'blood', 'board', 'boost', 'booth', 'bound',
  'brain', 'brand', 'brave', 'bread', 'break', 'breed', 'brick', 'bride',
  'brief', 'bring', 'broad', 'broke', 'brown', 'build', 'built', 'buyer',
  'cabin', 'cable', 'candy', 'cargo', 'carry', 'catch', 'cause', 'chain',
  'chair', 'chaos', 'charm', 'chart', 'chase', 'cheap', 'check', 'chest',
  'chief', 'child', 'china', 'chose', 'civil', 'claim', 'class', 'clean',
  'clear', 'click', 'cliff', 'clock', 'close', 'cloud', 'coach', 'coast',
  'could', 'count', 'court', 'cover', 'craft', 'crash', 'crazy', 'cream',
  'crime', 'cross', 'crowd', 'crown', 'crude', 'curve', 'cycle', 'daily',
  'dance', 'dated', 'dealt', 'death', 'debut', 'delay', 'dense', 'depth',
  'doing', 'doubt', 'dozen', 'draft', 'drama', 'drank', 'dream', 'dress',
  'drill', 'drink', 'drive', 'drove', 'dying', 'eager', 'early', 'earth',
  'eight', 'elite', 'empty', 'enemy', 'enjoy', 'enter', 'entry', 'equal',
  'error', 'event', 'every', 'exact', 'exist', 'extra', 'faith', 'false',
  'fault', 'favor', 'fence', 'fewer', 'fiber', 'field', 'fifth', 'fifty',
  'fight', 'final', 'first', 'fixed', 'flame', 'flash', 'fleet', 'fluid',
  'focus', 'force', 'forth', 'forty', 'forum', 'found', 'frame', 'frank',
  'fraud', 'fresh', 'front', 'fruit', 'fully', 'funny', 'giant', 'given',
  'glass', 'globe', 'going', 'grace', 'grade', 'grain', 'grand', 'grant',
  'grass', 'grave', 'great', 'green', 'gross', 'group', 'grown', 'guard',
  'guess', 'guest', 'guide', 'happy', 'harsh', 'heart', 'heavy', 'hence',
  'horse', 'hotel', 'house', 'human', 'ideal', 'image', 'index', 'inner',
  'input', 'issue', 'joint', 'judge', 'juice', 'known', 'label', 'labor',
  'large', 'laser', 'later', 'laugh', 'layer', 'learn', 'lease', 'least',
  'leave', 'legal', 'lemon', 'level', 'light', 'limit', 'lived', 'local',
  'logic', 'loose', 'lower', 'lucky', 'lunch', 'lying', 'magic', 'major',
  'maker', 'march', 'match', 'maybe', 'mayor', 'meant', 'medal', 'media',
  'metal', 'meter', 'might', 'minor', 'minus', 'mixed', 'model', 'money',
  'month', 'moral', 'motor', 'mount', 'mouse', 'mouth', 'movie', 'music',
  'needs', 'nerve', 'never', 'newly', 'night', 'noise', 'north', 'novel',
  'nurse', 'ocean', 'offer', 'often', 'order', 'other', 'ought', 'paint',
  'panel', 'paper', 'party', 'peace', 'phase', 'phone', 'photo', 'piano',
  'piece', 'pilot', 'pitch', 'place', 'plain', 'plane', 'plant', 'plate',
  'point', 'pound', 'power', 'press', 'price', 'pride', 'prime', 'print',
  'prior', 'prize', 'proof', 'proud', 'prove', 'queen', 'quick', 'quiet',
  'quite', 'radio', 'raise', 'range', 'rapid', 'ratio', 'reach', 'react',
  'ready', 'realm', 'rebel', 'refer', 'relax', 'reply', 'rifle', 'right',
  'rigid', 'rival', 'river', 'rough', 'round', 'route', 'royal', 'rural',
  'scale', 'scene', 'scope', 'score', 'sense', 'serve', 'seven', 'shall',
  'shape', 'share', 'sharp', 'sheet', 'shelf', 'shell', 'shift', 'shine',
  'shirt', 'shock', 'shoot', 'short', 'shown', 'sight', 'since', 'sixth',
  'sixty', 'sized', 'skill', 'sleep', 'slide', 'small', 'smart', 'smile',
  'smoke', 'snake', 'solid', 'solve', 'sorry', 'sound', 'south', 'space',
  'spare', 'speak', 'speed', 'spend', 'spent', 'split', 'spoke', 'sport',
  'staff', 'stage', 'stake', 'stand', 'start', 'state', 'steam', 'steel',
  'steep', 'stick', 'still', 'stock', 'stone', 'stood', 'store', 'storm',
  'story', 'strip', 'stuck', 'study', 'stuff', 'style', 'sugar', 'suite',
  'super', 'sweet', 'swift', 'swing', 'table', 'taken', 'taste', 'taxes',
  'teach', 'thank', 'theft', 'their', 'theme', 'there', 'these', 'thick',
  'thing', 'think', 'third', 'those', 'three', 'threw', 'throw', 'tiger',
  'tight', 'tired', 'title', 'today', 'topic', 'total', 'touch', 'tough',
  'tower', 'track', 'trade', 'trail', 'train', 'treat', 'trend', 'trial',
  'tried', 'tribe', 'trick', 'troop', 'truly', 'trust', 'truth',
  'twice', 'uncle', 'under', 'undue', 'union', 'unity', 'until', 'upper',
  'upset', 'urban', 'usage', 'usual', 'valid', 'value', 'video', 'virus',
  'visit', 'vital', 'voice', 'waste', 'watch', 'water', 'wheel', 'where',
  'which', 'while', 'white', 'whole', 'whose', 'woman', 'world', 'worry',
  'worse', 'worst', 'worth', 'would', 'wound', 'write', 'wrong', 'wrote',
  'yield', 'young', 'youth',
];

const ALLOWED = new Set<string>([...ALLOWED_WORDS, ...ANSWERS]);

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
