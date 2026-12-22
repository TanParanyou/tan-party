import type { PersonScore, Points, Scoreboard } from "@tan-party/contracts";
import type { PointAward } from "../../application/ports/event-room.port.js";
import { POINTS, scoreboard, type Racer } from "../../application/game-rules.js";

const PREFIX = "points:";
/** Storage takes at most this many keys per call. */
export const STORAGE_BATCH = 128;

interface Entry extends Racer {
  /** What already earned points, so a repeated tap or approval counts once. */
  keys: string[];
}

/** Party points of everyone in the room. Kept here, not in D1: a quiz changes 500 of them at once. */
export class RoomScores {
  constructor(private readonly storage: DurableObjectStorage) {}

  /** Returns the ids whose score changed. */
  async award(awards: PointAward[]): Promise<string[]> {
    const changed = new Map<string, Entry>();
    for (const { player, points, key } of awards) {
      const id = PREFIX + player.id;
      const entry = changed.get(id) ??
        (await this.storage.get<Entry>(id)) ?? { ...player, score: 0, keys: [] };
      const isWall = key.startsWith("wall:");
      const capped = isWall && entry.keys.filter((k) => k.startsWith("wall:")).length >= POINTS.wallPostsCounted;
      if (points <= 0 || capped || entry.keys.includes(key)) continue;
      changed.set(id, { ...entry, ...player, score: entry.score + points, keys: [...entry.keys, key] });
    }
    const rows = [...changed];
    for (let i = 0; i < rows.length; i += STORAGE_BATCH) {
      await this.storage.put(Object.fromEntries(rows.slice(i, i + STORAGE_BATCH)));
    }
    return rows.map(([id]) => id.slice(PREFIX.length));
  }

  async board(): Promise<Scoreboard> {
    return scoreboard(await this.all());
  }

  async list(): Promise<PersonScore[]> {
    return (await this.all()).map(({ name, table, department, score }) => ({ name, table, department, score }));
  }

  /** Score and place of each requested person. */
  async pointsOf(ids: Iterable<string>): Promise<Map<string, Points>> {
    const all = await this.all();
    const places = new Map<number, number>();
    all.forEach((entry, i) => {
      if (!places.has(entry.score)) places.set(entry.score, i + 1);
    });
    const byId = new Map(all.map((entry) => [entry.id, entry.score]));
    return new Map(
      [...ids].map((id) => {
        const score = byId.get(id);
        return [id, { score: score ?? 0, rank: score === undefined ? null : (places.get(score) ?? null) }];
      })
    );
  }

  private async all(): Promise<Entry[]> {
    const entries = [...(await this.storage.list<Entry>({ prefix: PREFIX })).values()];
    return entries.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }
}
