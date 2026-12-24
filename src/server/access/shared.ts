import "server-only";
import { AuthError } from "@/server/auth/session";
import { uuidSchema } from "@/server/auth/validation";

export function normalizePhone(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function parseResourceId(id: string, label: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new AuthError(404, `${label} not found`);
  return parsed.data;
}

export function assertActor(actor: { userId?: string } | null | undefined): void {
  if (!actor?.userId) throw new AuthError(401, "Authentication required");
}
