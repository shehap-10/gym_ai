import { connection, NextResponse } from "next/server";
import {
  cancelBookingForActor,
  getBookingForActor,
} from "@/server/access/bookings";
import { assertSameOrigin } from "@/server/auth/csrf";
import { requireSession } from "@/server/auth/session";
import { errorResponse } from "@/server/http/errors";

type Context = { params: Promise<{ bookingId: string }> };

export async function GET(_request: Request, context: Context) {
  await connection();
  try {
    const session = await requireSession();
    const { bookingId } = await context.params;
    const booking = await getBookingForActor(session, bookingId);
    return NextResponse.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const session = await requireSession();
    const { bookingId } = await context.params;
    const booking = await cancelBookingForActor(session, bookingId);
    return NextResponse.json({ booking });
  } catch (error) {
    return errorResponse(error);
  }
}
