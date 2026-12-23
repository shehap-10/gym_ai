import "server-only";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  sessions,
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
  createMemberSchema,
  memberActiveSchema,
  memberSearchSchema,
  updateMemberSchema,
} from "@/server/auth/validation";
import { hashPassword } from "@/server/auth/password";
import { recordAuditLog } from "@/server/audit/log";
import { isPgUniqueViolation } from "@/server/db/errors";
import { normalizePhone, parseResourceId } from "./shared";

export type MemberMembershipSummary = Pick<
  Membership,
  "id" | "memberId" | "planId" | "planName" | "priceCents" | "status" | "startsAt" | "endsAt" | "renewedAt"
>;

export type MemberDirectoryEntry = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  isActive: boolean;
  deactivatedAt: Date | null;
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
    fullName: string | null;
    phone: string | null;
    isActive: boolean;
    deactivatedAt: Date | null;
    role: string;
    createdAt: Date;
    updatedAt: Date;
  };
  memberships: Membership[];
  bookings: MemberBookingSummary[];
};

export type MemberAccount = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  isActive: boolean;
  deactivatedAt: Date | null;
  createdAt: Date;
};

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function parseMemberId(id: string): string {
  return parseResourceId(id, "Member");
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
    const pattern = `%${escapeLikePattern(search)}%`;
    conditions.push(
      or(ilike(users.email, pattern), ilike(users.fullName, pattern))!,
    );
  }

  const memberRows = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      isActive: users.isActive,
      deactivatedAt: users.deactivatedAt,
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
        planId: memberships.planId,
        planName: memberships.planName,
        priceCents: memberships.priceCents,
        status: memberships.status,
        startsAt: memberships.startsAt,
        endsAt: memberships.endsAt,
        renewedAt: memberships.renewedAt,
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
          (membership.status === "ACTIVE" ||
            membership.status === "SUSPENDED") &&
          membership.startsAt.getTime() <= now.getTime() &&
          membership.endsAt.getTime() > now.getTime(),
      ) ??
      memberMemberships[0] ??
      null;
    const counts = bookingCounts.get(member.id);
    return {
      id: member.id,
      email: member.email,
      fullName: member.fullName,
      phone: member.phone,
      isActive: member.isActive,
      deactivatedAt: member.deactivatedAt,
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
      fullName: users.fullName,
      phone: users.phone,
      isActive: users.isActive,
      deactivatedAt: users.deactivatedAt,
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

const memberAccountColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  isActive: users.isActive,
  deactivatedAt: users.deactivatedAt,
  createdAt: users.createdAt,
};

export async function createMemberForActor(
  actor: Session,
  input: unknown,
): Promise<MemberAccount> {
  assertPermission(actor, PERMISSIONS.MEMBERS_CREATE);
  const parsed = createMemberSchema.parse(input);
  const passwordHash = await hashPassword(parsed.password);
  const phone = normalizePhone(parsed.phone);

  try {
    return await getDb().transaction(async (tx) => {
      const [member] = await tx
        .insert(users)
        .values({
          email: parsed.email,
          passwordHash,
          role: ROLE.MEMBER,
          fullName: parsed.fullName,
          phone,
          isActive: true,
        })
        .returning(memberAccountColumns);

      await recordAuditLog(tx, actor, {
        action: "member.create",
        entityType: "user",
        entityId: member.id,
        summary: `Registered member ${member.email}`,
        metadata: { email: member.email },
      });
      return member;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Email is already registered");
    }
    throw error;
  }
}

export async function updateMemberForActor(
  actor: Session,
  memberId: string,
  input: unknown,
): Promise<MemberAccount> {
  assertPermission(actor, PERMISSIONS.MEMBERS_MANAGE);
  const id = parseMemberId(memberId);
  const parsed = updateMemberSchema.parse(input);
  const phone = normalizePhone(parsed.phone);

  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select(memberAccountColumns)
        .from(users)
        .where(and(eq(users.id, id), eq(users.role, ROLE.MEMBER)))
        .limit(1)
        .for("update");
      if (!existing) throw new AuthError(404, "Member not found");

      const [updated] = await tx
        .update(users)
        .set({
          email: parsed.email ?? existing.email,
          fullName: parsed.fullName,
          phone,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning(memberAccountColumns);

      await recordAuditLog(tx, actor, {
        action: "member.update",
        entityType: "user",
        entityId: id,
        summary: `Updated member ${existing.email}`,
        metadata: { email: updated.email },
      });
      return updated;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Email is already registered");
    }
    throw error;
  }
}

export async function setMemberActiveForActor(
  actor: Session,
  memberId: string,
  input: unknown,
): Promise<MemberAccount> {
  assertPermission(actor, PERMISSIONS.MEMBERS_MANAGE);
  const id = parseMemberId(memberId);
  const { active } = memberActiveSchema.parse(input);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select(memberAccountColumns)
      .from(users)
      .where(and(eq(users.id, id), eq(users.role, ROLE.MEMBER)))
      .limit(1)
      .for("update");
    if (!existing) throw new AuthError(404, "Member not found");
    if (existing.isActive === active) return existing;

    const now = new Date();
    const [updated] = await tx
      .update(users)
      .set({
        isActive: active,
        deactivatedAt: active ? null : now,
        updatedAt: now,
      })
      .where(eq(users.id, id))
      .returning(memberAccountColumns);

    let cancelledBookings = 0;
    if (!active) {
      await tx
        .update(sessions)
        .set({ revokedAt: now, updatedAt: now })
        .where(and(eq(sessions.userId, id), sql`${sessions.revokedAt} is null`));

      // Release future seats while keeping attendance and booking history.
      const cancelled = await tx
        .update(bookings)
        .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
        .where(
          and(
            eq(bookings.memberId, id),
            eq(bookings.status, "CONFIRMED"),
            sql`${bookings.classId} in (select id from gym_classes where starts_at > ${now})`,
          ),
        )
        .returning({ id: bookings.id });
      cancelledBookings = cancelled.length;
    }

    await recordAuditLog(tx, actor, {
      action: active ? "member.reactivate" : "member.deactivate",
      entityType: "user",
      entityId: id,
      summary: `${active ? "Reactivated" : "Deactivated"} member ${existing.email}`,
      metadata: { email: existing.email, cancelledBookings },
    });
    return updated;
  });
}
