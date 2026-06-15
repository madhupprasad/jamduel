import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { redis, closeRedis } from '../src/redis.js';
import { ping } from '../src/geo.js';
import { tryMatch } from '../src/matchmaker.js';
import type { Transport } from '../src/rooms.js';

const noop: Transport = { send() {} };

async function redisUp(): Promise<boolean> {
  try {
    await Promise.race([
      redis.ping(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 1000)),
    ]);
    return true;
  } catch {
    return false;
  }
}

async function cleanup(ids: string[]): Promise<void> {
  for (const id of ids) {
    await redis.del(`user:${id}:state`, `user:${id}:enqueued_at`, `user:${id}:room`);
  }
  await redis.del('mm:queue', 'jam:live', 'jam:seen');
}

after(async () => {
  await closeRedis();
});

// The single concurrency-critical guarantee: among many workers racing to claim
// the same pair, exactly one wins.
test('claimPair lets only one of many concurrent callers win', async (t) => {
  if (!(await redisUp())) return t.skip('redis not running (docker compose up -d)');

  await redis.set('user:cas-a:state', 'queued');
  await redis.set('user:cas-b:state', 'queued');

  const attempts = await Promise.all(
    Array.from({ length: 50 }, () => redis.claimPair('user:cas-a:state', 'user:cas-b:state')),
  );

  assert.equal(attempts.filter((r) => r === 1).length, 1, 'exactly one claim should win');
  assert.equal(await redis.get('user:cas-a:state'), 'matching');
  assert.equal(await redis.get('user:cas-b:state'), 'matching');

  await redis.del('user:cas-a:state', 'user:cas-b:state');
});

// Higher level: fire tryMatch for three co-located players at once. The CAS must
// ensure nobody is double-booked — exactly one pair ends up in a shared room.
test('tryMatch never double-books under concurrency', async (t) => {
  if (!(await redisUp())) return t.skip('redis not running (docker compose up -d)');

  const ids = ['mm-a', 'mm-b', 'mm-c'];
  await cleanup(ids);

  for (const id of ids) {
    await ping(id, 77.701 + Math.random() * 0.001, 12.956);
    await redis.set(`user:${id}:state`, 'queued');
    await redis.set(`user:${id}:enqueued_at`, Date.now());
  }

  await Promise.all(ids.map((id) => tryMatch(id, noop)));

  const states = await Promise.all(ids.map((id) => redis.get(`user:${id}:state`)));
  const inRoom = ids.filter((_, i) => states[i] === 'in_room');
  assert.equal(inRoom.length, 2, 'exactly one pair should be matched');

  const rooms = await Promise.all(inRoom.map((id) => redis.get(`user:${id}:room`)));
  assert.ok(rooms[0] && rooms[0] === rooms[1], 'matched pair must share one room');

  await cleanup(ids);
});
