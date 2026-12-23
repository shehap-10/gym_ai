import "server-only";
import {
  PERMISSIONS,
  requirePermission,
} from "@/server/auth/permissions";
import type { Session } from "@/server/auth/session";

export async function requireGate(): Promise<Session> {
  return requirePermission(PERMISSIONS.GATE_VALIDATE);
}
