# Forma Gym Management System

Forma is a full-stack gym operations platform for administrators, staff,
trainers, and members. It combines membership management, class scheduling,
booking workflows, attendance, gate access, and test-mode Stripe renewals in
one role-aware web application.

This project was built as a portfolio-ready example of a production-oriented
Next.js application with server-side authorization and database concurrency
controls.

## Highlights

- Role-based dashboards for `ADMIN`, `STAFF`, `TRAINER`, and `MEMBER`
- Server-side RBAC and ownership checks on every protected operation
- Membership plans, status changes, renewals, and expiration tracking
- Class scheduling, instructor assignment, capacity, and live availability
- Concurrent-safe booking creation, cancellation, rescheduling, and check-in
- Argon2id passwords, opaque sessions, same-origin CSRF checks, and secure cookies
- Rotating QR gate tokens with replay protection
- Stripe test-mode membership checkout and verified webhook processing
- PostgreSQL transactions, Drizzle ORM, Redis, Zod validation, and audit logs
- Responsive server-rendered UI with reusable Tailwind CSS components

## Tech stack

- Next.js 16 App Router and React 19
- TypeScript
- Tailwind CSS v4
- PostgreSQL 17 and Drizzle ORM
- Redis
- Zod
- Stripe test mode
- Vitest
- Docker Compose

## Prerequisites

Install these tools before starting:

- Node.js 22 or newer
- pnpm 10 or newer
- Docker with Docker Compose

## Local installation

1. Clone the repository:

   ```bash
   git clone https://github.com/shehap-10/gym_ai.git
   cd gym_ai
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Create your local environment file:

   ```bash
   cp .env.example .env.local
   ```

4. Edit `.env.local` and replace every `replace-with-*` placeholder with a
   strong local value. The required values are:

   - `DATABASE_URL`
   - `REDIS_URL`
   - `SESSION_SECRET` — at least 32 characters
   - `POSTGRES_PASSWORD`
   - `APP_DATABASE_PASSWORD`
   - `REDIS_PASSWORD`

   Do not commit `.env.local`.

5. Start PostgreSQL and Redis:

   ```bash
   docker compose --env-file .env.local up -d --wait
   ```

6. Apply database migrations:

   ```bash
   pnpm db:migrate
   ```

7. Start the development server:

   ```bash
   pnpm dev
   ```

Open [http://localhost:3000](http://localhost:3000).

## Optional demo data

Demo seeding is disabled by default. To create local demo accounts and sample
data, set `DEMO_SEED_ENABLED=true` in `.env.local`, replace the demo passwords,
and run:

```bash
NODE_ENV=development pnpm db:seed
```

The seed is development/test-only and cannot run in production.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Run all lint, typecheck, and test checks together:

```bash
pnpm verify
```

Tests require PostgreSQL. The test setup applies the migrations to the database
configured by `DATABASE_URL`.

## Project structure

```text
src/app/                 Next.js pages and API route handlers
src/components/          Shared UI components, icons, charts, and app shell
src/features/            Domain-specific UI and helpers
src/server/access/       RBAC and ownership-filtered database access
src/server/auth/         Authentication, sessions, permissions, and validation
src/server/db/           Drizzle schema and database client
src/server/payments/     Stripe checkout and webhook integration
src/server/redis/        Redis client and key helpers
drizzle/                 Generated database migrations
tests/                   Authentication, authorization, concurrency, and UI tests
```

## Security notes

- Never commit `.env`, `.env.local`, credentials, Stripe keys, or session secrets.
- PostgreSQL and Redis are bound to loopback for local Docker Compose usage.
- Production deployments must use private networking, managed secrets, HTTPS,
  and a trusted reverse proxy.
- Stripe keys and webhook secrets are server-only.

## License

This project is licensed under the [MIT License](LICENSE).
