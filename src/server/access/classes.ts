import "server-only";
import { and, asc, desc, eq, gt, lt, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  users,
  type GymClass,
} from "@/server/db/schema";
import { assertPermission, PERMISSIONS } from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { ROLE } from "@/server/auth/roles";
import {
  createClassSchema,
  updateClassSchema,
} from "@/server/auth/validation";
import { recordAuditLog } from "@/server/audit/log";
import { parseResourceId } from "./shared";

export type GymClassWithAvailability = GymClass & {
  instructorEmail: string | null;
  instructorFullName: string | null;
  bookedSeats: number;
  availableSeats: number;
};

const availabilityColumns = {
  id: gymClasses.id,
  name: gymClasses.name,
  description: gymClasses.description,
  instructorId: gymClasses.instructorId,
  instructorEmail: users.email,
  instructorFullName: users.fullName,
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

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export async function listAvailableClassesForActor(
  actor: Session,
): Promise<GymClassWithAvailability[]> {
  if (!actor?.userId) throw new AuthError(401, "Authentication required");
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

export async function listClassesForManagementForActor(
  actor: Session,
): Promise<GymClassWithAvailability[]> {
  assertPermission(actor, PERMISSIONS.CLASSES_MANAGE);
  return getDb()
    .select(availabilityColumns)
    .from(gymClasses)
    .leftJoin(bookings, confirmedBookingJoin)
    .leftJoin(users, eq(gymClasses.instructorId, users.id))
    .groupBy(gymClasses.id, users.id)
    .orderBy(desc(gymClasses.startsAt))
    .limit(200);
}

export async function getClassForActor(
  actor: Session,
  classId: string,
): Promise<GymClassWithAvailability> {
  if (!actor?.userId) throw new AuthError(401, "Authentication required");
  const id = parseResourceId(classId, "Class");

  const [gymClass] = await getDb()
    .select(availabilityColumns)
    .from(gymClasses)
    .leftJoin(bookings, confirmedBookingJoin)
    .leftJoin(users, eq(gymClasses.instructorId, users.id))
    .where(eq(gymClasses.id, id))
    .groupBy(gymClasses.id, users.id)
    .limit(1);
  if (!gymClass) throw new AuthError(404, "Class not found");
  return gymClass;
}

type DbExecutor = Pick<ReturnType<typeof getDb>, "select" | "insert" | "update">;

async function assertValidInstructor(
  tx: DbExecutor,
  instructorId: string | null,
): Promise<void> {
  if (!instructorId) return;
  const [instructor] = await tx
    .select({ id: users.id, isActive: users.isActive, role: users.role })
    .from(users)
    .where(eq(users.id, instructorId))
    .limit(1)
    .for("update");
  if (
    !instructor ||
    !instructor.isActive ||
    (instructor.role !== ROLE.ADMIN &&
      instructor.role !== ROLE.STAFF &&
      instructor.role !== ROLE.TRAINER)
  ) {
    throw new AuthError(400, "Instructor not found or inactive");
  }
}

async function assertNoInstructorConflict(
  tx: DbExecutor,
  options: {
    instructorId: string | null;
    startsAt: Date;
    endsAt: Date;
    excludeClassId?: string;
  },
): Promise<void> {
  if (!options.instructorId) return;
  const conditions = [
    eq(gymClasses.instructorId, options.instructorId),
    eq(gymClasses.status, "SCHEDULED"),
    lt(gymClasses.startsAt, options.endsAt),
    gt(gymClasses.endsAt, options.startsAt),
  ];
  if (options.excludeClassId) {
    conditions.push(ne(gymClasses.id, options.excludeClassId));
  }
  const [conflict] = await tx
    .select({ id: gymClasses.id })
    .from(gymClasses)
    .where(and(...conditions))
    .limit(1);
  if (conflict) {
    throw new AuthError(409, "Instructor already has a class at that time");
  }
}

export async function createClassesForActor(
  actor: Session,
  input: unknown,
): Promise<GymClass[]> {
  assertPermission(actor, PERMISSIONS.CLASSES_MANAGE);
  const parsed = createClassSchema.parse(input);
  const now = new Date();
  if (parsed.startsAt.getTime() <= now.getTime()) {
    throw new AuthError(400, "Class start time must be in the future");
  }

  const createOne = async (
    tx: DbExecutor,
    startsAt: Date,
  ): Promise<GymClass> => {
    const endsAt = new Date(startsAt.getTime() + parsed.durationMinutes * 60_000);
    await assertValidInstructor(tx, parsed.instructorId);
    await assertNoInstructorConflict(tx, {
      instructorId: parsed.instructorId,
      startsAt,
      endsAt,
    });
    const [created] = await tx
      .insert(gymClasses)
      .values({
        name: parsed.name,
        description: parsed.description,
        instructorId: parsed.instructorId,
        startsAt,
        endsAt,
        capacity: parsed.capacity,
        status: "SCHEDULED",
      })
      .returning();
    await recordAuditLog(tx as Parameters<typeof recordAuditLog>[0], actor, {
      action: "class.create",
      entityType: "gym_class",
      entityId: created.id,
      summary: `Scheduled class ${created.name}`,
      metadata: {
        startsAt: created.startsAt.toISOString(),
        capacity: created.capacity,
        instructorId: created.instructorId,
      },
    });
    return created;
  };

  return getDb().transaction(async (tx) => {
    const created: GymClass[] = [];
    for (let week = 0; week <= parsed.repeatWeeks; week += 1) {
      created.push(
        await createOne(tx, new Date(parsed.startsAt.getTime() + week * WEEK_MS)),
      );
    }
    return created;
  });
}

export async function updateClassForActor(
  actor: Session,
  classId: string,
  input: unknown,
): Promise<GymClass> {
  assertPermission(actor, PERMISSIONS.CLASSES_MANAGE);
  const id = parseResourceId(classId, "Class");
  const parsed = updateClassSchema.parse(input);

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(gymClasses)
      .where(eq(gymClasses.id, id))
      .limit(1)
      .for("update");
    if (!existing) throw new AuthError(404, "Class not found");
    if (existing.status !== "SCHEDULED") {
      throw new AuthError(409, "Only scheduled classes can be edited");
    }

    const now = new Date();
    if (existing.startsAt.getTime() <= now.getTime()) {
      throw new AuthError(409, "Past scheduled classes cannot be edited");
    }
    const rescheduled = parsed.startsAt.getTime() !== existing.startsAt.getTime();
    if (rescheduled && parsed.startsAt.getTime() <= now.getTime()) {
      throw new AuthError(400, "Class start time must be in the future");
    }
    const endsAt = new Date(
      parsed.startsAt.getTime() + parsed.durationMinutes * 60_000,
    );

    await assertValidInstructor(tx, parsed.instructorId);
    await assertNoInstructorConflict(tx, {
      instructorId: parsed.instructorId,
      startsAt: parsed.startsAt,
      endsAt,
      excludeClassId: id,
    });

    const [seatCount] = await tx
      .select({ confirmed: sql<number>`count(*)::int` })
      .from(bookings)
      .where(
        and(eq(bookings.classId, id), eq(bookings.status, "CONFIRMED")),
      );
    if ((seatCount?.confirmed ?? 0) > parsed.capacity) {
      throw new AuthError(
        409,
        "Capacity cannot be lower than confirmed bookings",
      );
    }

    const [updated] = await tx
      .update(gymClasses)
      .set({
        name: parsed.name,
        description: parsed.description,
        instructorId: parsed.instructorId,
        startsAt: parsed.startsAt,
        endsAt,
        capacity: parsed.capacity,
        updatedAt: now,
      })
      .where(eq(gymClasses.id, id))
      .returning();

    await recordAuditLog(tx as Parameters<typeof recordAuditLog>[0], actor, {
      action: "class.update",
      entityType: "gym_class",
      entityId: id,
      summary: `Updated class ${updated.name}`,
      metadata: {
        startsAt: updated.startsAt.toISOString(),
        capacity: updated.capacity,
        instructorId: updated.instructorId,
      },
    });
    return updated;
  });
}

