# Handoff — Gym Management System

Date: 2026-12-23
Branch: `feat/gym-operations`
Status: Phase 5 security hardening implemented and committed on
`feat/security-hardening`.

## Current State

Phase 1 authentication/RBAC/IDOR, Phase 2 booking concurrency/idempotency and
Phase 3 premium UI remain intact. Phase 4 adds server-side gym operations,
role-specific management UI, audit logging and the migration required for
membership plans and staff/member administration. Phase 5 adds infrastructure
hardening and browser security headers after an independent five-track audit.

## Phase 4 Demo Portals — `feat/demo-portals`

Date: 2026-12-23
Status: implementation complete on `feat/demo-portals`; verification and
commit complete as `57eccfa`.

### Implemented Portals

#### MEMBER — `/member`

- Server-authorized membership status, plan, start date and expiration.
- Active, upcoming, expired, suspended and cancelled status presentation.
- A 60-second HMAC-signed rotating gate token, countdown, automatic refresh,
  copy/manual token and QR display.
- Own upcoming bookings and booking history using the existing booking API,
  capacity checks, idempotency keys and cancellation flow.
- Available class browsing and booking through existing `BookClassButton`.
- Explicit-confirmation Stripe test-mode renewal with server-calculated plan
  amount and renewal period.

#### TRAINER — `/trainer`

- Trainer identity is derived only from the authenticated session.
- Assigned classes are filtered by `gym_classes.instructor_id` in the database
  query.
- Upcoming/completed classes show capacity, times, details and roster status.
- Trainer check-in uses the existing booking mutation and is restricted to
  bookings for classes assigned to the authenticated trainer.
- Unassigned class and booking access returns `404`.

#### ADMIN — `/admin`

- Split view for searchable/filterable/paginated member management and live
  gate validation.
- Member table displays plan, effective membership status, start and expiration
  dates, with links to existing member details.
- Camera QR scanning and manual token paste use the same server gate endpoint.
- Recent gate check-ins are backed by PostgreSQL.

### QR Gate Integration

The current repository branch/history did not contain a prior QR gate
implementation or `requireGate()`. The gate boundary was added as
`requireGate()` and requires `GATE_VALIDATE`, currently granted only to
`ADMIN`.

- Member gate tokens are signed with `SESSION_SECRET`, contain a member ID,
  random nonce and a 60-second expiry.
- Token generation is permission-gated and derives the member from the session.
- Redis caches generated tokens and uses `SET NX` replay protection.
- Redis failures are explicitly logged and PostgreSQL uniqueness on
  `gate_check_ins.token_hash` remains the fallback replay boundary.
- Gate validation verifies signature, expiry, active/current membership,
  member activation, replay and audit logging in one transaction.
- The gate endpoint is `POST /api/gate/validate`; it requires same-origin,
  authentication and `requireGate()`.

### Stripe Renewal Architecture

- `POST /api/payments/renew` requires same-origin, member session,
  `MEMBERSHIPS_RENEW_OWN`, a strict `Idempotency-Key`, and
  `{ confirmed: true }`.
- Amount, plan, duration and renewal dates are read/calculated only on the
  server.
- Stripe Checkout Sessions are created with a Stripe idempotency key derived
  from the PostgreSQL payment attempt ID.
- `payment_attempts` enforces unique `(member_id, idempotency_key)`,
  Checkout Session references and Payment Intent references.
- `stripe_webhook_events` provides unique Stripe event delivery tracking.
- Verified `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`,
  `checkout.session.async_payment_failed` and `checkout.session.expired`
  events process through database transactions.
- Successful processing locks the payment attempt and membership, updates
  membership dates once, marks the payment succeeded and writes the audit row
  atomically.
- Duplicate/concurrent webhook delivery is serialized by the payment attempt
  row lock and event uniqueness.
- Failed/pending payments never update membership dates.
- A failed attempt requires a fresh logical idempotency key for a retry.
- No automatic recurring charges or recurring-payment consent are implemented.

### RBAC and IDOR

- `TRAINER` was added to the role enum and explicit permission matrix.
- Trainer permissions are limited to assigned-class reads and assigned-class
  check-in.
- Trainer class and roster queries filter `gym_classes.instructor_id` at the
  database query level.
