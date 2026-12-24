import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import {
  cancelBookingForActor,
  createBookingForActor,
  getBookingForActor,
  listBookingsForActor,
} from "@/server/access/bookings";
import {
  getMembershipForActor,
  listMembershipsForActor,
  updateMembershipStatusForActor,
} from "@/server/access/memberships";
import {
  hasPermission,
  PERMISSIONS,
  requirePermission,
  ROLE_PERMISSIONS,
  type Permission,
} from "@/server/auth/permissions";
import { ROLE } from "@/server/auth/roles";
import { requireRole, type Session } from "@/server/auth/session";
import { login } from "@/server/auth/service";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
} from "@/server/db/schema";
import { createTestUser, resetDb, TEST_PASSWORD } from "./helpers/db";

vi.mock("next/headers", async () => {
  const { cookieJar } = await import("./helpers/cookie-jar");
  return {
    cookies: async () => ({
      get: (name: string) =>
        name === "gym_session" && cookieJar.value
          ? { name, value: cookieJar.value }
          : undefined,
      set: (
        name: string,
        value: string,
        options?: Record<string, unknown>,
      ) => cookieJar.set(name, value, options),
    }),
  };
});

import { cookieJar } from "./helpers/cookie-jar";

const now = new Date();
const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);
const threeHoursLater = new Date(now.getTime() + 3 * 60 * 60 * 1000);
const oneMonthLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

async function seed() {
  const admin = await createTestUser({
    email: "admin@example.com",
    role: ROLE.ADMIN,
  });
  const staff = await createTestUser({
    email: "staff@example.com",
    role: ROLE.STAFF,
  });
  const memberA = await createTestUser({ email: "member-a@example.com" });
  const memberB = await createTestUser({ email: "member-b@example.com" });

  const [membershipA] = await getDb()
    .insert(memberships)
    .values({
      memberId: memberA.id,
      planName: "Monthly",
      startsAt: now,
      endsAt: oneMonthLater,
    })
    .returning();
  const [membershipB] = await getDb()
    .insert(memberships)
    .values({
      memberId: memberB.id,
      planName: "Monthly",
      startsAt: now,
      endsAt: oneMonthLater,
    })
    .returning();

  const [classOne] = await getDb()
    .insert(gymClasses)
    .values({
      name: "Yoga",
      instructorId: staff.id,
      startsAt: twoHoursLater,
      endsAt: threeHoursLater,
      capacity: 10,
    })
    .returning();
  const [classTwo] = await getDb()
    .insert(gymClasses)
    .values({
      name: "Pilates",
      startsAt: twoHoursLater,
      endsAt: threeHoursLater,
      capacity: 10,
    })
    .returning();

  const [bookingA] = await getDb()
    .insert(bookings)
    .values({ memberId: memberA.id, classId: classOne.id })
    .returning();
  const [bookingB] = await getDb()
    .insert(bookings)
    .values({ memberId: memberB.id, classId: classOne.id })
    .returning();

  return {
    admin,
    staff,
    memberA,
    memberB,
    membershipA,
    membershipB,
    classOne,
    classTwo,
    bookingA,
    bookingB,
    adminSession: { userId: admin.id, role: ROLE.ADMIN } satisfies Session,
    staffSession: { userId: staff.id, role: ROLE.STAFF } satisfies Session,
    memberASession: { userId: memberA.id, role: ROLE.MEMBER } satisfies Session,
    memberBSession: { userId: memberB.id, role: ROLE.MEMBER } satisfies Session,
  };
}

