# Gym Management System

Build and maintain a production-ready gym management system for administrators, trainers, and members.

## Stack

- Next.js 16.5 App Router and TypeScript.
- PostgreSQL with Drizzle ORM; Redis; Docker Compose.
- Use **pnpm** for all package management and scripts. Do not use npm or yarn.

## Working Rules

- Inspect the repository, current branch, and working tree before making changes.
- Never work on or commit to `main`. Create and work only on a descriptive `feat/*` branch.
- Follow the existing Next.js App Router structure. Prefer Server Components; use Client Components only when browser interactivity requires them.
- Keep authentication, authorization, database access, secrets, and business logic on the server.
- Enforce server-side RBAC for `ADMIN`, `TRAINER`, and `MEMBER` on every protected operation. Deny by default; frontend checks are for presentation only.
- Prevent IDOR: verify the authenticated user's permission and access to each specific resource before reading or modifying it. Never trust client-supplied roles, user IDs, or ownership claims.
- Validate all untrusted external input with Zod, including API requests, route parameters, form data, and Server Action arguments.
- Use Drizzle ORM for database access and transactions for operations that must succeed or fail together. Never concatenate untrusted input into SQL.
- Never expose secrets or private environment variables to client code. Use `NEXT_PUBLIC_` only for values intentionally safe to expose.

## Quality Gates

Before considering a change complete, run:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

Add or update tests for changed behavior, especially authorization, ownership, validation, and error cases. Fix failures introduced by the change. Report any command that could not be run, and never claim a check passed unless it was actually executed successfully.

## Scope and Documentation

Keep changes focused and follow established repository conventions. Consult relevant project documentation and Claude Code skills when they exist; load detailed, task-specific guidance only when needed. Record required database migrations, environment changes, and known limitations in the appropriate project documentation.
