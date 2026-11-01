/** Artist name resolution: label artists get a link, guests stay plain text. */

export type ArtistCredit = { name: string; href?: string };

type ArtistItem = { id: string; data: { name: string } };

export function artistHref(id: string): string {
  return `/artists/${id}/`;
}

export function resolveArtists(names: readonly string[], artists: readonly ArtistItem[]): ArtistCredit[] {
  const byName = new Map(artists.map((a) => [a.data.name, a.id]));
  return names.map((name) => {
    const id = byName.get(name);
    return id ? { name, href: artistHref(id) } : { name };
  });
}

export function joinArtists(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function coverAlt(title: string, artists: readonly string[]): string {
  return `${title} by ${joinArtists(artists)} cover`;
}

export function releasesByArtist<T extends { data: { artists: string[] } }>(releases: readonly T[], name: string): T[] {
  return releases.filter((r) => r.data.artists.includes(name));
}
