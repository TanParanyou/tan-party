import type { Leader, RaceMode, Scoreboard } from "@tan-party/contracts";

export interface Racer {
  id: string;
  name: string;
  table: string | null;
  department: string | null;
  score: number;
}

const BOARD_SIZE = 8;

/** Party points. One place, so the balance between games, votes and the wall stays visible. */
export const POINTS = {
  joinedRace: 20,
  /** Extra for the first three places. */
  racePodium: [80, 50, 30],
  answeredPoll: 10,
  bingo: 100,
  vote: 20,
  wallPost: 10,
  /** Posts beyond this are welcome but earn nothing. */
  wallPostsCounted: 5
} as const;
/** A quiz answer is worth up to 1000 on the quiz board and up to 100 party points. */
export const quizPartyPoints = (points: number): number => Math.round(points / 10);

export function ranked(leaders: Leader[]): Leader[] {
  return [...leaders].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, BOARD_SIZE);
}

/** One row per person: a phone that reconnected, or a second tab, adds to the same score. */
export function mergeRacers(racers: Racer[]): Racer[] {
  const byId = new Map<string, Racer>();
  for (const racer of racers) {
    byId.set(racer.id, { ...racer, score: (byId.get(racer.id)?.score ?? 0) + racer.score });
  }
  return [...byId.values()];
}

/** Team modes use the average per member who played, so a big team has no head start. */
export function raceBoard(racers: Racer[], mode: RaceMode): Leader[] {
  if (mode === "SOLO") return ranked(racers.map(({ name, score }) => ({ name, score })));
  const teams = new Map<string, { total: number; members: number }>();
  for (const racer of racers) {
    const name = mode === "TABLE" ? racer.table : racer.department;
    // People without a team sit out
    if (!name) continue;
    const team = teams.get(name) ?? { total: 0, members: 0 };
    teams.set(name, { total: team.total + racer.score, members: team.members + 1 });
  }
  return ranked([...teams].map(([name, { total, members }]) => ({ name, score: Math.round(total / members) })));
}

export function scoreboard(scorers: Racer[]): Scoreboard {
  const tables = raceBoard(scorers, "TABLE");
  return {
    people: raceBoard(scorers, "SOLO"),
    teams: tables.length > 0 ? tables : raceBoard(scorers, "DEPARTMENT")
  };
}

/** Taking part earns a little; the first three places earn more. Ties share the better place. */
export function racePoints(racers: Racer[]): Map<string, number> {
  const scores = racers.map((racer) => racer.score).sort((a, b) => b - a);
  return new Map(
    racers.map((racer) => [racer.id, POINTS.joinedRace + (POINTS.racePodium[scores.indexOf(racer.score)] ?? 0)])
  );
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
