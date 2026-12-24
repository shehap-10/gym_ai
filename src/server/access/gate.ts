import "server-only";
import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { and, desc, eq, gt, lte } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/server/db";
import {
  gateCheckIns,
  memberships,
  users,
  type GateCheckIn,
} from "@/server/db/schema";
import { recordAuditLog } from "@/server/audit/log";
import { isPgUniqueViolation } from "@/server/db/errors";
import { getEnv } from "@/server/env";
import { getRedis } from "@/server/redis";
import {
  assertPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { ROLE } from "@/server/auth/roles";

const GATE_TOKEN_TTL_SECONDS = 60;
const GATE_TOKEN_VERSION = 1;

const gateTokenPayloadSchema = z.object({
  v: z.literal(GATE_TOKEN_VERSION),
  memberId: z.uuid(),
  exp: z.number().int().positive(),
  jti: z.string().min(16).max(64),
});

type GateTokenPayload = z.infer<typeof gateTokenPayloadSchema>;

export type GateCheckInDetail = GateCheckIn & {
  memberEmail: string;
  memberFullName: string | null;
};

function signPayload(payload: GateTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", getEnv().SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

function verifyToken(token: string, now: Date): GateTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new AuthError(409, "Invalid gate token");
  }
  const [encoded, signature] = parts;
  const expected = createHmac("sha256", getEnv().SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    actualBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new AuthError(409, "Invalid gate token");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    throw new AuthError(409, "Invalid gate token");
  }
  const payload = gateTokenPayloadSchema.safeParse(parsed);
  if (!payload.success) {
    throw new AuthError(409, "Invalid gate token");
  }
  const expiresAtMs = payload.data.exp * 1000;
  if (
    expiresAtMs <= now.getTime() ||
    expiresAtMs > now.getTime() + GATE_TOKEN_TTL_SECONDS * 1000
  ) {
    throw new AuthError(409, "Gate token has expired");
  }
  return payload.data;
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function cacheGateToken(hash: string): Promise<void> {
  try {
    await getRedis().set(
      `gate:token:${hash}`,
      "1",
      "EX",
      GATE_TOKEN_TTL_SECONDS,
    );
  } catch (error) {
    console.warn("Redis unavailable; gate token cache skipped", error);
  }
}

async function claimGateReplay(hash: string): Promise<boolean> {
  try {
    const result = await getRedis().set(
      `gate:replay:${hash}`,
      "1",
      "PX",
      GATE_TOKEN_TTL_SECONDS * 1000,
      "NX",
    );
    return result === "OK";
  } catch (error) {
    console.warn("Redis unavailable; PostgreSQL replay protection used", error);
    return true;
  }
}

export async function createGateTokenForActor(
  actor: Session,
  now = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  assertPermission(actor, PERMISSIONS.GATE_QR_CREATE_OWN);
  const [member] = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, actor.userId),
        eq(users.role, ROLE.MEMBER),
        eq(users.isActive, true),
      ),
    )
    .limit(1);
  if (!member) throw new AuthError(404, "Member not found");

  const expiresAt = new Date(
    now.getTime() + GATE_TOKEN_TTL_SECONDS * 1000,
  );
  const payload: GateTokenPayload = {
    v: GATE_TOKEN_VERSION,
    memberId: member.id,
    exp: Math.floor(expiresAt.getTime() / 1000),
    jti: randomBytes(16).toString("base64url"),
  };
  const token = signPayload(payload);
  await cacheGateToken(tokenHash(token));
  return { token, expiresAt };
}

export type GateValidationResult = {
  member: {
    id: string;
    email: string;
    fullName: string | null;
  };
  membership: {
    id: string;
    planName: string;
    status: "ACTIVE";
    startsAt: Date;
    endsAt: Date;
  };
  checkedInAt: Date;
};

export async function validateGateTokenForActor(
  actor: Session,
  token: string,
  now = new Date(),
): Promise<GateValidationResult> {
  assertPermission(actor, PERMISSIONS.GATE_VALIDATE);
  const payload = verifyToken(token, now);
  const hash = tokenHash(token);
  if (!(await claimGateReplay(hash))) {
    throw new AuthError(409, "Gate token has already been used");
  }

  try {
    return await getDb().transaction(async (tx) => {
      const [member] = await tx
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
        })
        .from(users)
        .where(
          and(
            eq(users.id, payload.memberId),
            eq(users.role, ROLE.MEMBER),
            eq(users.isActive, true),
          ),
        )
        .limit(1);
      if (!member) throw new AuthError(404, "Member not found");

      const [membership] = await tx
        .select({
          id: memberships.id,
          planName: memberships.planName,
          status: memberships.status,
          startsAt: memberships.startsAt,
          endsAt: memberships.endsAt,
        })
        .from(memberships)
        .where(
          and(
            eq(memberships.memberId, member.id),
            eq(memberships.status, "ACTIVE"),
            lte(memberships.startsAt, now),
            gt(memberships.endsAt, now),
          ),
        )
        .limit(1);
      if (!membership) {
        throw new AuthError(403, "Membership is not active");
      }

      const [checkIn] = await tx
        .insert(gateCheckIns)
        .values({
          memberId: member.id,
          gateActorId: actor.userId,
          tokenHash: hash,
          membershipStatus: membership.status,
          planName: membership.planName,
          checkedInAt: now,
        })
        .returning();
      await recordAuditLog(tx, actor, {
        action: "gate.check_in",
        entityType: "gate_check_in",
        entityId: checkIn.id,
        summary: `Gate check-in for ${member.email}`,
        metadata: {
          memberId: member.id,
          membershipId: membership.id,
          planName: membership.planName,
        },
      });
      return {
        member,
        membership: {
          ...membership,
          status: "ACTIVE" as const,
        },
        checkedInAt: checkIn.checkedInAt,
      };
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Gate token has already been used");
    }
    throw error;
  }
}

export async function listRecentGateCheckInsForActor(
  actor: Session,
  limit = 20,
): Promise<GateCheckInDetail[]> {
  assertPermission(actor, PERMISSIONS.GATE_VALIDATE);
  const safeLimit = Number.isFinite(limit)
    ? Math.min(Math.max(Math.trunc(limit), 1), 100)
    : 20;
  return getDb()
    .select({
      id: gateCheckIns.id,
      memberId: gateCheckIns.memberId,
      gateActorId: gateCheckIns.gateActorId,
      tokenHash: gateCheckIns.tokenHash,
      membershipStatus: gateCheckIns.membershipStatus,
      planName: gateCheckIns.planName,
      checkedInAt: gateCheckIns.checkedInAt,
      createdAt: gateCheckIns.createdAt,
      memberEmail: users.email,
      memberFullName: users.fullName,
    })
    .from(gateCheckIns)
    .innerJoin(users, eq(gateCheckIns.memberId, users.id))
    .orderBy(desc(gateCheckIns.checkedInAt))
    .limit(safeLimit);
}
