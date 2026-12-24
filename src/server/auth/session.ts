import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/server/db";
import { sessions, users } from "@/server/db/schema";
import { getEnv } from "@/server/env";
import { SESSION_COOKIE_NAME } from "./constants";
import type { Role } from "./roles";

export type Session = {
  userId: string;
  role: Role;
};

export type ErrorStatus = 400 | 401 | 403 | 404 | 409;

export class AuthError extends Error {
  constructor(
    readonly status: ErrorStatus,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hashSessionToken(token: string): string {
  return createHmac("sha256", getEnv().SESSION_SECRET)
    .update(token)
    .digest("hex");
}

export function sessionCookieOptions(
  expiresAt: Date,
  secure = process.env.NODE_ENV === "production",
) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
    maxAge: Math.max(
      0,
      Math.floor((expiresAt.getTime() - Date.now()) / 1000),
    ),
  };
}

export async function getSessionCookie(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE_NAME)?.value ?? null;
}

export async function createSessionForUser(
  userId: string,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await getDb().insert(sessions).values({
    userId,
    tokenHash: hashSessionToken(token),
    expiresAt,
  });
  return { token, expiresAt };
}

export async function setSessionCookie(
  token: string,
  expiresAt: Date,
): Promise<void> {
  (await cookies()).set(
    SESSION_COOKIE_NAME,
    token,
    sessionCookieOptions(expiresAt),
  );
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(
    SESSION_COOKIE_NAME,
    "",
    sessionCookieOptions(new Date(0)),
  );
}

export async function validateSessionToken(
  token: string,
  now = new Date(),
): Promise<Session | null> {
  if (!TOKEN_PATTERN.test(token)) return null;
  const [row] = await getDb()
    .select({ userId: sessions.userId, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashSessionToken(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        eq(users.isActive, true),
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function revokeSessionToken(
  token: string,
  now = new Date(),
): Promise<void> {
  await getDb()
    .update(sessions)
    .set({ revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(sessions.tokenHash, hashSessionToken(token)),
        isNull(sessions.revokedAt),
      ),
    );
}

export async function getSession(): Promise<Session | null> {
  const token = await getSessionCookie();
  if (!token) return null;
  return validateSessionToken(token);
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) throw new AuthError(401, "Authentication required");
  return session;
}

// Every server-side action, route handler and protected query starts here.
export async function requireRole(...allowed: Role[]): Promise<Session> {
  if (allowed.length === 0) {
    throw new Error("requireRole requires at least one allowed role");
  }
  const session = await requireSession();
  if (!allowed.includes(session.role)) throw new AuthError(403, "Forbidden");
  return session;
}
