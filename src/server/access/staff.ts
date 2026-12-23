import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  gymClasses,
  sessions,
  users,
  type User,
} from "@/server/db/schema";
import {
  assertPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { ROLE } from "@/server/auth/roles";
import {
  createStaffSchema,
  staffActiveSchema,
  updateStaffSchema,
} from "@/server/auth/validation";
import { hashPassword } from "@/server/auth/password";
import { recordAuditLog } from "@/server/audit/log";
import { isPgUniqueViolation } from "@/server/db/errors";
import { normalizePhone, parseResourceId } from "./shared";

export type StaffAccount = Pick<
  User,
  | "id"
  | "email"
  | "fullName"
  | "phone"
  | "role"
  | "isActive"
  | "deactivatedAt"
  | "createdAt"
>;

const staffAccountColumns = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  role: users.role,
  isActive: users.isActive,
  deactivatedAt: users.deactivatedAt,
  createdAt: users.createdAt,
};

function parseStaffId(id: string): string {
  return parseResourceId(id, "Staff account");
}

export async function listStaffForActor(
  actor: Session,
): Promise<StaffAccount[]> {
  assertPermission(actor, PERMISSIONS.USERS_MANAGE);
  return getDb()
    .select(staffAccountColumns)
    .from(users)
    .where(inArray(users.role, [ROLE.ADMIN, ROLE.STAFF, ROLE.TRAINER]))
    .orderBy(desc(users.createdAt));
}

export async function listInstructorsForActor(
  actor: Session,
): Promise<StaffAccount[]> {
  assertPermission(actor, PERMISSIONS.CLASSES_MANAGE);
  return getDb()
    .select(staffAccountColumns)
    .from(users)
    .where(
      and(
        inArray(users.role, [ROLE.ADMIN, ROLE.STAFF, ROLE.TRAINER]),
        eq(users.isActive, true),
      ),
    )
    .orderBy(users.email);
}

export async function createStaffForActor(
  actor: Session,
  input: unknown,
): Promise<StaffAccount> {
  assertPermission(actor, PERMISSIONS.USERS_MANAGE);
  const parsed = createStaffSchema.parse(input);
  const passwordHash = await hashPassword(parsed.password);
  const phone = normalizePhone(parsed.phone);

  try {
    return await getDb().transaction(async (tx) => {
      const [staff] = await tx
        .insert(users)
        .values({
          email: parsed.email,
          passwordHash,
          role: parsed.role,
          fullName: parsed.fullName,
          phone,
          isActive: true,
        })
        .returning(staffAccountColumns);

      await recordAuditLog(tx, actor, {
        action: "staff.create",
        entityType: "user",
        entityId: staff.id,
        summary: `Created ${staff.role.toLowerCase()} account ${staff.email}`,
        metadata: { role: staff.role },
      });
      return staff;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Email is already registered");
    }
    throw error;
  }
}

export async function updateStaffForActor(
  actor: Session,
  staffId: string,
  input: unknown,
): Promise<StaffAccount> {
  assertPermission(actor, PERMISSIONS.USERS_MANAGE);
  const id = parseStaffId(staffId);
  const parsed = updateStaffSchema.parse(input);
  const phone = normalizePhone(parsed.phone);

  try {
    return await getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select(staffAccountColumns)
        .from(users)
        .where(
          and(
            eq(users.id, id),
            inArray(users.role, [ROLE.ADMIN, ROLE.STAFF, ROLE.TRAINER]),
          ),
        )
        .limit(1)
        .for("update");
      if (!existing) throw new AuthError(404, "Staff account not found");

      const [updated] = await tx
        .update(users)
        .set({
          fullName: parsed.fullName,
          phone,
          role: parsed.role,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning(staffAccountColumns);

      await recordAuditLog(tx, actor, {
        action: "staff.update",
        entityType: "user",
        entityId: id,
        summary: `Updated staff account ${existing.email}`,
        metadata: { role: updated.role },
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

export async function setStaffActiveForActor(
  actor: Session,
  staffId: string,
  input: unknown,
): Promise<StaffAccount> {
  assertPermission(actor, PERMISSIONS.USERS_MANAGE);
  const id = parseStaffId(staffId);
  const { active } = staffActiveSchema.parse(input);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select(staffAccountColumns)
      .from(users)
      .where(
        and(
          eq(users.id, id),
          inArray(users.role, [ROLE.ADMIN, ROLE.STAFF, ROLE.TRAINER]),
        ),
      )
      .limit(1)
      .for("update");
    if (!existing) throw new AuthError(404, "Staff account not found");
    if (actor.userId === id && !active) {
      throw new AuthError(409, "You cannot deactivate your own account");
    }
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
      .returning(staffAccountColumns);

    if (!active) {
      await tx
        .update(sessions)
        .set({ revokedAt: now, updatedAt: now })
        .where(
          and(eq(sessions.userId, id), sql`${sessions.revokedAt} is null`),
        );
      await tx
        .update(gymClasses)
        .set({ instructorId: null, updatedAt: now })
        .where(
          and(
            eq(gymClasses.instructorId, id),
            eq(gymClasses.status, "SCHEDULED"),
            sql`${gymClasses.startsAt} > ${now}`,
          ),
        );
    }

    await recordAuditLog(tx, actor, {
      action: active ? "staff.reactivate" : "staff.deactivate",
      entityType: "user",
      entityId: id,
      summary: `${active ? "Reactivated" : "Deactivated"} staff account ${existing.email}`,
    });
    return updated;
  });
}
