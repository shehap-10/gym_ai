import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { roleSchema, type Role } from "./roles";

const claimsSchema = z.object({
  userId: z.string().min(1),
  role: roleSchema,
  exp: z.number().int(),
});

export type SessionClaims = z.infer<typeof claimsSchema>;

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(
  userId: string,
  role: Role,
  secret: string,
  ttlSeconds = DEFAULT_TTL_SECONDS,
): string {
  const claims = claimsSchema.parse({
    userId,
    role,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): SessionClaims | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }

  try {
    const parsed = claimsSchema.safeParse(
      JSON.parse(Buffer.from(payload, "base64url").toString("utf8")),
    );
    if (!parsed.success || parsed.data.exp <= nowSeconds) return null;
    return parsed.data;
  } catch {
    return null;
  }
}
