/** Track duration math. Durations are "m:ss", "mm:ss" or "h:mm:ss" strings. */

export type Track = { number: number; title: string; duration: string; disc?: number };

export type DiscGroup<T extends Track> = {
  /** Disc number, or null for single-disc releases. */
  disc: number | null;
  tracks: T[];
  totalSeconds: number;
};

const DURATION = /^(?:(\d+):)?(\d+):([0-5]\d)$/;

export function parseDuration(value: string): number {
  const match = DURATION.exec(value.trim());
  if (!match) throw new Error(`Invalid duration "${value}"`);
  const [, hours, minutes, seconds] = match;
  if (hours !== undefined && Number(minutes) > 59) throw new Error(`Invalid duration "${value}"`);
  return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** Formats seconds as "m:ss"; minutes are not wrapped into hours (matches the catalog's "117:57"). */
export function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function sumDurations(durations: string[]): number {
  return durations.reduce((sum, d) => sum + parseDuration(d), 0);
}

export function groupByDisc<T extends Track>(tracks: T[]): DiscGroup<T>[] {
  const multiDisc = tracks.some((t) => t.disc !== undefined);
  const groups = new Map<number | null, T[]>();
  for (const track of tracks) {
    const key = multiDisc ? (track.disc ?? 1) : null;
    groups.set(key, [...(groups.get(key) ?? []), track]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a ?? 0) - (b ?? 0))
    .map(([disc, list]) => {
      const sorted = [...list].sort((a, b) => a.number - b.number);
      return { disc, tracks: sorted, totalSeconds: sumDurations(sorted.map((t) => t.duration)) };
    });
}
