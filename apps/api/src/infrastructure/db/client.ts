import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { schema } from "@tan-party/db";

export type AppDatabase = DrizzleD1Database<typeof schema>;

export function createDb(d1: D1Database): AppDatabase {
  return drizzle(d1, { schema });
}
