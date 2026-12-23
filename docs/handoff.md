# Handoff — Gym Management System

Date: 2026-12-23
Branch: `feat/premium-gym-ui` (based on `feat/class-booking` at `b944cc2`;
never work on or commit to `main`)
Status: Phase 3 (premium SaaS UI for administrators, staff and members)
implemented and verified on `feat/premium-gym-ui`. Phase 3 changes are in the
working tree on top of the committed Phase 2 backend and are not yet committed.

## Current State

Phase 1 (core schema, migrations, authentication, sessions, RBAC and IDOR
protection) and Phase 2 (class booking backend, concurrency and idempotency)
remain intact. Phase 3 adds the server-rendered web UI on top of the existing
access functions and HTTP routes. No new migration, dependency or environment
variable was needed.

- Local Docker Compose services are running and healthy: PostgreSQL
  (`localhost:5432`) and Redis (`localhost:6379`).
- Migrations `drizzle/0000_nostalgic_vermin.sql`,
  `drizzle/0001_neat_speed_demon.sql` and `drizzle/0002_last_korg.sql` are
  applied locally; no pending migrations.
- Quality gates pass: `pnpm lint`, `pnpm typecheck`, `pnpm test` (8 files,
  59 tests, including real PostgreSQL access/dashboard tests) and `pnpm build`.
- Manual UI verification was run against the local database with seeded
  multi-role data using headless Chromium at 1440px desktop and 390px mobile:
  login error and success states, logout, admin/staff/member dashboards,
  members directory search, member profile, membership and booking filters,
  member booking and cancellation, mobile drawer, empty states, 404 states,
  and zero horizontal overflow.
- `docs/handoff.md` and `README.md` were updated manually for this phase; the
  `feature-handoff` skill is not installed in this environment.

## Where to Look

| Area | Artifact |
| --- | --- |
| Agent rules and role names | `AGENTS.md` |
| Setup, commands, permission table, endpoints, UI routes | `README.md` |
| Environment variable names only | `.env.example` (no secrets committed) |
| Local services and CI service containers | `compose.yaml`, `.github/workflows/ci.yml` |
| Schema, relations, constraints, idempotency table | `src/server/db/schema.ts`, `drizzle/` migrations and snapshots |
| Session/auth/CSRF implementations | `src/server/auth/{session,service,password,permissions,csrf,validation,roles}.ts` |
| Page session redirect helper | `src/server/auth/require-page-session.ts` |
| Auth HTTP endpoints | `src/app/api/auth/{login,logout}/route.ts` |
| Profile current-user lookup | `src/server/access/profile.ts` |
| Member directory/profile access | `src/server/access/members.ts` |
| Membership access | `src/server/access/memberships.ts` |
| Class listing/availability access | `src/server/access/classes.ts` |
| Booking creation/cancellation/ownership access | `src/server/access/bookings.ts` |
| Dashboard aggregation queries | `src/features/dashboard/queries.ts` |
| Class and booking HTTP endpoints | `src/app/api/classes/**`, `src/app/api/bookings/**` |
| Generic Route Handler error mapping | `src/server/http/errors.ts` |
| Design tokens, fonts, motion | `src/app/globals.css`, `src/app/layout.tsx` |
| UI primitives | `src/components/ui/`, `src/components/icons.tsx`, `src/components/charts/` |
| Authenticated shell and navigation | `src/components/layout/AppShell.tsx`, `src/app/(app)/layout.tsx` |
| Public sign-in | `src/app/login/{page,LoginForm}.tsx` |
| Authenticated screens | `src/app/(app)/{dashboard,members,memberships,classes,bookings}/**` |
| Domain UI components | `src/features/{classes,bookings,dashboard}/components/` |
| Formatting and status helpers | `src/lib/{format,membership,cn}.ts` |
| Tests and test infrastructure | `tests/*.test.ts`, `tests/helpers/`, `tests/global-setup.ts`, `vitest.config.mts` |
| Generated migration metadata | `drizzle/meta/_journal.json`, `drizzle/meta/0002_snapshot.json` |

Tests require PostgreSQL. Local setup uses `docker compose up -d --wait`; CI
uses the workflow service containers. Test global setup applies migrations to
`DATABASE_URL`, and the migration test creates/drops a fresh database (the DB
role needs `CREATEDB`, which the compose/CI role has). For local UI work, start
Next with `DATABASE_URL`, `REDIS_URL` and `SESSION_SECRET` available (e.g. in
`.env.local`; that file is gitignored).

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

### Phase 3

