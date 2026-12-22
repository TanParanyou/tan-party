/** Unbiased partial Fisher-Yates. `randomInt(n)` must return a uniform integer in [0, n). */
export function pickRandom<T>(items: readonly T[], count: number, randomInt: (n: number) => number): T[] {
  const pool = [...items];
  const picked: T[] = [];
  while (picked.length < count && pool.length > 0) {
    const [item] = pool.splice(randomInt(pool.length), 1);
    if (item !== undefined) picked.push(item);
  }
  return picked;
}

/** Lowest free units (1..quantity) of a prize. */
export function freeSlots(quantity: number, used: readonly number[]): number[] {
  const taken = new Set(used);
  return Array.from({ length: quantity }, (_, i) => i + 1).filter((slot) => !taken.has(slot));
}
