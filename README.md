# Gym Management System

Next.js 16 (App Router), TypeScript, PostgreSQL + Drizzle ORM, Redis, Zod.

## Setup

```bash
cp .env.example .env.local
docker compose up -d --wait
pnpm install
pnpm db:migrate
pnpm dev
```

## Commands

- `pnpm lint`, `pnpm typecheck`, `pnpm test` - quality gates (never skip or weaken)
- `pnpm verify` - runs lint, typecheck and tests in order
- `pnpm db:generate` - generate a migration into `drizzle/`
- `pnpm db:migrate` - apply pending migrations

Tests require PostgreSQL. Locally run `docker compose up -d --wait`; CI provides
the configured service container. The test setup applies pending migrations to
`DATABASE_URL`, and the migration test creates and drops a temporary database
(the database role therefore needs `CREATEDB`; the compose and CI roles do).

## Phase 1: Core Schema and Authentication

Tables: `users`, `sessions`, `memberships`, `gym_classes`, `bookings`. See
`drizzle/` for the generated migrations and `docs/handoff.md` for the schema,
indexes and constraints.

- Passwords are hashed with Argon2id (`@node-rs/argon2`).
- Sessions are opaque random tokens; only an HMAC-SHA256 hash is stored in
  `sessions`. The raw token is sent only in an `HttpOnly`, `SameSite=Lax`,
  `Secure`-in-production cookie.
- `POST /api/auth/login` and `POST /api/auth/logout` require a same-origin
  `Origin` header. Invalid credentials return a generic `401`.
- Server code authenticates with `getSession()` / `requirePermission()` and
  authorizes with the explicit permission matrix in
  `src/server/auth/permissions.ts`.
- Member resource access goes through `src/server/access/` functions that filter
  by the session's `userId` in the database query. Client-supplied user or
  member IDs are never trusted.

| Permission | ADMIN | STAFF | MEMBER |
| --- | --- | --- | --- |
| `users:manage` | yes | no | no |
| `memberships:read:any` | yes | yes | no |
| `memberships:read:own` | no | no | yes |
| `memberships:manage` | yes | no | no |
| `bookings:read:any` | yes | yes | no |
| `bookings:read:own` | no | no | yes |
| `bookings:create:own` | no | no | yes |
| `bookings:cancel:own` | no | no | yes |
| `bookings:manage` | yes | yes | no |
| `classes:manage` | yes | yes | no |

## Phase 2: Class Booking

Backend endpoints (all require a valid session):

- `GET /api/classes` - available scheduled classes with capacity, booked seats
  and available seats.
- `GET /api/classes/:classId` - class details with seat availability.
- `GET /api/bookings` - members see only their own bookings; staff/admin see all.
- `POST /api/bookings` - member booking; requires `Origin` and `Idempotency-Key`
  headers and body `{ "gymClassId": "<uuid>" }`. Only `MEMBER` accounts with an
  active, current membership can book.
- `GET /api/bookings/:bookingId` - ownership-filtered booking lookup.
- `DELETE /api/bookings/:bookingId` - cancel a booking; requires same-origin
  `Origin` header. Members can cancel only their own; staff/admin can cancel any.

Booking creation runs in a PostgreSQL transaction, claims the idempotency key
(`booking_idempotency_keys` unique per member, operation and key), locks the
class row with `SELECT ... FOR UPDATE`, then validates class availability,
membership, duplicate booking and confirmed-seat capacity before inserting the
booking and linking it to the idempotency record. Cancelled bookings release
their seat. See `docs/handoff.md` for the migration, locking and test details.

## Layout

- `src/app/` - routes, auth/classes/bookings API Route Handlers
- `src/features/<domain>/` - domain Server Actions, queries, schemas and UI
- `src/server/access/` - ownership-filtered memberships, classes and bookings
- `src/server/auth/` - passwords, sessions, permissions, CSRF, validation
- `src/server/http/` - generic error responses for Route Handlers
- `src/server/db/` - Drizzle schema, migrations metadata and lazy client
- `src/server/redis/` - lazy client and key builders
- `src/proxy.ts` - security headers only; never used for authorization
- `tests/` - Vitest database, auth, authorization, booking and concurrency tests

Environment variables are documented in `.env.example` and `docs/handoff.md`.