- **Brand and design system:** "Forma / Forma Club OS". Manrope via
  `next/font/google` plus Instrument Serif italic accents; warm canvas
  `#f6f5ef`, ink `#13201c`, lime `#c7f464`, white cards, border `#e4e2d9`,
  muted `#6b7771`, coral `#f17b62`. Rounded 24–30px cards, subtle shadows,
  dark gradient `.hero-grain` feature panels, staggered fade-up animation, and
  `prefers-reduced-motion` handling. Reusable primitives live in
  `src/components/ui/` (`Badge`, `StatusBadge`, `Avatar`, `StatCard`,
  `ProgressRing`, `SeatMeter`, `FilterTabs`, `SectionCard`, `EmptyState`,
  `ErrorPanel`, `Skeleton`, `PageHeader`, `button-styles`) and custom SVG icons
  in `src/components/icons.tsx`.
- **No new dependencies:** built with the existing Next.js 16.5 App Router,
  TypeScript, Tailwind CSS v4 and `next/font`; no icon or chart packages added.
- **Server-first rendering:** pages are Server Components under the route group
  `src/app/(app)/`. The group layout calls `await connection()` and
  `getSession()`, redirects unauthenticated visitors to `/login`, fetches the
  current profile and filters nav items by permission (`Members` only for
  `memberships:read:any`). Each page also calls `await connection()` and
  `requirePageSession()`.
- **Next 16 Cache Components:** dynamic routes export
  `export const instant = false` (and the root/layout where appropriate) so
  session- and database-backed pages are allowed to block and are not
  prerendered. `data-scroll-behavior="smooth"` is set on `<html>`.
- **Role-aware views:**
  - `/login` — split-screen public sign-in; redirects authenticated users to
    `/dashboard`. The form posts to `POST /api/auth/login` and displays
    generic error, loading and password-visibility states.
  - `/dashboard` — real aggregates from `getDashboardData`: staff/admin see
    total members, active memberships, upcoming bookings, open classes, 7-day
    booking activity chart, membership mix donut, upcoming classes, recent
    bookings and memberships expiring within 14 days; members see their
    membership progress ring, next class, upcoming bookings with cancel
    actions, total bookings and compact open-class list with booking actions.
  - `/members` — ADMIN/STAFF directory only (others redirect to `/dashboard`);
    `?q=` email search via validated `memberSearchSchema`; summary stats,
    desktop table and mobile cards, links to profiles.
  - `/members/[memberId]` — ADMIN/STAFF profile with membership history and
    booking history; non-permitted roles and missing/non-member/already-invalid
    IDs render the not-found page.
  - `/memberships` — ADMIN/STAFF see plan summary cards, status filter tabs
    (`ALL/ACTIVE/EXPIRED/CANCELLED`), expiration timing and responsive
    records table; members see their own current plan hero with progress ring
    and full plan history (scoped by `listMembershipDetailsForActor`).
  - `/classes` — all roles see the day-grouped schedule with live capacity and
    instructor; members compute action state (`You're booked`, `Class full`,
    `Membership required`, or `Book class`) and can reserve seats. Staff/admin
    have no booking buttons.
  - `/bookings` — ADMIN/STAFF see all bookings; members see only their own.
    Both have summary stats, status filter tabs, search, responsive table/cards
    and two-step inline cancellation for future confirmed bookings.
- **Mutations reuse existing APIs:** `POST /api/bookings` from
  `BookClassButton` (browser-generated `Idempotency-Key` kept in a ref for
  network-retry safety, new key for a new action), `DELETE /api/bookings/:id`
  from `CancelBookingButton` (inline Keep / Confirm cancel, then
  `router.refresh()`), and `POST /api/auth/logout` from the shell. 401 responses
  redirect to `/login`. No client-supplied roles, member IDs or token values
  are trusted.
- **Access/query helpers added:** `getCurrentUserProfile`
  (`src/server/access/profile.ts`), `listMembersForActor` and
  `getMemberDetailForActor` (`src/server/access/members.ts`, escaped ILIKE
  search, membership summaries, booking counts), enriched
  `listBookingDetailsForActor` (`memberEmail`, class schedule fields, status)
  and `listMembershipDetailsForActor` (`memberEmail`), instructor email in
  class listing, `memberSearchSchema`, `membershipStatusFilterSchema`,
  `bookingStatusFilterSchema`, and shared formatting/effective-status helpers
  in `src/lib/format.ts` and `src/lib/membership.ts`.
