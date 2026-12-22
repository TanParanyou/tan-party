const PLACES = 3;

export interface Scored {
  votes: number;
}

/**
 * Announcement order for 3 → 2 → 1. Ties share a rank and are announced together, so nobody
 * loses a place to an arbitrary order. Entries without votes never reach the podium.
 */
export function podiumSteps<T extends Scored>(entries: readonly T[]): (T & { rank: number })[][] {
  const scored = entries.filter((entry) => entry.votes > 0);
  const ranked = scored
    .map((entry) => ({ ...entry, rank: 1 + scored.filter((e) => e.votes > entry.votes).length }))
    .filter((entry) => entry.rank <= PLACES);
  const ranks = [...new Set(ranked.map((entry) => entry.rank))].sort((a, b) => b - a);
  return ranks.map((rank) => ranked.filter((entry) => entry.rank === rank));
}
