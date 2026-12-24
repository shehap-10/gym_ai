import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  CalendarIcon,
  MembershipIcon,
  TicketIcon,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CancelBookingButton } from "@/features/bookings/components/CancelBookingButton";
import { getClassActionState } from "@/features/classes/booking-state";
import { BookClassButton } from "@/features/classes/components/BookClassButton";
import { QrGateCard } from "@/features/portals/components/QrGateCard";
import { RenewMembershipButton } from "@/features/portals/components/RenewMembershipButton";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  formatShortDate,
  formatTimeRange,
} from "@/lib/format";
import {
  getEffectiveMembershipStatus,
  type EffectiveMembershipStatus,
} from "@/lib/membership";
import { createGateTokenForActor } from "@/server/access/gate";
import {
  listBookingDetailsForActor,
} from "@/server/access/bookings";
import {
  listAvailableClassesForActor,
} from "@/server/access/classes";
import {
  listMembershipDetailsForActor,
} from "@/server/access/memberships";
import { requirePageSession } from "@/server/auth/require-page-session";
import { ROLE } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Member portal",
};

export const instant = false;

function membershipDescription(status: EffectiveMembershipStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Your membership is active and class booking is available.";
    case "UPCOMING":
      return "Your membership starts on the date shown below.";
    case "SUSPENDED":
      return "Your membership is suspended. Contact the front desk.";
    case "CANCELLED":
      return "Your membership was cancelled. Renew to restore access.";
    case "EXPIRED":
      return "Your membership has expired. Renew to restore access.";
  }
}

export default async function MemberPortalPage() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== ROLE.MEMBER) redirect("/dashboard");

  const [memberships, bookings, availableClasses, gateToken] =
    await Promise.all([
      listMembershipDetailsForActor(session),
      listBookingDetailsForActor(session),
      listAvailableClassesForActor(session),
      createGateTokenForActor(session),
    ]);
  const now = new Date();
  const membership = memberships[0] ?? null;
  const membershipStatus = membership
    ? getEffectiveMembershipStatus(membership, now)
    : null;
  const hasActiveMembership = membershipStatus === "ACTIVE";
  const bookedClassIds = new Set(
    bookings
      .filter((booking) => booking.status === "CONFIRMED")
      .map((booking) => booking.classId),
  );
  const upcomingBookings = bookings.filter(
    (booking) =>
      booking.status === "CONFIRMED" &&
      booking.classStartsAt.getTime() > now.getTime(),
  );
  const history = bookings.filter(
    (booking) =>
      booking.status !== "CONFIRMED" ||
      booking.classStartsAt.getTime() <= now.getTime(),
  );

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Member portal"
        title="Your gym day"
        description="Membership, gate access, class bookings and renewal — in one focused dashboard."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <SectionCard
          title="Membership"
          description={
            membershipStatus
              ? membershipDescription(membershipStatus)
              : "No membership is attached to this account."
          }
          className="animate-fade-up"
        >
          {membership && membershipStatus ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a948f]">
                    Current plan
                  </p>
                  <h2 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#13201c]">
                    {membership.planName}
                  </h2>
                </div>
                <StatusBadge status={membershipStatus} />
              </div>
              <dl className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-[#fbfaf6] p-4">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                    Start
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#33413b]">
                    {formatDate(membership.startsAt)}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[#fbfaf6] p-4">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                    Expiration
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#33413b]">
                    {formatDate(membership.endsAt)}
                  </dd>
                </div>
                <div className="rounded-2xl bg-[#fbfaf6] p-4">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                    Renewal amount
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-[#33413b]">
                    {formatCurrency(membership.priceCents)}
                  </dd>
                </div>
              </dl>
              {membershipStatus !== "SUSPENDED" ? (
                <div className="rounded-2xl border border-[#d8e9b0] bg-[#f2f9e3] p-4">
                  <p className="text-xs leading-5 text-[#40591a]">
                    Stripe test-mode renewal creates a server-calculated
                    checkout. The membership extends only after a verified
                    webhook.
                  </p>
                  <div className="mt-3">
                    <RenewMembershipButton
                      planName={membership.planName}
                      amountCents={membership.priceCents}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              icon={<MembershipIcon className="h-6 w-6" />}
              title="No membership on file"
              description="Contact the front desk to attach an active plan."
            />
          )}
        </SectionCard>

        <QrGateCard
          initialToken={gateToken.token}
          initialExpiresAt={gateToken.expiresAt.toISOString()}
        />
      </div>

      <SectionCard
        title="Available classes"
        description={
          hasActiveMembership
            ? "Book a seat with live capacity."
            : "Browse the schedule. An active membership is required to book."
        }
      >
        {availableClasses.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-6 w-6" />}
            title="No upcoming classes"
            description="New sessions will appear here as soon as they are scheduled."
          />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {availableClasses.slice(0, 8).map((gymClass) => {
              const state = getClassActionState({
                alreadyBooked: bookedClassIds.has(gymClass.id),
                hasActiveMembership,
                availableSeats: gymClass.availableSeats,
              });
              return (
                <article
                  key={gymClass.id}
                  className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#13201c]">
                        {gymClass.name}
                      </h3>
                      <p className="mt-1 text-[11px] text-[#8a948f]">
                        {formatShortDate(gymClass.startsAt)} ·{" "}
                        {formatTimeRange(gymClass.startsAt, gymClass.endsAt)}
                      </p>
                    </div>
                    <Badge tone="neutral">
                      {gymClass.availableSeats}/{gymClass.capacity} seats
                    </Badge>
                  </div>
                  <div className="mt-4 flex justify-end">
                    {state.alreadyBooked ? (
                      <Badge tone="success" dot>
                        Booked
                      </Badge>
                    ) : (
                      <BookClassButton
                        classId={gymClass.id}
                        disabledReason={state.disabledReason}
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      <div className="grid gap-5 xl:grid-cols-2">
        <SectionCard
          title="Upcoming bookings"
          description="Confirmed classes on your calendar."
        >
          {upcomingBookings.length === 0 ? (
            <EmptyState
              icon={<TicketIcon className="h-6 w-6" />}
              title="No upcoming bookings"
              description="Choose an available class above to reserve a seat."
            />
          ) : (
            <ul className="space-y-3">
              {upcomingBookings.map((booking) => (
                <li
                  key={booking.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#13201c]">
                      {booking.className}
                    </p>
                    <p className="mt-1 text-[11px] text-[#8a948f]">
                      {formatShortDate(booking.classStartsAt)} ·{" "}
                      {formatTimeRange(
                        booking.classStartsAt,
                        booking.classEndsAt,
                      )}
                    </p>
                  </div>
                  <CancelBookingButton bookingId={booking.id} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Booking history"
          description="Past, cancelled and attended classes."
        >
          {history.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon className="h-6 w-6" />}
              title="No booking history"
              description="Completed and cancelled bookings will appear here."
            />
          ) : (
            <ul className="space-y-2">
              {history.slice(0, 8).map((booking) => (
                <li
                  key={booking.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#13201c]">
                      {booking.className}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#8a948f]">
                      {formatDateTime(booking.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={booking.status} />
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