export async function cancelClassForActor(
  actor: Session,
  classId: string,
): Promise<{ gymClass: GymClass; cancelledBookings: number }> {
  assertPermission(actor, PERMISSIONS.CLASSES_MANAGE);
  const id = parseResourceId(classId, "Class");

  return getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(gymClasses)
      .where(eq(gymClasses.id, id))
      .limit(1)
      .for("update");
    if (!existing) throw new AuthError(404, "Class not found");
    if (existing.status === "CANCELLED") {
      return { gymClass: existing, cancelledBookings: 0 };
    }
    if (existing.status === "COMPLETED") {
      throw new AuthError(409, "Completed classes cannot be cancelled");
    }

    const now = new Date();
    const [updated] = await tx
      .update(gymClasses)
      .set({ status: "CANCELLED", updatedAt: now })
      .where(eq(gymClasses.id, id))
      .returning();
    const cancelled = await tx
      .update(bookings)
      .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
      .where(
        and(eq(bookings.classId, id), eq(bookings.status, "CONFIRMED")),
      )
      .returning({ id: bookings.id });

    await recordAuditLog(tx as Parameters<typeof recordAuditLog>[0], actor, {
      action: "class.cancel",
      entityType: "gym_class",
      entityId: id,
      summary: `Cancelled class ${existing.name}`,
      metadata: { cancelledBookings: cancelled.length },
    });
    return { gymClass: updated, cancelledBookings: cancelled.length };
  });
}
