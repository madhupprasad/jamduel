# jamduel

Match passengers stuck in the same traffic jam, then duel on the daily word.
Backseat passengers only — never drivers.

The architecture splits cleanly in two:

```
DISCOVERY (proximity-gated, ephemeral)     SESSION (location-free, durable)
─────────────────────────────────────     ───────────────────────────────
ping location → Redis geo set              room keyed by roomId in Redis
matchmaker GEOSEARCH within radius         WebSocket + push fallback
claim pair (atomic CAS) → create room      async Wordle duel, survives drops
… then location is discarded               leaderboards: daily / jam / elo
```

Location touches the system only during the seconds-long match window. The
`jamLabel` ("ORR · near Marathahalli") is stamped on the room at match time and
is the whole emotional hook — and it costs one reverse-geocode call.

## Run it locally (no cloud accounts needed)

Everything runs against local Docker. Cloud is a later env-var swap.

```bash
docker compose up -d          # local Redis 7 + Postgres 16
npm install
npm run migrate               # create the users table
npm run simulate              # two players duel end-to-end, prints boards
npm test                      # wordle scoring + matchmaker concurrency
npm run dev                   # the WebSocket server on :8787
```

`npm run test:unit` runs just the pure Wordle-scoring tests (no Docker needed).

## Browser test client

`npm run dev` also serves a test client at <http://localhost:8787>. Open it in
**two tabs** to play both sides of a duel:

1. In each tab pick the same jam (e.g. both "ORR") and tap **Find a game**.
2. They match — you'll see the jam label and both Wordle grids.
3. Type guesses (quick-fill chips include today's word, shown under "dev").
4. Your opponent's rows show **colours only**; first to solve wins.
5. **Resume** reconnects mid-game and replays the full board (the disconnect
   path). The grid is in `client/index.html` — a single static file, no build.

## Going to the cloud

Copy `.env.example` to `.env` and point the URLs at managed services — no code
changes:

- `REDIS_URL` → Upstash (serverless, pay-per-request; suits traffic-hour spikes)
- `DATABASE_URL` → Supabase / Neon Postgres
- deploy the server to Fly.io
- add an FCM key for the push fallback (`src/server.ts` → `sendPush`)

## Layout

```
src/
  config.ts        env + tunables
  redis.ts         clients + the claimPair CAS Lua script
  db.ts            Postgres pool (durable: identity + elo + streaks)
  geo.ts           ping / GEOSEARCH / reverse-geocode / Bangalore corridors
  matchmaker.ts    tryMatch (spinner-then-widen) + worker loop
  rooms.ts         createRoom handoff, guesses, finish, resume
  leaderboard.ts   points, daily/jam/alltime/elo boards, streaks, anti-Sybil
  game/            Wordle scoring (duplicate-letter correct) + daily word
  server.ts        WebSocket server, socket registry, push fallback
```