- Trainer check-in uses the booking ID but resolves the assigned class from
  the authenticated trainer session; it does not trust a class or trainer ID.
- Member renewal, QR generation and booking operations derive member identity
  from the session.
- Admin gate validation uses `requireGate()` and is separate from frontend
  presentation checks.

### Demo Seed and Credentials

`pnpm db:seed` is development/test-only and requires `DEMO_SEED_ENABLED=true`.
The seed uses existing Argon2 password hashing and upserts one reusable
account per role:

- ADMIN: `admin@demo.local` / `Demo-Admin-123!`
- TRAINER: `trainer@demo.local` / `Demo-Trainer-123!`
- MEMBER: `member@demo.local` / `Demo-Member-123!`

The seed creates a 30-day active demo plan/membership, two trainer-assigned
classes and a confirmed member booking for the upcoming class. It is
idempotent and does not create production passwords.

Setup:

1. Copy `.env.example` to `.env.local` and replace infrastructure placeholders.
2. Set `NODE_ENV=development`, `DEMO_SEED_ENABLED=true`, and the demo values.
3. Run `pnpm db:migrate`.
4. Run `NODE_ENV=development pnpm db:seed`.
5. Configure `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` and `APP_URL`.

For local Stripe test-mode webhooks, forward Stripe CLI events to
`http://localhost:3000/api/stripe/webhook`.

### Database Changes

- Migration `drizzle/0004_lovely_blindfold.sql`
  - Adds `TRAINER` to `user_role`.
  - Adds `gate_check_ins` with token hash uniqueness and audit-friendly
    member/actor references.
- Migration `drizzle/0005_aspiring_slapstick.sql`
  - Adds `payment_attempt_status`.
  - Adds `payment_attempts` with server-calculated renewal fields, idempotency
    key uniqueness and Stripe reference uniqueness.
  - Adds `stripe_webhook_events` with unique event IDs and processing state.

`DATABASE_URL=... pnpm db:generate` reports no schema changes after the
migrations.

### Automated Verification

Executed successfully:

- `pnpm verify` — lint, typecheck and test passed.
- `pnpm test` — 14 test files, 74 tests passed.
- `pnpm build` — production Next.js build passed.
- `pnpm db:generate` — no schema changes.
- Payment tests cover ten concurrent same-key renewal requests, repeated
  idempotency keys, duplicate/concurrent webhook delivery, application
  interruption/retry, failed payment/retry and exactly one extension.
- Gate tests cover expiry, replay, trainer cross-class IDOR and Redis outage
  fallback to PostgreSQL replay protection.
- Seed test verifies idempotent one-account-per-role behavior and related demo
  data.

### Remaining Limitations

- The current repository did not contain the referenced Phase 3 QR gate or
  `requireGate()`, so the gate workflow was implemented on this branch rather
  than reused from a prior merged implementation.
- Stripe was exercised with the SDK and fake Checkout client in tests; this
  environment did not execute a real Stripe CLI webhook/session.
- Camera QR scanning is implemented with `html5-qrcode`, but browser camera
  end-to-end automation was not run.
- Production ingress, TLS, trusted proxy and managed Stripe/Redis/PostgreSQL
  deployment remain environment-specific.

## Phase 5 Security Audit

Five independent security-review tracks covered authentication/session
security, authorization/IDOR, database/concurrency, API/application security,
and infrastructure/dependencies.

### Confirmed Findings and Fixes

1. **HIGH — public database/Redis exposure with weak defaults.**
   - PostgreSQL and Redis were published on all interfaces.
   - PostgreSQL used the default `gym:gym` password and a superuser role.
   - Redis allowed unauthenticated access.
   - Fixed by requiring `POSTGRES_PASSWORD`, `APP_DATABASE_PASSWORD` and
     `REDIS_PASSWORD`, binding both services to `127.0.0.1`, configuring Redis
     `--requirepass`, and creating a dedicated non-superuser application role.
   - Verified with a dedicated Compose project: loopback-only bindings,
     rejected wrong PostgreSQL passwords, rejected unauthenticated Redis
     commands, accepted authenticated Redis `PING`, and confirmed that
     `gym_app` is non-superuser but can create test databases and tables.

