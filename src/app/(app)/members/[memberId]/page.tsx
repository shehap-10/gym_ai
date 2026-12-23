import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowLeftIcon,
  CalendarIcon,
  MembershipIcon,
  TicketIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import {
  EditMemberForm,
  MemberStatusButton,
} from "@/features/operations/components/MemberForms";
import { getEffectiveMembershipStatus } from "@/lib/membership";
import {
  formatDate,
  formatDateTime,
  formatExpiry,
  formatMemberName,
  formatRole,
  formatShortDate,
  formatTimeRange,
} from "@/lib/format";
import { getMemberDetailForActor } from "@/server/access/members";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import { AuthError } from "@/server/auth/session";

export const metadata: Metadata = {
  title: "Member profile",
};

export const instant = false;

export default async function MemberProfilePage(
  props: PageProps<"/members/[memberId]">,
) {
  await connection();
  const session = await requirePageSession();
  if (!hasPermission(session.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    notFound();
  }

  const { memberId } = await props.params;
  let detail;
  try {
    detail = await getMemberDetailForActor(session, memberId);
  } catch (error) {
    if (error instanceof AuthError && error.status === 404) notFound();
    throw error;
  }

  const { member, memberships, bookings } = detail;
  const canManage = hasPermission(session.role, PERMISSIONS.MEMBERS_MANAGE);
  const now = new Date();
  const displayName = formatMemberName(member.email);
  const confirmedCount = bookings.filter(
    (booking) => booking.status === "CONFIRMED",
  ).length;
  const upcomingCount = bookings.filter(
    (booking) =>
      booking.status === "CONFIRMED" &&
      booking.classStatus === "SCHEDULED" &&
      booking.classStartsAt.getTime() > now.getTime(),
  ).length;

  const sortedMemberships = [...memberships].sort((left, right) => {
    const leftCurrent = getEffectiveMembershipStatus(left, now) === "ACTIVE";
    const rightCurrent = getEffectiveMembershipStatus(right, now) === "ACTIVE";
    if (leftCurrent !== rightCurrent) return leftCurrent ? -1 : 1;
    return right.createdAt.getTime() - left.createdAt.getTime();
  });

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Member profile"
        title={displayName}
        description={`Member since ${formatDate(member.createdAt)} · ${member.email}`}
        actions={
          <Link
            href="/members"
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            <ArrowLeftIcon className="h-4 w-4" />
            All members
          </Link>
        }
      />

      <section className="hero-grain relative overflow-hidden rounded-[30px] p-6 text-white shadow-[0_30px_60px_-40px_rgba(19,32,28,0.9)] sm:p-8">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-24 right-24 h-52 w-52 rounded-full bg-[#c7f464]/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4 sm:gap-5">
            <Avatar
              name={member.email}
              size="xl"
              className="ring-4 ring-white/10"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-semibold tracking-[-0.035em] sm:text-3xl">
                  {displayName}
                </h2>
                <Badge tone="dark">{formatRole(member.role)}</Badge>
              </div>
              <p className="mt-1.5 truncate text-sm text-white/60">
                {member.email}
              </p>
              <p className="mt-2 text-xs text-white/40">
                Member ID · {member.id.slice(0, 8)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 lg:w-[400px]">
            <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3.5">
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-[#c7f464]">
                {upcomingCount}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                Upcoming
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3.5">
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {confirmedCount}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                Confirmed
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3.5">
              <p className="text-2xl font-semibold tracking-tight tabular-nums">
                {memberships.length}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                Plans
              </p>
            </div>
          </div>
        </div>
      </section>

      {canManage ? (
        <SectionCard
          title="Member account"
          description="Edit permitted profile details or deactivate this account."
        >
          <EditMemberForm
            memberId={member.id}
            email={member.email}
            fullName={member.fullName}
            phone={member.phone}
          />
          <div className="mt-4">
            <MemberStatusButton
              memberId={member.id}
              active={!member.isActive}
            />
          </div>
        </SectionCard>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
        <SectionCard
          title="Memberships"
          description="Plan history, status and expiration dates."
          action={
            <Link
              href="/memberships"
              className="text-xs font-semibold text-[#4f6818] hover:text-[#13201c]"
            >
              All memberships
            </Link>
          }
        >
          {sortedMemberships.length === 0 ? (
            <EmptyState
              icon={<MembershipIcon className="h-6 w-6" />}
              title="No memberships on record"
              description="This member doesn't have a plan attached to their account yet."
            />
          ) : (
            <ul className="space-y-3">
              {sortedMemberships.map((membership) => {
                const status = getEffectiveMembershipStatus(membership, now);
                const totalDuration =
                  membership.endsAt.getTime() - membership.startsAt.getTime();
                const remainingPercent =
                  totalDuration > 0 && status === "ACTIVE"
                    ? Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round(
                            ((membership.endsAt.getTime() - now.getTime()) /
                              totalDuration) *
                              100,
                          ),
                        ),
                      )
                    : null;
                return (
                  <li
                    key={membership.id}
                    className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#13201c]">
                          {membership.planName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8a948f]">
                          {formatDate(membership.startsAt)} →{" "}
                          {formatDate(membership.endsAt)}
                        </p>
                      </div>
                      <StatusBadge status={status} />
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#5f6c66]">
                      {status === "ACTIVE"
                        ? `${formatExpiry(membership.endsAt, now)} · ${formatDate(membership.endsAt)}`
                        : status === "UPCOMING"
                          ? `Starts ${formatDate(membership.startsAt)}`
                          : status === "CANCELLED"
                            ? "Cancelled by the club"
                            : `Ended ${formatDate(membership.endsAt)}`}
                    </p>
                    {remainingPercent !== null ? (
                      <div className="mt-3">
                        <div className="h-1.5 overflow-hidden rounded-full bg-[#eceae2]">
                          <div
                            className="h-full rounded-full bg-[#a8d83a]"
                            style={{ width: `${remainingPercent}%` }}
                          />
                        </div>
                        <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#8a948f]">
                          {remainingPercent}% of plan remaining
                        </p>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          title="Booking history"
          description="Classes this member has reserved, newest first."
          action={
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8a948f]">
              <TicketIcon className="h-3.5 w-3.5" />
              {bookings.length} total
            </span>
          }
          bodyClassName="px-0 pb-0 pt-4 sm:px-0 sm:pb-0"
          className="overflow-hidden"
        >
          {bookings.length === 0 ? (
            <div className="px-5 pb-5 sm:px-6 sm:pb-6">
              <EmptyState
                icon={<CalendarIcon className="h-6 w-6" />}
                title="No bookings yet"
                description="This member hasn't reserved any classes so far."
              />
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[520px] border-collapse text-left">
                  <thead>
                    <tr className="border-y border-[#eeece5] bg-[#fbfaf6] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                      <th className="px-6 py-3">Class</th>
                      <th className="px-4 py-3">Class date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Booked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eee7]">
                    {bookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className="text-sm transition hover:bg-[#fbfaf6]"
                      >
                        <td className="px-6 py-3.5 font-semibold text-[#13201c]">
                          {booking.className}
                        </td>
                        <td className="px-4 py-3.5 text-[12px] text-[#5f6c66]">
                          {formatShortDate(booking.classStartsAt)} ·{" "}
                          {formatTimeRange(
                            booking.classStartsAt,
                            booking.classEndsAt,
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusBadge status={booking.status} />
                        </td>
                        <td className="px-6 py-3.5 text-right text-[11px] text-[#8a948f]">
                          {formatShortDate(booking.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-[#f0eee7] sm:hidden">
                {bookings.map((booking) => (
                  <li key={booking.id} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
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
                        <p className="mt-1 text-[10px] text-[#a3ada8]">
                          Booked {formatDateTime(booking.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={booking.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
