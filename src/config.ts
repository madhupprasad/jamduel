import 'dotenv/config';

function num(name: string, fallback: number): number {
  const v = process.env[name];
  return v === undefined ? fallback : Number(v);
}

export const config = {
  port: num('PORT', 8080),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://jamduel:jamduel@localhost:5432/jamduel',

  matchRadiusKm: num('MATCH_RADIUS_KM', 3),
  widenRadiusKm: num('WIDEN_RADIUS_KM', 25),
  spinnerHoldMs: num('SPINNER_HOLD_MS', 20_000),
  maxDuelsPerOpponent: num('MAX_DUELS_PER_OPPONENT', 3),

  mapboxToken: process.env.MAPBOX_TOKEN ?? '',
};
