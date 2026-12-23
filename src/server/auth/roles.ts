import { z } from "zod";

const roleValues = ["ADMIN", "STAFF", "MEMBER"] as const;

export const ROLE = {
  ADMIN: roleValues[0],
  STAFF: roleValues[1],
  MEMBER: roleValues[2],
} as const;

export const ROLES = roleValues;
export type Role = (typeof roleValues)[number];
export const roleSchema = z.enum(roleValues);
