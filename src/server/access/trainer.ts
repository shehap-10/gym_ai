import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  users,
  type Booking,
  type GymClass,
} from "@/server/db/schema";
import {
  assertPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import type { Session } from "@/server/auth/session";

export type TrainerRosterEntry = {
  bookingId: string;
  memberId: string;
  memberEmail: string;
  memberFullName: string | null;
  status: Booking["status"];
};

export type TrainerAssignedClass = GymClass & {
  bookedSeats: number;
  roster: TrainerRosterEntry[];
};

export async function listAssignedClassesForTrainerForActor(
  actor: Session,
): Promise<TrainerAssignedClass[]> {
  assertPermission(actor, PERMISSIONS.CLASSES_READ_ASSIGNED);
  const db = getDb();
  const [classes, rosterRows] = await Promise.all([
    db
      .select({
        id: gymClasses.id,
        name: gymClasses.name,
        description: gymClasses.description,
        instructorId: gymClasses.instructorId,
        startsAt: gymClasses.startsAt,
        endsAt: gymClasses.endsAt,
        capacity: gymClasses.capacity,
        status: gymClasses.status,
        createdAt: gymClasses.createdAt,
        updatedAt: gymClasses.updatedAt,
        bookedSeats: sql<number>`count(${bookings.id}) filter (where ${bookings.status} = 'CONFIRMED')::int`,
      })
      .from(gymClasses)
      .leftJoin(
        bookings,
        and(
          eq(bookings.classId, gymClasses.id),
          eq(bookings.status, "CONFIRMED"),
        ),
      )
      .where(eq(gymClasses.instructorId, actor.userId))
      .groupBy(gymClasses.id)
      .orderBy(asc(gymClasses.startsAt)),
    db
      .select({
        classId: bookings.classId,
        bookingId: bookings.id,
        memberId: users.id,
        memberEmail: users.email,
        memberFullName: users.fullName,
        status: bookings.status,
      })
      .from(bookings)
      .innerJoin(gymClasses, eq(bookings.classId, gymClasses.id))
      .innerJoin(users, eq(bookings.memberId, users.id))
      .where(eq(gymClasses.instructorId, actor.userId)),
  ]);

  const rosterByClass = new Map<string, TrainerRosterEntry[]>();
  for (const row of rosterRows) {
    const roster = rosterByClass.get(row.classId) ?? [];
    roster.push({
      bookingId: row.bookingId,
      memberId: row.memberId,
      memberEmail: row.memberEmail,
      memberFullName: row.memberFullName,
      status: row.status,
    });
    rosterByClass.set(row.classId, roster);
  }

  return classes.map((gymClass) => ({
    ...gymClass,
    roster: rosterByClass.get(gymClass.id) ?? [],
  }));
}
