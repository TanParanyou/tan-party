# TAN PARTY

Real-time event entertainment & stage control suite for company parties and events (30–500+ concurrent guests) with 3 synchronized views:

- **Organizer Admin & Live Monitor (`/dashboard/**`, `/mc`, `/desk`, `/contest`, `/staff`)** — minimal light/dark console for multi-event management, check-in, staff PINs, show cues, live monitoring, moderation, soundboard, lucky draw, costume vote, and event summary exports.
- **Big Screen Stage (`/stage/[eventId]`)** — 16:9 dark stage projector display with live QR, reactions, confetti, karaoke auto-player, lucky draw animations, costume reveal, and mini-game leaderboards.
- **Guest Mobile (`/e/[code]`)** — zero-install PWA with CSV/Excel guest lookup or Open Join, live reactions, karaoke queue, wall & photo sharing, costume voting, and automatic Live Takeover for mini-games (`Shake/Tap Race`, `Live Quiz`, `Digital Bingo`, `Live Poll`).

## Monorepo Structure

| Path | Stack | Purpose |
| :--- | :--- | :--- |
| `apps/web` | Next.js 15, React 19, Tailwind CSS v4, TanStack Query | Frontend PWA & same-origin API proxy (`/api/auth/*`, `/api/v1/*`) |
| `apps/api` | Cloudflare Workers, Hono, Better Auth, Durable Objects, R2 | Clean Architecture backend & `EventRoomDO` WebSocket Hibernation room |
| `packages/contracts` | TypeScript, Zod | Shared schemas, DTOs, localized text, and WebSocket protocol |
| `packages/db` | Drizzle ORM, Cloudflare D1 (SQLite) | Database schema & migrations |
| `packages/config-typescript` | TypeScript | Shared strict `tsconfig` presets |

## Local Development

1. **Install dependencies:**
   ```bash
   pnpm install
   ```
2. **Create local environment files from examples:**
   - Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` and set `BETTER_AUTH_SECRET` (at least 32 random chars).
   - Copy `apps/web/.env.example` to `apps/web/.env.local`.
3. **Apply local D1 migrations and seed sample data:**
   ```bash
   pnpm --filter @tan-party/api db:migrate:local
   pnpm db:seed
   # To wipe and recreate seeded events:
   pnpm db:seed -- --reset
   ```
4. **Start dev servers:**
   ```bash
   pnpm dev
   ```
   - Web: `http://localhost:3100`
   - API / WebSocket: `http://127.0.0.1:8790`

## Verification & Load Testing

```bash
# Full verification gate (typecheck, lint, test, build)
pnpm turbo run typecheck lint test build

# 500-concurrent-guest WebSocket load test on a throwaway local Worker
pnpm --filter @tan-party/api load-test
```

## Production Deployment

### 1. Cloudflare Backend (`apps/api`)

1. Create the D1 database and copy the returned `database_id` into `apps/api/wrangler.jsonc`:
   ```bash
   npx wrangler d1 create tan-party-db
   ```
2. Create the R2 bucket for uploaded photos and custom audio:
   ```bash
   npx wrangler r2 bucket create tan-party-photos
   ```
3. Apply migrations to the remote D1 database:
   ```bash
   pnpm --filter @tan-party/api db:migrate:remote
   ```
4. Update `vars.BETTER_AUTH_URL` in `apps/api/wrangler.jsonc` to your production web origin (e.g. `https://tan-party.vercel.app`).
5. Set Worker secrets:
   ```bash
   cd apps/api
   npx wrangler secret put BETTER_AUTH_SECRET
   npx wrangler secret put PROXY_SECRET
   # Optional (falls back to free oEmbed link lookup if omitted)
   npx wrangler secret put YOUTUBE_API_KEY
   ```
6. Deploy the Worker:
   ```bash
   pnpm --filter @tan-party/api deploy
   ```

### 2. Vercel Frontend (`apps/web`)

1. Import this repository into Vercel with **Root Directory** set to `apps/web`.
2. Configure environment variables:
   - `API_ORIGIN` = `https://<your-worker>.workers.dev`
   - `NEXT_PUBLIC_WS_ORIGIN` = `wss://<your-worker>.workers.dev`
   - `PROXY_SECRET` = same value set in `apps/api`
3. Deploy.
