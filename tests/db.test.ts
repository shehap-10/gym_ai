import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ROLE } from "@/server/auth/roles";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  sessions,
  users,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const now = new Date();
const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);

async function expectPgError(promise: Promise<unknown>, code: string) {
  let error: unknown;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  expect(error, "expected query to fail").toBeDefined();
  const pgError = error as { code?: string; cause?: { code?: string } };
  expect(pgError.code ?? pgError.cause?.code).toBe(code);
}

async function createClass(name = "Morning Yoga") {
  const [gymClass] = await getDb()
    .insert(gymClasses)
    .values({
      name,
      startsAt: now,
      endsAt: oneHourLater,
      capacity: 10,
    })
    .returning();
  return gymClass;
}

async function createMembership(memberId: string, planName = "Monthly") {
  const [membership] = await getDb()
    .insert(memberships)
    .values({
      memberId,
      planName,
      startsAt: now,
      endsAt: twoHoursLater,
    })
    .returning();
  return membership;
}

describe("migrations", () => {
  it("apply cleanly and idempotently to a fresh database", async () => {
    const databaseUrl =
      process.env.DATABASE_URL ?? "postgresql://gym:gym@localhost:5432/gym";
    const databaseName = `gym_migration_test_${process.pid}_${Date.now()}`;

    const adminUrl = new URL(databaseUrl);
    adminUrl.pathname = "/postgres";
    const admin = new Pool({ connectionString: adminUrl.toString() });

    const freshUrl = new URL(databaseUrl);
    freshUrl.pathname = `/${databaseName}`;
    const freshPool = new Pool({ connectionString: freshUrl.toString() });

    await admin.query(`CREATE DATABASE "${databaseName}"`);
    try {
      const freshDb = drizzle(freshPool);
      await migrate(freshDb, {
        migrationsFolder: path.resolve("drizzle"),
      });
      await migrate(freshDb, {
        migrationsFolder: path.resolve("drizzle"),
      });

      const tables = await freshPool.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public' order by tablename",
      );
      expect(tables.rows.map((row) => row.tablename)).toEqual([
        "audit_logs",
        "booking_idempotency_keys",
        "bookings",
        "gate_check_ins",
        "gym_classes",
        "membership_plans",
        "memberships",
        "payment_attempts",
        "sessions",
        "stripe_webhook_events",
        "users",
      ]);

      const applied = await freshPool.query<{ count: number }>(
        "select count(*)::int as count from drizzle.__drizzle_migrations",
      );
      expect(applied.rows[0]?.count).toBe(6);

      const roles = await freshPool.query<{ enumlabel: string }>(
        `select e.enumlabel
         from pg_enum e
         join pg_type t on t.oid = e.enumtypid
         where t.typname = 'user_role'
         order by e.enumsortorder`,
      );
      expect(roles.rows.map((row) => row.enumlabel)).toEqual([
        "ADMIN",
        "STAFF",
        "TRAINER",
        "MEMBER",
      ]);
    } finally {
      await freshPool.end();
      await admin.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      await admin.end();
    }
  });
});

