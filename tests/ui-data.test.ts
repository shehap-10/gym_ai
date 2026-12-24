import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getDashboardData } from "@/features/dashboard/queries";
import {
  listBookingDetailsForActor,
} from "@/server/access/bookings";
import { listMembershipDetailsForActor } from "@/server/access/memberships";
import {
  getMemberDetailForActor,
  listMembersForActor,
} from "@/server/access/members";
import { getCurrentUserProfile } from "@/server/access/profile";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  users,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function sessionFor(user: {
  id: string;
  role: "ADMIN" | "STAFF" | "TRAINER" | "MEMBER";
}): Session {
  return { userId: user.id, role: user.role };
}

async function createMemberWithMembership(
  email: string,
  options?: {
    planName?: string;
    status?: "ACTIVE" | "EXPIRED" | "CANCELLED";
    startsAt?: Date;
    endsAt?: Date;
    withMembership?: boolean;
  },
) {
  const member = await createTestUser({ email, role: ROLE.MEMBER });
  if (options?.withMembership === false) return member;
  const now = Date.now();
  await getDb().insert(memberships).values({
    memberId: member.id,
    planName: options?.planName ?? "Monthly",
    status: options?.status ?? "ACTIVE",
    startsAt: options?.startsAt ?? new Date(now - DAY),
    endsAt: options?.endsAt ?? new Date(now + 30 * DAY),
  });
  return member;
}

async function createClass(options?: {
  name?: string;
  capacity?: number;
  startsAt?: Date;
}) {
  const startsAt = options?.startsAt ?? new Date(Date.now() + 2 * HOUR);
  const [gymClass] = await getDb()
    .insert(gymClasses)
    .values({
      name: options?.name ?? "Morning Yoga",
      startsAt,
      endsAt: new Date(startsAt.getTime() + HOUR),
      capacity: options?.capacity ?? 8,
    })
    .returning();
  return gymClass;
}

