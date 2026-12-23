import { connection, NextResponse } from "next/server";
import {
  createBookingForActor,
  listBookingsForActor,
} from "@/server/access/bookings";
import { assertSameOrigin } from "@/server/auth/csrf";
import { PERMISSIONS, requirePermission } from "@/server/auth/permissions";
import { requireSession } from "@/server/auth/session";
import { errorResponse } from "@/server/http/errors";

export async function GET() {
  await connection();
  try {
    const session = await requireSession();
    const bookings = await listBookingsForActor(session);
    return NextResponse.json({ bookings });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await requirePermission(PERMISSIONS.BOOKINGS_CREATE_OWN);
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
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const booking = await createBookingForActor(
      session,
      body,
      idempotencyKey,
    );
    return NextResponse.json({ booking }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
