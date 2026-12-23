import "server-only";
import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  users,
  type Booking,
  type GymClass,
  type Membership,
} from "@/server/db/schema";
import {
  assertPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { ROLE } from "@/server/auth/roles";
import {
  memberSearchSchema,
  uuidSchema,
} from "@/server/auth/validation";

export type MemberMembershipSummary = Pick<
  Membership,
  "id" | "planName" | "status" | "startsAt" | "endsAt"
>;

export type MemberDirectoryEntry = {
  id: string;
  email: string;
  createdAt: Date;
  membership: MemberMembershipSummary | null;
  membershipCount: number;
  totalBookings: number;
  confirmedBookings: number;
};

export type MemberBookingSummary = {
  id: string;
  classId: string;
  status: Booking["status"];
  createdAt: Date;
  cancelledAt: Date | null;
  className: string;
  classStartsAt: Date;
  classEndsAt: Date;
  classStatus: GymClass["status"];
};

export type MemberDetail = {
  member: {
    id: string;
    email: string;
    role: string;
    createdAt: Date;
    updatedAt: Date;
  };
  memberships: Membership[];
  bookings: MemberBookingSummary[];
};

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function parseMemberId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Member not found");
  return parsed.data;
}

export async function listMembersForActor(
  actor: Session,
  options?: { search?: string },
): Promise<MemberDirectoryEntry[]> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_ANY);
  const search = options?.search
    ? memberSearchSchema.parse(options.search)
    : "";
  const db = getDb();

  const conditions = [eq(users.role, ROLE.MEMBER)];
  if (search) {
    conditions.push(ilike(users.email, `%${escapeLikePattern(search)}%`));
  }

  const memberRows = await db
    .select({
      id: users.id,
      email: users.email,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(and(...conditions))
    .orderBy(desc(users.createdAt))
    .limit(200);

  const ids = memberRows.map((member) => member.id);
  if (ids.length === 0) return [];

  const [membershipRows, bookingCountRows] = await Promise.all([
    db
      .select({
        id: memberships.id,
        memberId: memberships.memberId,
        planName: memberships.planName,
        status: memberships.status,
        startsAt: memberships.startsAt,
        endsAt: memberships.endsAt,
      })
      .from(memberships)
      .where(inArray(memberships.memberId, ids))
      .orderBy(desc(memberships.createdAt)),
    db
      .select({
        memberId: bookings.memberId,
        totalBookings: sql<number>`count(*)::int`,
        confirmedBookings: sql<number>`count(*) filter (where ${bookings.status} = 'CONFIRMED')::int`,
      })
      .from(bookings)
      .where(inArray(bookings.memberId, ids))
      .groupBy(bookings.memberId),
  ]);

  const now = new Date();
  const membershipsByMember = new Map<string, MemberMembershipSummary[]>();
  for (const membership of membershipRows) {
    const list = membershipsByMember.get(membership.memberId) ?? [];
    list.push(membership);
    membershipsByMember.set(membership.memberId, list);
  }
  const bookingCounts = new Map(
    bookingCountRows.map((row) => [row.memberId, row]),
  );

  return memberRows.map((member) => {
    const memberMemberships = membershipsByMember.get(member.id) ?? [];
    const current =
      memberMemberships.find(
        (membership) =>
          membership.status === "ACTIVE" &&
          membership.startsAt.getTime() <= now.getTime() &&
          membership.endsAt.getTime() > now.getTime(),
      ) ??
      memberMemberships[0] ??
      null;
    const counts = bookingCounts.get(member.id);
    return {
      id: member.id,
      email: member.email,
      createdAt: member.createdAt,
      membership: current,
      membershipCount: memberMemberships.length,
      totalBookings: counts?.totalBookings ?? 0,
      confirmedBookings: counts?.confirmedBookings ?? 0,
    };
  });
}

export async function getMemberDetailForActor(
  actor: Session,
  memberId: string,
): Promise<MemberDetail> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_ANY);
  const id = parseMemberId(memberId);
  const db = getDb();

  const [member] = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(and(eq(users.id, id), eq(users.role, ROLE.MEMBER)))
    .limit(1);
  if (!member) throw new AuthError(404, "Member not found");

  const [memberMemberships, memberBookings] = await Promise.all([
    db
      .select()
      .from(memberships)
      .where(eq(memberships.memberId, id))
      .orderBy(desc(memberships.createdAt)),
    db
      .select({
        id: bookings.id,
        classId: bookings.classId,
        status: bookings.status,
        createdAt: bookings.createdAt,
        cancelledAt: bookings.cancelledAt,
        className: gymClasses.name,
        classStartsAt: gymClasses.startsAt,
        classEndsAt: gymClasses.endsAt,
        classStatus: gymClasses.status,
      })
      .from(bookings)
      .innerJoin(gymClasses, eq(bookings.classId, gymClasses.id))
      .where(eq(bookings.memberId, id))
      .orderBy(desc(bookings.createdAt))
      .limit(200),
  ]);

  return {
    member,
    memberships: memberMemberships,
    bookings: memberBookings,
  };
}
