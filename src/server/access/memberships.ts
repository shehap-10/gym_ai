import "server-only";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  memberships,
  membershipPlans,
  users,
  type Membership,
  type MembershipPlan,
} from "@/server/db/schema";
import {
  assertPermission,
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import {
  assignMembershipSchema,
  createMembershipPlanSchema,
  membershipActionSchema,
  updateMembershipPlanSchema,
  updateMembershipStatusSchema,
  uuidSchema,
} from "@/server/auth/validation";
import { recordAuditLog } from "@/server/audit/log";
import { isPgUniqueViolation } from "@/server/db/errors";
import { ROLE } from "@/server/auth/roles";

function parseMembershipId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Membership not found");
  return parsed.data;
}

function parsePlanId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Membership plan not found");
  return parsed.data;
}

function parseMemberId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Member not found");
  return parsed.data;
}

export async function listMembershipsForActor(
  actor: Session,
): Promise<Membership[]> {
  const db = getDb();
  if (hasPermission(actor.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    return db.select().from(memberships).orderBy(desc(memberships.createdAt));
  }
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_OWN);
  return db
    .select()
    .from(memberships)
    .where(eq(memberships.memberId, actor.userId))
    .orderBy(desc(memberships.createdAt));
}

export type MembershipDetail = Membership & { memberEmail: string };

export async function listMembershipDetailsForActor(
  actor: Session,
): Promise<MembershipDetail[]> {
  const db = getDb();
  const base = db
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
      createdAt: memberships.createdAt,
      updatedAt: memberships.updatedAt,
      memberEmail: users.email,
    })
    .from(memberships)
    .innerJoin(users, eq(memberships.memberId, users.id));

  if (hasPermission(actor.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    return base.orderBy(desc(memberships.createdAt));
  }
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_OWN);
  return base
    .where(eq(memberships.memberId, actor.userId))
    .orderBy(desc(memberships.createdAt));
}

export async function getMembershipForActor(
  actor: Session,
  membershipId: string,
): Promise<Membership> {
  const id = parseMembershipId(membershipId);
  const db = getDb();

  if (hasPermission(actor.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    const [membership] = await db
      .select()
      .from(memberships)
      .where(eq(memberships.id, id))
      .limit(1);
    if (!membership) throw new AuthError(404, "Membership not found");
    return membership;
  }

  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_READ_OWN);
  const [membership] = await db
    .select()
    .from(memberships)
    .where(
      and(eq(memberships.id, id), eq(memberships.memberId, actor.userId)),
    )
    .limit(1);
  if (!membership) throw new AuthError(404, "Membership not found");
  return membership;
}

export async function updateMembershipStatusForActor(
  actor: Session,
  membershipId: string,
  input: unknown,
): Promise<Membership> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  const id = parseMembershipId(membershipId);
  const { status } = updateMembershipStatusSchema.parse(input);

  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(memberships)
        .where(eq(memberships.id, id))
        .limit(1)
        .for("update");
      if (!existing) throw new AuthError(404, "Membership not found");

      const [membership] = await tx
        .update(memberships)
        .set({ status, updatedAt: new Date() })
        .where(eq(memberships.id, id))
        .returning();

      await recordAuditLog(tx, actor, {
        action: "membership.status",
        entityType: "membership",
        entityId: id,
        summary: `Changed membership status to ${status}`,
      });
      return membership;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Member already has an active membership");
    }
    throw error;
  }
}

export async function listMembershipPlansForActor(
  actor: Session,
): Promise<MembershipPlan[]> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  return getDb()
    .select()
    .from(membershipPlans)
    .orderBy(desc(membershipPlans.createdAt));
}

export async function createMembershipPlanForActor(
  actor: Session,
  input: unknown,
): Promise<MembershipPlan> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  const parsed = createMembershipPlanSchema.parse(input);

  try {
    return await getDb().transaction(async (tx) => {
      const [created] = await tx
        .insert(membershipPlans)
        .values(parsed)
        .returning();
      await recordAuditLog(tx, actor, {
        action: "membership_plan.create",
        entityType: "membership_plan",
        entityId: created.id,
        summary: `Created membership plan ${created.name}`,
      });
      return created;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Membership plan name already exists");
    }
    throw error;
  }
}

export async function updateMembershipPlanForActor(
  actor: Session,
  planId: string,
  input: unknown,
): Promise<MembershipPlan> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  const id = parsePlanId(planId);
  const parsed = updateMembershipPlanSchema.parse(input);

  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, id))
        .limit(1)
        .for("update");
      if (!existing) throw new AuthError(404, "Membership plan not found");

      const [updated] = await tx
        .update(membershipPlans)
        .set({ ...parsed, updatedAt: new Date() })
        .where(eq(membershipPlans.id, id))
        .returning();
      await recordAuditLog(tx, actor, {
        action: "membership_plan.update",
        entityType: "membership_plan",
        entityId: id,
        summary: `Updated membership plan ${updated.name}`,
      });
      return updated;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Membership plan name already exists");
    }
    throw error;
  }
}

