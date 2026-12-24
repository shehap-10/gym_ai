import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { verifyPassword } from "./password";
import {
  createSessionForUser,
  getSessionCookie,
  revokeSessionToken,
  setSessionCookie,
  clearSessionCookie,
  AuthError,
  type Session,
} from "./session";
import { loginSchema } from "./validation";

const INVALID_CREDENTIALS = "Invalid email or password";

// Used when the email does not exist so failed logins take similar time.
const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$ZIPW7eU9njWcRhHjZ0+Udw$BrAl3DSXUm+4CVtNxcQKIIQ1vtmVgnRuvxHBIRnzkGI";

export async function login(input: unknown): Promise<Session> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) throw new AuthError(401, INVALID_CREDENTIALS);

  const { email, password } = parsed.data;
  const [user] = await getDb()
    .select({
      id: users.id,
      role: users.role,
      passwordHash: users.passwordHash,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  const passwordValid = user
    ? await verifyPassword(user.passwordHash, password)
    : await verifyPassword(DUMMY_PASSWORD_HASH, password);

  if (!user || !user.isActive || !passwordValid) {
    throw new AuthError(401, INVALID_CREDENTIALS);
  }

  const { token, expiresAt } = await createSessionForUser(user.id);
  await setSessionCookie(token, expiresAt);
  return { userId: user.id, role: user.role };
}

export async function logout(): Promise<void> {
  const token = await getSessionCookie();
  if (token) await revokeSessionToken(token);
  await clearSessionCookie();
}
