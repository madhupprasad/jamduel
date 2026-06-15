import { redis } from './redis.js';
import { pool } from './db.js';
import { config } from './config.js';
import { yesterdayKey } from './time.js';
import { MAX_GUESSES } from './game/wordle.js';

export type Outcome = 'win' | 'loss' | 'draw';

// Per-duel points. Losers still score a little so they stay on the board;
// fewer guesses and a fast solve reward actually playing well, not just often.
export function duelPoints(outcome: Outcome, guessesUsed: number, solvedMs: number): number {
  if (outcome === 'loss') return 5;
  if (outcome === 'draw') return 15;
  const base = 30;
  const fewer = (MAX_GUESSES - guessesUsed) * 8;
  const speed = solvedMs < 60_000 ? 10 : 0;
  return base + fewer + speed;
}

interface DuelResult {
  userId: string;
  outcome: Outcome;
  guessesUsed: number;
  solvedMs: number;
}

// Write a finished duel into every board it belongs to. Daily + jam boards are
// dated and TTL away on their own; alltime is kept forever.
export async function recordDuel(opts: {
  dayKey: string;
  corridor: string | null;
  players: [DuelResult, DuelResult];
}): Promise<void> {
  const { dayKey, corridor, players } = opts;
  const pipe = redis.multi();

  for (const p of players) {
    const counted = await withinOpponentCap(p.userId, otherId(players, p.userId), dayKey);
    if (!counted) continue; // anti-Sybil: stop farming the same opponent
    const pts = duelPoints(p.outcome, p.guessesUsed, p.solvedMs);

    pipe.zincrby(`lb:daily:${dayKey}`, pts, p.userId);
    pipe.zincrby('lb:alltime', pts, p.userId);
    if (corridor) {
      pipe.zincrby(`lb:jam:${corridor}:${dayKey}`, pts, p.userId);
      pipe.expire(`lb:jam:${corridor}:${dayKey}`, 172_800); // 2 days
    }
    pipe.expire(`lb:daily:${dayKey}`, 172_800);
  }
  await pipe.exec();

  for (const p of players) await updateStreak(p.userId, dayKey);

  const winner = players.find((p) => p.outcome === 'win');
  const loser = players.find((p) => p.outcome === 'loss');
  if (winner && loser) await applyElo(winner.userId, loser.userId);
}

function otherId(players: [DuelResult, DuelResult], id: string): string {
  return players[0].userId === id ? players[1].userId : players[0].userId;
}

// Only the first N duels vs a given opponent per day score points.
async function withinOpponentCap(userId: string, opponentId: string, dayKey: string): Promise<boolean> {
  const key = `pair:${dayKey}:${userId}:${opponentId}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 172_800);
  return count <= config.maxDuelsPerOpponent;
}

export interface BoardRow {
  userId: string;
  score: number;
}
export interface BoardView {
  top: BoardRow[];
  you: { rank: number; score: number } | null;
}

export async function getBoard(key: string, viewer: string, limit = 10): Promise<BoardView> {
  const raw = await redis.zrevrange(key, 0, limit - 1, 'WITHSCORES');
  const top: BoardRow[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    top.push({ userId: raw[i]!, score: Number(raw[i + 1]) });
  }
  const rank = await redis.zrevrank(key, viewer);
  const mine = await redis.zscore(key, viewer);
  return {
    top,
    you: rank === null ? null : { rank: rank + 1, score: Number(mine) },
  };
}

// Persist a player's chosen display name (shown on leaderboards). Called when
// the client identifies itself on connect.
export async function setDisplayName(userId: string, name: string): Promise<void> {
  await pool.query(
    `INSERT INTO users (id, display_name) VALUES ($1, $2)
     ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name`,
    [userId, name.slice(0, 24)],
  );
}

// Look up display names for a set of ids; falls back to a short id slug.
export async function namesFor(userIds: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of userIds) out[id] = id.slice(0, 6);
  if (userIds.length === 0) return out;
  const r = await pool.query<{ id: string; display_name: string | null }>(
    'SELECT id, display_name FROM users WHERE id = ANY($1)',
    [userIds],
  );
  for (const row of r.rows) if (row.display_name) out[row.id] = row.display_name;
  return out;
}

// Standard Elo (K=32), applied only on decisive games. Durable in Postgres,
// mirrored to a Redis ZSET for cheap ranked reads.
export async function applyElo(winnerId: string, loserId: string): Promise<void> {
  const rW = await getRating(winnerId);
  const rL = await getRating(loserId);
  const eW = 1 / (1 + 10 ** ((rL - rW) / 400));
  const newW = Math.round(rW + 32 * (1 - eW));
  const newL = Math.round(rL + 32 * (0 - (1 - eW)));

  await pool.query(
    `INSERT INTO users (id, elo_rating) VALUES ($1, $3), ($2, $4)
     ON CONFLICT (id) DO UPDATE SET elo_rating = EXCLUDED.elo_rating`,
    [winnerId, loserId, newW, newL],
  );
  await redis.zadd('lb:elo', newW, winnerId, newL, loserId);
}

async function getRating(userId: string): Promise<number> {
  const r = await pool.query<{ elo_rating: number }>(
    'SELECT elo_rating FROM users WHERE id = $1',
    [userId],
  );
  return r.rows[0]?.elo_rating ?? 1200;
}

// Daily streak: +1 if they played yesterday, reset to 1 on a missed day.
export async function updateStreak(userId: string, dayKey: string): Promise<number> {
  const r = await pool.query<{ streak: number; last_played: string | null }>(
    'SELECT streak, last_played FROM users WHERE id = $1',
    [userId],
  );
  const last = r.rows[0]?.last_played ?? null;
  let streak = r.rows[0]?.streak ?? 0;

  if (last === dayKey) {
    // already counted today; leave streak as-is
  } else if (last === yesterdayKey(dayKey)) {
    streak += 1;
  } else {
    streak = 1;
  }

  await pool.query(
    `INSERT INTO users (id, streak, last_played) VALUES ($1, $2, $3)
     ON CONFLICT (id) DO UPDATE SET streak = $2, last_played = $3`,
    [userId, streak, dayKey],
  );
  return streak;
}
