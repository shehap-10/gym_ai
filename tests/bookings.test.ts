import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  getClassForActor,
  listAvailableClassesForActor,
} from "@/server/access/classes";
import {
  cancelBookingForActor,
  createBookingForActor,
  getBookingForActor,
  listBookingsForActor,
} from "@/server/access/bookings";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import {
  bookingIdempotencyKeys,
  bookings,
  gymClasses,
  memberships,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const HOUR = 60 * 60 * 1000;

async function createClass(options?: {
  name?: string;
  capacity?: number;
  status?: "SCHEDULED" | "CANCELLED" | "COMPLETED";
  startsAt?: Date;
  endsAt?: Date;
}) {
  const now = Date.now();
  const startsAt = options?.startsAt ?? new Date(now + HOUR);
  const endsAt = options?.endsAt ?? new Date(startsAt.getTime() + HOUR);
  const [gymClass] = await getDb()
    .insert(gymClasses)
    .values({
      name: options?.name ?? "Morning Yoga",
      startsAt,
      endsAt,
      capacity: options?.capacity ?? 10,
      status: options?.status ?? "SCHEDULED",
    })
    .returning();
  return gymClass;
}

async function addMembership(
  memberId: string,
  options?: {
    status?: "ACTIVE" | "EXPIRED" | "CANCELLED";
    startsAt?: Date;
    endsAt?: Date;
  },
) {
  const now = Date.now();
  const [membership] = await getDb()
    .insert(memberships)
    .values({
      memberId,
      planName: "Monthly",
      status: options?.status ?? "ACTIVE",
      startsAt: options?.startsAt ?? new Date(now - HOUR),
      endsAt: options?.endsAt ?? new Date(now + 30 * 24 * HOUR),
    })
    .returning();
  return membership;
}

async function createMember(
  label: string,
  options?: {
    role?: (typeof ROLE)[keyof typeof ROLE];
    membership?: boolean;
    membershipOptions?: Parameters<typeof addMembership>[1];
  },
) {
  const user = await createTestUser({
    email: `${label}-${crypto.randomUUID()}@example.com`,
    role: options?.role,
  });
  if (options?.membership !== false) {
    await addMembership(user.id, options?.membershipOptions);
  }
  return {
    user,
    session: { userId: user.id, role: user.role } satisfies Session,
  };
}

async function seedConfirmedBooking(memberId: string, classId: string) {
  const [booking] = await getDb()
    .insert(bookings)
    .values({ memberId, classId, status: "CONFIRMED" })
    .returning();
  return booking;
}

async function confirmedBookingsForClass(classId: string) {
  return getDb()
    .select()
    .from(bookings)
    .where(
      and(eq(bookings.classId, classId), eq(bookings.status, "CONFIRMED")),
    );
}

describe("class availability", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("lists available classes with reliable booked and available seat counts", async () => {
    const base = Date.now() + HOUR;
    const member = await createMember("viewer");
    const other = await createMember("other", { membership: false });

    const classA = await createClass({
      name: "A",
      capacity: 3,
      startsAt: new Date(base),
      endsAt: new Date(base + HOUR),
    });
    const classB = await createClass({
      name: "B",
      capacity: 1,
      startsAt: new Date(base + 2 * HOUR),
      endsAt: new Date(base + 3 * HOUR),
    });
    const classC = await createClass({
      name: "Cancelled",
      status: "CANCELLED",
      startsAt: new Date(base),
      endsAt: new Date(base + HOUR),
    });
    const classD = await createClass({
      name: "Past",
      status: "SCHEDULED",
      startsAt: new Date(base - 2 * HOUR),
      endsAt: new Date(base - HOUR),
    });
    const classE = await createClass({
      name: "E",
      capacity: 2,
      startsAt: new Date(base + HOUR),
      endsAt: new Date(base + 2 * HOUR),
    });

    await seedConfirmedBooking(other.user.id, classA.id);
    await seedConfirmedBooking(other.user.id, classB.id);
    await getDb().insert(bookings).values({
      memberId: other.user.id,
      classId: classB.id,
      status: "CANCELLED",
    });
    await getDb().insert(bookings).values({
      memberId: other.user.id,
      classId: classE.id,
      status: "CANCELLED",
    });

    const classes = await listAvailableClassesForActor(member.session);
    expect(classes.map((item) => item.id)).toEqual([
      classA.id,
      classE.id,
      classB.id,
    ]);
    expect(classes.find((item) => item.id === classA.id)).toMatchObject({
      capacity: 3,
      bookedSeats: 1,
      availableSeats: 2,
    });
    expect(classes.find((item) => item.id === classB.id)).toMatchObject({
      capacity: 1,
      bookedSeats: 1,
      availableSeats: 0,
    });
    expect(classes.find((item) => item.id === classE.id)).toMatchObject({
      capacity: 2,
      bookedSeats: 0,
      availableSeats: 2,
    });
    expect(classes.map((item) => item.id)).not.toContain(classC.id);
    expect(classes.map((item) => item.id)).not.toContain(classD.id);

    await expect(
      getClassForActor(member.session, classA.id),
    ).resolves.toMatchObject({
      id: classA.id,
      capacity: 3,
      bookedSeats: 1,
      availableSeats: 2,
    });
    await expect(
      getClassForActor(member.session, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getClassForActor(member.session, crypto.randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("booking business rules", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("requires an active, current membership to book", async () => {
    const gymClass = await createClass();
    const now = Date.now();
    const cases = [
      { label: "none", membership: false },
      { label: "expired", membershipOptions: { status: "EXPIRED" as const } },
      {
        label: "cancelled",
        membershipOptions: { status: "CANCELLED" as const },
      },
      {
        label: "not-started",
        membershipOptions: {
          startsAt: new Date(now + HOUR),
          endsAt: new Date(now + 30 * 24 * HOUR),
        },
      },
      {
        label: "ended",
        membershipOptions: {
          startsAt: new Date(now - 2 * HOUR),
          endsAt: new Date(now - HOUR),
        },
      },
    ];

    for (const testCase of cases) {
      const { session } = await createMember(testCase.label, {
        membership: testCase.membership,
        membershipOptions: testCase.membershipOptions,
      });
      await expect(
        createBookingForActor(
          session,
          { gymClassId: gymClass.id },
          crypto.randomUUID(),
        ),
      ).rejects.toMatchObject({
        status: 403,
        message: "An active membership is required",
      });
    }

    expect(await getDb().select().from(bookings)).toHaveLength(0);
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(0);
  });

  it("rejects classes that are cancelled, completed or already started", async () => {
    const member = await createMember("member");
    const now = Date.now();
    const unavailableClasses = [
      await createClass({ status: "CANCELLED" }),
      await createClass({ status: "COMPLETED" }),
      await createClass({
        startsAt: new Date(now - 2 * HOUR),
        endsAt: new Date(now - HOUR),
      }),
    ];

    for (const gymClass of unavailableClasses) {
      await expect(
        createBookingForActor(
          member.session,
          { gymClassId: gymClass.id },
          crypto.randomUUID(),
        ),
      ).rejects.toMatchObject({
        status: 409,
        message: "Class is not available for booking",
      });
    }

    expect(await getDb().select().from(bookings)).toHaveLength(0);
  });

  it("prevents duplicate bookings, releases seats on cancellation and allows rebooking", async () => {
    const member = await createMember("member");
    const gymClass = await createClass({ capacity: 2 });

    const first = await createBookingForActor(
      member.session,
      { gymClassId: gymClass.id },
      crypto.randomUUID(),
    );
    expect(first.status).toBe("CONFIRMED");

    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: gymClass.id },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({
      status: 409,
      message: "You already have a booking for this class",
    });
    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);

    const cancelled = await cancelBookingForActor(member.session, first.id);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.cancelledAt).toBeInstanceOf(Date);

    await expect(
      getClassForActor(member.session, gymClass.id),
    ).resolves.toMatchObject({ bookedSeats: 0, availableSeats: 2 });

    const rebooked = await createBookingForActor(
      member.session,
      { gymClassId: gymClass.id },
      crypto.randomUUID(),
    );
    expect(rebooked.id).not.toBe(first.id);
    expect(rebooked.status).toBe("CONFIRMED");
    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);

    const other = await createMember("other");
    await seedConfirmedBooking(other.user.id, gymClass.id);
    const third = await createMember("third");
    await expect(
      createBookingForActor(
        third.session,
        { gymClassId: gymClass.id },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 409, message: "Class is full" });
  });

  it("validates malformed and unknown identifiers", async () => {
    const member = await createMember("member");
    await createClass();

    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: "not-a-uuid" },
        crypto.randomUUID(),
      ),
    ).rejects.toBeInstanceOf(ZodError);

    const missingKey = crypto.randomUUID();
    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: crypto.randomUUID() },
        missingKey,
      ),
    ).rejects.toMatchObject({ status: 404, message: "Class not found" });
    expect(
      await getDb()
        .select()
        .from(bookingIdempotencyKeys)
        .where(eq(bookingIdempotencyKeys.key, missingKey)),
    ).toHaveLength(0);

    await expect(
      cancelBookingForActor(member.session, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      getBookingForActor(member.session, "not-a-uuid"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: crypto.randomUUID() },
        null,
      ),
    ).rejects.toMatchObject({
      status: 400,
      message: "A valid Idempotency-Key header is required",
    });
    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: crypto.randomUUID() },
        "key with spaces",
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("enforces ownership and RBAC policies", async () => {
    const memberA = await createMember("member-a");
    const memberB = await createMember("member-b");
    const staff = await createMember("staff", {
      role: ROLE.STAFF,
      membership: false,
    });
    const adminSession: Session = {
      userId: (
        await createMember("admin", {
          role: ROLE.ADMIN,
          membership: false,
        })
      ).user.id,
      role: ROLE.ADMIN,
    };
    const classOne = await createClass({ name: "One" });
    const classTwo = await createClass({ name: "Two" });

    const bookingA = await createBookingForActor(
      memberA.session,
      { gymClassId: classOne.id },
      crypto.randomUUID(),
    );
    const bookingB = await createBookingForActor(
      memberB.session,
      { gymClassId: classTwo.id },
      crypto.randomUUID(),
    );

    expect(await listBookingsForActor(memberA.session)).toHaveLength(1);
    await expect(
      getBookingForActor(memberB.session, bookingA.id),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      cancelBookingForActor(memberB.session, bookingA.id),
    ).rejects.toMatchObject({ status: 404 });
    expect((await getBookingForActor(memberA.session, bookingA.id)).status).toBe(
      "CONFIRMED",
    );

    expect(await listBookingsForActor(staff.session)).toHaveLength(2);
    await expect(
      getBookingForActor(staff.session, bookingA.id),
    ).resolves.toMatchObject({ id: bookingA.id });

    await expect(
      createBookingForActor(
        staff.session,
        { gymClassId: classOne.id },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      createBookingForActor(
        adminSession,
        { gymClassId: classOne.id },
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      createBookingForActor(
        memberA.session,
        { gymClassId: classOne.id, memberId: memberB.user.id },
        crypto.randomUUID(),
      ),
    ).rejects.toBeInstanceOf(ZodError);

    const staffCancelled = await cancelBookingForActor(
      staff.session,
      bookingA.id,
    );
    expect(staffCancelled.status).toBe("CANCELLED");
    const adminCancelled = await cancelBookingForActor(
      adminSession,
      bookingB.id,
    );
    expect(adminCancelled.status).toBe("CANCELLED");
  });
});