2. **LOW — moderate dev-only esbuild advisory.**
   - `drizzle-kit` pulled legacy `esbuild@0.18.20`.
   - Fixed with a pnpm override to `esbuild >=0.25.0`.
   - `pnpm audit` now reports no known vulnerabilities.

3. **Browser security headers — hardening applied.**
   - Added CSP, HSTS, Permissions-Policy, COOP, CORP and
     X-Permitted-Cross-Domain-Policies.
   - Verified against the production Next.js server with `curl`.

### Tracks With No Confirmed Vulnerabilities

- Authentication/session security.
- Authorization/RBAC/IDOR.
- API/application security.
- Database/schema/concurrency behavior.

The authentication, authorization, API and database agents found no confirmed
vulnerabilities in the reviewed code.

### Actual HTTP and PostgreSQL Verification

- A dedicated `gym_security` PostgreSQL database and production Next.js server
  were used; no production/customer data was accessed.
- Real HTTP login, CSRF, cookie, ownership and IDOR probes passed.
- A member could read/cancel only their own booking; another member received
  `404` for both operations.
- Valid login returned an `HttpOnly`, `Secure`, `SameSite=Lax` cookie.
- Missing and wrong-origin login requests returned `403`.
- Ten authenticated members submitted concurrent bookings for one remaining
  seat with `Promise.all` against the actual HTTP API and PostgreSQL.
- The scenario was repeated four times:
  - Exactly one `201`.
  - Exactly nine `409` full-class responses.
  - Exactly ten confirmed database rows.
- Existing PostgreSQL concurrency tests passed all 15 scenarios, including
  same-member simultaneous requests, idempotency-key replay/conflict,
  multiple remaining seats, booking/cancellation races and rollback behavior.

### Security Verification

