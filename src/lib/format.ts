import type { EffectiveMembershipStatus } from "./membership";

const DAY_MS = 24 * 60 * 60 * 1000;

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

const dayHeadingFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "long",
  month: "short",
  day: "numeric",
});

const weekdayShortFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
});

const monthShortFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
});

const dayNumberFormatter = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
});

export function formatWeekdayShort(value: Date | string): string {
  return weekdayShortFormatter.format(toDate(value));
}

export function formatMonthShort(value: Date | string): string {
  return monthShortFormatter.format(toDate(value));
}

export function formatDayNumber(value: Date | string): string {
  return dayNumberFormatter.format(toDate(value));
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(value: Date | string): string {
  return dateFormatter.format(toDate(value));
}

export function formatShortDate(value: Date | string): string {
  return shortDateFormatter.format(toDate(value));
}

export function formatTime(value: Date | string): string {
  return timeFormatter.format(toDate(value));
}

export function formatTimeRange(start: Date | string, end: Date | string): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

export function formatDateTime(value: Date | string): string {
  const date = toDate(value);
  return `${dateFormatter.format(date)} · ${timeFormatter.format(date)}`;
}

export function formatDayHeading(value: Date | string, now = new Date()): string {
  const date = toDate(value);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((target.getTime() - start.getTime()) / DAY_MS);
  if (diffDays === 0) return `Today · ${shortDateFormatter.format(date)}`;
  if (diffDays === 1) return `Tomorrow · ${shortDateFormatter.format(date)}`;
  return dayHeadingFormatter.format(date);
}

export function formatMemberName(email: string): string {
  const local = email.split("@")[0] ?? email;
  const words = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return words.length > 0 ? words.join(" ") : email;
}

export function getInitials(email: string): string {
  const name = formatMemberName(email);
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]!.charAt(0)}${parts[1]!.charAt(0)}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function formatRole(role: string): string {
  if (role === "ADMIN") return "Admin";
  if (role === "STAFF") return "Staff";
  if (role === "MEMBER") return "Member";
  return role;
}

export function formatMembershipStatus(status: EffectiveMembershipStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active";
    case "UPCOMING":
      return "Upcoming";
    case "SUSPENDED":
      return "Suspended";
    case "EXPIRED":
      return "Expired";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case "CONFIRMED":
      return "Confirmed";
    case "CANCELLED":
      return "Cancelled";
    case "ATTENDED":
      return "Attended";
    case "SCHEDULED":
      return "Scheduled";
    case "COMPLETED":
      return "Completed";
    default:
      return status.charAt(0) + status.slice(1).toLowerCase();
  }
}

export function daysUntil(value: Date | string, now = new Date()): number {
  return Math.ceil((toDate(value).getTime() - now.getTime()) / DAY_MS);
}

export function formatExpiry(value: Date | string, now = new Date()): string {
  const days = daysUntil(value, now);
  if (days < 0) {
    const overdue = Math.abs(days);
    return `Ended ${overdue} ${overdue === 1 ? "day" : "days"} ago`;
  }
  if (days === 0) return "Ends today";
  if (days === 1) return "Ends tomorrow";
  return `Ends in ${days} days`;
}

export function formatMembershipTiming(
  status: EffectiveMembershipStatus,
  membership: { startsAt: Date | string; endsAt: Date | string },
  now = new Date(),
): string {
  switch (status) {
    case "ACTIVE":
      return formatExpiry(membership.endsAt, now);
    case "UPCOMING":
      return `Starts ${formatShortDate(membership.startsAt)}`;
    case "SUSPENDED":
      return "Suspended";
    case "CANCELLED":
      return "Cancelled";
    case "EXPIRED":
      return `Ended ${formatShortDate(membership.endsAt)}`;
  }
}

export function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatPersonName(
  fullName: string | null | undefined,
  email: string,
): string {
  if (fullName?.trim()) return fullName.trim();
  return formatMemberName(email);
}

export function formatCount(value: number, singular: string, plural?: string): string {
  return `${value} ${value === 1 ? singular : (plural ?? `${singular}s`)}`;
}
