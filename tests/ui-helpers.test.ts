import { describe, expect, it } from "vitest";
import { buttonClassName } from "@/components/ui/button-styles";
import { getClassActionState } from "@/features/classes/booking-state";
import {
  formatCount,
  formatExpiry,
  formatMemberName,
  formatMembershipTiming,
  formatRole,
  formatStatusLabel,
  getInitials,
} from "@/lib/format";
import { getEffectiveMembershipStatus } from "@/lib/membership";

describe("membership status helpers", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  it("derives effective status from stored status and date window", () => {
    const base = {
      startsAt: new Date("2026-06-01T00:00:00.000Z"),
      endsAt: new Date("2026-07-01T00:00:00.000Z"),
    };
    expect(
      getEffectiveMembershipStatus({ ...base, status: "ACTIVE" }, now),
    ).toBe("ACTIVE");
    expect(
      getEffectiveMembershipStatus({ ...base, status: "ACTIVE" }, new Date("2026-07-01T00:00:00.000Z")),
    ).toBe("EXPIRED");
    expect(
      getEffectiveMembershipStatus(
        { ...base, status: "ACTIVE", startsAt: new Date("2026-06-20T00:00:00.000Z") },
        now,
      ),
    ).toBe("UPCOMING");
    expect(
      getEffectiveMembershipStatus({ ...base, status: "EXPIRED" }, now),
    ).toBe("EXPIRED");
    expect(
      getEffectiveMembershipStatus({ ...base, status: "CANCELLED" }, now),
    ).toBe("CANCELLED");
  });
});

describe("class action state helper", () => {
  it("prioritises booked state, then capacity, then membership", () => {
    expect(
      getClassActionState({
        alreadyBooked: true,
        hasActiveMembership: false,
        availableSeats: 0,
      }),
    ).toEqual({ alreadyBooked: true, disabledReason: null });
    expect(
      getClassActionState({
        alreadyBooked: false,
        hasActiveMembership: true,
        availableSeats: 0,
      }),
    ).toEqual({ alreadyBooked: false, disabledReason: "Class full" });
    expect(
      getClassActionState({
        alreadyBooked: false,
        hasActiveMembership: false,
        availableSeats: 3,
      }),
    ).toEqual({ alreadyBooked: false, disabledReason: "Membership required" });
    expect(
      getClassActionState({
        alreadyBooked: false,
        hasActiveMembership: true,
        availableSeats: 1,
      }),
    ).toEqual({ alreadyBooked: false, disabledReason: null });
  });

});

describe("button style helper", () => {
  it("uses semantic variants and a consistent focus treatment", () => {
    const primary = buttonClassName({ variant: "primary" });
    const danger = buttonClassName({ variant: "danger" });

    expect(primary).toContain("bg-ink");
    expect(primary).toContain("focus-visible:ring-lime");
    expect(danger).toContain("text-danger");
    expect(danger).toContain("border-danger-line");
  });

  it("supports icon-sized controls", () => {
    expect(buttonClassName({ size: "icon" })).toContain("h-10 w-10 p-0");
  });
});

describe("display formatting helpers", () => {
  it("formats member names and initials from emails", () => {
    expect(formatMemberName("jane.doe@club.com")).toBe("Jane Doe");
    expect(formatMemberName("sam@club.com")).toBe("Sam");
    expect(getInitials("jane.doe@club.com")).toBe("JD");
    expect(getInitials("sam@club.com")).toBe("SA");
    expect(formatRole("ADMIN")).toBe("Admin");
    expect(formatStatusLabel("ATTENDED")).toBe("Attended");
    expect(formatCount(1, "day")).toBe("1 day");
    expect(formatCount(3, "day")).toBe("3 days");
  });

  it("formats membership timing per effective status", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");
    const window = {
      startsAt: new Date("2026-06-01T12:00:00.000Z"),
      endsAt: new Date("2026-06-20T12:00:00.000Z"),
    };
    expect(formatMembershipTiming("ACTIVE", window, now)).toBe(
      "Ends in 5 days",
    );
    expect(formatMembershipTiming("UPCOMING", window, now)).toBe("Starts Jun 1");
    expect(formatMembershipTiming("EXPIRED", window, now)).toBe("Ended Jun 20");
    expect(formatMembershipTiming("CANCELLED", window, now)).toBe("Cancelled");
  });

  it("formats expiry relative to now across boundaries", () => {
    const now = new Date("2026-06-15T12:00:00.000Z");
    expect(formatExpiry("2026-06-15T12:00:00.000Z", now)).toBe("Ends today");
    expect(formatExpiry("2026-06-16T12:00:00.000Z", now)).toBe(
      "Ends tomorrow",
    );
    expect(formatExpiry("2026-06-20T12:00:00.000Z", now)).toBe(
      "Ends in 5 days",
    );
    expect(formatExpiry("2026-06-14T12:00:00.000Z", now)).toBe(
      "Ended 1 day ago",
    );
    expect(formatExpiry("2026-06-10T12:00:00.000Z", now)).toBe(
      "Ended 5 days ago",
    );
  });
});
