import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email());

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const uuidSchema = z.uuid();

export const fullNameSchema = z.string().trim().min(2).max(100);

export const phoneSchema = z
  .string()
  .trim()
  .max(30)
  .regex(/^[0-9+().\-\s]*$/, "Invalid phone number")
  .nullable()
  .optional();

export const passwordSchema = z.string().min(8).max(128);

const isoDateTimeSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const updateMembershipStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED", "EXPIRED", "CANCELLED"]),
  })
  .strict();

export const createBookingSchema = z
  .object({
    gymClassId: uuidSchema,
  })
  .strict();

export const idempotencyKeySchema = z
  .string()
  .min(1)
  .max(255)
  .regex(/^[\x21-\x7E]+$/, "Invalid Idempotency-Key");

export const renewalConfirmationSchema = z
  .object({ confirmed: z.literal(true) })
  .strict();

export const memberSearchSchema = z.string().trim().max(100);

export const membershipStatusFilterSchema = z.enum([
  "ALL",
  "ACTIVE",
  "SUSPENDED",
  "EXPIRED",
  "CANCELLED",
]);

export const bookingStatusFilterSchema = z.enum([
  "ALL",
  "CONFIRMED",
  "CANCELLED",
  "ATTENDED",
]);

export const createMemberSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: fullNameSchema,
    phone: phoneSchema,
  })
  .strict();

export const updateMemberSchema = z
  .object({
    email: emailSchema.optional(),
    fullName: fullNameSchema,
    phone: phoneSchema,
  })
  .strict();

export const memberActiveSchema = z.object({ active: z.boolean() }).strict();

export const updateOwnProfileSchema = z
  .object({
    fullName: fullNameSchema,
    phone: phoneSchema,
  })
  .strict();

export const staffRoleSchema = z.enum(["ADMIN", "STAFF", "TRAINER"]);

export const createStaffSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    fullName: fullNameSchema,
    phone: phoneSchema,
    role: staffRoleSchema,
  })
  .strict();

export const updateStaffSchema = z
  .object({
    fullName: fullNameSchema,
    phone: phoneSchema,
    role: staffRoleSchema,
  })
  .strict();

export const staffActiveSchema = z.object({ active: z.boolean() }).strict();

const planNameSchema = z.string().trim().min(2).max(100);
const planDescriptionSchema = z.string().trim().max(2000);
const planDurationSchema = z.number().int().min(1).max(3650);
const planPriceSchema = z.number().int().min(0).max(100_000_000);
const planBenefitsSchema = z
  .array(z.string().trim().min(1).max(200))
  .max(20);

export const createMembershipPlanSchema = z
  .object({
    name: planNameSchema,
    description: planDescriptionSchema.default(""),
    durationDays: planDurationSchema,
    priceCents: planPriceSchema,
    benefits: planBenefitsSchema.default([]),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateMembershipPlanSchema = z
  .object({
    name: planNameSchema.optional(),
    description: planDescriptionSchema.optional(),
    durationDays: planDurationSchema.optional(),
    priceCents: planPriceSchema.optional(),
    benefits: planBenefitsSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one plan field is required",
  });

export const assignMembershipSchema = z
  .object({
    memberId: uuidSchema,
    planId: uuidSchema,
    startsAt: isoDateTimeSchema.optional(),
  })
  .strict();

export const membershipActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("activate") }).strict(),
  z.object({ action: z.literal("suspend") }).strict(),
  z.object({ action: z.literal("expire") }).strict(),
  z.object({ action: z.literal("cancel") }).strict(),
  z
    .object({
      action: z.literal("renew"),
      planId: uuidSchema.optional(),
    })
    .strict(),
]);

const classNameSchema = z.string().trim().min(2).max(120);
const classDescriptionSchema = z.string().trim().max(2000);
const classStartsAtSchema = isoDateTimeSchema;
const classDurationSchema = z.number().int().min(15).max(600);
const classCapacitySchema = z.number().int().min(1).max(500);

export const createClassSchema = z
  .object({
    name: classNameSchema,
    description: classDescriptionSchema.default(""),
    instructorId: uuidSchema.nullable().default(null),
    startsAt: classStartsAtSchema,
    durationMinutes: classDurationSchema,
    capacity: classCapacitySchema,
    repeatWeeks: z.number().int().min(0).max(12).default(0),
  })
  .strict();

export const updateClassSchema = z
  .object({
    name: classNameSchema,
    description: classDescriptionSchema.default(""),
    instructorId: uuidSchema.nullable().default(null),
    startsAt: classStartsAtSchema,
    durationMinutes: classDurationSchema,
    capacity: classCapacitySchema,
  })
  .strict();

export const bookingActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check-in") }).strict(),
  z
    .object({
      action: z.literal("reschedule"),
      gymClassId: uuidSchema,
    })
    .strict(),
]);
