import Redis from 'ioredis';
import { config } from './config.js';

export const redis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: null,
});

// A second connection: BLPOP blocks the connection it runs on, so the
// matchmaker must not share the command connection above.
export const blockingRedis = new Redis(config.redisUrl, {
  maxRetriesPerRequest: null,
});

// Atomic compare-and-set across BOTH players' state keys. Returns 1 only if
// both were still 'queued', flipping them to 'matching' in one step. This is
// the single concurrency-critical operation: it stops two matchmaker workers
// from double-booking the same player.
//
// KEYS[1], KEYS[2] = state keys for the two players.
const claimPairScript = `
if redis.call('GET', KEYS[1]) ~= 'queued' then return 0 end
if redis.call('GET', KEYS[2]) ~= 'queued' then return 0 end
redis.call('SET', KEYS[1], 'matching')
redis.call('SET', KEYS[2], 'matching')
return 1
`;

redis.defineCommand('claimPair', { numberOfKeys: 2, lua: claimPairScript });

declare module 'ioredis' {
  interface RedisCommander<Context> {
    claimPair(keyA: string, keyB: string): Promise<number>;
  }
}

export async function closeRedis(): Promise<void> {
  await Promise.all([redis.quit(), blockingRedis.quit()]);
}
