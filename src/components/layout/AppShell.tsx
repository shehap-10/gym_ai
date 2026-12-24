"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  CalendarIcon,
  CloseIcon,
  DashboardIcon,
  LogoutIcon,
  LogoMark,
  MembershipIcon,
  MenuIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { buttonClassName } from "@/components/ui/button-styles";
import { cn } from "@/lib/cn";
import { formatRole } from "@/lib/format";

export type NavItem = {
  href: string;
  label: string;
  icon:
    | "dashboard"
    | "members"
    | "memberships"
    | "classes"
    | "bookings"
    | "staff"
    | "profile";
  hint?: string;
};

type ShellUser = {
  email: string;
  role: string;
};

const iconMap = {
  dashboard: DashboardIcon,
  members: UsersIcon,
  memberships: MembershipIcon,
  classes: CalendarIcon,
  bookings: TicketIcon,
  staff: UsersIcon,
  profile: DashboardIcon,
};

function NavLinks({
  items,
  onNavigate,
}: {
  items: NavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="space-y-1.5">
      {items.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
        const Icon = iconMap[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm font-medium transition-all duration-200",
              active
                ? "bg-[#c7f464] text-[#13201c] shadow-[0_12px_25px_-14px_rgba(199,244,100,0.75)]"
                : "text-white/60 hover:bg-white/[0.06] hover:text-white",
            )}
          >
            <Icon
              className={cn(
                "h-[19px] w-[19px] transition-transform duration-200",
                active ? "text-[#13201c]" : "group-hover:scale-105",
              )}
            />
            <span className="flex-1">{item.label}</span>
            {item.hint ? (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                  active
                    ? "bg-[#13201c]/10 text-[#2c4216]"
                    : "bg-white/[0.07] text-white/45",
                )}
              >
                {item.hint}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function UserCard({
  user,
  onLogout,
  loggingOut,
  error,
}: {
  user: ShellUser;
  onLogout: () => void;
  loggingOut: boolean;
  error: string | null;
}) {
  return (
    <div className="rounded-[22px] border border-white/10 bg-white/[0.05] p-3.5">
      <div className="flex items-center gap-3">
        <Avatar name={user.email} size="md" className="ring-white/15" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-white">
            {user.email}
          </p>
          <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-white/40">
            {formatRole(user.role)}
          </p>
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[11px] text-[#ffb4a2]">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-semibold text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-60"
      >
        {loggingOut ? (
          <span
            className="animate-spin-slow h-3.5 w-3.5 rounded-full border-2 border-white/25 border-t-white"
            aria-hidden="true"
          />
        ) : (
          <LogoutIcon className="h-4 w-4" />
        )}
        {loggingOut ? "Signing out…" : "Sign out"}
      </button>
    </div>
  );
}

export function AppShell({
  user,
  navItems,
  todayLabel,
  children,
}: {
  user: ShellUser;
  navItems: NavItem[];
  todayLabel: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  const activeItem =
    navItems.find(
      (item) =>
        pathname === item.href ||
        (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)),
    ) ?? navItems[0];

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Logout failed");
      router.replace("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
      setLogoutError("Couldn't sign out. Please try again.");
    }
  }

  const sidebarContent = (
    <div className="hero-grain flex h-full flex-col overflow-y-auto px-5 py-6">
      <div className="flex items-center justify-between px-1">
        <Link
          href="/dashboard"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2.5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#c7f464] text-[#13201c]">
            <LogoMark className="h-6 w-6" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[20px] font-bold tracking-[-0.045em] text-white">
              forma
            </span>
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">
              Club OS
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white lg:hidden"
        >
          <CloseIcon className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-8 rounded-[22px] border border-white/10 bg-white/[0.05] px-4 py-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <span className="pulse-dot h-2 w-2 rounded-full bg-[#c7f464]" />
          Club workspace
        </div>
        <p className="mt-1 text-[11px] leading-5 text-white/45">
          Memberships, classes &amp; bookings
        </p>
      </div>

      <div className="mt-8">
        <p className="mb-3 px-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">
          Workspace
        </p>
        <NavLinks items={navItems} onNavigate={() => setMobileOpen(false)} />
      </div>

      <div className="mt-8 rounded-[22px] border border-[#c7f464]/15 bg-[#c7f464]/[0.07] p-4">
        <p className="font-serif text-xl italic leading-tight text-[#c7f464]">
          Move well,
          <br />
          lead better.
        </p>
        <p className="mt-2 text-[11px] leading-5 text-white/45">
          A calmer front desk starts with clear, live numbers.
        </p>
      </div>

      <div className="mt-auto pt-8">
        <UserCard
          user={user}
          onLogout={handleLogout}
          loggingOut={loggingOut}
          error={logoutError}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-[#13201c] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileOpen(false)}
            className="animate-fade-in absolute inset-0 bg-[#0b1411]/55 backdrop-blur-sm"
          />
          <div className="animate-fade-in relative h-full w-[290px] max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-[#e7e5dc]/80 bg-[#f6f5ef]/85 backdrop-blur-xl">
          <div className="flex h-[68px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 xl:px-10">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className={buttonClassName({
                  variant: "secondary",
                  size: "icon",
                  className: "shadow-sm lg:hidden",
                })}
              >
                <MenuIcon className="h-5 w-5" />
              </button>
              <div className="flex items-center gap-2.5">
                <span className="hidden text-xs font-medium text-[#8a948f] sm:inline">
                  Forma Club
                </span>
                <span
                  className="hidden h-1 w-1 rounded-full bg-[#c9c6bb] sm:inline"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold tracking-tight text-[#13201c]">
                  {activeItem?.label ?? "Workspace"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Badge tone="brand" className="hidden sm:inline-flex">
                {formatRole(user.role)} view
              </Badge>
              <span className="rounded-full border border-[#e4e2d9] bg-white/80 px-3 py-1.5 text-xs font-medium text-[#5f6c66]">
                {todayLabel}
              </span>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-7 sm:px-6 sm:py-8 lg:px-8 xl:px-10 xl:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
