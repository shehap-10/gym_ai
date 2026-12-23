import { relations, sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { ROLE, ROLES } from "../auth/roles";

export const userRole = pgEnum("user_role", ROLES);
export const membershipStatus = pgEnum("membership_status", [
  "ACTIVE",
  "EXPIRED",
  "CANCELLED",
]);
export const gymClassStatus = pgEnum("gym_class_status", [
  "SCHEDULED",
  "CANCELLED",
  "COMPLETED",
]);
export const bookingStatus = pgEnum("booking_status", [
  "CONFIRMED",
  "CANCELLED",
  "ATTENDED",
]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull().default(ROLE.MEMBER),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("sessions_user_id_expires_at_idx").on(t.userId, t.expiresAt),
    index("sessions_expires_at_idx").on(t.expiresAt),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    planName: text("plan_name").notNull(),
    status: membershipStatus("status").notNull().default("ACTIVE"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("memberships_date_range_check", sql`${t.endsAt} > ${t.startsAt}`),
    uniqueIndex("memberships_one_active_per_member_idx")
      .on(t.memberId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("memberships_member_status_ends_at_idx").on(
      t.memberId,
      t.status,
      t.endsAt,
    ),
    index("memberships_status_ends_at_idx").on(t.status, t.endsAt),
  ],
);

export const gymClasses = pgTable(
  "gym_classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    instructorId: uuid("instructor_id").references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    capacity: integer("capacity").notNull(),
    status: gymClassStatus("status").notNull().default("SCHEDULED"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("gym_classes_date_range_check", sql`${t.endsAt} > ${t.startsAt}`),
    check("gym_classes_capacity_check", sql`${t.capacity} > 0`),
    index("gym_classes_instructor_id_idx").on(t.instructorId),
    index("gym_classes_status_starts_at_idx").on(t.status, t.startsAt),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    classId: uuid("class_id")
      .notNull()
      .references(() => gymClasses.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    status: bookingStatus("status").notNull().default("CONFIRMED"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("bookings_active_member_class_idx")
      .on(t.memberId, t.classId)
      .where(sql`${t.status} = 'CONFIRMED'`),
    index("bookings_member_status_created_at_idx").on(
      t.memberId,
      t.status,
      t.createdAt,
    ),
    index("bookings_class_status_idx").on(t.classId, t.status),
  ],
);

export const bookingIdempotencyKeys = pgTable(
  "booking_idempotency_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    operation: text("operation").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    bookingId: uuid("booking_id").references(() => bookings.id, {
      onDelete: "cascade",
      onUpdate: "cascade",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    unique("booking_idempotency_keys_member_operation_key_unique").on(
      t.memberId,
      t.operation,
      t.key,
    ),
    uniqueIndex("booking_idempotency_keys_booking_id_idx").on(t.bookingId),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(sessions),
  memberships: many(memberships),
  bookings: many(bookings),
  instructedClasses: many(gymClasses),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  member: one(users, {
    fields: [memberships.memberId],
    references: [users.id],
  }),
}));

export const gymClassesRelations = relations(gymClasses, ({ one, many }) => ({
  instructor: one(users, {
    fields: [gymClasses.instructorId],
    references: [users.id],
  }),
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  member: one(users, {
    fields: [bookings.memberId],
    references: [users.id],
  }),
  gymClass: one(gymClasses, {
    fields: [bookings.classId],
    references: [gymClasses.id],
  }),
}));

export const bookingIdempotencyKeysRelations = relations(
  bookingIdempotencyKeys,
  ({ one }) => ({
    member: one(users, {
      fields: [bookingIdempotencyKeys.memberId],
      references: [users.id],
    }),
    booking: one(bookings, {
      fields: [bookingIdempotencyKeys.bookingId],
      references: [bookings.id],
    }),
  }),
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Membership = typeof memberships.$inferSelect;
export type GymClass = typeof gymClasses.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type BookingIdempotencyKey = typeof bookingIdempotencyKeys.$inferSelect;
export type SessionRecord = typeof sessions.$inferSelect;
