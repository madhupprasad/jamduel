import { randomUUID } from 'node:crypto';
import { redis } from './redis.js';
import type { Guess, ServerMessage } from './types.js';
import { score, isSolved, isValidWord, MAX_GUESSES } from './game/index.js';
import { wordForDay } from './game/words.js';
import { istDayKey } from './time.js';
import { reverseGeocode, corridorFor, midpoint, removeFromLive, locationOf } from './geo.js';
import { recordDuel, type Outcome } from './leaderboard.js';

// How a room reaches its players. The server backs this with WebSockets (and a
// push fallback); tests and the simulator inject their own.
export interface Transport {
  send(userId: string, msg: ServerMessage): void | Promise<void>;
}

interface Room {
  roomId: string;
  word: string;
  jamLabel: string | null;
  corridor: string | null;
  dayKey: string;
  players: [string, string];
  state: 'active' | 'done';
  winner: string | null;
  startedAt: number;
}

function roomKey(roomId: string): string {
  return `room:${roomId}`;
}

// The handoff: at this moment we have both locations, so we stamp the jam label
// and corridor, create the durable room, then discard location for the pair.
// Everything after this is location-free.
export async function createRoom(
  a: string,
  b: string,
  keepLabel: boolean,
  transport: Transport,
): Promise<Room> {
  const dayKey = istDayKey();
  const word = wordForDay(dayKey);

  let jamLabel: string | null = null;
  let corridor: string | null = null;
  if (keepLabel) {
    const [locA, locB] = await Promise.all([locationOf(a), locationOf(b)]);
    if (locA && locB) {
      const mid = midpoint(locA, locB);
      jamLabel = await reverseGeocode(mid);
      corridor = corridorFor(mid)?.key ?? null;
    }
  }

  const roomId = randomUUID();
  const room: Room = {
    roomId, word, jamLabel, corridor, dayKey,
    players: [a, b], state: 'active', winner: null, startedAt: Date.now(),
  };

  await redis.hset(roomKey(roomId), {
    word, jamLabel: jamLabel ?? '', corridor: corridor ?? '', dayKey,
    players: JSON.stringify([a, b]), state: 'active', winner: '',
    startedAt: String(room.startedAt),
    [`guesses:${a}`]: '[]', [`guesses:${b}`]: '[]',
  });
  await redis.expire(roomKey(roomId), 24 * 60 * 60);

  await Promise.all([
    redis.set(`user:${a}:room`, roomId), redis.set(`user:${a}:state`, 'in_room'),
    redis.set(`user:${b}:room`, roomId), redis.set(`user:${b}:state`, 'in_room'),
  ]);

  // location was only ever needed for the match — drop it now
  await removeFromLive(a, b);

  await transport.send(a, { type: 'matched', opponent: mask(b), roomId, jamLabel, corridor, dayKey });
  await transport.send(b, { type: 'matched', opponent: mask(a), roomId, jamLabel, corridor, dayKey });
  return room;
}

export async function applyGuess(
  roomId: string,
  userId: string,
  guessWord: string,
  transport: Transport,
): Promise<void> {
  const room = await loadRoom(roomId);
  if (!room) return transport.send(userId, { type: 'error', message: 'no such room' });
  if (room.state !== 'active') return transport.send(userId, { type: 'error', message: 'game over' });
  if (!room.players.includes(userId)) return transport.send(userId, { type: 'error', message: 'not your room' });

  const word = guessWord.toLowerCase();
  if (!isValidWord(word)) return transport.send(userId, { type: 'error', message: 'not a word' });

  const mine = await loadGuesses(roomId, userId);
  if (mine.length >= MAX_GUESSES) return transport.send(userId, { type: 'error', message: 'out of guesses' });

  const marks = score(word, room.word);
  mine.push({ word, marks });
  await redis.hset(roomKey(roomId), `guesses:${userId}`, JSON.stringify(mine));

  const opponent = room.players[0] === userId ? room.players[1] : room.players[0];
  await transport.send(userId, { type: 'guess', who: 'you', word, marks });
  await transport.send(opponent, { type: 'guess', who: 'opponent', marks }); // letters withheld

  if (isSolved(marks)) {
    return finish(room, userId, transport);
  }
  // draw only when BOTH players have spent all guesses without solving
  const oppGuesses = await loadGuesses(roomId, opponent);
  if (mine.length >= MAX_GUESSES && oppGuesses.length >= MAX_GUESSES) {
    return finish(room, null, transport);
  }
}

async function finish(room: Room, winner: string | null, transport: Transport): Promise<void> {
  await redis.hset(roomKey(room.roomId), { state: 'done', winner: winner ?? '' });

  const solvedMs = Date.now() - room.startedAt;
  const [pA, pB] = room.players;
  const outcomeFor = (id: string): Outcome =>
    winner === null ? 'draw' : id === winner ? 'win' : 'loss';

  const gA = (await loadGuesses(room.roomId, pA)).length;
  const gB = (await loadGuesses(room.roomId, pB)).length;

  await recordDuel({
    dayKey: room.dayKey,
    corridor: room.corridor,
    players: [
      { userId: pA, outcome: outcomeFor(pA), guessesUsed: gA, solvedMs },
      { userId: pB, outcome: outcomeFor(pB), guessesUsed: gB, solvedMs },
    ],
  });

  for (const id of room.players) {
    await transport.send(id, { type: 'result', winner, word: room.word });
  }
}

// Full snapshot for reconnect — idempotent, no move replay. You see your own
// letters; the opponent's rows are colours only.
export async function resumeState(roomId: string, userId: string, transport: Transport): Promise<void> {
  const room = await loadRoom(roomId);
  if (!room || !room.players.includes(userId)) {
    return transport.send(userId, { type: 'resume_fail' });
  }
  const opponent = room.players[0] === userId ? room.players[1] : room.players[0];
  const you = await loadGuesses(roomId, userId);
  const opp = await loadGuesses(roomId, opponent);
  await transport.send(userId, {
    type: 'state',
    roomId,
    jamLabel: room.jamLabel,
    you,
    opponent: opp.map((g) => ({ marks: g.marks })),
    state: room.state,
    winner: room.winner,
    word: room.state === 'done' ? room.word : null,
  });
}

async function loadRoom(roomId: string): Promise<Room | null> {
  const h = await redis.hgetall(roomKey(roomId));
  if (!h.word) return null;
  return {
    roomId,
    word: h.word,
    jamLabel: h.jamLabel || null,
    corridor: h.corridor || null,
    dayKey: h.dayKey!,
    players: JSON.parse(h.players!) as [string, string],
    state: h.state as 'active' | 'done',
    winner: h.winner || null,
    startedAt: Number(h.startedAt),
  };
}

async function loadGuesses(roomId: string, userId: string): Promise<Guess[]> {
  const raw = await redis.hget(roomKey(roomId), `guesses:${userId}`);
  return raw ? (JSON.parse(raw) as Guess[]) : [];
}

function mask(userId: string): string {
  return userId.slice(0, 6); // real impl: look up display name
}
