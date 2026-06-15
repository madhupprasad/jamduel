// End-to-end local smoke test: two passengers in the same ORR jam get matched,
// duel on today's word, and land on the leaderboards — all against local Docker
// Redis + Postgres, no cloud and no sockets.
//
//   docker compose up -d && npm run migrate && npm run simulate
import { ping } from '../src/geo.js';
import { enqueue, tryMatch } from '../src/matchmaker.js';
import { applyGuess, type Transport } from '../src/rooms.js';
import { wordForDay } from '../src/game/words.js';
import { istDayKey } from '../src/time.js';
import { getBoard } from '../src/leaderboard.js';
import { redis, closeRedis } from '../src/redis.js';
import { closeDb } from '../src/db.js';

const log: Transport = {
  send(userId, msg) {
    console.log(`  → ${userId.padEnd(8)} ${JSON.stringify(msg)}`);
  },
};

const alice = 'alice-01';
const bob = 'bob-02';
const word = wordForDay(istDayKey());
console.log(`today's word is "${word}"\n`);

// clean any prior run
await redis.del(`user:${alice}:room`, `user:${bob}:room`);

// both sitting in the ORR jam, ~300 m apart
await ping(alice, 77.701, 12.956);
await ping(bob, 77.704, 12.955);

console.log('enqueue both, then match alice…');
await enqueue(alice);
await enqueue(bob);
const result = await tryMatch(alice, log);
console.log(`match result: ${JSON.stringify(result)}\n`);

console.log('bob guesses, then alice solves it:');
await applyGuess(result.roomId!, bob, 'crate', log);
await applyGuess(result.roomId!, alice, word, log);

console.log('\ndaily board:');
console.log(JSON.stringify(await getBoard(`lb:daily:${istDayKey()}`, alice), null, 2));
console.log('\nORR jam board:');
console.log(JSON.stringify(await getBoard(`lb:jam:orr:${istDayKey()}`, alice), null, 2));

await closeRedis();
await closeDb();
