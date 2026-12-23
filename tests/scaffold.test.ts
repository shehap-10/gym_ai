import { describe, expect, it } from "vitest";
import { ROLE, roleSchema } from "../src/server/auth/roles";
import { redisKeys } from "../src/server/redis/keys";
import {
  createSessionToken,
  verifySessionToken,
} from "../src/server/auth/token";

const SECRET = "test-secret-with-at-least-32-characters";

describe("session tokens", () => {
  it("round-trips valid claims", () => {
    const token = createSessionToken("user-1", ROLE.TRAINER, SECRET, 60);
    expect(verifySessionToken(token, SECRET)).toMatchObject({
      userId: "user-1",
      role: ROLE.TRAINER,
    });
  });

  it("rejects tampered tokens and wrong secrets", () => {
    const token = createSessionToken("user-1", ROLE.MEMBER, SECRET, 60);
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        userId: "user-2",
        role: ROLE.ADMIN,
        exp: Math.floor(Date.now() / 1000) + 60,
      }),
    ).toString("base64url");

    expect(verifySessionToken(`${forged}.${signature}`, SECRET)).toBeNull();
    expect(verifySessionToken(token, `${SECRET}-other`)).toBeNull();
    expect(verifySessionToken(`${payload}.${signature}.extra`, SECRET)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createSessionToken("user-1", ROLE.MEMBER, SECRET, 60);
    const afterExpiry = Math.floor(Date.now() / 1000) + 3600;
    expect(verifySessionToken(token, SECRET, afterExpiry)).toBeNull();
  });
});

describe("roles and cache keys", () => {
  it("accepts only known roles", () => {
    expect(roleSchema.parse(ROLE.ADMIN)).toBe("ADMIN");
    expect(roleSchema.safeParse("OWNER").success).toBe(false);
  });

  it("scopes user keys by user id", () => {
    expect(redisKeys.user("user-1")).toContain("user-1");
    expect(redisKeys.user("user-1")).not.toBe(redisKeys.user("user-2"));
  });
});
