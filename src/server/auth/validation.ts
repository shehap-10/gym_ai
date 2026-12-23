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
