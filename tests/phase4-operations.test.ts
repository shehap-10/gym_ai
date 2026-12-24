import { count, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  assignMembershipForActor,
  createMembershipPlanForActor,
  membershipActionForActor,
} from "@/server/access/memberships";
import {
  createStaffForActor,
  setStaffActiveForActor,
  updateStaffForActor,
} from "@/server/access/staff";
import {
  cancelClassForActor,
  createClassesForActor,
  updateClassForActor,
} from "@/server/access/classes";
import {
  createMemberForActor,
  setMemberActiveForActor,
  updateMemberForActor,
} from "@/server/access/members";
import { manageBookingForActor } from "@/server/access/bookings";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import {
  auditLogs,
  bookings,
  gymClasses,
  memberships,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const sessionFor = (user: { id: string; role: (typeof ROLE)[keyof typeof ROLE] }): Session => ({
  userId: user.id,
  role: user.role,
});

describe("Phase 4 gym operations", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("creates, assigns and renews memberships with admin RBAC", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const staff = await createTestUser({
      email: "staff@example.com",
      role: ROLE.STAFF,
    });
    const member = await createTestUser({ email: "member@example.com" });

    const plan = await createMembershipPlanForActor(sessionFor(admin), {
      name: "Monthly",
      description: "Full access",
      durationDays: 30,
      priceCents: 5000,
      benefits: ["Gym floor"],
      isActive: true,
    });
    const assigned = await assignMembershipForActor(sessionFor(admin), {
      memberId: member.id,
      planId: plan.id,
    });
    const renewed = await membershipActionForActor(
      sessionFor(admin),
      assigned.id,
      { action: "renew" },
    );

    expect(renewed.status).toBe("ACTIVE");
    expect(renewed.renewedAt).toBeInstanceOf(Date);
    expect(renewed.endsAt.getTime()).toBeGreaterThan(
      assigned.endsAt.getTime(),
    );
    await expect(
      createMembershipPlanForActor(sessionFor(staff), {
        name: "Staff plan",
        durationDays: 30,
        priceCents: 100,
      }),
    ).rejects.toMatchObject({ status: 403 });

    const [audit] = await getDb()
      .select({ count: count() })
      .from(auditLogs);
    expect(audit.count).toBeGreaterThanOrEqual(3);
  });

  it("allows admin to create, update and deactivate staff accounts", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const staff = await createTestUser({
      email: "staff@example.com",
      role: ROLE.STAFF,
    });

    const created = await createStaffForActor(sessionFor(admin), {
      email: "trainer@example.com",
      password: "correct-horse-battery-staple",
      fullName: "Trainer One",
      phone: null,
      role: "STAFF",
    });
    const updated = await updateStaffForActor(
      sessionFor(admin),
      created.id,
      {
        fullName: "Trainer Updated",
        phone: "+1 555 0100",
        role: "ADMIN",
      },
    );
    const deactivated = await setStaffActiveForActor(
      sessionFor(admin),
      created.id,
      { active: false },
    );

    expect(updated.role).toBe("ADMIN");
    expect(deactivated.isActive).toBe(false);
    await expect(
      setStaffActiveForActor(sessionFor(admin), admin.id, { active: false }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      createStaffForActor(sessionFor(staff), {
        email: "denied@example.com",
        password: "correct-horse-battery-staple",
        fullName: "Denied Staff",
        phone: null,
        role: "STAFF",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("creates, edits and cancels classes and registers members", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const instructor = await createTestUser({
      email: "instructor@example.com",
      role: ROLE.STAFF,
    });
    const startsAt = new Date(Date.now() + 60 * 60 * 1000);

    const [created] = await createClassesForActor(sessionFor(admin), {
      name: "Strength",
      description: "Full body",
      instructorId: instructor.id,
      startsAt: startsAt.toISOString(),
      durationMinutes: 60,
      capacity: 12,
      repeatWeeks: 0,
    });
    const updated = await updateClassForActor(
      sessionFor(admin),
      created.id,
      {
        name: "Strength Plus",
        description: "Advanced full body",
        instructorId: instructor.id,
        startsAt: startsAt.toISOString(),
        durationMinutes: 75,
        capacity: 10,
      },
    );
    const cancelled = await cancelClassForActor(
      sessionFor(admin),
      created.id,
    );

    expect(updated.name).toBe("Strength Plus");
    expect(updated.capacity).toBe(10);
    expect(cancelled.gymClass.status).toBe("CANCELLED");

    const [pastClass] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Past class",
        startsAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        endsAt: new Date(Date.now() - 60 * 60 * 1000),
        capacity: 10,
      })
      .returning();
    await expect(
      updateClassForActor(sessionFor(admin), pastClass.id, {
        name: "Past class edited",
        description: "",
        instructorId: null,
        startsAt: pastClass.startsAt.toISOString(),
        durationMinutes: 60,
        capacity: 10,
      }),
    ).rejects.toMatchObject({ status: 409 });

    const member = await createMemberForActor(sessionFor(admin), {
      email: "member@example.com",
      password: "correct-horse-battery-staple",
      fullName: "Member One",
      phone: null,
    });
    await updateMemberForActor(sessionFor(admin), member.id, {
      fullName: "Member Updated",
      phone: null,
    });
    const inactive = await setMemberActiveForActor(
      sessionFor(admin),
      member.id,
      { active: false },
    );
    expect(inactive.isActive).toBe(false);
  });

  it("checks in and reschedules bookings with ownership-safe RBAC", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const staff = await createTestUser({
      email: "staff@example.com",
      role: ROLE.STAFF,
    });
    const member = await createTestUser({ email: "member@example.com" });
    const otherMember = await createTestUser({
      email: "other@example.com",
    });
    const now = new Date();

    await getDb().insert(memberships).values({
      memberId: member.id,
      planName: "Monthly",
      status: "ACTIVE",
      startsAt: new Date(now.getTime() - 60_000),
      endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    });
    const [checkInClass] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Check-in",
        startsAt: new Date(now.getTime() - 60 * 60 * 1000),
        endsAt: new Date(now.getTime() + 60 * 60 * 1000),
        capacity: 10,
      })
      .returning();
    const [sourceClass] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Source",
        startsAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
        endsAt: new Date(now.getTime() + 3 * 60 * 60 * 1000),
        capacity: 10,
      })
      .returning();
    const [targetClass] = await getDb()
      .insert(gymClasses)
      .values({
        name: "Target",
        startsAt: new Date(now.getTime() + 4 * 60 * 60 * 1000),
        endsAt: new Date(now.getTime() + 5 * 60 * 60 * 1000),
        capacity: 10,
      })
      .returning();
    const [checkInBooking] = await getDb()
      .insert(bookings)
      .values({ memberId: member.id, classId: checkInClass.id })
      .returning();
    const [sourceBooking] = await getDb()
      .insert(bookings)
      .values({ memberId: member.id, classId: sourceClass.id })
      .returning();

    const attended = await manageBookingForActor(
      sessionFor(staff),
      checkInBooking.id,
      { action: "check-in" },
    );
    const rescheduled = await manageBookingForActor(
      sessionFor(admin),
      sourceBooking.id,
      { action: "reschedule", gymClassId: targetClass.id },
    );

    expect(attended.status).toBe("ATTENDED");
    expect(rescheduled.classId).toBe(targetClass.id);
    await expect(
      manageBookingForActor(
        sessionFor({ id: otherMember.id, role: ROLE.MEMBER }),
        sourceBooking.id,
        { action: "check-in" },
      ),
    ).rejects.toMatchObject({ status: 403 });

    const [bookingRows] = await getDb()
      .select({ count: count() })
      .from(bookings)
      .where(eq(bookings.memberId, member.id));
    expect(bookingRows.count).toBe(2);
  });
});