describe("booking idempotency", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("returns the original booking for sequential and simultaneous retries", async () => {
    const member = await createMember("member");
    const gymClass = await createClass({ capacity: 5 });
    const key = crypto.randomUUID();

    const first = await createBookingForActor(
      member.session,
      { gymClassId: gymClass.id },
      key,
    );
    const sequentialRetry = await createBookingForActor(
      member.session,
      { gymClassId: gymClass.id },
      key,
    );
    expect(sequentialRetry.id).toBe(first.id);

    const concurrentRetries = await Promise.all(
      Array.from({ length: 4 }, () =>
        createBookingForActor(
          member.session,
          { gymClassId: gymClass.id },
          key,
        ),
      ),
    );
    expect(new Set(concurrentRetries.map((item) => item.id))).toEqual(
      new Set([first.id]),
    );

    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);
    const storedKeys = await getDb().select().from(bookingIdempotencyKeys);
    expect(storedKeys).toHaveLength(1);
    expect(storedKeys[0]).toMatchObject({
      memberId: member.user.id,
      operation: "CREATE_BOOKING",
      key,
      bookingId: first.id,
    });
    expect(storedKeys[0]?.requestHash).toHaveLength(64);
  });

  it("handles simultaneous first requests with the same key safely", async () => {
    const member = await createMember("member");
    const gymClass = await createClass({ capacity: 5 });
    const key = crypto.randomUUID();

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        createBookingForActor(
          member.session,
          { gymClassId: gymClass.id },
          key,
        ),
      ),
    );
    expect(new Set(results.map((item) => item.id)).size).toBe(1);
    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(1);
  });

  it("rejects reusing a key with a different payload sequentially and simultaneously", async () => {
    const member = await createMember("member");
    const classA = await createClass({ name: "A" });
    const classB = await createClass({ name: "B" });
    const classC = await createClass({ name: "C" });
    const classD = await createClass({ name: "D" });

    const key = crypto.randomUUID();
    const first = await createBookingForActor(
      member.session,
      { gymClassId: classA.id },
      key,
    );
    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: classB.id },
        key,
      ),
    ).rejects.toMatchObject({
      status: 409,
      message: "Idempotency-Key was already used with a different request",
    });
    expect(await confirmedBookingsForClass(classB.id)).toHaveLength(0);
    expect((await getBookingForActor(member.session, first.id)).classId).toBe(
      classA.id,
    );

    const concurrentKey = crypto.randomUUID();
    const results = await Promise.allSettled([
      createBookingForActor(
        member.session,
        { gymClassId: classC.id },
        concurrentKey,
      ),
      createBookingForActor(
        member.session,
        { gymClassId: classD.id },
        concurrentKey,
      ),
    ]);
    const fulfilled = results.filter((item) => item.status === "fulfilled");
    const rejected = results.filter((item) => item.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      reason: {
        status: 409,
        message: "Idempotency-Key was already used with a different request",
      },
    });
    const classCBookings = await confirmedBookingsForClass(classC.id);
    const classDBookings = await confirmedBookingsForClass(classD.id);
    expect(classCBookings.length + classDBookings.length).toBe(1);
    expect(
      await getDb()
        .select()
        .from(bookingIdempotencyKeys)
        .where(eq(bookingIdempotencyKeys.key, concurrentKey)),
    ).toHaveLength(1);
  });

  it("scopes idempotency keys per member", async () => {
    const memberA = await createMember("member-a");
    const memberB = await createMember("member-b");
    const gymClass = await createClass({ capacity: 2 });
    const sharedKey = crypto.randomUUID();

    const [bookingA, bookingB] = await Promise.all([
      createBookingForActor(
        memberA.session,
        { gymClassId: gymClass.id },
        sharedKey,
      ),
      createBookingForActor(
        memberB.session,
        { gymClassId: gymClass.id },
        sharedKey,
      ),
    ]);
    expect(bookingA.id).not.toBe(bookingB.id);
    expect(bookingA.memberId).toBe(memberA.user.id);
    expect(bookingB.memberId).toBe(memberB.user.id);
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(2);
  });
});

