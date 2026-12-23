import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { memberships, users, type Membership } from "@/server/db/schema";
import {
  assertPermission,
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import {
  updateMembershipStatusSchema,
  uuidSchema,
} from "@/server/auth/validation";

function parseMembershipId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Membership not found");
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
      planName: memberships.planName,
      status: memberships.status,
      startsAt: memberships.startsAt,
      endsAt: memberships.endsAt,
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

  const [membership] = await getDb()
    .update(memberships)
    .set({ status, updatedAt: new Date() })
    .where(eq(memberships.id, id))
    .returning();
  if (!membership) throw new AuthError(404, "Membership not found");
  return membership;
}