describe("role permissions", () => {
  beforeEach(async () => {
    await resetDb();
    cookieJar.reset();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("uses an explicit least-privilege matrix with no implicit wildcard", () => {
    expect(hasPermission(ROLE.ADMIN, PERMISSIONS.USERS_MANAGE)).toBe(true);
    expect(hasPermission(ROLE.ADMIN, PERMISSIONS.MEMBERSHIPS_MANAGE)).toBe(
      true,
    );

    expect(hasPermission(ROLE.STAFF, PERMISSIONS.CLASSES_MANAGE)).toBe(true);
    expect(hasPermission(ROLE.STAFF, PERMISSIONS.BOOKINGS_MANAGE)).toBe(true);
    expect(hasPermission(ROLE.STAFF, PERMISSIONS.MEMBERSHIPS_READ_ANY)).toBe(
      true,
    );
    expect(hasPermission(ROLE.STAFF, PERMISSIONS.USERS_MANAGE)).toBe(false);
    expect(hasPermission(ROLE.STAFF, PERMISSIONS.MEMBERSHIPS_MANAGE)).toBe(
      false,
    );

    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.MEMBERSHIPS_READ_OWN)).toBe(
      true,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.BOOKINGS_READ_OWN)).toBe(
      true,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.BOOKINGS_CREATE_OWN)).toBe(
      true,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.BOOKINGS_CANCEL_OWN)).toBe(
      true,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.MEMBERSHIPS_READ_ANY)).toBe(
      false,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.BOOKINGS_READ_ANY)).toBe(
      false,
    );
    expect(hasPermission(ROLE.MEMBER, PERMISSIONS.BOOKINGS_MANAGE)).toBe(false);

    expect(hasPermission(ROLE.ADMIN, "unknown:permission" as Permission)).toBe(
      false,
    );
    expect(ROLE_PERMISSIONS[ROLE.MEMBER]).toEqual([
      PERMISSIONS.MEMBERSHIPS_READ_OWN,
      PERMISSIONS.BOOKINGS_READ_OWN,
      PERMISSIONS.BOOKINGS_CREATE_OWN,
      PERMISSIONS.BOOKINGS_CANCEL_OWN,
      PERMISSIONS.GATE_QR_CREATE_OWN,
      PERMISSIONS.MEMBERSHIPS_RENEW_OWN,
    ]);
    expect(ROLE_PERMISSIONS[ROLE.STAFF]).not.toContain(
      PERMISSIONS.USERS_MANAGE,
    );
    expect(ROLE_PERMISSIONS[ROLE.STAFF]).not.toContain(
      PERMISSIONS.MEMBERSHIPS_MANAGE,
    );
  });

  it("rejects unauthenticated access at the server permission gate", async () => {
    await expect(
      requirePermission(PERMISSIONS.USERS_MANAGE),
    ).rejects.toMatchObject({ status: 401 });
    await expect(requireRole(ROLE.ADMIN)).rejects.toMatchObject({
      status: 401,
    });
  });

  it("enforces role and permission checks for logged-in users", async () => {
    await seed();
    await login({ email: "member-a@example.com", password: TEST_PASSWORD });

    await expect(
      requirePermission(PERMISSIONS.MEMBERSHIPS_READ_ANY),
    ).rejects.toMatchObject({ status: 403 });
    await expect(requireRole(ROLE.ADMIN)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      requirePermission(PERMISSIONS.BOOKINGS_READ_OWN),
    ).resolves.toMatchObject({ role: ROLE.MEMBER });
    await expect(requireRole(ROLE.MEMBER)).resolves.toMatchObject({
      role: ROLE.MEMBER,
    });
  });
});

