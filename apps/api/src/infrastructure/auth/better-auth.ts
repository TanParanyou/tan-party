import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { accounts, sessions, users, verifications } from "@tan-party/db";
import type { AppDatabase } from "../db/client.js";

export function createBetterAuth(params: {
  db: AppDatabase;
  baseUrl: string;
  secret: string;
  trustedOrigins: string[];
}) {
  return betterAuth({
    baseURL: params.baseUrl,
    trustedOrigins: [params.baseUrl, ...params.trustedOrigins],
    secret: params.secret,
    database: drizzleAdapter(params.db, {
      provider: "sqlite",
      schema: { user: users, session: sessions, account: accounts, verification: verifications }
    }),
    emailAndPassword: { enabled: true },
    advanced: { ipAddress: { ipAddressHeaders: ["x-client-ip"] } },
    session: { cookieCache: { enabled: true, maxAge: 5 * 60 } }
  });
}
