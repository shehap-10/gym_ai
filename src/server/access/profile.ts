import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { AuthError, type Session } from "@/server/auth/session";
import type { Role } from "@/server/auth/roles";
import { updateOwnProfileSchema } from "@/server/auth/validation";
import { recordAuditLog } from "@/server/audit/log";
import { normalizePhone } from "./shared";

export type CurrentUserProfile = {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  role: Role;
  isActive: boolean;
  createdAt: Date;
};

export async function getCurrentUserProfile(
  actor: Session,
): Promise<CurrentUserProfile> {
  const [user] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      role: users.role,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, actor.userId))
    .limit(1);
  if (!user) throw new AuthError(404, "User not found");
  return user;
}

export async function updateOwnProfileForActor(
  actor: Session,
  input: unknown,
): Promise<CurrentUserProfile> {
  const parsed = updateOwnProfileSchema.parse(input);
  const phone = normalizePhone(parsed.phone);

  return getDb().transaction(async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({
        fullName: parsed.fullName,
        phone,
        updatedAt: new Date(),
      })
      .where(eq(users.id, actor.userId))
      .returning({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        phone: users.phone,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });
    if (!updated) throw new AuthError(404, "User not found");

    await recordAuditLog(tx, actor, {
      action: "profile.update",
      entityType: "user",
      entityId: updated.id,
      summary: "Updated own profile details",
    });
    return updated;
  });
}
