// "Today" is pinned to IST so a duel that straddles UTC midnight still lands on
// one board. Compute the date in Asia/Kolkata (UTC+5:30, no DST) and stamp it
// on the room at creation; never recompute downstream.
export function istDayKey(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function yesterdayKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number];
  const prev = new Date(Date.UTC(y, m - 1, d) - 24 * 60 * 60 * 1000);
  return istDayKey(new Date(prev.getTime() - 5.5 * 60 * 60 * 1000));
}
