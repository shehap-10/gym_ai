# Gym Management System

Next.js 16 (App Router), TypeScript, PostgreSQL + Drizzle ORM, Redis, Zod.

## Setup

```bash
cp .env.example .env.local
docker compose up -d
pnpm install
pnpm db:migrate
pnpm dev
```

## Commands

- `pnpm lint`, `pnpm typecheck`, `pnpm test` - quality gates (never skip or weaken)
- `pnpm db:generate` - generate a migration into `drizzle/`
- `pnpm db:migrate` - apply pending migrations

## Layout

- `src/app/` - routes and Route Handlers
- `src/features/<domain>/` - Server Actions, queries, Zod schemas, UI
- `src/server/auth/` - roles, session cookie signing, `requireRole()`
- `src/server/db/` - Drizzle schema and lazy client
- `src/server/redis/` - lazy client and key builders
- `src/proxy.ts` - security headers only; never used for authorization
