import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createGateTokenForActor,
  validateGateTokenForActor,
} from "@/server/access/gate";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import { memberships } from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

vi.mock("@/server/redis", () => ({
  getRedis: () => ({
    set: vi.fn(async () => {
      throw new Error("Redis unavailable");
    }),
  }),
}));

const sessionFor = (user: {
  id: string;
  role: (typeof ROLE)[keyof typeof ROLE];
}): Session => ({ userId: user.id, role: user.role });

describe("gate Redis fallback", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("uses PostgreSQL replay protection when Redis is unavailable", async () => {
    const admin = await createTestUser({
      email: "admin@example.com",
      role: ROLE.ADMIN,
    });
    const member = await createTestUser({ email: "member@example.com" });
    const now = new Date();
    await getDb().insert(memberships).values({
      memberId: member.id,
      planName: "Monthly",
      status: "ACTIVE",
      startsAt: new Date(now.getTime() - 60_000),
      endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    });

    const gateToken = await createGateTokenForActor(
      sessionFor(member),
      now,
    );
    const result = await validateGateTokenForActor(
      sessionFor(admin),
      gateToken.token,
      now,
    );
    expect(result.member.id).toBe(member.id);
    await expect(
      validateGateTokenForActor(
        sessionFor(admin),
        gateToken.token,
        now,
      ),
    ).rejects.toMatchObject({ status: 409 });
  });
});
