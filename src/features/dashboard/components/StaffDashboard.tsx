import Link from "next/link";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  MembershipIcon,
  SparklesIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/icons";
import { ActivityBars } from "@/components/charts/ActivityBars";
import { MembershipDonut } from "@/components/charts/MembershipDonut";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { SeatMeter } from "@/components/ui/SeatMeter";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import type { StaffDashboardData } from "@/features/dashboard/queries";
import {
  formatDayNumber,
  formatExpiry,
  formatMemberName,
  formatMonthShort,
  formatShortDate,
  formatTimeRange,
  formatWeekdayShort,
} from "@/lib/format";

export function StaffDashboard({ data }: { data: StaffDashboardData }) {
  const today = new Date();

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Club overview"
        title="Your club at a glance"
        description="Live membership, class and booking numbers — no spreadsheets, no guesswork."
        actions={
          <>
            <Link
              href="/classes"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Class schedule
            </Link>
            <Link
              href="/bookings"
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              All bookings
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total members"
          value={data.stats.totalMembers}
          hint="Member accounts registered at the club"
          icon={<UsersIcon className="h-5 w-5" />}
          className="animate-fade-up"
        />
        <StatCard
          label="Active memberships"
          value={data.stats.activeMemberships}
          hint="Plans active and in date right now"
          icon={<MembershipIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Upcoming bookings"
          value={data.stats.upcomingBookings}
          hint="Confirmed seats on future classes"
          icon={<TicketIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-2"
        />
        <StatCard
          label="Open classes"
          value={data.stats.upcomingClasses}
          hint="Scheduled classes still ahead"
          icon={<CalendarIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-3"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <SectionCard
            title="Booking activity"
            description="Bookings created across the club over the last seven days."
            action={
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f5e3] px-2.5 py-1 text-[11px] font-semibold text-[#4d6718]">
                <SparklesIcon className="h-3.5 w-3.5" />
                Last 7 days
              </span>
            }
            className="animate-fade-up"
          >
            <ActivityBars points={data.bookingActivity} />
          </SectionCard>

          <SectionCard
            title="Upcoming classes"
            description="The next sessions on the club calendar."
            action={
              <Link
                href="/classes"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
              >
                View schedule
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            }
            bodyClassName="px-5 pb-5 pt-4 sm:px-6 sm:pb-6"
            className="animate-fade-up stagger-1"
          >
            {data.upcomingClasses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d9d7cd] bg-[#faf9f4] px-5 py-8 text-center">
                <CalendarIcon className="mx-auto h-6 w-6 text-[#8a948f]" />
                <p className="mt-2 text-sm font-semibold text-[#13201c]">
                  No upcoming classes
                </p>
                <p className="mt-1 text-xs text-[#7b8781]">
                  Scheduled classes will appear here as soon as they&apos;re on
                  the calendar.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.upcomingClasses.map((gymClass) => (
                  <div
                    key={gymClass.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-3.5 transition hover:border-[#dcdacf] sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-3 sm:w-44 sm:shrink-0">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-white shadow-[inset_0_0_0_1px_rgba(19,32,28,0.06)]">
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#8a948f]">
                          {formatMonthShort(gymClass.startsAt)}
                        </span>
                        <span className="text-base font-bold leading-none text-[#13201c]">
                          {formatDayNumber(gymClass.startsAt)}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#13201c]">
                          {gymClass.name}
                        </p>
                        <p className="text-[11px] text-[#8a948f]">
                          {formatWeekdayShort(gymClass.startsAt)} ·{" "}
                          {formatTimeRange(gymClass.startsAt, gymClass.endsAt)}
                        </p>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <SeatMeter
                        bookedSeats={gymClass.bookedSeats}
                        capacity={gymClass.capacity}
                        availableSeats={gymClass.availableSeats}
                        compact
                      />
                    </div>
                    <Link
                      href="/classes"
                      aria-label={`Open ${gymClass.name} on the class schedule`}
                      className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#e4e2d9] bg-white text-[#4e5b55] transition hover:border-[#13201c] hover:text-[#13201c] sm:flex"
                    >
                      <ArrowRightIcon className="h-4 w-4" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        <div className="space-y-5">
          <SectionCard
            title="Membership mix"
            description="Plan status across every membership record."
            action={
              <Link
                href="/memberships"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
              >
                Details
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            }
            className="animate-fade-up stagger-2"
          >
            <MembershipDonut
              active={data.membershipMix.active}
              expired={data.membershipMix.expired}
              cancelled={data.membershipMix.cancelled}
              total={data.membershipMix.total}
            />
          </SectionCard>

          <SectionCard
            title="Recent bookings"
            description="Latest reservations made by members."
            action={
              <Link
                href="/bookings"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818] transition hover:text-[#13201c]"
              >
                View all
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            }
            bodyClassName="px-5 pb-5 pt-3 sm:px-6 sm:pb-6"
            className="animate-fade-up stagger-3"
          >
            {data.recentBookings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d9d7cd] bg-[#faf9f4] px-5 py-7 text-center">
                <TicketIcon className="mx-auto h-6 w-6 text-[#8a948f]" />
                <p className="mt-2 text-sm font-semibold text-[#13201c]">
                  No bookings yet
                </p>
                <p className="mt-1 text-xs text-[#7b8781]">
                  Member bookings will show up here in real time.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#f0eee7]">
                {data.recentBookings.map((booking) => (
                  <li
                    key={booking.id}
                    className="flex items-center gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <Avatar
                      name={booking.memberEmail}
                      size="sm"
                      className="ring-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-[#13201c]">
                        {formatMemberName(booking.memberEmail)}
                      </p>
                      <p className="truncate text-[11px] text-[#8a948f]">
                        {booking.className} ·{" "}
                        {formatShortDate(booking.classStartsAt)}
                      </p>
                    </div>
                    <StatusBadge status={booking.status} />
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard
            title="Expiring soon"
            description="Active memberships ending in the next 14 days."
            className="animate-fade-up stagger-4"
          >
            {data.expiringMemberships.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl bg-[#f4f8e9] px-4 py-3.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#5c7a1c]">
                  <CheckCircleIcon className="h-4.5 w-4.5" />
                </span>
                <p className="text-xs leading-5 text-[#4d5b54]">
                  Nothing expiring in the next two weeks. Every active plan has
                  breathing room.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {data.expiringMemberships.map((membership) => (
                  <li key={membership.id}>
                    <Link
                      href={`/members/${membership.memberId}`}
                      className="flex items-center gap-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-3.5 py-3 transition hover:border-[#dcdacf] hover:bg-white"
                    >
                      <Avatar
                        name={membership.memberEmail}
                        size="sm"
                        className="ring-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[#13201c]">
                          {formatMemberName(membership.memberEmail)}
                        </p>
                        <p className="text-[11px] text-[#8a948f]">
                          {membership.planName} ·{" "}
                          {formatShortDate(membership.endsAt)}
                        </p>
                      </div>
                      <Badge tone="warning" dot>
                        {formatExpiry(membership.endsAt, today)}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