describe("UI data access and dashboard queries", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("lists and searches members for staff/admin with membership and booking summaries", async () => {
    const staff = await createTestUser({
      email: "staff@club.com",
      role: ROLE.STAFF,
    });
    const admin = await createTestUser({
      email: "admin@club.com",
      role: ROLE.ADMIN,
    });
    const alice = await createMemberWithMembership("alice.active@club.com", {
      planName: "Unlimited",
      endsAt: new Date(Date.now() + 5 * DAY),
    });
    const bob = await createMemberWithMembership("bob.expired@club.com", {
      planName: "Day Pass",
      status: "EXPIRED",
      startsAt: new Date(Date.now() - 60 * DAY),
      endsAt: new Date(Date.now() - 30 * DAY),
    });
    const carol = await createMemberWithMembership("carol.none@club.com", {
      withMembership: false,
    });
    const gymClass = await createClass({ name: "Spin 45" });
    await getDb().insert(bookings).values([
      { memberId: alice.id, classId: gymClass.id, status: "CONFIRMED" },
      { memberId: alice.id, classId: gymClass.id, status: "CANCELLED" },
    ]);

    const entries = await listMembersForActor(sessionFor(staff));
    expect(entries).toHaveLength(3);
    expect(entries.map((entry) => entry.email).sort()).toEqual([
      "alice.active@club.com",
      "bob.expired@club.com",
      "carol.none@club.com",
    ]);
    expect(entries.some((entry) => entry.email === "staff@club.com")).toBe(false);

    const aliceEntry = entries.find((entry) => entry.id === alice.id)!;
    expect(aliceEntry.membership?.planName).toBe("Unlimited");
    expect(aliceEntry.membershipCount).toBe(1);
    expect(aliceEntry.totalBookings).toBe(2);
    expect(aliceEntry.confirmedBookings).toBe(1);
    const carolEntry = entries.find((entry) => entry.id === carol.id)!;
    expect(carolEntry.membership).toBeNull();

    const searchResults = await listMembersForActor(sessionFor(staff), {
      search: "ALICE",
    });
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0]?.id).toBe(alice.id);

    const escapedResults = await listMembersForActor(sessionFor(staff), {
      search: "%",
    });
    expect(escapedResults).toHaveLength(0);

    const adminEntries = await listMembersForActor(sessionFor(admin));
    expect(adminEntries).toHaveLength(3);

    await expect(
      listMembersForActor(sessionFor(alice)),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      getMemberDetailForActor(sessionFor(alice), alice.id),
    ).rejects.toMatchObject({ status: 403 });

    expect(bob.email).toBe("bob.expired@club.com");
  });

  it("returns full member detail with owned memberships and bookings only for staff/admin", async () => {
    const staff = await createTestUser({
      email: "staff@club.com",
      role: ROLE.STAFF,
    });
    const member = await createMemberWithMembership("jane.doe@club.com", {
      planName: "Annual",
    });
    const gymClass = await createClass({ name: "Power Lift" });
    await getDb().insert(bookings).values({
      memberId: member.id,
      classId: gymClass.id,
      status: "CONFIRMED",
    });

    const detail = await getMemberDetailForActor(sessionFor(staff), member.id);
    expect(detail.member.email).toBe("jane.doe@club.com");
    expect(detail.member).not.toHaveProperty("passwordHash");
    expect(detail.memberships).toHaveLength(1);
    expect(detail.memberships[0]?.planName).toBe("Annual");
    expect(detail.bookings).toHaveLength(1);
    expect(detail.bookings[0]?.className).toBe("Power Lift");

    await expect(
      getMemberDetailForActor(sessionFor(staff), "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getMemberDetailForActor(sessionFor(staff), crypto.randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getMemberDetailForActor(sessionFor(staff), staff.id),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("scopes booking and membership detail lists by role", async () => {
    const staff = await createTestUser({
      email: "staff@club.com",
      role: ROLE.STAFF,
    });
    const alice = await createMemberWithMembership("alice@club.com");
    const bob = await createMemberWithMembership("bob@club.com");
    const gymClass = await createClass({ name: "HIIT" });
    const [aliceBooking] = await getDb()
      .insert(bookings)
      .values({ memberId: alice.id, classId: gymClass.id })
      .returning();
    await getDb()
      .insert(bookings)
      .values({ memberId: bob.id, classId: gymClass.id });

    const aliceBookings = await listBookingDetailsForActor(sessionFor(alice));
    expect(aliceBookings).toHaveLength(1);
    expect(aliceBookings[0]?.id).toBe(aliceBooking?.id);
    expect(aliceBookings[0]?.memberEmail).toBe("alice@club.com");
    expect(aliceBookings[0]?.className).toBe("HIIT");
    expect(aliceBookings[0]?.classStartsAt).toBeInstanceOf(Date);

    const staffBookings = await listBookingDetailsForActor(sessionFor(staff));
    expect(staffBookings).toHaveLength(2);
    const limited = await listBookingDetailsForActor(sessionFor(staff), {
      limit: 1,
    });
    expect(limited).toHaveLength(1);

    const aliceMemberships = await listMembershipDetailsForActor(
      sessionFor(alice),
    );
    expect(aliceMemberships).toHaveLength(1);
    expect(aliceMemberships[0]?.memberEmail).toBe("alice@club.com");
    const staffMemberships = await listMembershipDetailsForActor(
      sessionFor(staff),
    );
    expect(staffMemberships).toHaveLength(2);
  });

  it("loads the current user profile without sensitive fields", async () => {
    const admin = await createTestUser({
      email: "owner@club.com",
      role: ROLE.ADMIN,
    });
    const profile = await getCurrentUserProfile(sessionFor(admin));
    expect(profile.email).toBe("owner@club.com");
    expect(profile.role).toBe(ROLE.ADMIN);
    expect(profile).not.toHaveProperty("passwordHash");
    expect(Object.keys(profile).sort()).toEqual([
      "createdAt",
      "email",
      "fullName",
      "id",
      "isActive",
      "phone",
      "role",
    ]);
    const [raw] = await getDb()
      .select({ id: users.id })
      .from(users)
      .limit(1);
    expect(raw?.id).toBe(admin.id);
  });

  it("builds real staff dashboard metrics from database state", async () => {
    const staff = await createTestUser({
      email: "staff@club.com",
      role: ROLE.STAFF,
    });
    const activeMember = await createMemberWithMembership(
      "active@club.com",
      { endsAt: new Date(Date.now() + 5 * DAY) },
    );
    const expiredMember = await createMemberWithMembership("expired@club.com", {
      status: "EXPIRED",
      startsAt: new Date(Date.now() - 60 * DAY),
      endsAt: new Date(Date.now() - 30 * DAY),
    });
    const gymClass = await createClass({ name: "Evening Flow", capacity: 2 });
    const secondClass = await createClass({
      name: "Sunrise Stretch",
      capacity: 5,
      startsAt: new Date(Date.now() + 26 * HOUR),
    });
    await getDb().insert(bookings).values({
      memberId: activeMember.id,
      classId: gymClass.id,
      status: "CONFIRMED",
    });
    await getDb().insert(bookings).values({
      memberId: expiredMember.id,
      classId: secondClass.id,
      status: "CANCELLED",
    });

    const data = await getDashboardData(sessionFor(staff));
    expect(data.kind).toBe("staff");
    if (data.kind !== "staff") throw new Error("Expected staff dashboard");

    expect(data.stats).toEqual({
      totalMembers: 2,
      activeMemberships: 1,
      upcomingBookings: 1,
      upcomingClasses: 2,
    });
    expect(data.bookingActivity).toHaveLength(7);
    expect(data.bookingActivity.reduce((sum, point) => sum + point.count, 0)).toBe(2);
    expect(data.membershipMix).toEqual({
      active: 1,
      expired: 1,
      cancelled: 0,
      total: 2,
    });
    expect(data.upcomingClasses).toHaveLength(2);
    expect(data.upcomingClasses[0]?.name).toBe("Evening Flow");
    expect(data.upcomingClasses[0]?.bookedSeats).toBe(1);
    expect(data.upcomingClasses[0]?.availableSeats).toBe(1);
    expect(data.recentBookings).toHaveLength(2);
    expect(data.expiringMemberships).toHaveLength(1);
    expect(data.expiringMemberships[0]?.memberId).toBe(activeMember.id);
  });

  it("builds a member dashboard scoped to that member", async () => {
    const member = await createMemberWithMembership("member@club.com", {
      planName: "Unlimited",
    });
    const other = await createMemberWithMembership("other@club.com");
    const firstClass = await createClass({
      name: "First Class",
      startsAt: new Date(Date.now() + 2 * HOUR),
    });
    const secondClass = await createClass({
      name: "Second Class",
      startsAt: new Date(Date.now() + 26 * HOUR),
    });
    await getDb().insert(bookings).values([
      { memberId: member.id, classId: firstClass.id, status: "CONFIRMED" },
      { memberId: member.id, classId: secondClass.id, status: "CANCELLED" },
      { memberId: other.id, classId: secondClass.id, status: "CONFIRMED" },
    ]);

    const data = await getDashboardData(sessionFor(member));
    expect(data.kind).toBe("member");
    if (data.kind !== "member") throw new Error("Expected member dashboard");

    expect(data.profile.email).toBe("member@club.com");
    expect(data.membership?.planName).toBe("Unlimited");
    expect(data.membershipStatus).toBe("ACTIVE");
    expect(data.upcomingBookings).toHaveLength(1);
    expect(data.upcomingBookings[0]?.className).toBe("First Class");
    expect(data.nextBooking?.classId).toBe(firstClass.id);
    expect(data.totalBookings).toBe(2);
    expect(data.availableClasses).toHaveLength(2);
    expect(data.availableClassesCount).toBe(2);

    const noPlan = await createMemberWithMembership("noplan@club.com", {
      withMembership: false,
    });
    const noPlanData = await getDashboardData(sessionFor(noPlan));
    if (noPlanData.kind !== "member") {
      throw new Error("Expected member dashboard");
    }
    expect(noPlanData.membership).toBeNull();
    expect(noPlanData.membershipStatus).toBeNull();
    expect(noPlanData.upcomingBookings).toHaveLength(0);
  });
});
