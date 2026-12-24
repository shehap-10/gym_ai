import { NextResponse } from "next/server";
import { z } from "zod";
import { validateGateTokenForActor } from "@/server/access/gate";
import { assertSameOrigin } from "@/server/auth/csrf";
import { requireGate } from "@/server/auth/gate";
import { errorResponse } from "@/server/http/errors";

const gateValidationSchema = z.object({ token: z.string().min(1) }).strict();

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requireGate();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 },
      );
    }
    const parsed = gateValidationSchema.parse(body);
    const result = await validateGateTokenForActor(session, parsed.token);
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return errorResponse(error);
  }
}
