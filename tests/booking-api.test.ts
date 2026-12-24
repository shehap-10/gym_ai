import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE as cancelBookingRoute,
  GET as getBookingRoute,
} from "@/app/api/bookings/[bookingId]/route";
import {
  GET as listBookingsRoute,
  POST as createBookingRoute,
} from "@/app/api/bookings/route";
import { GET as getClassRoute } from "@/app/api/classes/[classId]/route";
import { GET as listClassesRoute } from "@/app/api/classes/route";
import { ROLE, type Role } from "@/server/auth/roles";
import { createSessionForUser } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import { bookings, gymClasses, memberships } from "@/server/db/schema";
import { errorResponse } from "@/server/http/errors";
import { createTestUser, resetDb } from "./helpers/db";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, connection: async () => {} };
});

vi.mock("next/headers", async () => {
  const { cookieJar } = await import("./helpers/cookie-jar");
  return {
    cookies: async () => ({
      get: (name: string) =>
        name === "gym_session" && cookieJar.value
          ? { name, value: cookieJar.value }
          : undefined,
      set: (
        name: string,
        value: string,
        options?: Record<string, unknown>,
      ) => cookieJar.set(name, value, options),
    }),
  };
});

import { cookieJar } from "./helpers/cookie-jar";

const HOUR = 60 * 60 * 1000;

async function authenticate(userId: string) {
  const { token } = await createSessionForUser(userId);
  cookieJar.value = token;
}

async function createMember(label: string, role?: Role) {
  const user = await createTestUser({
    email: `${label}-${crypto.randomUUID()}@example.com`,
    role,
  });
  if (role === ROLE.MEMBER || role === undefined) {
    const now = Date.now();
    await getDb().insert(memberships).values({
      memberId: user.id,
      planName: "Monthly",
      startsAt: new Date(now - HOUR),
      endsAt: new Date(now + 30 * 24 * HOUR),
    });
  }
  return user;
}

async function createClass(capacity = 2, name = "Yoga") {
  const now = Date.now();
  const [gymClass] = await getDb()
    .insert(gymClasses)
    .values({
      name,
      startsAt: new Date(now + HOUR),
      endsAt: new Date(now + 2 * HOUR),
      capacity,
    })
    .returning();
  return gymClass;
}

