import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, gt, lte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookingIdempotencyKeys,
  bookings,
  gymClasses,
  memberships,
  users,
  type Booking,
  type GymClass,
} from "@/server/db/schema";
import {
  assertPermission,
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import {
  bookingActionSchema,
  createBookingSchema,
  idempotencyKeySchema,
  uuidSchema,
} from "@/server/auth/validation";
import { recordAuditLog } from "@/server/audit/log";

const CREATE_BOOKING_OPERATION = "CREATE_BOOKING";

function parseBookingId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, "Booking not found");
  return parsed.data;
}

function createBookingRequestHash(gymClassId: string): string {
  return createHash("sha256")
    .update(JSON.stringify({ operation: CREATE_BOOKING_OPERATION, gymClassId }))
    .digest("hex");
}

function isPgUniqueViolation(error: unknown): boolean {
  const pgError = error as { code?: string; cause?: { code?: string } };
  return (pgError.code ?? pgError.cause?.code) === "23505";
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

export type BookingDetail = Booking & {
  memberEmail: string;
  className: string;
  classStartsAt: Date;
  classEndsAt: Date;
  classStatus: GymClass["status"];
};

export async function listBookingDetailsForActor(
  actor: Session,
  options?: { limit?: number },
): Promise<BookingDetail[]> {
  const db = getDb();
  const requestedLimit = options?.limit ?? 200;
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500)
    : 200;
  const base = db
    .select({
      id: bookings.id,
      memberId: bookings.memberId,
      classId: bookings.classId,
      status: bookings.status,
      cancelledAt: bookings.cancelledAt,
      createdAt: bookings.createdAt,
      updatedAt: bookings.updatedAt,
      memberEmail: users.email,
      className: gymClasses.name,
      classStartsAt: gymClasses.startsAt,
      classEndsAt: gymClasses.endsAt,
      classStatus: gymClasses.status,
    })
    .from(bookings)
    .innerJoin(gymClasses, eq(bookings.classId, gymClasses.id))
    .innerJoin(users, eq(bookings.memberId, users.id));

  if (hasPermission(actor.role, PERMISSIONS.BOOKINGS_READ_ANY)) {
    return base.orderBy(desc(bookings.createdAt)).limit(limit);
  }
  assertPermission(actor, PERMISSIONS.BOOKINGS_READ_OWN);
  return base
    .where(eq(bookings.memberId, actor.userId))
    .orderBy(desc(bookings.createdAt))
    .limit(limit);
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
  idempotencyKey: string | null | undefined,
): Promise<Booking> {
  assertPermission(actor, PERMISSIONS.BOOKINGS_CREATE_OWN);
  const { gymClassId } = createBookingSchema.parse(input);
  const parsedKey = idempotencyKeySchema.safeParse(idempotencyKey);
  if (!parsedKey.success) {
    throw new AuthError(400, "A valid Idempotency-Key header is required");
  }
  const key = parsedKey.data;
  const requestHash = createBookingRequestHash(gymClassId);

  try {
    return await getDb().transaction(async (tx) => {
      // Claiming the key first makes concurrent retries wait on the unique
      // constraint until the owning transaction commits or rolls back.
      const [claim] = await tx
        .insert(bookingIdempotencyKeys)
        .values({
          memberId: actor.userId,
          operation: CREATE_BOOKING_OPERATION,
          key,
          requestHash,
        })
        .onConflictDoNothing({
          target: [
            bookingIdempotencyKeys.memberId,
            bookingIdempotencyKeys.operation,
            bookingIdempotencyKeys.key,
          ],
        })
        .returning();

      if (!claim) {
        const [existing] = await tx
          .select()
          .from(bookingIdempotencyKeys)
          .where(
            and(
              eq(bookingIdempotencyKeys.memberId, actor.userId),
              eq(bookingIdempotencyKeys.operation, CREATE_BOOKING_OPERATION),
              eq(bookingIdempotencyKeys.key, key),
            ),
          )
          .limit(1);
        if (!existing) {
          throw new Error("Idempotency key conflict could not be resolved");
        }
        if (existing.requestHash !== requestHash) {
          throw new AuthError(
            409,
            "Idempotency-Key was already used with a different request",
          );
        }
        if (!existing.bookingId) {
          throw new AuthError(409, "Booking request is still being processed");
        }
        const [original] = await tx
          .select()
          .from(bookings)
          .where(eq(bookings.id, existing.bookingId))
          .limit(1);
        if (!original) throw new AuthError(404, "Booking not found");
        return original;
      }

      // Serialize every booking attempt for this class on the class row. The
      // capacity check and insert below therefore see committed seat usage.
      const [gymClass] = await tx
        .select()
        .from(gymClasses)
        .where(eq(gymClasses.id, gymClassId))
        .for("update");
      if (!gymClass) throw new AuthError(404, "Class not found");

      const now = new Date();
      if (
        gymClass.status !== "SCHEDULED" ||
        gymClass.startsAt.getTime() <= now.getTime()
      ) {
        throw new AuthError(409, "Class is not available for booking");
      }

      const [membership] = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.memberId, actor.userId),
            eq(memberships.status, "ACTIVE"),
            lte(memberships.startsAt, now),
            gt(memberships.endsAt, now),
          ),
        )
        .limit(1);
      if (!membership) {
        throw new AuthError(403, "An active membership is required");
      }

      const [existingBooking] = await tx
        .select({ id: bookings.id })
        .from(bookings)
        .where(
          and(
            eq(bookings.memberId, actor.userId),
            eq(bookings.classId, gymClassId),
            eq(bookings.status, "CONFIRMED"),
          ),
        )
        .limit(1);
      if (existingBooking) {
        throw new AuthError(409, "You already have a booking for this class");
      }

      const [seatCount] = await tx
        .select({ confirmed: sql<number>`count(*)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.classId, gymClassId),
            eq(bookings.status, "CONFIRMED"),
          ),
        );
      if ((seatCount?.confirmed ?? 0) >= gymClass.capacity) {
        throw new AuthError(409, "Class is full");
      }

      const [booking] = await tx
        .insert(bookings)
        .values({
          memberId: actor.userId,
          classId: gymClassId,
          status: "CONFIRMED",
        })
        .returning();

      await tx
        .update(bookingIdempotencyKeys)
        .set({ bookingId: booking.id })
        .where(eq(bookingIdempotencyKeys.id, claim.id));

      await recordAuditLog(tx, actor, {
        action: "booking.create",
        entityType: "booking",
        entityId: booking.id,
        summary: `Booked class ${gymClass.name}`,
        metadata: { gymClassId, memberId: actor.userId },
      });
      return booking;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthError(409, "Booking could not be completed");
    }
    throw error;
  }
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

  return getDb().transaction(async (tx) => {
    const [booking] = await tx
      .select()
      .from(bookings)
      .where(
        canManage
          ? eq(bookings.id, id)
          : and(eq(bookings.id, id), eq(bookings.memberId, actor.userId)),
      )
      .limit(1)
      .for("update");
    if (!booking) throw new AuthError(404, "Booking not found");
    if (booking.status === "CANCELLED") return booking;
    if (booking.status !== "CONFIRMED") {
      throw new AuthError(409, "Booking cannot be cancelled");
    }

    const now = new Date();
    const [cancelled] = await tx
      .update(bookings)
      .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
      .where(eq(bookings.id, booking.id))
      .returning();
    await recordAuditLog(tx, actor, {
      action: "booking.cancel",
      entityType: "booking",
      entityId: booking.id,
      summary: `Cancelled booking ${booking.id}`,
      metadata: { memberId: booking.memberId, classId: booking.classId },
    });
    return cancelled;
  });
}

export async function manageBookingForActor(
  actor: Session,
  bookingId: string,
  input: unknown,
): Promise<Booking> {
  const id = parseBookingId(bookingId);
  const parsed = bookingActionSchema.parse(input);
  const canManage = hasPermission(actor.role, PERMISSIONS.BOOKINGS_MANAGE);
  const canCheckInAssigned = hasPermission(
    actor.role,
    PERMISSIONS.BOOKINGS_CHECK_IN_ASSIGNED,
  );
  if (!canManage && !canCheckInAssigned) {
    assertPermission(actor, PERMISSIONS.BOOKINGS_MANAGE);
  }
  if (!canManage && parsed.action !== "check-in") {
    throw new AuthError(403, "Forbidden");
  }

  return getDb().transaction(async (tx) => {
    let booking: Booking;
    if (canManage) {
      const [row] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, id))
        .limit(1)
        .for("update");
      if (!row) throw new AuthError(404, "Booking not found");
      booking = row;
    } else {
      const [row] = await tx
        .select({ booking: bookings })
        .from(bookings)
        .innerJoin(gymClasses, eq(bookings.classId, gymClasses.id))
        .where(
          and(
            eq(bookings.id, id),
            eq(gymClasses.instructorId, actor.userId),
          ),
        )
        .limit(1)
        .for("update");
      if (!row) throw new AuthError(404, "Booking not found");
      booking = row.booking;
    }

    const now = new Date();
    if (parsed.action === "check-in") {
      if (booking.status === "ATTENDED") return booking;
      if (booking.status !== "CONFIRMED") {
        throw new AuthError(409, "Booking cannot be checked in");
      }

      const [gymClass] = await tx
        .select()
        .from(gymClasses)
        .where(eq(gymClasses.id, booking.classId))
        .limit(1);
      if (
        !gymClass ||
        gymClass.status !== "SCHEDULED" ||
        gymClass.startsAt.getTime() > now.getTime() ||
        gymClass.endsAt.getTime() < now.getTime()
      ) {
        throw new AuthError(409, "Booking is not eligible for check-in");
      }

      const [attended] = await tx
        .update(bookings)
        .set({ status: "ATTENDED", updatedAt: now })
        .where(eq(bookings.id, id))
        .returning();
      await recordAuditLog(tx, actor, {
        action: "booking.check_in",
        entityType: "booking",
        entityId: id,
        summary: `Checked in booking ${id}`,
        metadata: { memberId: booking.memberId, classId: booking.classId },
      });
      return attended;
    }

    if (booking.status !== "CONFIRMED") {
      throw new AuthError(409, "Only confirmed bookings can be rescheduled");
    }
    if (booking.classId === parsed.gymClassId) {
      throw new AuthError(409, "Booking is already in that class");
    }

    const [targetClass] = await tx
      .select()
      .from(gymClasses)
      .where(eq(gymClasses.id, parsed.gymClassId))
      .limit(1)
      .for("update");
    if (!targetClass) throw new AuthError(404, "Class not found");
    if (
      targetClass.status !== "SCHEDULED" ||
      targetClass.startsAt.getTime() <= now.getTime()
    ) {
      throw new AuthError(409, "Target class is not available");
    }

    const [member] = await tx
      .select({ id: users.id, isActive: users.isActive })
      .from(users)
      .where(eq(users.id, booking.memberId))
      .limit(1);
    if (!member?.isActive) {
      throw new AuthError(409, "Member is inactive");
    }
    const [membership] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.memberId, booking.memberId),
          eq(memberships.status, "ACTIVE"),
          lte(memberships.startsAt, now),
          gt(memberships.endsAt, now),
        ),
      )
      .limit(1);
    if (!membership) {
      throw new AuthError(409, "Member does not have an active membership");
    }

    const [duplicate] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          eq(bookings.memberId, booking.memberId),
          eq(bookings.classId, parsed.gymClassId),
          eq(bookings.status, "CONFIRMED"),
        ),
      )
      .limit(1);
    if (duplicate) {
      throw new AuthError(409, "Member already has a booking for that class");
    }

    const [seatCount] = await tx
      .select({ confirmed: sql<number>`count(*)::int` })
      .from(bookings)
      .where(
        and(
          eq(bookings.classId, parsed.gymClassId),
          eq(bookings.status, "CONFIRMED"),
        ),
      );
    if ((seatCount?.confirmed ?? 0) >= targetClass.capacity) {
      throw new AuthError(409, "Target class is full");
    }

    const [rescheduled] = await tx
      .update(bookings)
      .set({
        classId: parsed.gymClassId,
        updatedAt: now,
      })
      .where(eq(bookings.id, id))
      .returning();
    await recordAuditLog(tx, actor, {
      action: "booking.reschedule",
      entityType: "booking",
      entityId: id,
      summary: `Rescheduled booking ${id}`,
      metadata: {
        memberId: booking.memberId,
        fromClassId: booking.classId,
        toClassId: parsed.gymClassId,
      },
    });
    return rescheduled;
  });
}
