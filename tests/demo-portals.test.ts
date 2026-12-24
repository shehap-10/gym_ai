import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { manageBookingForActor } from "@/server/access/bookings";
import {
  listAssignedClassesForTrainerForActor,
} from "@/server/access/trainer";
import {
  createGateTokenForActor,
  validateGateTokenForActor,
} from "@/server/access/gate";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gateCheckIns,
  gymClasses,
  memberships,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const sessionFor = (user: {
  id: string;
  role: (typeof ROLE)[keyof typeof ROLE];
}): Session => ({ userId: user.id, role: user.role });

describe("demo portal security", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("shows a trainer only assigned classes and their booking roster", async () => {
    const trainer = await createTestUser({
      email: "trainer@example.com",
      role: ROLE.TRAINER,
    });
    const otherTrainer = await createTestUser({
      email: "other-trainer@example.com",
      role: ROLE.TRAINER,
    });
    const member = await createTestUser({ email: "member@example.com" });
    const now = Date.now();
    const [assigned] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Assigned class",
        instructorId: trainer.id,
        startsAt: new Date(now + 60_000),
        endsAt: new Date(now + 3_600_000),
        capacity: 10,
      })
      .returning();
    const [other] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Other class",
        instructorId: otherTrainer.id,
        startsAt: new Date(now + 60_000),
        endsAt: new Date(now + 3_600_000),
        capacity: 10,
      })
      .returning();
    await getDb().insert(bookings).values([
      { memberId: member.id, classId: assigned.id },
      { memberId: member.id, classId: other.id },
    ]);

    const classes = await listAssignedClassesForTrainerForActor(
      sessionFor(trainer),
    );
    expect(classes.map((item) => item.id)).toEqual([assigned.id]);
    expect(classes[0].roster).toHaveLength(1);
    expect(classes[0].roster[0].memberId).toBe(member.id);
    await expect(
      listAssignedClassesForTrainerForActor(sessionFor(member)),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      manageBookingForActor(
        sessionFor(trainer),
        (
          await getDb()
            .select()
            .from(bookings)
            .where(eq(bookings.classId, other.id))
        )[0].id,
        { action: "check-in" },
      ),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("generates a rotating gate token and rejects expiry and replay", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const member = await createTestUser({ email: "member@example.com" });
    const now = new Date();
    await getDb().insert(memberships).values({
      memberId: member.id,
      planName: "Monthly",
      status: "ACTIVE",
      startsAt: new Date(now.getTime() - 60_000),
      endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    });

    const first = await createGateTokenForActor(sessionFor(member), now);
    const second = await createGateTokenForActor(
      sessionFor(member),
      new Date(now.getTime() + 1_000),
    );
    expect(first.token).not.toBe(second.token);

    const checkedIn = await validateGateTokenForActor(
      sessionFor(admin),
      first.token,
      now,
    );
    expect(checkedIn.member.id).toBe(member.id);
    expect(checkedIn.membership.status).toBe("ACTIVE");
    await expect(
      validateGateTokenForActor(sessionFor(admin), first.token, now),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      validateGateTokenForActor(
        sessionFor(admin),
        second.token,
        new Date(second.expiresAt.getTime() + 1),
      ),
    ).rejects.toMatchObject({ status: 409 });

    const [row] = await getDb()
      .select()
      .from(gateCheckIns)
      .where(and(eq(gateCheckIns.memberId, member.id)));
    expect(row.tokenHash).toHaveLength(64);
  });
});
