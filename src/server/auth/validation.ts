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

export const updateMembershipStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "EXPIRED", "CANCELLED"]),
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

export const memberSearchSchema = z.string().trim().max(100);

export const membershipStatusFilterSchema = z.enum([
  "ALL",
  "ACTIVE",
  "EXPIRED",
  "CANCELLED",
]);

export const bookingStatusFilterSchema = z.enum([
  "ALL",
  "CONFIRMED",
  "CANCELLED",
  "ATTENDED",
]);
