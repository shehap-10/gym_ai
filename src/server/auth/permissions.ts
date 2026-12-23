import { ROLE, type Role } from "./roles";
import { AuthError, getSession, type Session } from "./session";

export const PERMISSIONS = {
  USERS_MANAGE: "users:manage",
  MEMBERS_CREATE: "members:create",
  MEMBERS_MANAGE: "members:manage",
  MEMBERSHIPS_READ_ANY: "memberships:read:any",
  MEMBERSHIPS_READ_OWN: "memberships:read:own",
  MEMBERSHIPS_MANAGE: "memberships:manage",
  BOOKINGS_READ_ANY: "bookings:read:any",
  BOOKINGS_READ_OWN: "bookings:read:own",
  BOOKINGS_CREATE_OWN: "bookings:create:own",
  BOOKINGS_CANCEL_OWN: "bookings:cancel:own",
  BOOKINGS_MANAGE: "bookings:manage",
  CLASSES_MANAGE: "classes:manage",
  REPORTS_READ: "reports:read",
  AUDIT_READ: "audit:read",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

// Explicit least-privilege matrix. Never treat ADMIN or STAFF as implicit wildcards.
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  [ROLE.ADMIN]: [
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.MEMBERS_CREATE,
    PERMISSIONS.MEMBERS_MANAGE,
    PERMISSIONS.MEMBERSHIPS_READ_ANY,
    PERMISSIONS.MEMBERSHIPS_MANAGE,
    PERMISSIONS.BOOKINGS_READ_ANY,
    PERMISSIONS.BOOKINGS_MANAGE,
    PERMISSIONS.CLASSES_MANAGE,
    PERMISSIONS.REPORTS_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  [ROLE.STAFF]: [
    PERMISSIONS.MEMBERS_CREATE,
    PERMISSIONS.MEMBERSHIPS_READ_ANY,
    PERMISSIONS.BOOKINGS_READ_ANY,
    PERMISSIONS.BOOKINGS_MANAGE,
    PERMISSIONS.CLASSES_MANAGE,
  ],
  [ROLE.MEMBER]: [
    PERMISSIONS.MEMBERSHIPS_READ_OWN,
    PERMISSIONS.BOOKINGS_READ_OWN,
    PERMISSIONS.BOOKINGS_CREATE_OWN,
    PERMISSIONS.BOOKINGS_CANCEL_OWN,
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function assertPermission(
  session: Session,
  permission: Permission,
): void {
  if (!hasPermission(session.role, permission)) {
    throw new AuthError(403, "Forbidden");
  }
}

export async function requirePermission(
  ...permissions: Permission[]
): Promise<Session> {
  if (permissions.length === 0) {
    throw new Error("requirePermission requires at least one permission");
  }
  const session = await getSession();
  if (!session) throw new AuthError(401, "Authentication required");
  for (const permission of permissions) {
    assertPermission(session, permission);
  }
  return session;
}
