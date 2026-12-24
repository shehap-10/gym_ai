import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedDemoData } from "../db/seed";
import { ROLE } from "@/server/auth/roles";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  users,
} from "@/server/db/schema";
import { resetDb } from "./helpers/db";

const demoConfig = {
  adminEmail: "admin@demo.local",
  adminPassword: "Demo-Admin-123!",
  trainerEmail: "trainer@demo.local",
  trainerPassword: "Demo-Trainer-123!",
  memberEmail: "member@demo.local",
  memberPassword: "Demo-Member-123!",
};

describe("demo seed", () => {
  beforeEach(async () => {
    await resetDb();
    process.env.DEMO_SEED_ENABLED = "true";
  });

  afterAll(async () => {
    await closeDb();
  });

  it("is idempotent and creates one reusable account per demo role", async () => {
    await seedDemoData(demoConfig);
    await seedDemoData(demoConfig);

    const allUsers = await getDb().select().from(users);
    expect(allUsers).toHaveLength(3);
    expect(new Set(allUsers.map((user) => user.role))).toEqual(
      new Set([ROLE.ADMIN, ROLE.TRAINER, ROLE.MEMBER]),
    );
    expect(
      allUsers.filter((user) => user.email === demoConfig.memberEmail),
    ).toHaveLength(1);

    const [member] = allUsers.filter(
      (user) => user.role === ROLE.MEMBER,
    );
    const [activeMembership] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.memberId, member.id));
    expect(activeMembership.status).toBe("ACTIVE");

    const seededClasses = await getDb().select().from(gymClasses);
    expect(seededClasses).toHaveLength(2);
    const [memberBooking] = await getDb()
      .select()
      .from(bookings)
      .where(eq(bookings.memberId, member.id));
    expect(memberBooking.classId).toBe(
      seededClasses.find((gymClass) => gymClass.name === "Demo Strength")?.id,
    );
  });
});
