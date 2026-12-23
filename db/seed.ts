import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db";
import {
  bookings,
  gymClasses,
  memberships,
  membershipPlans,
  users,
} from "@/server/db/schema";
import { hashPassword } from "@/server/auth/password";
import { ROLE } from "@/server/auth/roles";

type DemoConfig = {
  adminEmail: string;
  adminPassword: string;
  trainerEmail: string;
  trainerPassword: string;
  memberEmail: string;
  memberPassword: string;
};

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for demo seeding`);
  return value;
}

function demoConfig(): DemoConfig {
  return {
    adminEmail: requiredEnv("DEMO_ADMIN_EMAIL"),
    adminPassword: requiredEnv("DEMO_ADMIN_PASSWORD"),
    trainerEmail: requiredEnv("DEMO_TRAINER_EMAIL"),
    trainerPassword: requiredEnv("DEMO_TRAINER_PASSWORD"),
    memberEmail: requiredEnv("DEMO_MEMBER_EMAIL"),
    memberPassword: requiredEnv("DEMO_MEMBER_PASSWORD"),
  };
}

async function upsertDemoUser(
  config: DemoConfig,
  role: "ADMIN" | "TRAINER" | "MEMBER",
) {
  const email =
    role === "ADMIN"
      ? config.adminEmail
      : role === "TRAINER"
        ? config.trainerEmail
        : config.memberEmail;
  const password =
    role === "ADMIN"
      ? config.adminPassword
      : role === "TRAINER"
        ? config.trainerPassword
        : config.memberPassword;
  const fullName =
    role === "ADMIN"
      ? "Demo Administrator"
      : role === "TRAINER"
        ? "Demo Trainer"
        : "Demo Member";
  const passwordHash = await hashPassword(password);
  const [user] = await getDb()
    .insert(users)
    .values({
      email,
      passwordHash,
      role,
      fullName,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        passwordHash,
        role,
        fullName,
        isActive: true,
        deactivatedAt: null,
        updatedAt: new Date(),
      },
    })
    .returning();
  return user;
}

export async function seedDemoData(config = demoConfig()) {
  if (
    process.env.NODE_ENV !== "development" &&
    process.env.NODE_ENV !== "test"
  ) {
    throw new Error("Demo seeding is allowed only in development or test");
  }
  if (process.env.DEMO_SEED_ENABLED !== "true") {
    throw new Error("Set DEMO_SEED_ENABLED=true to seed demo data");
  }

  const db = getDb();
  const admin = await upsertDemoUser(config, ROLE.ADMIN);
  const trainer = await upsertDemoUser(config, ROLE.TRAINER);
  const member = await upsertDemoUser(config, ROLE.MEMBER);
  const now = new Date();

  const [plan] = await db
    .insert(membershipPlans)
    .values({
      name: "Demo Monthly",
      description: "Reusable development membership for the demo portals.",
      durationDays: 30,
      priceCents: 5000,
      benefits: ["Gym floor", "Group classes", "Gate access"],
      isActive: true,
    })
    .onConflictDoUpdate({
      target: membershipPlans.name,
      set: {
        description: "Reusable development membership for the demo portals.",
        durationDays: 30,
        priceCents: 5000,
        benefits: ["Gym floor", "Group classes", "Gate access"],
        isActive: true,
        updatedAt: now,
      },
    })
    .returning();

  const [activeMembership] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.memberId, member.id),
        eq(memberships.status, "ACTIVE"),
      ),
    )
    .limit(1);
  const membershipValues = {
    memberId: member.id,
    planId: plan.id,
    planName: plan.name,
    priceCents: plan.priceCents,
    status: "ACTIVE" as const,
    startsAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
    endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
  };
  const [membership] = activeMembership
    ? await db
        .update(memberships)
        .set({ ...membershipValues, updatedAt: now })
        .where(eq(memberships.id, activeMembership.id))
        .returning()
    : await db.insert(memberships).values(membershipValues).returning();

  const classSeeds = [
    {
      name: "Demo Strength",
      description: "A reusable upcoming strength class.",
      startsAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 3 * 60 * 60 * 1000),
      capacity: 12,
      status: "SCHEDULED" as const,
    },
    {
      name: "Demo Mobility",
      description: "A reusable completed mobility class.",
      startsAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() - 60 * 60 * 1000),
      capacity: 10,
      status: "COMPLETED" as const,
    },
  ];
  const seededClasses = [];
  for (const classSeed of classSeeds) {
    const [existing] = await db
      .select()
      .from(gymClasses)
      .where(
        and(
          eq(gymClasses.name, classSeed.name),
          eq(gymClasses.instructorId, trainer.id),
        ),
      )
      .limit(1);
    const [gymClass] = existing
      ? await db
          .update(gymClasses)
          .set({
            ...classSeed,
            instructorId: trainer.id,
            updatedAt: now,
          })
          .where(eq(gymClasses.id, existing.id))
          .returning()
      : await db
          .insert(gymClasses)
          .values({ ...classSeed, instructorId: trainer.id })
          .returning();
    seededClasses.push(gymClass);
  }

  const upcomingClass = seededClasses.find(
    (gymClass) => gymClass.name === "Demo Strength",
  );
  if (upcomingClass) {
    const [existingBooking] = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.memberId, member.id),
          eq(bookings.classId, upcomingClass.id),
          eq(bookings.status, "CONFIRMED"),
        ),
      )
      .limit(1);
    if (!existingBooking) {
      await db.insert(bookings).values({
        memberId: member.id,
        classId: upcomingClass.id,
        status: "CONFIRMED",
      });
    }
  }

  return {
    admin,
    trainer,
    member,
    plan,
    membership,
    classes: seededClasses,
  };
}

export async function main() {
  try {
    const result = await seedDemoData();
    console.log(
      `Seeded demo accounts: ${result.admin.email}, ${result.trainer.email}, ${result.member.email}`,
    );
  } finally {
    await closeDb();
  }
}

if (process.env.NODE_ENV !== "test") {
  void main();
}
