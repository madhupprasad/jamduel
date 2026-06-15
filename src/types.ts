// Per-letter result of a Wordle guess.
export type Mark = 'hit' | 'present' | 'miss';

export interface Guess {
  word: string;
  marks: Mark[];
}

export type PlayerState = 'queued' | 'matching' | 'in_room';

export interface RoomSummary {
  roomId: string;
  jamLabel: string | null; // "ORR · near Marathahalli" or null when matched after widening
  corridor: string | null; // stable key, e.g. "orr"
  dayKey: string; // IST day the room belongs to, e.g. "2026-06-15"
}

// ---- Client -> server messages ----
export type ClientMessage =
  | { type: 'identify'; userId: string; name: string }
  | { type: 'enqueue'; userId: string; lng: number; lat: number }
  | { type: 'ping'; userId: string; lng: number; lat: number }
  | { type: 'cancel'; userId: string }
  | { type: 'guess'; userId: string; word: string }
  | { type: 'resume'; userId: string; roomId: string };

// ---- Server -> client messages ----
export type ServerMessage =
  | { type: 'searching' } // spinner: "finding someone in your jam…"
  | ({ type: 'matched'; opponent: string } & RoomSummary)
  | { type: 'guess'; who: 'you'; word: string; marks: Mark[] }
  | { type: 'guess'; who: 'opponent'; marks: Mark[] } // opponent's letters omitted
  | {
      type: 'state'; // full snapshot, sent on resume
      roomId: string;
      jamLabel: string | null;
      you: Guess[];
      opponent: { marks: Mark[] }[];
      state: 'active' | 'done';
      winner: string | null;
      word: string | null; // revealed only when state === 'done'
    }
  | { type: 'result'; winner: string | null; word: string }
  | { type: 'resume_fail' }
  | { type: 'error'; message: string };
