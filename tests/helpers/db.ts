import { sql } from "drizzle-orm";
import { hashPassword } from "@/server/auth/password";
import { ROLE, type Role } from "@/server/auth/roles";
import { getDb } from "@/server/db";
import { users, type User } from "@/server/db/schema";

export const TEST_PASSWORD = "correct-horse-battery-staple";

let cachedHash: Promise<string> | undefined;

export function getTestPasswordHash(): Promise<string> {
  cachedHash ??= hashPassword(TEST_PASSWORD);
  return cachedHash;
}

export async function resetDb(): Promise<void> {
  await getDb().execute(
    sql`TRUNCATE TABLE audit_logs, booking_idempotency_keys, bookings, gate_check_ins, gym_classes, memberships, membership_plans, payment_attempts, sessions, stripe_webhook_events, users RESTART IDENTITY CASCADE`,
  );
}

export async function createTestUser(options: {
  email: string;
  role?: Role;
}): Promise<User> {
  const [user] = await getDb()
    .insert(users)
    .values({
      email: options.email,
      passwordHash: await getTestPasswordHash(),
      role: options.role ?? ROLE.MEMBER,
    })
    .returning();
  return user;
}
