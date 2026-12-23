import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { bookings, type Booking } from "@/server/db/schema";
import {
  assertPermission,
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { createBookingSchema, uuidSchema } from "@/server/auth/validation";

function parseBookingId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Booking not found");
  return parsed.data;
}

export async function listBookingsForActor(
  actor: Session,
): Promise<Booking[]> {
  const db = getDb();
  if (hasPermission(actor.role, PERMISSIONS.BOOKINGS_READ_ANY)) {
    return db.select().from(bookings).orderBy(desc(bookings.createdAt));
  }
  assertPermission(actor, PERMISSIONS.BOOKINGS_READ_OWN);
  return db
    .select()
    .from(bookings)
    .where(eq(bookings.memberId, actor.userId))
    .orderBy(desc(bookings.createdAt));
}

export async function getBookingForActor(
  actor: Session,
  bookingId: string,
): Promise<Booking> {
  const id = parseBookingId(bookingId);
  const db = getDb();

  if (hasPermission(actor.role, PERMISSIONS.BOOKINGS_READ_ANY)) {
    const [booking] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, id))
      .limit(1);
    if (!booking) throw new AuthError(404, "Booking not found");
    return booking;
  }

  assertPermission(actor, PERMISSIONS.BOOKINGS_READ_OWN);
  const [booking] = await db
    .select()
    .from(bookings)
    .where(and(eq(bookings.id, id), eq(bookings.memberId, actor.userId)))
    .limit(1);
  if (!booking) throw new AuthError(404, "Booking not found");
  return booking;
}

export async function createBookingForActor(
  actor: Session,
  input: unknown,
): Promise<Booking> {
  assertPermission(actor, PERMISSIONS.BOOKINGS_CREATE_OWN);
  const { gymClassId } = createBookingSchema.parse(input);
  // Member identity always comes from the server session, never the request body.
  const [booking] = await getDb()
    .insert(bookings)
    .values({ memberId: actor.userId, classId: gymClassId })
    .returning();
  return booking;
}

export async function cancelBookingForActor(
  actor: Session,
  bookingId: string,
): Promise<Booking> {
  const canManage = hasPermission(actor.role, PERMISSIONS.BOOKINGS_MANAGE);
  if (!canManage) {
    assertPermission(actor, PERMISSIONS.BOOKINGS_CANCEL_OWN);
  }
  const id = parseBookingId(bookingId);

  const ownershipFilter = and(
    eq(bookings.id, id),
    eq(bookings.memberId, actor.userId),
  );
  const [booking] = await getDb()
    .update(bookings)
    .set({ status: "CANCELLED", updatedAt: new Date() })
    .where(canManage ? eq(bookings.id, id) : ownershipFilter)
    .returning();
  if (!booking) throw new AuthError(404, "Booking not found");
  return booking;
}