export async function assignMembershipForActor(
  actor: Session,
  input: unknown,
): Promise<Membership> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  const parsed = assignMembershipSchema.parse(input);
  const memberId = parseMemberId(parsed.memberId);
  const planId = parsePlanId(parsed.planId);

  try {
    return await getDb().transaction(async (tx) => {
      const [member] = await tx
        .select({ id: users.id, role: users.role, isActive: users.isActive })
        .from(users)
        .where(eq(users.id, memberId))
        .limit(1)
        .for("update");
      if (!member || member.role !== ROLE.MEMBER) {
        throw new AuthError(404, "Member not found");
      }
      if (!member.isActive) {
        throw new AuthError(409, "Inactive members cannot receive memberships");
      }

      const [plan] = await tx
        .select()
        .from(membershipPlans)
        .where(eq(membershipPlans.id, planId))
        .limit(1)
        .for("update");
      if (!plan) throw new AuthError(404, "Membership plan not found");
      if (!plan.isActive) {
        throw new AuthError(409, "Membership plan is inactive");
      }

      const now = new Date();
      await tx
        .update(memberships)
        .set({ status: "EXPIRED", updatedAt: now })
        .where(
          and(
            eq(memberships.memberId, memberId),
            eq(memberships.status, "ACTIVE"),
            sql`${memberships.endsAt} <= ${now}`,
          ),
        );

      const [active] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.memberId, memberId),
            eq(memberships.status, "ACTIVE"),
          ),
        )
        .limit(1);
      if (active) {
        throw new AuthError(409, "Member already has an active membership");
      }

      const startsAt = parsed.startsAt ?? now;
      const endsAt = new Date(
        startsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000,
      );
      const [created] = await tx
        .insert(memberships)
        .values({
          memberId,
          planId,
          planName: plan.name,
          priceCents: plan.priceCents,
          status: "ACTIVE",
          startsAt,
          endsAt,
        })
        .returning();

      await recordAuditLog(tx, actor, {
        action: "membership.assign",
        entityType: "membership",
        entityId: created.id,
        summary: `Assigned ${plan.name} to member`,
        metadata: { memberId, planId },
      });
      return created;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Member already has an active membership");
    }
    throw error;
  }
}

export async function membershipActionForActor(
  actor: Session,
  membershipId: string,
  input: unknown,
): Promise<Membership> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_MANAGE);
  const id = parseMembershipId(membershipId);
  const parsed = membershipActionSchema.parse(input);

  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(memberships)
        .where(eq(memberships.id, id))
        .limit(1)
        .for("update");
      if (!existing) throw new AuthError(404, "Membership not found");

      const now = new Date();
      let status: Membership["status"];
      let set: Partial<Membership>;

      if (parsed.action === "renew") {
        const planId = parsed.planId ?? existing.planId;
        if (!planId) {
          throw new AuthError(400, "A membership plan is required");
        }
        const [plan] = await tx
          .select()
          .from(membershipPlans)
          .where(eq(membershipPlans.id, planId))
          .limit(1)
          .for("update");
        if (!plan) throw new AuthError(404, "Membership plan not found");
        if (!plan.isActive) {
          throw new AuthError(409, "Membership plan is inactive");
        }

        const startsAt =
          existing.status === "ACTIVE" && existing.endsAt.getTime() > now.getTime()
            ? existing.endsAt
            : now;
        const endsAt = new Date(
          startsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000,
        );
        status = "ACTIVE";
        set = {
          planId,
          planName: plan.name,
          priceCents: plan.priceCents,
          status,
          startsAt,
          endsAt,
          renewedAt: now,
        };
      } else {
        const statusMap: Record<
          "activate" | "suspend" | "expire" | "cancel",
          Membership["status"]
        > = {
          activate: "ACTIVE",
          suspend: "SUSPENDED",
          expire: "EXPIRED",
          cancel: "CANCELLED",
        };
        status = statusMap[parsed.action];
        if (existing.status === status) {
          return existing;
        }
        if (
          parsed.action === "activate" &&
          existing.endsAt.getTime() <= now.getTime()
        ) {
          throw new AuthError(409, "Membership date range has expired");
        }
        if (
          parsed.action === "suspend" &&
          existing.status !== "ACTIVE"
        ) {
          throw new AuthError(409, "Only active memberships can be suspended");
        }
        if (
          parsed.action === "expire" &&
          existing.status !== "ACTIVE" &&
          existing.status !== "SUSPENDED"
        ) {
          throw new AuthError(409, "Membership cannot be expired");
        }
        set = { status };
      }

      if (status === "ACTIVE") {
        const [active] = await tx
          .select({ id: memberships.id })
          .from(memberships)
          .where(
            and(
              eq(memberships.memberId, existing.memberId),
              eq(memberships.status, "ACTIVE"),
              ne(memberships.id, id),
            ),
          )
          .limit(1);
        if (active) {
          throw new AuthError(409, "Member already has an active membership");
        }
      }

      const [updated] = await tx
        .update(memberships)
        .set({ ...set, updatedAt: now })
        .where(eq(memberships.id, id))
        .returning();
      await recordAuditLog(tx, actor, {
        action: `membership.${parsed.action}`,
        entityType: "membership",
        entityId: id,
        summary: `${parsed.action} membership ${existing.planName}`,
      });
      return updated;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Member already has an active membership");
    }
    throw error;
  }
}
