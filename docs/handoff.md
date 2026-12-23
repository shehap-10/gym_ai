# Handoff — Gym Management System

Date: 2026-12-23
Branch: `feat/class-booking` (based on `feat/core-schema-auth`; never work on or
commit to `main`)
Status: Phase 2 (class booking backend, concurrency and idempotency) implemented
and verified on `feat/class-booking`.

## Current State

Phase 1 (core schema, migrations, authentication, sessions, RBAC and IDOR
protection) remains intact. Phase 2 adds the class booking backend only: no
frontend pages, payments, notifications, waitlists or recurring subscriptions.

- Local Docker Compose services are running and healthy: PostgreSQL
  (`localhost:5432`) and Redis (`localhost:6379`).
- Migrations `drizzle/0000_nostalgic_vermin.sql`,
  `drizzle/0001_neat_speed_demon.sql` and `drizzle/0002_last_korg.sql` are
  applied locally; `pnpm db:migrate` reports no pending migrations.
- Quality gates pass: `pnpm lint`, `pnpm typecheck`, `pnpm test` (6 files,
  48 tests, including real PostgreSQL concurrency tests) and `pnpm build`.
  The 10-member final-seat concurrency test passed 10 consecutive runs.
- Phase 2 changes are in the working tree on `feat/class-booking` on top of
  `feat/core-schema-auth` (`d0156d9`); not yet committed. Never commit to
  `main`.

## Where to Look

| Area | Artifact |
| --- | --- |
| Agent rules and role names | `AGENTS.md` |
| Setup, commands, permission table, endpoints, layout | `README.md` |
| Environment variable names only | `.env.example` (no secrets committed) |
| Local services and CI service containers | `compose.yaml`, `.github/workflows/ci.yml` |
| Schema, relations, constraints, idempotency table | `src/server/db/schema.ts`, `drizzle/` migrations and snapshots |
| Session/auth/CSRF implementations | `src/server/auth/{session,service,password,permissions,csrf,validation,roles}.ts` |
| Auth HTTP endpoints | `src/app/api/auth/{login,logout}/route.ts` |
| Class listing/availability access | `src/server/access/classes.ts` |
| Booking creation/cancellation/ownership access | `src/server/access/bookings.ts` |
| Membership access | `src/server/access/memberships.ts` |
| Class and booking HTTP endpoints | `src/app/api/classes/**`, `src/app/api/bookings/**` |
| Generic Route Handler error mapping | `src/server/http/errors.ts` |
| Tests and test infrastructure | `tests/*.test.ts`, `tests/helpers/`, `tests/global-setup.ts`, `vitest.config.mts` |
| Generated migration metadata | `drizzle/meta/_journal.json`, `drizzle/meta/0002_snapshot.json` |

Tests require PostgreSQL. Local setup uses `docker compose up -d --wait`; CI
uses the workflow service containers. Test global setup applies migrations to
`DATABASE_URL`, and the migration test creates/drops a fresh database (the DB
role needs `CREATEDB`, which the compose/CI role has).

## Decisions to Preserve

### Phase 1

- **Roles:** `ADMIN`, `STAFF`, `MEMBER` (`TRAINER` was renamed to `STAFF` in
  migration `0001`; do not regenerate as drop/recreate).
- **Sessions:** opaque 256-bit tokens; only an HMAC-SHA256 hash keyed by
  `SESSION_SECRET` is stored in `sessions.token_hash`. Cookie is `HttpOnly`,
  `SameSite=Lax`, `Secure` in production, 7-day expiry. Logout sets `revoked_at`
  and clears the cookie.
- **Auth responses:** login failures always return generic `401`; response
  bodies never include password hashes, session tokens or token hashes.
- **CSRF:** mutating Route Handlers call `assertSameOrigin()`. Server Actions
  have built-in origin checks.
- **RBAC:** explicit permission matrix in
  `src/server/auth/permissions.ts`; no implicit admin/staff wildcard. Use
  `getSession()`, `requirePermission()` / `assertPermission()` on the server.

### Phase 2

- **Schema changes (migration `0002_last_korg.sql`):** non-destructive. Adds
  `bookings.cancelled_at`; creates `booking_idempotency_keys` with
  `member_id`, `operation`, `key`, `request_hash`, nullable `booking_id`
  (set before commit), `created_at`. Unique constraint
  `booking_idempotency_keys_member_operation_key_unique` on
  `(member_id, operation, key)` and unique index
  `booking_idempotency_keys_booking_id_idx` on `booking_id`. FKs cascade on
  user/booking deletion. Existing capacity check, partial unique active-booking
  index and B-tree indexes are retained.
- **Booking rules:** only `MEMBER` with `bookings:create:own` and an `ACTIVE`
  membership whose `starts_at <= now < ends_at` can book. Classes must be
  `SCHEDULED` with `starts_at > now`. Duplicate confirmed bookings, full
  classes and unavailable classes are rejected with `409`. Member identity
  always comes from the session; request body is strictly `{ gymClassId }`.
