import { redis } from './redis.js';
import { config } from './config.js';

const LIVE_KEY = 'jam:live';

export interface LngLat {
  lng: number;
  lat: number;
}

// Publish a player's current location with a short freshness window. Stale
// entries are swept by the matchmaker via the jam:seen heartbeat set.
export async function ping(userId: string, lng: number, lat: number): Promise<void> {
  await redis
    .multi()
    .geoadd(LIVE_KEY, lng, lat, userId)
    .zadd('jam:seen', Date.now(), userId)
    .exec();
}

export async function removeFromLive(...userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  await redis.zrem(LIVE_KEY, ...userIds);
  await redis.zrem('jam:seen', ...userIds);
}

// Nearest live players to `userId`, closest first. Excludes the caller.
export async function nearbyPlayers(userId: string, radiusKm: number): Promise<string[]> {
  const res = (await redis.geosearch(
    LIVE_KEY,
    'FROMMEMBER',
    userId,
    'BYRADIUS',
    radiusKm,
    'km',
    'ASC',
    'COUNT',
    10,
  )) as string[];
  return res.filter((id) => id !== userId);
}

export async function locationOf(userId: string): Promise<LngLat | null> {
  const res = await redis.geopos(LIVE_KEY, userId);
  const pos = res[0];
  if (!pos || pos[0] === null || pos[1] === null) return null;
  return { lng: Number(pos[0]), lat: Number(pos[1]) };
}

export function midpoint(a: LngLat, b: LngLat): LngLat {
  return { lng: (a.lng + b.lng) / 2, lat: (a.lat + b.lat) / 2 };
}

// Reverse-geocode a point into a human jam label. With no MAPBOX_TOKEN we use a
// built-in stub keyed to a few Bangalore corridors so the whole pipeline runs
// offline. Real geocoding is a single call per match, swapped in here later.
export async function reverseGeocode(point: LngLat): Promise<string> {
  if (!config.mapboxToken) {
    return stubLabel(point);
  }
  const url =
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${point.lng},${point.lat}.json` +
    `?types=neighborhood,locality&access_token=${config.mapboxToken}`;
  const r = await fetch(url);
  const j = (await r.json()) as { features?: { text: string }[] };
  return j.features?.[0]?.text ?? stubLabel(point);
}

// A few named Bangalore corridors as rough bounding boxes. Maps a reverse-
// geocoded point to a STABLE key so leaderboards aggregate correctly even
// though geocoder strings vary ("Marathahalli", "Marathahalli Bridge", …).
const CORRIDORS: { key: string; label: string; box: [number, number, number, number] }[] = [
  // [minLng, minLat, maxLng, maxLat]
  { key: 'orr', label: 'ORR · Marathahalli–Silk Board', box: [77.62, 12.90, 77.72, 12.96] },
  { key: 'whitefield', label: 'Whitefield', box: [77.72, 12.95, 77.78, 13.00] },
  { key: 'ecity', label: 'Electronic City', box: [77.65, 12.83, 77.70, 12.86] },
  { key: 'airport', label: 'Airport Road', box: [77.63, 13.05, 77.72, 13.20] },
];

export function corridorLabel(key: string): string | null {
  return CORRIDORS.find((c) => c.key === key)?.label ?? null;
}

export function corridorFor(point: LngLat): { key: string; label: string } | null {
  for (const c of CORRIDORS) {
    const [minLng, minLat, maxLng, maxLat] = c.box;
    if (point.lng >= minLng && point.lng <= maxLng && point.lat >= minLat && point.lat <= maxLat) {
      return { key: c.key, label: c.label };
    }
  }
  return null;
}

function stubLabel(point: LngLat): string {
  return corridorFor(point)?.label ?? 'a Bengaluru jam';
}
