import pg from 'pg';
import { config } from './config.js';

// Durable store: user accounts + all-time Elo. Anything that must survive a
// Redis flush lives here. The hot path (matchmaking, live game, daily boards)
// stays in Redis; Postgres is the system of record for identity and ratings.
export const pool = new pg.Pool({ connectionString: config.databaseUrl });

export async function closeDb(): Promise<void> {
  await pool.end();
}
