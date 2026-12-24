export type EffectiveMembershipStatus =
  | "ACTIVE"
  | "UPCOMING"
  | "SUSPENDED"
  | "EXPIRED"
  | "CANCELLED";

export function getEffectiveMembershipStatus(
  membership: {
    status: "ACTIVE" | "SUSPENDED" | "EXPIRED" | "CANCELLED";
    startsAt: Date;
    endsAt: Date;
  },
  now = new Date(),
): EffectiveMembershipStatus {
  if (membership.status === "CANCELLED") return "CANCELLED";
  if (membership.status === "SUSPENDED") return "SUSPENDED";
  if (membership.status === "EXPIRED") return "EXPIRED";
  if (membership.endsAt.getTime() <= now.getTime()) return "EXPIRED";
  if (membership.startsAt.getTime() > now.getTime()) return "UPCOMING";
  return "ACTIVE";
}