- `pnpm audit` — no known vulnerabilities.
- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm test` — passed, 10 files and 65 tests.
- `pnpm build` — production build passes.
- `docker compose config` — loopback-only service bindings and required
  credentials.
- Secret scan — no high-confidence credentials or private keys in current
  tracked files.

### Remaining Risks

- Production ingress, TLS termination and trusted-proxy behavior remain
  deployment-specific and were not verified in this repository.
- HSTS is emitted by the application, but a production HTTPS reverse proxy
  must terminate TLS and preserve the intended host/origin.
- Redis and PostgreSQL are loopback-only for local Compose. Production must
  use private networking and managed secrets.

## Completed Phase 4 Work

### ADMIN

- Dashboard aggregates, upcoming activity and expiration alerts remain backed
  by database queries.
- Member registration, profile editing and soft deactivation.
- Membership plan creation/editing, assignment, activation, suspension,
  expiration, cancellation and renewal.
- Class creation, editing, rescheduling, cancellation and weekly recurrence.
- Instructor assignment and scheduling-conflict checks.
- Staff/admin account creation, role assignment, editing and deactivation.
- Booking listing, cancellation, check-in and rescheduling.
- Audit entries for important administrative and operational actions.
- Role-specific navigation for Staff, Profile and administration.

### STAFF

- Daily dashboard and member directory/profile access.
- Member registration from the Members screen.
- Membership status/expiration visibility.
- Class schedule and live availability.
- Booking cancellation, check-in and rescheduling.
- Class participant booking list.
- Staff cannot manage administrator accounts or membership plan settings.

### MEMBER

- Personal dashboard and membership details.
- Upcoming class browse, live availability and booking.
- Own booking cancellation and booking history.
- Attendance history.
- Permitted profile editing at `/profile`.
- Member-specific queries remain scoped to the authenticated member.

## Permission Matrix

| Permission | ADMIN | STAFF | MEMBER |
| --- | --- | --- | --- |
| `users:manage` | Yes | No | No |
| `members:create` | Yes | Yes | No |
| `members:manage` | Yes | No | No |
| `memberships:read:any` | Yes | Yes | No |
| `memberships:read:own` | No | No | Yes |
| `memberships:manage` | Yes | No | No |
| `bookings:read:any` | Yes | Yes | No |
| `bookings:read:own` | No | No | Yes |
| `bookings:create:own` | No | No | Yes |
| `bookings:cancel:own` | No | No | Yes |
| `bookings:manage` | Yes | Yes | No |
| `classes:manage` | Yes | Yes | No |
| `reports:read` | Yes | No | No |
| `audit:read` | Yes | No | No |

The matrix is explicit; no role receives an implicit wildcard.

## Database Changes

Migration `drizzle/0003_light_omega_sentinel.sql` is the Phase 4 schema
migration:

- Adds `SUSPENDED` to `membership_status`.
- Adds `membership_plans` with duration, price, benefits and active flag.
- Adds `plan_id`, `price_cents` and `renewed_at` to `memberships`.
- Adds `description` to `gym_classes`.
- Adds `full_name`, `phone`, `is_active` and `deactivated_at` to `users`.
- Adds `audit_logs` with actor, action, entity, summary and metadata.
- Adds indexes and foreign keys required by the new data.

The migration is non-destructive. Existing records are preserved. Drizzle
reports no schema changes after the migration.

## Security and Business Rules

- Every mutation calls a server-side permission gate before database access.
- Member-specific reads and mutations derive identity from the session.
- Staff cannot manage administrator accounts or membership settings.
- Class creation/editing validates capacity, date range, active instructor and
  overlapping instructor schedules.
- Membership assignment rejects inactive members/plans and duplicate active
  memberships.
- Membership renewal extends an active membership or starts a new active
  period for expired/cancelled records.
- Booking creation retains the existing PostgreSQL row lock, capacity count,
  idempotency key and concurrent booking protections.
- Booking check-in requires a confirmed booking inside the class time window.
- Rescheduling locks the target class and rechecks membership, duplicate
  booking and capacity.
- Member deactivation revokes sessions and cancels future confirmed bookings.
- Staff deactivation revokes sessions and removes future class assignments.
- Important create/update/cancel/check-in/reschedule actions write audit rows
  in the same transaction as the business change.
- Form data is validated by Zod in server access functions.

## UI and Routes

- `/dashboard` — role-aware operational dashboard.
- `/members` — staff/admin directory and member registration.
- `/members/[memberId]` — staff/admin profile, history and account controls.
- `/memberships` — staff/admin membership records plus admin plan controls;
  members see their own membership history.
- `/classes` — schedule, live capacity, admin/staff class controls.
- `/bookings` — own/all bookings; staff/admin check-in and rescheduling.
- `/staff` — admin-only staff/account management.
- `/profile` — permitted profile editing for every role.

The UI uses Server Components for data loading, Client Components only for
interactive forms, and server actions that re-authenticate and re-authorize
inside every mutation.

## Tests

The Phase 4 test file `tests/phase4-operations.test.ts` covers:

- Admin membership plan creation, assignment and renewal.
- Staff denial for membership plan administration.
- Staff account creation, role update and deactivation.
- Self-deactivation denial.
- Class creation, editing and cancellation.
- Member registration, editing and soft deactivation.
- Booking check-in and rescheduling.
- Member denial for staff-only booking management.
- Audit row creation.

Existing tests continue to cover authentication, permissions, IDOR, booking
concurrency/idempotency, migrations and UI data access.

## Verification

Executed successfully:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test` — 9 files, 63 tests
- `pnpm build`
- `DATABASE_URL=... pnpm db:generate` — no schema changes

The first migration-generation attempt failed only because `DATABASE_URL`
was absent; it succeeded with the local compose database URL.

## Git and Integration

- Current branch: `feat/security-hardening`
- Phase 4 implementation commit: `8111e15` (`feat: complete gym operations`)
- Phase 5 security commit: `7d8dce0`
- Existing branch protection: never commit directly to `main`.
- The branch is clean after the security commit.
- Push was attempted to `origin`; GitHub rejected the configured HTTPS
  credentials (`Invalid username or token`). The local commits remain
  available for a later authenticated push.
- Commit completed work using conventional commits and the required
  Copilot co-author trailer.
- Open the approved PR/workflow for integration into `main`.

## Remaining Work for Phase 5

- Add dedicated admin reports/CSV exports and financial reporting if payment
  data is introduced.
- Add notification and password-reset workflows.
- Add a richer calendar view and recurring schedule templates.
- Add waitlists and configurable cancellation windows.
- Add automated session/idempotency cleanup jobs.
- Add end-to-end browser tests for all management forms.
- Configure trusted proxy/origin behavior for production deployment.

## Handoff Skill

The requested `feature-handoff` skill is not installed in this environment.
This handoff was updated manually from the repository state and tests.
