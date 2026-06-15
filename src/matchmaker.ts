import { redis, blockingRedis } from './redis.js';
import { config } from './config.js';
import { nearbyPlayers } from './geo.js';
import { createRoom, type Transport } from './rooms.js';

const QUEUE = 'mm:queue';

export async function enqueue(userId: string): Promise<void> {
  await redis.set(`user:${userId}:state`, 'queued');
  await redis.set(`user:${userId}:enqueued_at`, Date.now());
  await redis.rpush(QUEUE, userId);
}

export async function cancel(userId: string): Promise<void> {
  await redis.del(`user:${userId}:state`, `user:${userId}:enqueued_at`);
  await redis.lrem(QUEUE, 0, userId);
}

export interface MatchResult {
  status: 'matched' | 'requeued' | 'dropped';
  roomId?: string;
  partner?: string;
}

// Try to match one queued user. Pure-ish core, called by the worker loop and
// exercised directly by tests. Spinner-then-widen: hold at the tight radius
// for the spinner window, then widen (and drop the jam label) so nobody waits
// forever in a thin jam.
export async function tryMatch(userId: string, transport: Transport): Promise<MatchResult> {
  if ((await redis.get(`user:${userId}:state`)) !== 'queued') {
    return { status: 'dropped' };
  }

  const enqueuedAt = Number((await redis.get(`user:${userId}:enqueued_at`)) ?? Date.now());
  const waited = Date.now() - enqueuedAt;
  const local = waited < config.spinnerHoldMs;
  const radius = local ? config.matchRadiusKm : config.widenRadiusKm;

  const candidates = await nearbyPlayers(userId, radius);

  for (const partner of candidates) {
    if ((await redis.get(`user:${partner}:state`)) !== 'queued') continue;

    // claim BOTH atomically — only one worker can win this pair
    const [a, b] = [userId, partner].sort() as [string, string];
    const claimed = await redis.claimPair(`user:${a}:state`, `user:${b}:state`);
    if (claimed !== 1) continue; // someone else grabbed one of them; try next

    const room = await createRoom(a, b, /* keepLabel */ local, transport);
    return { status: 'matched', roomId: room.roomId, partner };
  }

  // no partner this pass — keep them queued and try again later
  await redis.rpush(QUEUE, userId);
  return { status: 'requeued' };
}

// Long-running worker. Run N of these (in-process for the MVP). BLPOP blocks on
// its own connection so it doesn't tie up the shared command client.
export async function runWorker(transport: Transport, signal?: AbortSignal): Promise<void> {
  while (!signal?.aborted) {
    const popped = await blockingRedis.blpop(QUEUE, 5);
    if (!popped) continue;
    const userId = popped[1];

    const res = await tryMatch(userId, transport);
    if (res.status === 'requeued') {
      // small backoff so an unmatchable user doesn't hot-loop the queue
      await sleep(500);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
