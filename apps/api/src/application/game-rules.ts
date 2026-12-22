import type { Leader, RaceMode } from "@tan-party/contracts";

export interface Racer {
  id: string;
  name: string;
  table: string | null;
  department: string | null;
  score: number;
}

const BOARD_SIZE = 8;

export function ranked(leaders: Leader[]): Leader[] {
  return [...leaders].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, BOARD_SIZE);
}

/** Team modes add up everyone at the same table or department; people without one sit out. */
export function raceBoard(racers: Racer[], mode: RaceMode): Leader[] {
  const scores = new Map<string, Leader>();
  for (const racer of racers) {
    const key = mode === "SOLO" ? racer.id : mode === "TABLE" ? racer.table : racer.department;
    if (!key) continue;
    const name = mode === "SOLO" ? racer.name : key;
    scores.set(key, { name, score: (scores.get(key)?.score ?? 0) + racer.score });
  }
  return ranked([...scores.values()]);
}

/** A right answer is worth 500, plus up to 500 more for speed. */
export function quizPoints(right: boolean, elapsedMs: number, totalMs: number): number {
  if (!right) return 0;
  const left = Math.min(1, Math.max(0, 1 - elapsedMs / totalMs));
  return 500 + Math.round(500 * left);
}

export function countChoices(choices: number[], options: number): number[] {
  return Array.from({ length: options }, (_, option) => choices.filter((c) => c === option).length);
}
