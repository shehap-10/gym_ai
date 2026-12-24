import { z } from "zod";

const roleValues = ["ADMIN", "STAFF", "TRAINER", "MEMBER"] as const;

export const ROLE = {
  ADMIN: roleValues[0],
  STAFF: roleValues[1],
  TRAINER: roleValues[2],
  MEMBER: roleValues[3],
} as const;

export const ROLES = roleValues;
export type Role = (typeof roleValues)[number];
export const roleSchema = z.enum(roleValues);