- **Transaction and locking:** `createBookingForActor` uses
  `getDb().transaction(...)`. It claims the idempotency key first with
  `INSERT ... ON CONFLICT DO NOTHING`, then locks the target gym class row with
  `SELECT ... FROM gym_classes WHERE id = $1 FOR UPDATE` before checking
  membership, duplicate booking and `count(*)` of `CONFIRMED` bookings. The
  booking insert and idempotency `booking_id` update commit atomically; any
  throw rolls back both (failed attempts do not consume the key). Capacity is
  never tracked in memory. Concurrent attempts serialize on the class row and
  see committed seat usage. Verified generated SQL: `.for("update")` emits
  `... for update`.
- **Cancellation:** `cancelBookingForActor` runs in a transaction and locks the
  booking row with `FOR UPDATE`. Ownership filter is in the query for members
  (other members get `404`); staff/admin use `bookings:manage` to cancel any.
  Cancelling is idempotent for already-cancelled bookings; `ATTENDED` cannot be
  cancelled. Sets `status = 'CANCELLED'`, `cancelled_at`, `updated_at`.
  Availability counts only `CONFIRMED`, so cancellation releases the seat and
  the partial unique index allows rebooking.
- **Idempotency:** `POST /api/bookings` requires `Idempotency-Key` (1–255
  printable ASCII chars; Zod validated). Request hash is SHA-256 of operation
  plus `gymClassId`. Same member + operation + key + same payload returns the
  original booking. Same key with a different payload returns `409`. Keys are
  scoped per member. Simultaneous same-key requests wait on the unique
  constraint and resolve to one booking. Failed transactions leave no
  idempotency row.
- **Seat visibility:** `src/server/access/classes.ts` computes `bookedSeats` and
  `availableSeats` from `CONFIRMED` bookings via `left join` + `count` in SQL;
  list only returns `SCHEDULED` classes with `starts_at > now`.
- **HTTP API:** all routes require a session. `POST /api/bookings` and
  `DELETE /api/bookings/:bookingId` enforce same-origin CSRF. `errorResponse`
  maps `AuthError` (400/401/403/404/409) and `ZodError` (400) to generic JSON;
  unexpected/DB errors log server-side and return generic `500` without
  details. `AuthError` status type was widened to include 400 and 409.
- **Validation:** strict Zod schemas validate class/booking UUIDs, booking
  body, membership status and idempotency key. Client-supplied `memberId` /
  `userId` fields are rejected.

## Tests Added / Updated

- `tests/bookings.test.ts`: class availability listing; membership/active/
  current checks; unavailable classes; duplicate prevention; cancellation and
  rebooking; identifier validation; ownership/RBAC; sequential and concurrent
  idempotency retries; same key different payload sequential/concurrent; key
  scoping per member; **10 simultaneous requests for 1 final seat (1 success,
  9 full, 10 confirmed, 0 available)**; same-member concurrent duplicate;
  simultaneous requests across multiple remaining seats; simultaneous booking
  + cancellation; transaction rollback and key non-consumption.
- `tests/booking-api.test.ts`: authentication/CSRF; route validation; member
  flow through HTTP routes; staff read/cancel without create; sensitive DB
  error not exposed.
- `tests/authz.test.ts`, `tests/db.test.ts`, `tests/helpers/db.ts`: updated for
  idempotency key argument, future class fixtures, migration count/table/index
  expectations and truncation of `booking_idempotency_keys`.

## Next Steps

1. Build UI/domain layers on top of the backend booking functions/routes on a
   new `feat/*` branch based on `feat/class-booking` (never `main`).
2. Add class management/user membership creation endpoints if needed; keep
   `assertSameOrigin()` on mutating Route Handlers and server-side RBAC checks.
3. Keep migrations Drizzle-generated; run `pnpm verify` and concurrency tests
   before merging. Merge to `main` only through an approved PR.

## Known Limitations / Risks

- No frontend pages, registration, password reset, user-management API,
  membership creation, class management or payment/notification features.
- Booking/class endpoints are backend-only; no idempotency-key expiry/purge
  job and no login rate limiting, expired-session purge or password
  rehash-on-upgrade handling.
- Idempotency keys are scoped per member; repeated retries after a booking is
  cancelled return that same cancelled booking rather than creating a new one
  (use a new key to rebook).
- Cancellation does not lock the gym class row; concurrency safety relies on
  counts only including `CONFIRMED` rows and bookings transitioning
  `CONFIRMED -> CANCELLED` under a booking row lock. Simultaneous create/cancel
  tests verify capacity is never exceeded.
- CSRF origin comparison assumes `Origin` matches request URL; configure
  trusted-proxy handling before deployment behind an origin-rewriting proxy.
- Redis is running and required by env schema but not used yet.
- GitHub Actions has not been run remotely; workflow runs `pnpm verify` with
  PostgreSQL/Redis services.

## Suggested Skills

- `tdd` — when implementing the next feature or bug fix test-first.
- `ponytail-review` or `code-review` — before committing/opening a PR.
- `pr` — when asked to write the PR body for this branch.
- `diagnosing-bugs` — if a test or runtime failure needs investigation.
- `handoff` — update this document at the end of the next session (keep
  references current; do not include secrets or credentials).
