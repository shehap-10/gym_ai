import "server-only";
import { and, eq, gt, gte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { bookings, gymClasses, memberships, users } from "@/server/db/schema";
import {
  listAvailableClassesForActor,
  type GymClassWithAvailability,
} from "@/server/access/classes";
import {
  listBookingDetailsForActor,
  type BookingDetail,
} from "@/server/access/bookings";
import {
  listMembershipDetailsForActor,
  type MembershipDetail,
} from "@/server/access/memberships";
import { getCurrentUserProfile, type CurrentUserProfile } from "@/server/access/profile";
import {
  assertPermission,
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import {
  getEffectiveMembershipStatus,
  type EffectiveMembershipStatus,
} from "@/lib/membership";

const DAY_MS = 24 * 60 * 60 * 1000;

export type BookingActivityPoint = {
  date: string;
  label: string;
  count: number;
};

export type MembershipMix = {
  active: number;
  expired: number;
  cancelled: number;
  total: number;
};

export type StaffDashboardData = {
  kind: "staff";
  stats: {
    totalMembers: number;
    activeMemberships: number;
    upcomingBookings: number;
    upcomingClasses: number;
  };
  bookingActivity: BookingActivityPoint[];
  membershipMix: MembershipMix;
  upcomingClasses: GymClassWithAvailability[];
  recentBookings: BookingDetail[];
  expiringMemberships: MembershipDetail[];
};

export type MemberDashboardData = {
  kind: "member";
  profile: CurrentUserProfile;
  membership: MembershipDetail | null;
  membershipStatus: EffectiveMembershipStatus | null;
  daysRemaining: number | null;
  membershipRemainingPercent: number;
  upcomingBookings: BookingDetail[];
  totalBookings: number;
  nextBooking: BookingDetail | null;
  availableClasses: GymClassWithAvailability[];
  availableClassesCount: number;
};

export type DashboardData = StaffDashboardData | MemberDashboardData;

function startOfUtcDay(date: Date, offsetDays = 0): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate() + offsetDays,
    ),
  );
}

async function getStaffDashboard(actor: Session): Promise<StaffDashboardData> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_ANY);
  assertPermission(actor, PERMISSIONS.BOOKINGS_READ_ANY);
  const db = getDb();
  const now = new Date();
  const activityStart = startOfUtcDay(now, -6);
  const expiringCutoff = new Date(now.getTime() + 14 * DAY_MS);
  const activityDay = sql<string>`to_char(${bookings.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`;

  const [
    memberCountRows,
    activeMembershipRows,
    upcomingBookingRows,
    membershipDetails,
    recentBookings,
    availableClasses,
    activityRows,
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, ROLE.MEMBER)),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(memberships)
      .where(
        and(
          eq(memberships.status, "ACTIVE"),
          sql`${memberships.startsAt} <= ${now}`,
          gt(memberships.endsAt, now),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(bookings)
      .innerJoin(gymClasses, eq(bookings.classId, gymClasses.id))
      .where(
        and(
          eq(bookings.status, "CONFIRMED"),
          eq(gymClasses.status, "SCHEDULED"),
          gt(gymClasses.startsAt, now),
        ),
      ),
    listMembershipDetailsForActor(actor),
    listBookingDetailsForActor(actor, { limit: 6 }),
    listAvailableClassesForActor(actor),
    db
      .select({ day: activityDay, count: sql<number>`count(*)::int` })
      .from(bookings)
      .where(gte(bookings.createdAt, activityStart))
      .groupBy(activityDay),
  ]);

  const activityByDay = new Map(
    activityRows.map((row) => [row.day, row.count]),
  );
  const bookingActivity: BookingActivityPoint[] = Array.from(
    { length: 7 },
    (_, index) => {
      const date = new Date(activityStart.getTime() + index * DAY_MS);
      const isoDate = date.toISOString().slice(0, 10);
      return {
        date: isoDate,
        label: new Intl.DateTimeFormat("en-US", {
          weekday: "short",
          timeZone: "UTC",
        }).format(date),
        count: activityByDay.get(isoDate) ?? 0,
      };
    },
  );

  const membershipMix: MembershipMix = {
    active: 0,
    expired: 0,
    cancelled: 0,
    total: membershipDetails.length,
  };
  const expiringMemberships: MembershipDetail[] = [];
  for (const membership of membershipDetails) {
    const effective = getEffectiveMembershipStatus(membership, now);
    if (effective === "ACTIVE" || effective === "UPCOMING") {
      membershipMix.active += 1;
    } else if (effective === "CANCELLED") {
      membershipMix.cancelled += 1;
    } else {
      membershipMix.expired += 1;
    }
    if (
      effective === "ACTIVE" &&
      membership.endsAt > now &&
      membership.endsAt <= expiringCutoff
    ) {
      expiringMemberships.push(membership);
    }
  }
  expiringMemberships.sort(
    (left, right) => left.endsAt.getTime() - right.endsAt.getTime(),
  );

  return {
    kind: "staff",
    stats: {
      totalMembers: memberCountRows[0]?.count ?? 0,
      activeMemberships: activeMembershipRows[0]?.count ?? 0,
      upcomingBookings: upcomingBookingRows[0]?.count ?? 0,
      upcomingClasses: availableClasses.length,
    },
    bookingActivity,
    membershipMix,
    upcomingClasses: availableClasses.slice(0, 4),
    recentBookings,
    expiringMemberships: expiringMemberships.slice(0, 5),
  };
}