describe("booking concurrency and transactions", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("allows exactly one of ten simultaneous requests for the final seat", async () => {
    const gymClass = await createClass({ capacity: 10 });
    for (let index = 0; index < 9; index += 1) {
      const existing = await createMember(`existing-${index}`);
      await seedConfirmedBooking(existing.user.id, gymClass.id);
    }
    const contenders = [];
    for (let index = 0; index < 10; index += 1) {
      contenders.push(await createMember(`contender-${index}`));
    }
    const initial = await getClassForActor(contenders[0].session, gymClass.id);
    expect(initial).toMatchObject({
      capacity: 10,
      bookedSeats: 9,
      availableSeats: 1,
    });

    const results = await Promise.allSettled(
      contenders.map((member) =>
        createBookingForActor(
          member.session,
          { gymClassId: gymClass.id },
          crypto.randomUUID(),
        ),
      ),
    );

    const fulfilled = results.filter((item) => item.status === "fulfilled");
    const rejected = results.filter((item) => item.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    for (const failure of rejected) {
      expect(failure).toMatchObject({
        reason: { status: 409, message: "Class is full" },
      });
    }

    const confirmed = await confirmedBookingsForClass(gymClass.id);
    expect(confirmed).toHaveLength(10);
    expect(new Set(confirmed.map((item) => item.memberId)).size).toBe(10);

    const duplicates = await getDb()
      .select({
        memberId: bookings.memberId,
        count: sql<number>`count(*)::int`,
      })
      .from(bookings)
      .where(
        and(eq(bookings.classId, gymClass.id), eq(bookings.status, "CONFIRMED")),
      )
      .groupBy(bookings.memberId)
      .having(sql`count(*) > 1`);
    expect(duplicates).toEqual([]);

    const after = await getClassForActor(contenders[0].session, gymClass.id);
    expect(after).toMatchObject({
      capacity: 10,
      bookedSeats: 10,
      availableSeats: 0,
    });
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(1);
  });

  it("rejects the duplicate when the same member sends two simultaneous requests", async () => {
    const member = await createMember("member");
    const gymClass = await createClass({ capacity: 5 });

    const results = await Promise.allSettled([
      createBookingForActor(
        member.session,
        { gymClassId: gymClass.id },
        crypto.randomUUID(),
      ),
      createBookingForActor(
        member.session,
        { gymClassId: gymClass.id },
        crypto.randomUUID(),
      ),
    ]);

    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((item) => item.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      reason: {
        status: 409,
        message: "You already have a booking for this class",
      },
    });
    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(1);
  });

  it("allows exactly the remaining seats across simultaneous requests for multiple seats", async () => {
    const gymClass = await createClass({ capacity: 5 });
    for (let index = 0; index < 2; index += 1) {
      const existing = await createMember(`existing-${index}`);
      await seedConfirmedBooking(existing.user.id, gymClass.id);
    }
    const contenders = [];
    for (let index = 0; index < 10; index += 1) {
      contenders.push(await createMember(`contender-${index}`));
    }

    const results = await Promise.allSettled(
      contenders.map((member) =>
        createBookingForActor(
          member.session,
          { gymClassId: gymClass.id },
          crypto.randomUUID(),
        ),
      ),
    );
    expect(results.filter((item) => item.status === "fulfilled")).toHaveLength(3);
    const rejected = results.filter((item) => item.status === "rejected");
    expect(rejected).toHaveLength(7);
    for (const failure of rejected) {
      expect(failure).toMatchObject({
        reason: { status: 409, message: "Class is full" },
      });
    }

    const confirmed = await confirmedBookingsForClass(gymClass.id);
    expect(confirmed).toHaveLength(5);
    const view = await getClassForActor(contenders[0].session, gymClass.id);
    expect(view).toMatchObject({ bookedSeats: 5, availableSeats: 0 });
    expect(await getDb().select().from(bookingIdempotencyKeys)).toHaveLength(3);
  });

  it("keeps capacity safe during simultaneous booking and cancellation", async () => {
    const memberA = await createMember("member-a");
    const memberB = await createMember("member-b");

    for (let iteration = 0; iteration < 3; iteration += 1) {
      const gymClass = await createClass({
        name: `One Seat ${iteration}`,
        capacity: 1,
      });
      const booking = await seedConfirmedBooking(memberA.user.id, gymClass.id);

      const [cancelResult, bookingResult] = await Promise.allSettled([
        cancelBookingForActor(memberA.session, booking.id),
        createBookingForActor(
          memberB.session,
          { gymClassId: gymClass.id },
          crypto.randomUUID(),
        ),
      ]);

      expect(cancelResult).toMatchObject({
        status: "fulfilled",
        value: { id: booking.id, status: "CANCELLED" },
      });
      const confirmed = await confirmedBookingsForClass(gymClass.id);
      if (bookingResult.status === "fulfilled") {
        expect(confirmed).toHaveLength(1);
        expect(confirmed[0]?.memberId).toBe(memberB.user.id);
      } else {
        expect(bookingResult.reason).toMatchObject({
          status: 409,
          message: "Class is full",
        });
        expect(confirmed).toHaveLength(0);
      }
      const view = await getClassForActor(memberB.session, gymClass.id);
      expect(view.availableSeats).toBe(1 - confirmed.length);
    }
  });

  it("rolls back the transaction cleanly when booking fails and does not consume the key", async () => {
    const existingMember = await createMember("existing");
    const member = await createMember("member");
    const gymClass = await createClass({ capacity: 1 });
    const existingBooking = await seedConfirmedBooking(
      existingMember.user.id,
      gymClass.id,
    );
    const key = crypto.randomUUID();

    await expect(
      createBookingForActor(
        member.session,
        { gymClassId: gymClass.id },
        key,
      ),
    ).rejects.toMatchObject({ status: 409, message: "Class is full" });
    expect(
      await getDb()
        .select()
        .from(bookingIdempotencyKeys)
        .where(eq(bookingIdempotencyKeys.key, key)),
    ).toHaveLength(0);
    expect(await confirmedBookingsForClass(gymClass.id)).toHaveLength(1);

    await cancelBookingForActor(existingMember.session, existingBooking.id);
    const retried = await createBookingForActor(
      member.session,
      { gymClassId: gymClass.id },
      key,
    );
    expect(retried.memberId).toBe(member.user.id);
    expect(retried.status).toBe("CONFIRMED");
    const stored = await getDb()
      .select()
      .from(bookingIdempotencyKeys)
      .where(eq(bookingIdempotencyKeys.key, key));
    expect(stored).toHaveLength(1);
    expect(stored[0]?.bookingId).toBe(retried.id);
  });
});
