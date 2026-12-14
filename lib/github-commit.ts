/** Shape of /api/github/latest-commit (the home page's "last update" widget). */
export type LatestCommit =
  | { available: true; date: string; message: string; count: number }
  | { available: false };

/** Total commits on main from the `rel="last"` page number of a one-per-page listing. */
export function countFromLinkHeader(link: string | null): number | null {
  const match = link?.match(/[?&]page=(\d+)>;\s*rel="last"/);
  return match ? Number(match[1]) : null;
}
