import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowUpRightIcon,
  ChevronRightIcon,
  MembershipIcon,
  SearchIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import { RegisterMemberForm } from "@/features/operations/components/MemberForms";
import { listMembersForActor } from "@/server/access/members";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import { memberSearchSchema } from "@/server/auth/validation";
import {
  formatDate,
  formatMemberName,
  formatMembershipTiming,
} from "@/lib/format";
import { getEffectiveMembershipStatus } from "@/lib/membership";

export const metadata: Metadata = {
  title: "Members",
};

export const instant = false;

const DAY_MS = 24 * 60 * 60 * 1000;

export default async function MembersPage(props: PageProps<"/members">) {
  await connection();
  const session = await requirePageSession();
  if (!hasPermission(session.role, PERMISSIONS.MEMBERSHIPS_READ_ANY)) {
    redirect("/dashboard");
  }

  const params = await props.searchParams;
  const parsedQuery = memberSearchSchema.safeParse(params.q ?? "");
  const query = parsedQuery.success ? parsedQuery.data : "";
  const members = await listMembersForActor(session, { search: query });
  const canRegister = hasPermission(session.role, PERMISSIONS.MEMBERS_CREATE);
  const now = new Date();
  const expiringCutoff = now.getTime() + 14 * DAY_MS;

  let activeCount = 0;
  let expiringCount = 0;
  let confirmedBookings = 0;
  for (const member of members) {
    confirmedBookings += member.confirmedBookings;
    if (member.membership) {
      const status = getEffectiveMembershipStatus(member.membership, now);
      if (status === "ACTIVE" || status === "UPCOMING") activeCount += 1;
      if (
        status === "ACTIVE" &&
        member.membership.endsAt.getTime() <= expiringCutoff
      ) {
        expiringCount += 1;
      }
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Directory"
        title="Members"
        description="Search the club roster, check membership status and open a member's full profile."
        actions={
          <Link
            href="/memberships"
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            <MembershipIcon className="h-4 w-4" />
            Memberships
          </Link>
        }
      />

      {canRegister ? (
        <SectionCard
          title="Register a member"
          description="Create a member account for the front desk."
        >
          <RegisterMemberForm />
        </SectionCard>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={query ? "Matching members" : "Total members"}
          value={members.length}
          hint={query ? `Results for “${query}”` : "Registered member accounts"}
          icon={<UsersIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up"
        />
        <StatCard
          label="Active memberships"
          value={activeCount}
          hint="Active or upcoming plans in view"
          icon={<MembershipIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Expiring soon"
          value={expiringCount}
          hint="Active plans ending within 14 days"
          icon={<MembershipIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-2"
        />
        <StatCard
          label="Confirmed bookings"
          value={confirmedBookings}
          hint="Confirmed seats held by listed members"
          icon={<TicketIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-3"
        />
      </div>

      <form
        method="GET"
        action="/members"
        role="search"
        className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
      >
        <label htmlFor="member-search" className="sr-only">
          Search members by email
        </label>
        <div className="relative flex-1">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a948f]" />
          <input
            id="member-search"
            name="q"
            type="search"
            defaultValue={query}
            maxLength={100}
            placeholder="Search members by email…"
            className="h-12 w-full rounded-full border border-[#e4e2d9] bg-white pl-11 pr-4 text-sm text-[#13201c] shadow-[0_1px_2px_rgba(19,32,28,0.03)] outline-none transition placeholder:text-[#a3ada8] focus:border-[#7ba51a] focus:ring-4 focus:ring-[#c7f464]/20"
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="submit"
            className={buttonClassName({ variant: "primary", size: "md" })}
          >
            Search
          </button>
          {query ? (
            <Link
              href="/members"
              className={buttonClassName({ variant: "ghost", size: "md" })}
            >
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      {members.length === 0 ? (
        <EmptyState
          icon={<UsersIcon className="h-6 w-6" />}
          title={query ? "No members match that search" : "No members yet"}
          description={
            query
              ? `We couldn't find a member matching “${query}”. Try a different email or clear the search.`
              : "Member accounts will appear in the directory once they're created."
          }
          action={
            query ? (
              <Link
                href="/members"
                className={buttonClassName({ variant: "secondary", size: "sm" })}
              >
                Clear search
              </Link>
            ) : undefined
          }
        />
      ) : (
        <SectionCard
          title={`${members.length} ${members.length === 1 ? "member" : "members"}`}
          description={
            query
              ? `Showing matches for “${query}”.`
              : "Newest member accounts first."
          }
          bodyClassName="px-0 pb-0 pt-4 sm:px-0 sm:pb-0"
          className="animate-fade-up overflow-hidden"
        >
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#eeece5] bg-[#fbfaf6] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                  <th className="px-6 py-3">Member</th>
                  <th className="px-4 py-3">Membership</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Bookings</th>
                  <th className="px-6 py-3 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eee7]">
                {members.map((member) => {
                  const status = member.membership
                    ? getEffectiveMembershipStatus(member.membership, now)
                    : null;
                  return (
                    <tr
                      key={member.id}
                      className="text-sm transition hover:bg-[#fbfaf6]"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={member.email}
                            size="md"
                            className="ring-0"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[#13201c]">
                              {formatMemberName(member.email)}
                            </p>
                            <p className="truncate text-[11px] text-[#8a948f]">
                              {member.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        {member.membership && status ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13px] font-semibold text-[#13201c]">
                              {member.membership.planName}
                            </span>
                            <StatusBadge status={status} />
                          </div>
                        ) : (
                          <Badge tone="neutral">No plan</Badge>
                        )}
                        {member.membershipCount > 1 ? (
                          <p className="mt-1 text-[11px] text-[#8a948f]">
                            {member.membershipCount} records total
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4">
                        {member.membership && status ? (
                          <>
                            <p className="text-[13px] text-[#4e5b55]">
                              {formatMembershipTiming(status, member.membership, now)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#8a948f]">
                              {formatDate(member.membership.endsAt)}
                            </p>
                          </>
                        ) : (
                          <span className="text-xs text-[#a3ada8]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-[13px] font-semibold tabular-nums text-[#13201c]">
                          {member.confirmedBookings} confirmed
                        </p>
                        <p className="text-[11px] text-[#8a948f]">
                          {member.totalBookings} total
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link
                          href={`/members/${member.id}`}
                          aria-label={`View ${formatMemberName(member.email)}'s profile`}
                          className="inline-flex h-9 items-center gap-1 rounded-full border border-[#e4e2d9] bg-white px-3.5 text-xs font-semibold text-[#33413b] transition hover:border-[#13201c] hover:text-[#13201c]"
                        >
                          View
                          <ChevronRightIcon className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-[#f0eee7] lg:hidden">
            {members.map((member) => {
              const status = member.membership
                ? getEffectiveMembershipStatus(member.membership, now)
                : null;
              return (
                <li key={member.id}>
                  <Link
                    href={`/members/${member.id}`}
                    className="flex items-start gap-3 px-4 py-4 transition hover:bg-[#fbfaf6] sm:px-6"
                  >
                    <Avatar name={member.email} size="md" className="ring-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#13201c]">
                            {formatMemberName(member.email)}
                          </p>
                          <p className="truncate text-[11px] text-[#8a948f]">
                            {member.email}
                          </p>
                        </div>
                        <ArrowUpRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-[#a3ada8]" />
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {member.membership && status ? (
                          <>
                            <span className="text-xs font-semibold text-[#33413b]">
                              {member.membership.planName}
                            </span>
                            <StatusBadge status={status} />
                            <span className="text-[11px] text-[#8a948f]">
                              {formatMembershipTiming(status, member.membership, now)}
                            </span>
                          </>
                        ) : (
                          <Badge tone="neutral">No plan</Badge>
                        )}
                      </div>
                      <p className="mt-2 text-[11px] text-[#8a948f]">
                        {member.confirmedBookings} confirmed ·{" "}
                        {member.totalBookings} total bookings
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}