describe("class and booking API routes", () => {
  beforeEach(async () => {
    await resetDb();
    cookieJar.reset();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("requires authentication and same-origin checks for mutations", async () => {
    const member = await createMember("member");
    const gymClass = await createClass();
    const bookingId = crypto.randomUUID();

    const classesResponse = await listClassesRoute();
    expect(classesResponse.status).toBe(401);
    expect(await classesResponse.json()).toEqual({
      error: "Authentication required",
    });

    const bookingsResponse = await listBookingsRoute();
    expect(bookingsResponse.status).toBe(401);

    const unauthenticatedCreate = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      }),
    );
    expect(unauthenticatedCreate.status).toBe(401);

    const missingOrigin = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      }),
    );
    expect(missingOrigin.status).toBe(403);

    await authenticate(member.id);
    const crossSiteCreate = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://evil.example",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      }),
    );
    expect(crossSiteCreate.status).toBe(403);

    const crossSiteCancel = await cancelBookingRoute(
      new Request(`http://localhost/api/bookings/${bookingId}`, {
        method: "DELETE",
        headers: { origin: "http://evil.example" },
      }),
      { params: Promise.resolve({ bookingId }) },
    );
    expect(crossSiteCancel.status).toBe(403);
    expect(await getDb().select().from(bookings)).toHaveLength(0);
  });

  it("lets a member view classes, create idempotently, view and cancel own bookings", async () => {
    const member = await createMember("member");
    const other = await createMember("other");
    const gymClass = await createClass(2, "Evening Yoga");
    await authenticate(member.id);

    const classesResponse = await listClassesRoute();
    expect(classesResponse.status).toBe(200);
    const classesBody = await classesResponse.json();
    expect(classesBody.classes).toHaveLength(1);
    expect(classesBody.classes[0]).toMatchObject({
      id: gymClass.id,
      capacity: 2,
      bookedSeats: 0,
      availableSeats: 2,
    });

    const classResponse = await getClassRoute(
      new Request(`http://localhost/api/classes/${gymClass.id}`),
      { params: Promise.resolve({ classId: gymClass.id }) },
    );
    expect(classResponse.status).toBe(200);
    expect((await classResponse.json()).class).toMatchObject({
      id: gymClass.id,
      availableSeats: 2,
    });
    const missingClass = await getClassRoute(
      new Request("http://localhost/api/classes/not-a-uuid"),
      { params: Promise.resolve({ classId: "not-a-uuid" }) },
    );
    expect(missingClass.status).toBe(404);

    const missingKey = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      }),
    );
    expect(missingKey.status).toBe(400);

    const injectedMember = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          gymClassId: gymClass.id,
          memberId: other.id,
        }),
      }),
    );
    expect(injectedMember.status).toBe(400);

    const malformed = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: "{not-json",
      }),
    );
    expect(malformed.status).toBe(400);

    const invalidClass = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ gymClassId: "not-a-uuid" }),
      }),
    );
    expect(invalidClass.status).toBe(400);

    const key = crypto.randomUUID();
    const createRequest = () =>
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": key,
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      });

    const createdResponse = await createBookingRoute(createRequest());
    expect(createdResponse.status).toBe(201);
    const createdBody = await createdResponse.json();
    expect(createdBody.booking).toMatchObject({
      memberId: member.id,
      classId: gymClass.id,
      status: "CONFIRMED",
    });
    expect(JSON.stringify(createdBody)).not.toContain(member.passwordHash);

    const retryResponse = await createBookingRoute(createRequest());
    expect(retryResponse.status).toBe(201);
    expect((await retryResponse.json()).booking.id).toBe(createdBody.booking.id);
    expect(await getDb().select().from(bookings)).toHaveLength(1);

    const ownBookingsResponse = await listBookingsRoute();
    expect(ownBookingsResponse.status).toBe(200);
    const ownBookings = (await ownBookingsResponse.json()).bookings;
    expect(ownBookings).toHaveLength(1);
    expect(ownBookings[0].id).toBe(createdBody.booking.id);

    const getResponse = await getBookingRoute(
      new Request(`http://localhost/api/bookings/${createdBody.booking.id}`),
      { params: Promise.resolve({ bookingId: createdBody.booking.id }) },
    );
    expect(getResponse.status).toBe(200);
    expect((await getResponse.json()).booking.id).toBe(createdBody.booking.id);

    await authenticate(other.id);
    const otherGet = await getBookingRoute(
      new Request(`http://localhost/api/bookings/${createdBody.booking.id}`),
      { params: Promise.resolve({ bookingId: createdBody.booking.id }) },
    );
    expect(otherGet.status).toBe(404);
    const otherCancel = await cancelBookingRoute(
      new Request(
        `http://localhost/api/bookings/${createdBody.booking.id}`,
        { method: "DELETE", headers: { origin: "http://localhost" } },
      ),
      { params: Promise.resolve({ bookingId: createdBody.booking.id }) },
    );
    expect(otherCancel.status).toBe(404);

    await authenticate(member.id);
    const cancelResponse = await cancelBookingRoute(
      new Request(
        `http://localhost/api/bookings/${createdBody.booking.id}`,
        { method: "DELETE", headers: { origin: "http://localhost" } },
      ),
      { params: Promise.resolve({ bookingId: createdBody.booking.id }) },
    );
    expect(cancelResponse.status).toBe(200);
    const cancelledBody = await cancelResponse.json();
    expect(cancelledBody.booking).toMatchObject({
      id: createdBody.booking.id,
      status: "CANCELLED",
    });
    expect(cancelledBody.booking.cancelledAt).toBeTruthy();

    const [stored] = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.id, createdBody.booking.id));
    expect(stored?.status).toBe("CANCELLED");
  });

  it("lets staff read and cancel any booking but prevents member-only creation", async () => {
    const member = await createMember("member");
    const staff = await createMember("staff", ROLE.STAFF);
    const gymClass = await createClass();
    const [booking] = await getDb()
      .insert(bookings)
      .values({ memberId: member.id, classId: gymClass.id })
      .returning();
    await authenticate(staff.id);

    const listResponse = await listBookingsRoute();
    expect(listResponse.status).toBe(200);
    expect((await listResponse.json()).bookings).toHaveLength(1);

    const createResponse = await createBookingRoute(
      new Request("http://localhost/api/bookings", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({ gymClassId: gymClass.id }),
      }),
    );
    expect(createResponse.status).toBe(403);

    const cancelResponse = await cancelBookingRoute(
      new Request(`http://localhost/api/bookings/${booking.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost" },
      }),
      { params: Promise.resolve({ bookingId: booking.id }) },
    );
    expect(cancelResponse.status).toBe(200);
    expect((await cancelResponse.json()).booking.status).toBe("CANCELLED");
  });

  it("does not expose sensitive database errors", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      const dbError = Object.assign(
        new Error('duplicate key value violates unique constraint "users_email_unique"'),
        {
          code: "23505",
          detail: "Key (email)=(secret@example.com) already exists.",
        },
      );
      const response = errorResponse(dbError);
      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body).toEqual({ error: "Internal server error" });
      expect(JSON.stringify(body)).not.toContain("duplicate key");
      expect(JSON.stringify(body)).not.toContain("secret@example.com");
      expect(consoleError).toHaveBeenCalledTimes(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});
