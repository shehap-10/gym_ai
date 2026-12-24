import "server-only";
import { auditLogs, type AuditLog } from "@/server/db/schema";
import type { Session } from "@/server/auth/session";

type AuditExecutor = {
  insert: (table: typeof auditLogs) => {
    values: (value: Omit<AuditLog, "id" | "createdAt">) => PromiseLike<unknown>;
  };
};

export type AuditEntry = {
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
};

// Pass the active transaction so the audit row commits atomically with the change.
export async function recordAuditLog(
  executor: AuditExecutor,
  actor: Session,
  entry: AuditEntry,
): Promise<void> {
  await executor.insert(auditLogs).values({
    actorId: actor.userId,
    actorRole: actor.role,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    metadata: entry.metadata ?? {},
  });
}
