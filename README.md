# Gym Management System

Next.js 16 (App Router), TypeScript, PostgreSQL + Drizzle ORM, Redis, Zod,
Tailwind CSS v4.

## Setup

```bash
cp .env.example .env.local
docker compose up -d --wait
pnpm install
pnpm db:migrate
pnpm dev
```

`.env.local` must define `DATABASE_URL`, `REDIS_URL` and `SESSION_SECRET` (at
least 32 characters). It is gitignored; never commit secrets.

Compose requires strong `POSTGRES_PASSWORD`, `APP_DATABASE_PASSWORD` and
`REDIS_PASSWORD` values. The example file contains placeholders only.
PostgreSQL and Redis listen on loopback (`127.0.0.1`) for local development;
do not publish them to the internet. The bootstrap PostgreSQL role is separate
from the non-superuser application role used by `DATABASE_URL`.

## Commands

- `pnpm lint`, `pnpm typecheck`, `pnpm test` - quality gates (never skip or weaken)
- `pnpm verify` - runs lint, typecheck and tests in order
- `pnpm build` - production build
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

## Phase 3: Premium Web UI

Server-rendered UI built with the existing Next.js App Router and Tailwind CSS
v4, with no new dependencies. The visual system ("Forma Club OS") uses Manrope
plus Instrument Serif italic accents, warm canvas `#f6f5ef`, ink `#13201c`, lime
`#c7f464`, rounded cards, dark gradient feature panels and reduced-motion-aware
animations. Reusable primitives live in `src/components/ui/`.

Pages:

| Route | Access | Highlights |
| --- | --- | --- |
| `/login` | public | Split-screen sign-in; `POST /api/auth/login`; redirects signed-in users to `/dashboard` |
| `/dashboard` | all roles | Role-aware real metrics, 7-day booking activity, membership mix, upcoming classes/bookings, expiring plans, member progress ring |
| `/members` | ADMIN, STAFF | Searchable directory (`?q=`), membership and booking summaries; mobile cards |
| `/members/[memberId]` | ADMIN, STAFF | Member profile, membership history, booking history; 404 for missing/invalid IDs |
| `/memberships` | all roles | ADMIN/STAFF: all plans, plan cards and status filters (`?status=`); MEMBER: own current plan and history |
| `/classes` | all roles | Day-grouped schedule with live seat meter and instructor; MEMBER sees `Book class` / `Class full` / `Membership required` / `You're booked` and books via `POST /api/bookings` |
| `/bookings` | all roles | ADMIN/STAFF: all reservations; MEMBER: own bookings; status filter/search and two-step cancellation via `DELETE /api/bookings/:bookingId` |

All workspace routes live under `src/app/(app)/` with a server layout that
requires a session and filters navigation by permission. Mutations use the
existing same-origin API routes; UI components never receive secrets, session
tokens or unrestricted role claims. Loading skeletons, route-level error
retry, 404 pages, empty states and inline mutation errors are included.

## Layout

- `src/app/` - pages, `(app)` authenticated route group, auth/classes/bookings API Route Handlers
- `src/components/` - shared UI primitives, icons, charts and app shell
- `src/features/<domain>/` - domain queries, helpers and UI components
- `src/server/access/` - ownership- and RBAC-filtered members, memberships, classes, bookings and profile access
- `src/server/auth/` - passwords, sessions, permissions, CSRF, validation and page session helper
- `src/server/http/` - generic error responses for Route Handlers
- `src/server/db/` - Drizzle schema, migrations metadata and lazy client
- `src/server/redis/` - lazy client and key builders
- `src/lib/` - formatting, membership status and class-name helpers
- `src/proxy.ts` - security headers only; never used for authorization
- `tests/` - Vitest database, auth, authorization, booking, concurrency, UI helper and UI data tests

Environment variables are documented in `.env.example` and `docs/handoff.md`.
