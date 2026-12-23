import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  users,
  type GymClass,
} from "@/server/db/schema";
import { AuthError, type Session } from "@/server/auth/session";
import { uuidSchema } from "@/server/auth/validation";

export type GymClassWithAvailability = GymClass & {
  instructorEmail: string | null;
  bookedSeats: number;
  availableSeats: number;
};

const availabilityColumns = {
  id: gymClasses.id,
  name: gymClasses.name,
  instructorId: gymClasses.instructorId,
  instructorEmail: users.email,
  startsAt: gymClasses.startsAt,
  endsAt: gymClasses.endsAt,
  capacity: gymClasses.capacity,
  status: gymClasses.status,
  createdAt: gymClasses.createdAt,
  updatedAt: gymClasses.updatedAt,
  bookedSeats: sql<number>`count(${bookings.id})::int`,
  availableSeats: sql<number>`greatest(${gymClasses.capacity} - count(${bookings.id}), 0)::int`,
};

const confirmedBookingJoin = and(
  eq(bookings.classId, gymClasses.id),
  eq(bookings.status, "CONFIRMED"),
);

function assertActor(actor: Session): void {
  if (!actor?.userId) throw new AuthError(401, "Authentication required");
}

export async function listAvailableClassesForActor(
  actor: Session,
): Promise<GymClassWithAvailability[]> {
  assertActor(actor);
  return getDb()
    .select(availabilityColumns)
    .from(gymClasses)
    .leftJoin(bookings, confirmedBookingJoin)
    .leftJoin(users, eq(gymClasses.instructorId, users.id))
    .where(
      and(
        eq(gymClasses.status, "SCHEDULED"),
        gt(gymClasses.startsAt, new Date()),
      ),
    )
    .groupBy(gymClasses.id, users.id)
    .orderBy(asc(gymClasses.startsAt));
}

export async function getClassForActor(
  actor: Session,
  classId: string,
): Promise<GymClassWithAvailability> {
  assertActor(actor);
  const parsedId = uuidSchema.safeParse(classId);
  if (!parsedId.success) throw new AuthError(404, "Class not found");

  const [gymClass] = await getDb()
    .select(availabilityColumns)
    .from(gymClasses)
    .leftJoin(bookings, confirmedBookingJoin)
    .leftJoin(users, eq(gymClasses.instructorId, users.id))
    .where(eq(gymClasses.id, parsedId.data))
    .groupBy(gymClasses.id, users.id)
    .limit(1);
  if (!gymClass) throw new AuthError(404, "Class not found");
  return gymClass;
}