- **State handling:** `loading.tsx` skeletons for all authenticated routes,
  route-group `error.tsx` with retry via `ErrorPanel`, root `not-found.tsx`,
  per-page empty states (first-run and filtered-empty), inline mutation errors
  and success/disabled states, accessible skip link, focus-visible outlines,
  reduced-motion media query, labeled controls and semantic tables/headings.
- **Membership records are read-only in the UI:** status changes use the
  existing server access function only in backend tests; no admin membership
  mutation endpoint/UI was added in this phase. Class creation/editing and
  user/membership creation likewise remain backend/next-phase work.

## Tests Added / Updated

- Phase 1/2 tests remain: `tests/db.test.ts`, `tests/authz.test.ts`,
  `tests/auth-api.test.ts`, `tests/bookings.test.ts`,
  `tests/booking-api.test.ts`, plus helpers.
- `tests/ui-helpers.test.ts`: effective membership status derivation, class
  action state priority (booked, full, membership required, bookable),
  display formatting (names, initials, roles, statuses, counts), expiry
  boundaries and membership timing labels.
- `tests/ui-data.test.ts` (real PostgreSQL): member directory listing,
  case-insensitive search, LIKE wildcard escaping, staff/admin access and
  member 403s; member detail ownership/RBAC and invalid-ID 404s; scoped
  booking and membership detail lists with enrichment and limits; current
  profile shape without `passwordHash`; staff dashboard real aggregates,
  7-day activity, membership mix, upcoming classes/bookings and expiring
  memberships; member dashboard scoping, membership states, available classes
  count and no-plan handling.

## Next Steps

1. Add admin mutation flows for memberships (status changes, renewals/plan
   assignment) and classes (create/edit/cancel) with new server actions or
   Route Handlers, `assertSameOrigin()` / server-side RBAC, Zod validation and
   tests; keep UI read-only until those exist.
2. Add member registration/password reset and admin user-management screens if
   required; keep secrets, sessions and authorization server-side.
3. Consider a richer schedule view/calendar and attendance check-in workflow
   for staff (the `ATTENDED` status exists but no transition endpoint/UI yet).
4. Keep migrations Drizzle-generated; run `pnpm verify` and `pnpm build`
   before merging. Merge to `main` only through an approved PR.
5. If keeping `AGENTS.md` generated Next.js feedback/upgrade sections is not
   desired, revert the `next dev`-generated blocks or configure
   `agentRules` / `experimental.agentUpgrade` / `experimental.agentFeedback` in
   `next.config.ts`.

## Known Limitations / Risks

- No registration, password reset, user-management API/UI, membership
  creation/status mutation UI, class management UI, payments, notifications,
  waitlists or recurring subscriptions.
- Membership status changes, class edits/cancellations and attendance marking
  have no UI action yet; the interface is read-only for those domains.
- The booking UI creates a fresh browser idempotency key per booking action;
  rebooking a class after a successful cancellation gets a new key (the
  existing API returns the original cancelled booking if the old key is reused).
- `/members/[memberId]` not-found responses stream after the authenticated
  shell, so the HTTP status can be `200` while the rendered page is the 404
  not-found view; the page performs the permission/ownership check before
  rendering member data. Treat the rendered not-found state, not the status
  code, as the UI boundary in that edge case.
- Member-if-forbidden redirects from `/members` are enforced server-side in the
  page; because of streaming, the browser can receive the shell and then
  perform a client-side redirect to `/dashboard` (no member data is rendered).
- Booking/class endpoints have no idempotency-key expiry/purge job and no login
  rate limiting, expired-session purge or password rehash-on-upgrade handling.
- Cancellation does not lock the gym class row; concurrency safety relies on
  counts only including `CONFIRMED` rows and bookings transitioning
  `CONFIRMED -> CANCELLED` under a booking row lock. Simultaneous create/cancel
  tests verify capacity is never exceeded.
- CSRF origin comparison assumes `Origin` matches request URL; configure
  trusted-proxy handling before deployment behind an origin-rewriting proxy.
- Redis is running and required by env schema but not used yet.
- GitHub Actions has not been run remotely; workflow runs `pnpm verify` with
  PostgreSQL/Redis services.
- `feature-handoff` skill was not available locally; this handoff was updated
  manually.

## Suggested Skills

- `tdd` — when implementing the next feature or bug fix test-first.
- `ponytail-review` or `code-review` — before committing/opening a PR.
- `pr` — when asked to write the PR body for this branch.
- `diagnosing-bugs` — if a test or runtime failure needs investigation.
- `handoff` / `feature-handoff` — update this document at the end of the next
  session (keep references current; do not include secrets or credentials).
