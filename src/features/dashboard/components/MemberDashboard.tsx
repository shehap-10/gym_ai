import Link from "next/link";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  ClockIcon,
  MembershipIcon,
  SparklesIcon,
  TicketIcon,
} from "@/components/icons";
import { BookClassButton } from "@/features/classes/components/BookClassButton";
import { getClassActionState } from "@/features/classes/booking-state";
import { CancelBookingButton } from "@/features/bookings/components/CancelBookingButton";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SeatMeter } from "@/components/ui/SeatMeter";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import type { MemberDashboardData } from "@/features/dashboard/queries";
import {
  formatDate,
  formatDayNumber,
  formatMemberName,
  formatMonthShort,
  formatShortDate,
  formatTimeRange,
  formatWeekdayShort,
} from "@/lib/format";

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function MemberDashboard({
  data,
}: {
  data: MemberDashboardData;
}) {
  const today = new Date();
  const firstName = formatMemberName(data.profile.email).split(/\s+/)[0] ?? "there";
  const hasActiveMembership = data.membershipStatus === "ACTIVE";
  const membership = data.membership;
  const bookedClassIds = new Set(
    data.upcomingBookings
      .filter((booking) => booking.status === "CONFIRMED")
      .map((booking) => booking.classId),
  );

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Member workspace"
        title={`${greetingFor(today)}, ${firstName}`}
        description="Your membership, upcoming classes and next visit — all in one calm place."
        actions={
          <>
            <Link
              href="/bookings"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              My bookings
            </Link>
            <Link
              href="/classes"
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              Book a class
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section className="hero-grain relative overflow-hidden rounded-[30px] p-6 text-white shadow-[0_30px_60px_-40px_rgba(19,32,28,0.9)] sm:p-8">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -right-8 -top-12 h-48 w-48 rounded-full border border-[#c7f464]/25"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 right-16 h-56 w-56 rounded-full bg-[#c7f464]/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
              <MembershipIcon className="h-3.5 w-3.5 text-[#c7f464]" />
              Your membership
            </span>
            {data.membershipStatus ? (
              <StatusBadge status={data.membershipStatus} />
            ) : (
              <Badge tone="dark">Not set up</Badge>
            )}
          </div>

          <div className="relative mt-7 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-md">
              {membership ? (
                <>
                  <h2 className="text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-[36px]">
                    {membership.planName}{" "}
                    <span className="font-serif font-normal italic text-[#c7f464]">
                      membership
                    </span>
                  </h2>
                  {data.membershipStatus === "ACTIVE" ? (
                    <p className="mt-3 text-sm leading-6 text-white/65">
                      You&apos;re all set until{" "}
                      <span className="font-semibold text-white">
                        {formatDate(membership.endsAt)}
                      </span>
                      .{" "}
                      {data.daysRemaining !== null
                        ? `${data.daysRemaining} ${data.daysRemaining === 1 ? "day" : "days"} remaining.`
                        : null}
                    </p>
                  ) : data.membershipStatus === "UPCOMING" ? (
                    <p className="mt-3 text-sm leading-6 text-white/65">
                      Your plan begins on{" "}
                      <span className="font-semibold text-white">
                        {formatDate(membership.startsAt)}
                      </span>
                      . Class booking unlocks once it starts.
                    </p>
                  ) : data.membershipStatus === "CANCELLED" ? (
                    <p className="mt-3 text-sm leading-6 text-white/65">
                      This plan was cancelled. Speak with the front desk to
                      reactivate or choose a new plan.
                    </p>
                  ) : (
                    <p className="mt-3 text-sm leading-6 text-white/65">
                      This plan ended on{" "}
                      <span className="font-semibold text-white">
                        {formatDate(membership.endsAt)}
                      </span>
                      . Renew at the front desk to start booking classes again.
                    </p>
                  )}
                  <div className="mt-6 flex flex-wrap items-center gap-2.5 text-xs text-white/55">
                    <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5">
                      Started {formatShortDate(membership.startsAt)}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5">
                      Ends {formatShortDate(membership.endsAt)}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-[36px]">
                    No membership{" "}
                    <span className="font-serif font-normal italic text-[#c7f464]">
                      on file.
                    </span>
                  </h2>
                  <p className="mt-3 max-w-sm text-sm leading-6 text-white/65">
                    Ask the front desk to activate a plan for your account.
                    Once your membership is live, you can book classes right
                    from this workspace.
                  </p>
                </>
              )}
            </div>

            {membership && data.membershipStatus === "ACTIVE" ? (
              <div className="flex shrink-0 items-center gap-4">
                <ProgressRing
                  value={data.membershipRemainingPercent}
                  size={112}
                  strokeWidth={9}
                  label={`${data.membershipRemainingPercent}% of membership remaining`}
                  className="text-[#c7f464]"
                >
                  <span className="flex flex-col items-center text-white">
                    <span className="text-xl font-semibold tabular-nums leading-none">
                      {data.daysRemaining ?? 0}
                    </span>
                    <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                      days left
                    </span>
                  </span>
                </ProgressRing>
              </div>
            ) : null}
          </div>

          <div className="relative mt-7 flex flex-wrap gap-2.5">
            <Link
              href="/classes"
              className={buttonClassName({ variant: "lime", size: "sm" })}
            >
              Explore classes
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
            <Link
              href="/memberships"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-4 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white"
            >
              Membership details
            </Link>
          </div>
        </section>

        <SectionCard
          title="Next class"
          description="Your nearest confirmed booking."
          action={
            data.nextBooking ? (
              <Link
                href="/bookings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
              >
                All bookings
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            ) : undefined
          }
          className="animate-fade-up"
        >
          {data.nextBooking ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-start gap-4 rounded-[22px] bg-[#fbfaf6] p-4 ring-1 ring-inset ring-[#eeece5]">
                <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-[#13201c] text-white">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#c7f464]">
                    {formatMonthShort(data.nextBooking.classStartsAt)}
                  </span>
                  <span className="text-2xl font-semibold leading-none tracking-tight">
                    {formatDayNumber(data.nextBooking.classStartsAt)}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a948f]">
                    {formatWeekdayShort(data.nextBooking.classStartsAt)} ·{" "}
                    {formatTimeRange(
                      data.nextBooking.classStartsAt,
                      data.nextBooking.classEndsAt,
                    )}
                  </p>
                  <h3 className="mt-1 truncate text-lg font-semibold tracking-[-0.02em] text-[#13201c]">
                    {data.nextBooking.className}
                  </h3>
                  <div className="mt-2 flex items-center gap-2">
                    <StatusBadge status={data.nextBooking.status} />
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8a948f]">
                      <ClockIcon className="h-3.5 w-3.5" />
                      {formatShortDate(data.nextBooking.classStartsAt)}
                    </span>
                  </div>
                </div>
              </div>
              <p className="px-1 text-xs leading-5 text-[#7b8781]">
                Arrive 10 minutes early and bring your water bottle. Need to
                change plans?{" "}
                <Link
                  href="/bookings"
                  className="font-semibold text-[#4f6818] underline-offset-2 hover:underline"
                >
                  Manage your booking
                </Link>
                .
              </p>
            </div>
          ) : (
            <EmptyState
              icon={<CalendarIcon className="h-6 w-6" />}
              title="No upcoming class booked"
              description="Browse the schedule and reserve a seat — live availability is shown on every class."
              action={
                <Link
                  href="/classes"
                  className={buttonClassName({ variant: "primary", size: "sm" })}
                >
                  Browse classes
                  <ArrowRightIcon className="h-4 w-4" />
                </Link>
              }
            />
          )}
        </SectionCard>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Upcoming bookings"
          value={data.upcomingBookings.length}
          hint="Confirmed seats on future classes"
          icon={<TicketIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up"
        />
        <StatCard
          label="Total bookings"
          value={data.totalBookings}
          hint="Every class you've ever reserved"
          icon={<SparklesIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Open classes"
          value={data.availableClassesCount}
          hint="Scheduled sessions you can view now"
          icon={<CalendarIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-2"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <SectionCard
          title="Your upcoming bookings"
          description="Seats you've reserved on the calendar."
          action={
            <Link
              href="/bookings"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
            >
              View all
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </Link>
          }
          className="animate-fade-up"
        >
          {data.upcomingBookings.length === 0 ? (
            <EmptyState
              icon={<TicketIcon className="h-6 w-6" />}
              title="Nothing booked yet"
              description="Your upcoming classes will live here, ready to review or cancel."
              action={
                <Link
                  href="/classes"
                  className={buttonClassName({ variant: "secondary", size: "sm" })}
                >
                  Find a class
                </Link>
              }
            />
          ) : (
            <ul className="space-y-3">
              {data.upcomingBookings.slice(0, 4).map((booking) => (
                <li
                  key={booking.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-white shadow-[inset_0_0_0_1px_rgba(19,32,28,0.06)]">
                      <span className="text-[9px] font-bold uppercase tracking-wider text-[#8a948f]">
                        {formatMonthShort(booking.classStartsAt)}
                      </span>
                      <span className="text-base font-bold leading-none text-[#13201c]">
                        {formatDayNumber(booking.classStartsAt)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#13201c]">
                        {booking.className}
                      </p>
                      <p className="text-[11px] text-[#8a948f]">
                        {formatTimeRange(
                          booking.classStartsAt,
                          booking.classEndsAt,
                        )}{" "}
                        · {formatShortDate(booking.classStartsAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end">
                    <StatusBadge status={booking.status} />
                    <CancelBookingButton bookingId={booking.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Open classes"
          description="The next sessions on the schedule."
          action={
            <Link
              href="/classes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
            >
              Full schedule
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            </Link>
          }
          className="animate-fade-up stagger-1"
        >
          {!hasActiveMembership ? (
            <div className="mb-3 flex items-start gap-3 rounded-2xl border border-[#f0e2c4] bg-[#fffaf0] px-4 py-3 text-xs leading-5 text-[#7a5a17]">
              <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                An active membership is required to book a class. You can still
                browse the schedule until your plan is active.
              </p>
            </div>
          ) : null}
          {data.availableClasses.length === 0 ? (
            <EmptyState
              icon={<CalendarIcon className="h-6 w-6" />}
              title="The schedule is quiet"
              description="New classes will appear here as soon as they're scheduled."
            />
          ) : (
            <div className="space-y-3">
              {data.availableClasses.slice(0, 4).map((gymClass) => {
                const state = getClassActionState({
                  alreadyBooked: bookedClassIds.has(gymClass.id),
                  hasActiveMembership,
                  availableSeats: gymClass.availableSeats,
                });
                const instructorName = gymClass.instructorEmail
                  ? formatMemberName(gymClass.instructorEmail)
                  : "Forma team";
                return (
                  <div
                    key={gymClass.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-white shadow-[inset_0_0_0_1px_rgba(19,32,28,0.06)]">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#8a948f]">
                          {formatMonthShort(gymClass.startsAt)}
                        </span>
                        <span className="text-base font-bold leading-none text-[#13201c]">
                          {formatDayNumber(gymClass.startsAt)}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#13201c]">
                          {gymClass.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8a948f]">
                          {formatWeekdayShort(gymClass.startsAt)} ·{" "}
                          {formatTimeRange(
                            gymClass.startsAt,
                            gymClass.endsAt,
                          )}{" "}
                          · with {instructorName}
                        </p>
                        <SeatMeter
                          bookedSeats={gymClass.bookedSeats}
                          capacity={gymClass.capacity}
                          availableSeats={gymClass.availableSeats}
                          compact
                          className="mt-2 max-w-[230px]"
                        />
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center pl-[60px] sm:justify-end sm:pl-0">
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
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
