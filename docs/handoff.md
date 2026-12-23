# Handoff — Gym Management System

Date: 2026-12-23
Branch: `feat/core-schema-auth` (never work on or commit to `main`)
Status: Phase 1 complete; committed and pushed on `feat/core-schema-auth`.

## Current State

Phase 1 (core schema, migrations, authentication, sessions, RBAC and IDOR
protection) is implemented and verified.

- Local Docker Compose services were started and are healthy: PostgreSQL
  (`localhost:5432`) and Redis (`localhost:6379`).
- Migrations `drizzle/0000_nostalgic_vermin.sql` and
  `drizzle/0001_neat_speed_demon.sql` are applied locally; `pnpm db:migrate`
  reports no pending migrations. `drizzle-kit check` passes.
- Last quality run: `pnpm verify` passes (`pnpm lint`, `pnpm typecheck`,
  `pnpm test` — 4 files, 29 tests). `pnpm build` also passes.
- No frontend pages, dashboards, payment or notification features exist yet.
- Phase 1 is committed as `04fbee1` on `feat/core-schema-auth` and pushed to
  `origin/feat/core-schema-auth`. Never commit to `main`.

## Where to Look

| Area | Artifact |
| --- | --- |
| Agent rules and role names | `AGENTS.md` (`CLAUDE.md` was not present) |
| Setup, commands, permission table, layout | `README.md` |
| Environment variable names only | `.env.example` (no secrets committed) |
| Local services and CI service containers | `compose.yaml`, `.github/workflows/ci.yml` |
| Schema, relations, constraints | `src/server/db/schema.ts`, `drizzle/` migrations and snapshots |
| Session/auth/CSRF implementations | `src/server/auth/{session,service,password,permissions,csrf,validation,roles}.ts` |
| Auth HTTP endpoints | `src/app/api/auth/{login,logout}/route.ts` |
| Ownership-filtered resource access | `src/server/access/{memberships,bookings}.ts` |
| Tests and test infrastructure | `tests/*.test.ts`, `tests/helpers/`, `tests/global-setup.ts`, `vitest.config.mts` |
| Generated migration metadata | `drizzle/meta/_journal.json`, `drizzle/meta/0001_snapshot.json` |

Tests require PostgreSQL. Local setup uses `docker compose up -d --wait`; CI
uses the workflow service containers. Test global setup applies migrations to
`DATABASE_URL`, and the migration test creates/drops a fresh database (the DB
role needs `CREATEDB`, which the compose/CI role has).

## Decisions to Preserve

- **Roles:** initial roles are `ADMIN`, `STAFF`, `MEMBER`. The scaffold's
  `TRAINER` enum value was renamed to `STAFF` in migration `0001` via
  `ALTER TYPE ... RENAME VALUE` (do not regenerate it as drop/recreate).
  `AGENTS.md` was updated to match.
- **Sessions:** opaque 256-bit tokens; only an HMAC-SHA256 hash keyed by
  `SESSION_SECRET` is stored in `sessions.token_hash`. Cookie is `HttpOnly`,
  `SameSite=Lax`, `Secure` in production, and 7-day expiry. Logout sets
  `revoked_at` and clears the cookie. Session validation joins `users` for the
  current role. No tokens in client storage.
- **Migrations:** use `pnpm db:generate` and `pnpm db:migrate`; never mutate the
  schema manually outside Drizzle migrations. `0001` adds `sessions`,
  `memberships`, `gym_classes`, `bookings`, constraints and B-tree indexes.
- **Auth responses:** login failures always return the generic `401`
  `Invalid email or password`; response bodies never include password hashes,
  session tokens or token hashes.
- **CSRF:** `POST /api/auth/login` and `/api/auth/logout` call
  `assertSameOrigin()`. Any future mutating Route Handler must do the same
  (Next.js Server Actions have built-in origin checks).
- **RBAC:** explicit permission matrix in
  `src/server/auth/permissions.ts`; no implicit admin/staff wildcard. Use
  `getSession()`, `requirePermission()` / `assertPermission()` on the server.
- **Ownership/IDOR:** `src/server/access/` functions filter member queries in
  SQL by `session.userId`; another member's resource returns `404`. Booking
  creation uses a strict schema rejecting extra fields, and sets `memberId`
  solely from the session. Membership status updates are admin-only; staff and
  members receive `403`.
- **Resource handlers not built yet:** access functions throw `AuthError`
  (`401 | 403 | 404`); future HTTP routes should map these statuses and keep
  messages generic.

## Next Steps

1. Start the bookings phase from a branch based on `feat/core-schema-auth`.
   The existing `feat/bookings` branch currently points at the scaffold commit
   `556b531`, so merge/rebase it onto `feat/core-schema-auth` first or recreate
   it from this branch. Never work on or commit to `main`.
2. Build the next domain/UI phase on top of the existing auth helpers and
   ownership functions (`src/server/auth/`, `src/server/access/`); add tests for
   authorization, ownership and validation alongside new behavior.
3. Keep migrations Drizzle-generated and add any required env/documentation
   updates. Run `pnpm verify` before committing.
4. When writing the PR to `main`, use the `pr` skill if helpful; merge only
   through an approved PR, never by committing directly to `main`.

## Known Limitations / Risks

- No UI, registration, password reset, user-management API, membership creation
  or booking/class HTTP routes yet.
- No login rate limiting/lockout, expired-session purge job, or password
  rehash-on-upgrade handling.
- Booking creation does not yet enforce class status, time window or capacity;
  that belongs to the booking/class feature phase.
- CSRF origin comparison assumes `Origin` matches the request URL; configure
  trusted-proxy handling before deployment behind an origin-rewriting proxy.
- Redis is running and required by the env schema but not yet used by auth.
- GitHub Actions has not been run remotely; workflow is configured for
  `pnpm verify` with PostgreSQL/Redis service containers.

## Suggested Skills

- `tdd` — when implementing the next feature or bug fix test-first.
- `ponytail-review` or `code-review` — before committing/opening a PR, review
  the Phase 1 diff for correctness and security.
- `pr` — when asked to write the PR body for this branch.
- `diagnosing-bugs` — if a test or runtime failure needs investigation.
- `handoff` — update this document at the end of the next session (keep
  references current; do not include secrets or credentials).