describe("ownership and IDOR protection", () => {
  beforeEach(async () => {
    await resetDb();
    cookieJar.reset();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("lets members read only their own memberships and bookings", async () => {
    const data = await seed();

    const ownMemberships = await listMembershipsForActor(data.memberASession);
    expect(ownMemberships.map((item) => item.id)).toEqual([
      data.membershipA.id,
    ]);
    await expect(
      getMembershipForActor(data.memberASession, data.membershipA.id),
    ).resolves.toMatchObject({
      id: data.membershipA.id,
      memberId: data.memberA.id,
    });

    const ownBookings = await listBookingsForActor(data.memberASession);
    expect(ownBookings.map((item) => item.id)).toEqual([data.bookingA.id]);
    await expect(
      getBookingForActor(data.memberASession, data.bookingA.id),
    ).resolves.toMatchObject({
      id: data.bookingA.id,
      memberId: data.memberA.id,
    });
  });

  it("allows explicit any-read permissions for admin and staff", async () => {
    const data = await seed();

    const staffMemberships = await listMembershipsForActor(data.staffSession);
    expect(staffMemberships).toHaveLength(2);
    await expect(
      getMembershipForActor(data.staffSession, data.membershipB.id),
    ).resolves.toMatchObject({ memberId: data.memberB.id });
    await expect(
      getMembershipForActor(data.adminSession, data.membershipA.id),
    ).resolves.toMatchObject({ id: data.membershipA.id });

    const adminBookings = await listBookingsForActor(data.adminSession);
    expect(adminBookings).toHaveLength(2);
    await expect(
      getBookingForActor(data.staffSession, data.bookingB.id),
    ).resolves.toMatchObject({ id: data.bookingB.id });
  });

  it("hides another member's records and blocks cross-member cancellation", async () => {
    const data = await seed();

    await expect(
      getMembershipForActor(data.memberASession, data.membershipB.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getBookingForActor(data.memberASession, data.bookingB.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getMembershipForActor(data.memberASession, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getBookingForActor(data.memberASession, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });

    await expect(
      cancelBookingForActor(data.memberASession, data.bookingB.id),
    ).rejects.toMatchObject({ status: 404 });

    const [otherBooking] = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.id, data.bookingB.id));
    expect(otherBooking.status).toBe("CONFIRMED");
  });

  it("derives booking ownership from the session and rejects user-id injection", async () => {
    const data = await seed();

    await expect(
      createBookingForActor(
        data.memberASession,
        {
          gymClassId: data.classTwo.id,
          memberId: data.memberB.id,
        },
        crypto.randomUUID(),
      ),
    ).rejects.toBeInstanceOf(ZodError);
    await expect(
      createBookingForActor(
        data.memberASession,
        {
          gymClassId: data.classTwo.id,
          userId: data.memberB.id,
        },
        crypto.randomUUID(),
      ),
    ).rejects.toBeInstanceOf(ZodError);

    const beforeInjection = await getDb().select().from(bookings);
    expect(beforeInjection).toHaveLength(2);

    const created = await createBookingForActor(
      data.memberASession,
      {
        gymClassId: data.classTwo.id,
      },
      crypto.randomUUID(),
    );
    expect(created.memberId).toBe(data.memberA.id);
    expect(created.classId).toBe(data.classTwo.id);
    expect(created.status).toBe("CONFIRMED");

    const [stored] = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.id, created.id));
    expect(stored.memberId).toBe(data.memberA.id);
  });

  it("prevents unauthorized membership modifications", async () => {
    const data = await seed();

    await expect(
      updateMembershipStatusForActor(data.memberASession, data.membershipA.id, {
        status: "CANCELLED",
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      updateMembershipStatusForActor(data.staffSession, data.membershipB.id, {
        status: "CANCELLED",
      }),
    ).rejects.toMatchObject({ status: 403 });

    const [stillActive] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.id, data.membershipB.id));
    expect(stillActive.status).toBe("ACTIVE");

    await expect(
      updateMembershipStatusForActor(data.adminSession, "not-a-uuid", {
        status: "CANCELLED",
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      updateMembershipStatusForActor(data.adminSession, data.membershipA.id, {
        status: "INVALID",
      }),
    ).rejects.toBeInstanceOf(ZodError);

    const updated = await updateMembershipStatusForActor(
      data.adminSession,
      data.membershipA.id,
      { status: "CANCELLED" },
    );
    expect(updated.status).toBe("CANCELLED");
    expect(updated.id).toBe(data.membershipA.id);
  });

  it("allows members to cancel only their own booking and staff to cancel any", async () => {
    const data = await seed();

    const cancelled = await cancelBookingForActor(
      data.memberASession,
      data.bookingA.id,
    );
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.memberId).toBe(data.memberA.id);

    const rebooked = await createBookingForActor(
      data.memberASession,
      {
        gymClassId: data.classOne.id,
      },
      crypto.randomUUID(),
    );
    expect(rebooked.memberId).toBe(data.memberA.id);
    expect(rebooked.status).toBe("CONFIRMED");

    const staffCancelled = await cancelBookingForActor(
      data.staffSession,
      data.bookingB.id,
    );
    expect(staffCancelled.id).toBe(data.bookingB.id);
    expect(staffCancelled.status).toBe("CANCELLED");
  });
});
