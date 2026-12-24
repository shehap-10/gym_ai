import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import { getCurrentUserProfile } from "@/server/access/profile";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { ROLE } from "@/server/auth/roles";
import { getSession } from "@/server/auth/session";

// Every workspace screen depends on the live session and database state.
export const instant = false;

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login");

  const profile = await getCurrentUserProfile(session);
  const navItems: NavItem[] = [{ href: "/dashboard", label: "Dashboard", icon: "dashboard" }];
  if (session.role === ROLE.MEMBER) {
    navItems.push({ href: "/member", label: "Member portal", icon: "dashboard" });
  }
  if (session.role === ROLE.TRAINER) {
    navItems.push({ href: "/trainer", label: "Trainer portal", icon: "dashboard" });
  }
  if (session.role === ROLE.ADMIN) {
    navItems.push({ href: "/admin", label: "Admin & gate", icon: "dashboard" });
  }
  if (hasPermission(session.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    navItems.push({ href: "/members", label: "Members", icon: "members" });
  }
  if (hasPermission(session.role, PERMISSIONS.USERS_MANAGE)) {
    navItems.push({ href: "/staff", label: "Staff", icon: "staff" });
  }
  navItems.push(
    { href: "/memberships", label: "Memberships", icon: "memberships" },
    { href: "/classes", label: "Classes", icon: "classes" },
    { href: "/bookings", label: "Bookings", icon: "bookings" },
    { href: "/profile", label: "Profile", icon: "profile" },
  );

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  return (
    <AppShell
      user={{ email: profile.email, role: profile.role }}
      navItems={navItems}
      todayLabel={todayLabel}
    >
      {children}
    </AppShell>
  );
}
