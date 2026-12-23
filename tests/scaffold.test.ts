import { describe, expect, it } from "vitest";
import { ROLE, roleSchema } from "../src/server/auth/roles";
import { redisKeys } from "../src/server/redis/keys";

describe("roles and cache keys", () => {
  it("accepts only the initial roles", () => {
    expect(roleSchema.parse(ROLE.ADMIN)).toBe("ADMIN");
    expect(roleSchema.parse(ROLE.STAFF)).toBe("STAFF");
    expect(roleSchema.parse(ROLE.MEMBER)).toBe("MEMBER");
    expect(roleSchema.safeParse("OWNER").success).toBe(false);
    expect(roleSchema.safeParse("TRAINER").success).toBe(false);
  });

  it("scopes user keys by user id", () => {
    expect(redisKeys.user("user-1")).toContain("user-1");
    expect(redisKeys.user("user-1")).not.toBe(redisKeys.user("user-2"));
  });
});
