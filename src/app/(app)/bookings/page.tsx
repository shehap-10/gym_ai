import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  CloseIcon,
  SearchIcon,
  TicketIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import { CancelBookingButton } from "@/features/bookings/components/CancelBookingButton";
import {
  CheckInButton,
  RescheduleBookingForm,
} from "@/features/operations/components/BookingForms";
import { listBookingDetailsForActor } from "@/server/access/bookings";
import { listAvailableClassesForActor } from "@/server/access/classes";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import {
  bookingStatusFilterSchema,
  memberSearchSchema,
} from "@/server/auth/validation";
import {
  formatDateTime,
  formatMemberName,
  formatShortDate,
  formatTimeRange,
} from "@/lib/format";

export const metadata: Metadata = {
  title: "Bookings",
};

export const instant = false;

export default async function BookingsPage(props: PageProps<"/bookings">) {
  await connection();
  const session = await requirePageSession();
  const params = await props.searchParams;

  const statusParam = bookingStatusFilterSchema.safeParse(params.status);
  const statusFilter = statusParam.success ? statusParam.data : "ALL";
  const searchParam = memberSearchSchema.safeParse(params.q ?? "");
  const query = searchParam.success ? searchParam.data : "";

  const canManage = hasPermission(session.role, PERMISSIONS.BOOKINGS_MANAGE);
  const canBook = hasPermission(session.role, PERMISSIONS.BOOKINGS_CREATE_OWN);
  const [bookings, availableClasses] = await Promise.all([
    listBookingDetailsForActor(session),
    canManage
      ? listAvailableClassesForActor(session)
      : Promise.resolve([]),
  ]);
  const now = new Date();

  const upcomingCount = bookings.filter(
    (booking) =>
      booking.status === "CONFIRMED" &&
      booking.classStartsAt.getTime() > now.getTime(),
  ).length;
  const confirmedCount = bookings.filter(
    (booking) => booking.status === "CONFIRMED",
  ).length;
  const cancelledCount = bookings.filter(
    (booking) => booking.status === "CANCELLED",
  ).length;
  const attendedCount = bookings.filter(
    (booking) => booking.status === "ATTENDED",
  ).length;

  const normalizedQuery = query.toLowerCase();
  const filtered = bookings.filter((booking) => {
    if (statusFilter !== "ALL" && booking.status !== statusFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      booking.memberEmail.toLowerCase().includes(normalizedQuery) ||
      booking.className.toLowerCase().includes(normalizedQuery)
    );
  });

  const tabs = [
    {
      href: query ? `/bookings?q=${encodeURIComponent(query)}` : "/bookings",
      label: "All",
      count: bookings.length,
      active: statusFilter === "ALL",
    },
    {
      href: `/bookings?status=CONFIRMED${query ? `&q=${encodeURIComponent(query)}` : ""}`,
      label: "Confirmed",
      count: confirmedCount,
      active: statusFilter === "CONFIRMED",
    },
    {
      href: `/bookings?status=CANCELLED${query ? `&q=${encodeURIComponent(query)}` : ""}`,
      label: "Cancelled",
      count: cancelledCount,
      active: statusFilter === "CANCELLED",
    },
    {
      href: `/bookings?status=ATTENDED${query ? `&q=${encodeURIComponent(query)}` : ""}`,
      label: "Attended",
      count: attendedCount,
      active: statusFilter === "ATTENDED",
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow={canManage ? "Reservations" : "My schedule"}
        title={canManage ? "Bookings & attendance" : "My bookings"}
        description={
          canManage
            ? "Every class reservation across the club, with live status and safe cancellation."
            : "Track your upcoming classes, revisit your history and release a seat if plans change."
        }
        actions={
          canManage ? (
            <Link
              href="/classes"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Class schedule
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          ) : (
            <Link
              href="/classes"
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              Book a class
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total bookings"
          value={bookings.length}
          hint={canManage ? "All reservations on record" : "Classes you've reserved"}
          icon={<TicketIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up"
        />
        <StatCard
          label="Upcoming"
          value={upcomingCount}
          hint="Confirmed seats on future classes"
          icon={<CalendarIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Cancelled"
          value={cancelledCount}
          hint="Seats released back to the class"
          icon={<CloseIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-2"
        />
        <StatCard
          label="Attended"
          value={attendedCount}
          hint="Completed class check-ins"
          icon={<CheckCircleIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-3"
        />
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs items={tabs} />
        <form
          method="GET"
          action="/bookings"
          className="flex w-full max-w-sm items-center gap-2"
          role="search"
        >
          {statusFilter !== "ALL" ? (
            <input type="hidden" name="status" value={statusFilter} />
          ) : null}
          <label htmlFor="booking-search" className="sr-only">
            Search bookings
          </label>
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a948f]" />
            <input
              id="booking-search"
              name="q"
              type="search"
              defaultValue={query}
              maxLength={100}
              placeholder={
                canManage ? "Search member or class…" : "Search your bookings…"
              }
              className="h-10 w-full rounded-full border border-[#e4e2d9] bg-white pl-10 pr-4 text-sm text-[#13201c] outline-none transition placeholder:text-[#a3ada8] focus:border-[#7ba51a] focus:ring-4 focus:ring-[#c7f464]/20"
            />
          </div>
          <button
            type="submit"
            className={buttonClassName({ variant: "primary", size: "sm" })}
          >
            Search
          </button>
          {query ? (
            <Link
              href={`/bookings${statusFilter !== "ALL" ? `?status=${statusFilter}` : ""}`}
              className={buttonClassName({ variant: "ghost", size: "sm" })}
            >
              Clear
            </Link>
          ) : null}
        </form>
      </div>

      {bookings.length === 0 ? (
        <EmptyState
          icon={<TicketIcon className="h-6 w-6" />}
          title={canManage ? "No bookings yet" : "You haven't booked a class yet"}
          description={
            canManage
              ? "When members reserve a class, their bookings will appear here in real time."
              : "Browse the class calendar and reserve your first seat — availability updates live."
          }
          action={
            canBook ? (
              <Link
                href="/classes"
                className={buttonClassName({ variant: "primary", size: "sm" })}
              >
                Browse classes
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            ) : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<SearchIcon className="h-6 w-6" />}
          title="No bookings match those filters"
          description="Try a different status or search term, or clear the filters to see everything."
          action={
            <Link
              href="/bookings"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Clear filters
            </Link>
          }
        />
      ) : (
        <SectionCard
          title={`${filtered.length} ${filtered.length === 1 ? "booking" : "bookings"}`}
          description={
            query
              ? `Showing results for “${query}”.`
              : statusFilter !== "ALL"
                ? `Filtered by ${statusFilter.toLowerCase()} status.`
                : canManage
                  ? "All reservations, newest first."
                  : "Your reservations, newest first."
          }
          bodyClassName="px-0 pb-0 pt-4 sm:px-0 sm:pb-0"
          className="animate-fade-up overflow-hidden"
        >
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#eeece5] bg-[#fbfaf6] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                  {canManage ? <th className="px-6 py-3">Member</th> : null}
                  <th className={`${canManage ? "px-4" : "px-6"} py-3`}>
                    Class
                  </th>
                  <th className="px-4 py-3">Class date</th>
                  <th className="px-4 py-3">Booked on</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eee7]">
                {filtered.map((booking) => {
                  const cancellable =
                    booking.status === "CONFIRMED" &&
                    booking.classStartsAt.getTime() > now.getTime();
                  return (
                    <tr
                      key={booking.id}
                      className="text-sm transition hover:bg-[#fbfaf6]"
                    >
                      {canManage ? (
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <Avatar
                              name={booking.memberEmail}
                              size="sm"
                              className="ring-0"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-[#13201c]">
                                {formatMemberName(booking.memberEmail)}
                              </p>
                              <p className="truncate text-[11px] text-[#8a948f]">
                                {booking.memberEmail}
                              </p>
                            </div>
                          </div>
                        </td>
                      ) : null}
                      <td className={`${canManage ? "px-4" : "px-6"} py-4`}>
                        <p className="font-semibold text-[#13201c]">
                          {booking.className}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8a948f]">
                          {formatTimeRange(
                            booking.classStartsAt,
                            booking.classEndsAt,
                          )}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-[13px] text-[#4e5b55]">
                        {formatShortDate(booking.classStartsAt)}
                        <p className="text-[11px] text-[#8a948f]">
                          {booking.classStartsAt.getFullYear()}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-[12px] text-[#7b8781]">
                        {formatDateTime(booking.createdAt)}
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={booking.status} />
                      </td>
                      <td className="px-6 py-4 text-right">
                        {canManage ? (
                          <div className="flex flex-col items-end gap-2">
                            {booking.status === "CONFIRMED" &&
                            booking.classStartsAt.getTime() <= now.getTime() &&
                            booking.classEndsAt.getTime() >= now.getTime() ? (
                              <CheckInButton bookingId={booking.id} />
                            ) : null}
                            {booking.status === "CONFIRMED" &&
                            booking.classStartsAt.getTime() > now.getTime() ? (
                              <RescheduleBookingForm
                                bookingId={booking.id}
                                classes={availableClasses
                                  .filter(
                                    (gymClass) =>
                                      gymClass.id !== booking.classId,
                                  )
                                  .map((gymClass) => ({
                                    id: gymClass.id,
                                    name: gymClass.name,
                                  }))}
                              />
                            ) : null}
                            {cancellable ? (
                              <CancelBookingButton bookingId={booking.id} />
                            ) : null}
                          </div>
                        ) : cancellable ? (
                          <CancelBookingButton bookingId={booking.id} />
                        ) : (
                          <span className="text-xs text-[#a3ada8]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-[#f0eee7] md:hidden">
            {filtered.map((booking) => {
              const cancellable =
                booking.status === "CONFIRMED" &&
                booking.classStartsAt.getTime() > now.getTime();
              return (
                <li key={booking.id} className="px-4 py-4 sm:px-6">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {canManage ? (
                        <Avatar
                          name={booking.memberEmail}
                          size="sm"
                          className="ring-0"
                        />
                      ) : null}
                      <div className="min-w-0">
                        {canManage ? (
                          <p className="truncate text-[13px] font-semibold text-[#13201c]">
                            {formatMemberName(booking.memberEmail)}
                          </p>
                        ) : null}
                        <p className="text-sm font-semibold text-[#13201c]">
                          {booking.className}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8a948f]">
                          {formatShortDate(booking.classStartsAt)} ·{" "}
                          {formatTimeRange(
                            booking.classStartsAt,
                            booking.classEndsAt,
                          )}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={booking.status} />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <p className="text-[11px] text-[#9aa39f]">
                      Booked {formatShortDate(booking.createdAt)}
                    </p>
                    {canManage ? (
                      <div className="flex flex-col items-end gap-2">
                        {booking.status === "CONFIRMED" &&
                        booking.classStartsAt.getTime() <= now.getTime() &&
                        booking.classEndsAt.getTime() >= now.getTime() ? (
                          <CheckInButton bookingId={booking.id} />
                        ) : null}
                        {booking.status === "CONFIRMED" &&
                        booking.classStartsAt.getTime() > now.getTime() ? (
                          <RescheduleBookingForm
                            bookingId={booking.id}
                            classes={availableClasses
                              .filter(
                                (gymClass) => gymClass.id !== booking.classId,
                              )
                              .map((gymClass) => ({
                                id: gymClass.id,
                                name: gymClass.name,
                              }))}
                          />
                        ) : null}
                        {cancellable ? (
                          <CancelBookingButton bookingId={booking.id} />
                        ) : null}
                      </div>
                    ) : cancellable ? (
                      <CancelBookingButton bookingId={booking.id} />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
