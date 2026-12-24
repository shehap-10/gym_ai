import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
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
  "SUSPENDED",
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
export const paymentAttemptStatus = pgEnum("payment_attempt_status", [
  "PENDING",
  "SUCCEEDED",
  "FAILED",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: userRole("role").notNull().default(ROLE.MEMBER),
    fullName: text("full_name"),
    phone: text("phone"),
    isActive: boolean("is_active").notNull().default(true),
    deactivatedAt: timestamp("deactivated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index("users_role_is_active_idx").on(t.role, t.isActive)],
);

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

export const membershipPlans = pgTable(
  "membership_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    description: text("description").notNull().default(""),
    durationDays: integer("duration_days").notNull(),
    priceCents: integer("price_cents").notNull().default(0),
    benefits: jsonb("benefits").$type<string[]>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check(
      "membership_plans_duration_check",
      sql`${t.durationDays} > 0 AND ${t.durationDays} <= 3650`,
    ),
    check("membership_plans_price_check", sql`${t.priceCents} >= 0`),
    index("membership_plans_active_name_idx").on(t.isActive, t.name),
  ],
);

export const memberships = pgTable(
  "memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    planId: uuid("plan_id").references(() => membershipPlans.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    planName: text("plan_name").notNull(),
    priceCents: integer("price_cents").notNull().default(0),
    status: membershipStatus("status").notNull().default("ACTIVE"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    renewedAt: timestamp("renewed_at", { withTimezone: true }),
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
    check("memberships_price_check", sql`${t.priceCents} >= 0`),
    uniqueIndex("memberships_one_active_per_member_idx")
      .on(t.memberId)
      .where(sql`${t.status} = 'ACTIVE'`),
    index("memberships_member_status_ends_at_idx").on(
      t.memberId,
      t.status,
      t.endsAt,
    ),
    index("memberships_status_ends_at_idx").on(t.status, t.endsAt),
    index("memberships_plan_id_idx").on(t.planId),
  ],
);

export const gymClasses = pgTable(
  "gym_classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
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

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
    actorRole: userRole("actor_role").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: uuid("entity_id"),
    summary: text("summary").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("audit_logs_created_at_idx").on(t.createdAt),
    index("audit_logs_actor_id_idx").on(t.actorId),
    index("audit_logs_entity_type_entity_id_idx").on(t.entityType, t.entityId),
  ],
);

export const gateCheckIns = pgTable(
  "gate_check_ins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    gateActorId: uuid("gate_actor_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    membershipStatus: membershipStatus("membership_status").notNull(),
    planName: text("plan_name").notNull(),
    checkedInAt: timestamp("checked_in_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("gate_check_ins_member_checked_in_at_idx").on(
      t.memberId,
      t.checkedInAt,
    ),
  ],
);

export const paymentAttempts = pgTable(
  "payment_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    memberId: uuid("member_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade", onUpdate: "cascade" }),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => memberships.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => membershipPlans.id, {
        onDelete: "restrict",
        onUpdate: "cascade",
      }),
    planName: text("plan_name").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("usd"),
    durationDays: integer("duration_days").notNull(),
    renewalStartsAt: timestamp("renewal_starts_at", {
      withTimezone: true,
    }).notNull(),
    renewalEndsAt: timestamp("renewal_ends_at", {
      withTimezone: true,
    }).notNull(),
    status: paymentAttemptStatus("status").notNull().default("PENDING"),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    stripeCheckoutSessionId: text("stripe_checkout_session_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    checkoutUrl: text("checkout_url"),
    failureReason: text("failure_reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check("payment_attempts_amount_check", sql`${t.amountCents} >= 0`),
    check(
      "payment_attempts_duration_check",
      sql`${t.durationDays} > 0`,
    ),
    check(
      "payment_attempts_date_range_check",
      sql`${t.renewalEndsAt} > ${t.renewalStartsAt}`,
    ),
    unique("payment_attempts_member_idempotency_key_unique").on(
      t.memberId,
      t.idempotencyKey,
    ),
    uniqueIndex("payment_attempts_stripe_checkout_session_id_unique").on(
      t.stripeCheckoutSessionId,
    ),
    uniqueIndex("payment_attempts_stripe_payment_intent_id_unique").on(
      t.stripePaymentIntentId,
    ),
    index("payment_attempts_status_created_at_idx").on(
      t.status,
      t.createdAt,
    ),
  ],
);

export const stripeWebhookEvents = pgTable(
  "stripe_webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stripeEventId: text("stripe_event_id").notNull().unique(),
    eventType: text("event_type").notNull(),
    paymentAttemptId: uuid("payment_attempt_id").references(
      () => paymentAttempts.id,
      { onDelete: "set null", onUpdate: "cascade" },
    ),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("stripe_webhook_events_payment_attempt_id_idx").on(
      t.paymentAttemptId,
    ),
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

export const membershipPlansRelations = relations(
  membershipPlans,
  ({ many }) => ({
    memberships: many(memberships),
  }),
);

export const membershipsRelations = relations(memberships, ({ one }) => ({
  member: one(users, {
    fields: [memberships.memberId],
    references: [users.id],
  }),
  plan: one(membershipPlans, {
    fields: [memberships.planId],
    references: [membershipPlans.id],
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

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, {
    fields: [auditLogs.actorId],
    references: [users.id],
  }),
}));

export const gateCheckInsRelations = relations(gateCheckIns, ({ one }) => ({
  member: one(users, {
    fields: [gateCheckIns.memberId],
    references: [users.id],
  }),
  gateActor: one(users, {
    fields: [gateCheckIns.gateActorId],
    references: [users.id],
  }),
}));

export const paymentAttemptsRelations = relations(
  paymentAttempts,
  ({ one, many }) => ({
    member: one(users, {
      fields: [paymentAttempts.memberId],
      references: [users.id],
    }),
    membership: one(memberships, {
      fields: [paymentAttempts.membershipId],
      references: [memberships.id],
    }),
    plan: one(membershipPlans, {
      fields: [paymentAttempts.planId],
      references: [membershipPlans.id],
    }),
    webhookEvents: many(stripeWebhookEvents),
  }),
);

export const stripeWebhookEventsRelations = relations(
  stripeWebhookEvents,
  ({ one }) => ({
    paymentAttempt: one(paymentAttempts, {
      fields: [stripeWebhookEvents.paymentAttemptId],
      references: [paymentAttempts.id],
    }),
  }),
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type MembershipPlan = typeof membershipPlans.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type GymClass = typeof gymClasses.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type BookingIdempotencyKey = typeof bookingIdempotencyKeys.$inferSelect;
export type SessionRecord = typeof sessions.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type GateCheckIn = typeof gateCheckIns.$inferSelect;
export type PaymentAttempt = typeof paymentAttempts.$inferSelect;
export type StripeWebhookEvent = typeof stripeWebhookEvents.$inferSelect;
