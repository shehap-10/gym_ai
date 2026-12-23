import { NextResponse } from "next/server";
import { createMembershipRenewalForActor } from "@/server/access/payments";
import { assertSameOrigin } from "@/server/auth/csrf";
import {
  PERMISSIONS,
  requirePermission,
} from "@/server/auth/permissions";
import { errorResponse } from "@/server/http/errors";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requirePermission(
      PERMISSIONS.MEMBERSHIPS_RENEW_OWN,
    );
    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey) {
      return NextResponse.json(
        { error: "Idempotency-Key header is required" },
        { status: 400 },
      );
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      );
    }
    const result = await createMembershipRenewalForActor(
      session,
      body,
      idempotencyKey,
    );
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