describe("database schema constraints", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("enforces user uniqueness, not-null and enum constraints", async () => {
    await createTestUser({ email: "member@example.com" });

    await expectPgError(
      getDb()
        .insert(users)
        .values({ email: "member@example.com", passwordHash: "hash" }),
      "23505",
    );
    await expectPgError(
      getDb().execute(
        sql`INSERT INTO users (email, password_hash) VALUES (NULL, 'hash')`,
      ),
      "23502",
    );
    await expectPgError(
      getDb().execute(
        sql`INSERT INTO users (email, password_hash, role)
            VALUES ('owner@example.com', 'hash', 'OWNER')`,
      ),
      "22P02",
    );

    const [defaultUser] = await getDb()
      .insert(users)
      .values({ email: "default@example.com", passwordHash: "hash" })
      .returning();
    expect(defaultUser.role).toBe(ROLE.MEMBER);
  });

  it("enforces the single active membership rule and date range", async () => {
    const member = await createTestUser({ email: "member@example.com" });
    const membership = await createMembership(member.id);

    await expectPgError(createMembership(member.id, "Duplicate"), "23505");

    await getDb()
      .update(memberships)
      .set({ status: "CANCELLED" })
      .where(eq(memberships.id, membership.id));
    const replacement = await createMembership(member.id, "Replacement");
    expect(replacement.status).toBe("ACTIVE");

    await expectPgError(
      getDb().insert(memberships).values({
        memberId: member.id,
        planName: "Invalid dates",
        status: "CANCELLED",
        startsAt: oneHourLater,
        endsAt: now,
      }),
      "23514",
    );
  });

  it("enforces gym class checks and instructor on-delete behavior", async () => {
    const instructor = await createTestUser({
      email: "staff@example.com",
      role: ROLE.STAFF,
    });

    const [gymClass] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Spin",
        instructorId: instructor.id,
        startsAt: now,
        endsAt: oneHourLater,
        capacity: 5,
      })
      .returning();

    await expectPgError(
      getDb().insert(gymClasses).values({
        name: "Zero capacity",
        startsAt: now,
        endsAt: oneHourLater,
        capacity: 0,
      }),
      "23514",
    );
    await expectPgError(
      getDb().insert(gymClasses).values({
        name: "Backwards",
        startsAt: oneHourLater,
        endsAt: now,
        capacity: 5,
      }),
      "23514",
    );

    await getDb().delete(users).where(eq(users.id, instructor.id));
    const [reloaded] = await getDb()
      .select()
      .from(gymClasses)
      .where(eq(gymClasses.id, gymClass.id));
    expect(reloaded.instructorId).toBeNull();
  });

  it("enforces foreign keys, cascades and duplicate active booking prevention", async () => {
    const member = await createTestUser({ email: "member@example.com" });
    const otherMember = await createTestUser({
      email: "other@example.com",
    });
    const gymClass = await createClass();
    const secondClass = await createClass("Evening Pilates");
    const membership = await createMembership(member.id);

    const [booking] = await getDb()
      .insert(bookings)
      .values({ memberId: member.id, classId: gymClass.id })
      .returning();

    await expectPgError(
      getDb()
        .insert(bookings)
        .values({ memberId: member.id, classId: gymClass.id }),
      "23505",
    );

    await getDb()
      .update(bookings)
      .set({ status: "CANCELLED" })
      .where(eq(bookings.id, booking.id));
    const rebooked = await getDb()
      .insert(bookings)
      .values({ memberId: member.id, classId: gymClass.id })
      .returning();
    expect(rebooked).toHaveLength(1);

    await getDb().insert(bookings).values({
      memberId: otherMember.id,
      classId: gymClass.id,
      status: "CANCELLED",
    });

    await expectPgError(
      getDb().insert(bookings).values({
        memberId: crypto.randomUUID(),
        classId: gymClass.id,
      }),
      "23503",
    );
    await expectPgError(
      getDb().insert(bookings).values({
        memberId: member.id,
        classId: crypto.randomUUID(),
      }),
      "23503",
    );

    await getDb().insert(sessions).values({
      userId: member.id,
      tokenHash: "session-hash",
      expiresAt: twoHoursLater,
    });

    await getDb().delete(users).where(eq(users.id, member.id));
    expect(
      await getDb()
        .select()
        .from(memberships)
        .where(eq(memberships.id, membership.id)),
    ).toHaveLength(0);
    expect(
      await getDb()
        .select()
        .from(sessions)
        .where(eq(sessions.userId, member.id)),
    ).toHaveLength(0);
    expect(
      await getDb()
        .select()
        .from(bookings)
        .where(eq(bookings.memberId, member.id)),
    ).toHaveLength(0);

    await getDb().insert(bookings).values({
      memberId: otherMember.id,
      classId: secondClass.id,
    });
    await getDb()
      .delete(gymClasses)
      .where(eq(gymClasses.id, secondClass.id));
    expect(
      await getDb()
        .select()
        .from(bookings)
        .where(eq(bookings.classId, secondClass.id)),
    ).toHaveLength(0);
  });

  it("enforces unique session token hashes", async () => {
    const member = await createTestUser({ email: "member@example.com" });
    await getDb().insert(sessions).values({
      userId: member.id,
      tokenHash: "same-hash",
      expiresAt: twoHoursLater,
    });

    await expectPgError(
      getDb().insert(sessions).values({
        userId: member.id,
        tokenHash: "same-hash",
        expiresAt: twoHoursLater,
      }),
      "23505",
    );
  });

  it("creates B-tree indexes for member lookups, foreign keys and partial uniqueness", async () => {
    const result = await getDb().execute(
      sql`select indexname, indexdef from pg_indexes where schemaname = 'public'`,
    );
    const indexes = new Map(
      (result.rows as { indexname: string; indexdef: string }[]).map((row) => [
        row.indexname,
        row.indexdef,
      ]),
    );

    const expected: Record<string, string> = {
      memberships_one_active_per_member_idx: "(member_id)",
      memberships_member_status_ends_at_idx: "(member_id, status, ends_at)",
      memberships_status_ends_at_idx: "(status, ends_at)",
      bookings_active_member_class_idx: "(member_id, class_id)",
      bookings_member_status_created_at_idx:
        "(member_id, status, created_at)",
      bookings_class_status_idx: "(class_id, status)",
      gym_classes_instructor_id_idx: "(instructor_id)",
      gym_classes_status_starts_at_idx: "(status, starts_at)",
      sessions_user_id_expires_at_idx: "(user_id, expires_at)",
      sessions_expires_at_idx: "(expires_at)",
      booking_idempotency_keys_booking_id_idx: "(booking_id)",
      booking_idempotency_keys_member_operation_key_unique:
        "(member_id, operation, key)",
    };

    for (const [name, columns] of Object.entries(expected)) {
      const definition = indexes.get(name);
      expect(definition, name).toBeDefined();
      expect(definition).toContain("USING btree");
      expect(definition).toContain(columns);
    }
    expect(indexes.get("memberships_one_active_per_member_idx")).toContain(
      "UNIQUE INDEX",
    );
    expect(indexes.get("memberships_one_active_per_member_idx")).toContain(
      "WHERE",
    );
    expect(indexes.get("bookings_active_member_class_idx")).toContain(
      "UNIQUE INDEX",
    );
    expect(indexes.get("bookings_active_member_class_idx")).toContain("WHERE");
    expect(
      indexes.get("booking_idempotency_keys_member_operation_key_unique"),
    ).toContain("UNIQUE INDEX");
    expect(
      indexes.get("booking_idempotency_keys_booking_id_idx"),
    ).toContain("UNIQUE INDEX");
  });
});
