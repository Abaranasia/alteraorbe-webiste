/** Static pagination: page 1 lives at the base URL, page n at `<base>page/<n>/`. */

export type Page<T> = {
  items: T[];
  current: number;
  total: number;
  prevUrl: string | undefined;
  nextUrl: string | undefined;
};

export function pageUrl(base: string, page: number): string {
  return page === 1 ? base : `${base}page/${page}/`;
}

export function paginate<T>(items: readonly T[], pageSize: number, base: string): Page<T>[] {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error(`Invalid page size ${pageSize}`);
  const total = Math.max(1, Math.ceil(items.length / pageSize));
  return Array.from({ length: total }, (_, i) => {
    const current = i + 1;
    return {
      items: items.slice(i * pageSize, current * pageSize),
      current,
      total,
      prevUrl: current > 1 ? pageUrl(base, current - 1) : undefined,
      nextUrl: current < total ? pageUrl(base, current + 1) : undefined,
    };
  });
}