async function getMemberDashboard(actor: Session): Promise<MemberDashboardData> {
  const now = new Date();
  const [profile, membershipDetails, bookingDetails, availableClasses] =
    await Promise.all([
      getCurrentUserProfile(actor),
      listMembershipDetailsForActor(actor),
      listBookingDetailsForActor(actor),
      listAvailableClassesForActor(actor),
    ]);

  const currentMembership =
    membershipDetails.find(
      (membership) =>
        membership.status === "ACTIVE" &&
        membership.startsAt.getTime() <= now.getTime() &&
        membership.endsAt.getTime() > now.getTime(),
    ) ?? null;
  const displayMembership = currentMembership ?? membershipDetails[0] ?? null;
  const membershipStatus = displayMembership
    ? getEffectiveMembershipStatus(displayMembership, now)
    : null;

  let daysRemaining: number | null = null;
  let membershipRemainingPercent = 0;
  if (currentMembership) {
    daysRemaining = Math.max(
      0,
      Math.ceil(
        (currentMembership.endsAt.getTime() - now.getTime()) / DAY_MS,
      ),
    );
    const totalDuration =
      currentMembership.endsAt.getTime() - currentMembership.startsAt.getTime();
    if (totalDuration > 0) {
      membershipRemainingPercent = Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((currentMembership.endsAt.getTime() - now.getTime()) /
              totalDuration) *
              100,
          ),
        ),
      );
    }
  }

  const upcomingBookings = bookingDetails
    .filter(
      (booking) =>
        booking.status === "CONFIRMED" &&
        booking.classStatus === "SCHEDULED" &&
        booking.classStartsAt.getTime() > now.getTime(),
    )
    .sort(
      (left, right) =>
        left.classStartsAt.getTime() - right.classStartsAt.getTime(),
    );

  return {
    kind: "member",
    profile,
    membership: displayMembership,
    membershipStatus,
    daysRemaining,
    membershipRemainingPercent,
    upcomingBookings,
    totalBookings: bookingDetails.length,
    nextBooking: upcomingBookings[0] ?? null,
    availableClasses: availableClasses.slice(0, 4),
    availableClassesCount: availableClasses.length,
  };
}

export async function getDashboardData(actor: Session): Promise<DashboardData> {
  if (
    hasPermission(actor.role, PERMISSIONS.MEMBERSHIPS_READ_ANY) &&
    hasPermission(actor.role, PERMISSIONS.BOOKINGS_READ_ANY)
  ) {
    return getStaffDashboard(actor);
  }
  return getMemberDashboard(actor);
}
