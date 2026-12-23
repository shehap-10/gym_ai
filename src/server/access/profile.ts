import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { AuthError, type Session } from "@/server/auth/session";
import type { Role } from "@/server/auth/roles";

export type CurrentUserProfile = {
  id: string;
  email: string;
  role: Role;
  createdAt: Date;
};

export async function getCurrentUserProfile(
  actor: Session,
): Promise<CurrentUserProfile> {
  const [user] = await getDb()
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, actor.userId))
    .limit(1);
  if (!user) throw new AuthError(404, "User not found");
  return user;
}
