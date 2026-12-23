import "server-only";
import { cookies } from "next/headers";
import { getEnv } from "@/server/env";
import { SESSION_COOKIE_NAME } from "./constants";
import type { Role } from "./roles";
import { verifySessionToken } from "./token";

export type Session = {
  userId: string;
  role: Role;
};

export class AuthError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const claims = verifySessionToken(token, getEnv().SESSION_SECRET);
  return claims ? { userId: claims.userId, role: claims.role } : null;
}

// Every server-side action, route handler and protected query starts here.
export async function requireRole(...allowed: Role[]): Promise<Session> {
  if (allowed.length === 0) {
    throw new Error("requireRole requires at least one allowed role");
  }
  const session = await getSession();
  if (!session) throw new AuthError(401, "Authentication required");
  if (!allowed.includes(session.role)) throw new AuthError(403, "Forbidden");
  return session;
}
