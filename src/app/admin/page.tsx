import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  ArrowRightIcon,
  SearchIcon,
  UsersIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import { GateScanner } from "@/features/portals/components/GateScanner";
import {
  formatDate,
  formatMemberName,
} from "@/lib/format";
import {
  getEffectiveMembershipStatus,
} from "@/lib/membership";
import {
  listRecentGateCheckInsForActor,
} from "@/server/access/gate";
import { listMembersForActor } from "@/server/access/members";
import { requirePageSession } from "@/server/auth/require-page-session";
import { ROLE } from "@/server/auth/roles";
import {
  memberSearchSchema,
  membershipStatusFilterSchema,
} from "@/server/auth/validation";

export const metadata: Metadata = {
  title: "Administration & live gate",
};

export const instant = false;

const PAGE_SIZE = 25;

export default async function AdminPortalPage(
  props: PageProps<"/admin">,
) {
  await connection();
  const session = await requirePageSession();
  if (session.role !== ROLE.ADMIN) redirect("/dashboard");

  const params = await props.searchParams;
  const queryResult = memberSearchSchema.safeParse(params.q ?? "");
  const query = queryResult.success ? queryResult.data : "";
  const statusResult = membershipStatusFilterSchema.safeParse(params.status);
  const statusFilter = statusResult.success ? statusResult.data : "ALL";
  const requestedPage = Number(params.page ?? "1");
  const [members, recentCheckIns] = await Promise.all([
    listMembersForActor(session, { search: query }),
    listRecentGateCheckInsForActor(session),
  ]);
  const now = new Date();
  const filtered = members.filter((member) => {
    if (statusFilter === "ALL") return true;
    if (!member.membership) return false;
    return (
      getEffectiveMembershipStatus(member.membership, now) === statusFilter
    );
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Number.isFinite(requestedPage)
    ? Math.min(Math.max(Math.trunc(requestedPage), 1), pageCount)
    : 1;
  const pageMembers = filtered.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );

  const hrefFor = (nextPage: number, nextStatus = statusFilter) => {
    const queryParams = new URLSearchParams();
    if (query) queryParams.set("q", query);
    if (nextStatus !== "ALL") queryParams.set("status", nextStatus);
    if (nextPage > 1) queryParams.set("page", String(nextPage));
    const queryString = queryParams.toString();
    return `/admin${queryString ? `?${queryString}` : ""}`;
  };

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Members & live gate"
        description="Search membership records, open member details and validate live gate tokens."
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,.55fr)]">
        <SectionCard
          title="Members management"
          description="Every member account with plan, status and expiration."
          className="overflow-hidden"
        >
          <form
            method="GET"
            action="/admin"
            role="search"
            className="flex flex-col gap-2.5 sm:flex-row"
          >
            {statusFilter !== "ALL" ? (
              <input type="hidden" name="status" value={statusFilter} />
            ) : null}
            <label htmlFor="admin-member-search" className="sr-only">
              Search members
            </label>
            <div className="relative flex-1">
              <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a948f]" />
              <input
                id="admin-member-search"
                name="q"
                type="search"
                defaultValue={query}
                maxLength={100}
                placeholder="Search by email or name…"
                className="h-11 w-full rounded-full border border-[#e4e2d9] bg-white pl-11 pr-4 text-sm text-[#13201c] outline-none focus:border-[#7ba51a]"
              />
            </div>
            <button
              type="submit"
              className={buttonClassName({ variant: "primary", size: "sm" })}
            >
              Search
            </button>
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {(["ALL", "ACTIVE", "SUSPENDED", "EXPIRED", "CANCELLED"] as const).map(
              (status) => (
                <Link
                  key={status}
                  href={hrefFor(1, status)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                    statusFilter === status
                      ? "bg-[#13201c] text-white"
                      : "border border-[#e4e2d9] bg-white text-[#5f6c66]"
                  }`}
                >
                  {status === "ALL" ? "All" : status.toLowerCase()}
                </Link>
              ),
            )}
          </div>

          {pageMembers.length === 0 ? (
            <EmptyState
              icon={<UsersIcon className="h-6 w-6" />}
              title="No members match"
              description="Try a different search or membership status."
            />
          ) : (
            <>
              <div className="mt-5 hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[760px] border-collapse text-left">
                  <thead>
                    <tr className="border-y border-[#eeece5] bg-[#fbfaf6] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                      <th className="px-4 py-3">Member</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Start</th>
                      <th className="px-4 py-3">Expiration</th>
                      <th className="px-4 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0eee7]">
                    {pageMembers.map((member) => {
                      const status = member.membership
                        ? getEffectiveMembershipStatus(
                            member.membership,
                            now,
                          )
                        : null;
                      return (
                        <tr key={member.id} className="text-sm">
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <Avatar name={member.email} size="sm" />
                              <div>
                                <p className="text-[13px] font-semibold text-[#13201c]">
                                  {member.fullName ??
                                    formatMemberName(member.email)}
                                </p>
                                <p className="text-[11px] text-[#8a948f]">
                                  {member.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-[13px] font-semibold text-[#33413b]">
                            {member.membership?.planName ?? "No plan"}
                          </td>
                          <td className="px-4 py-4">
                            {status ? (
                              <StatusBadge status={status} />
                            ) : (
                              <Badge tone="neutral">No membership</Badge>
                            )}
                          </td>
                          <td className="px-4 py-4 text-xs text-[#5f6c66]">
                            {member.membership
                              ? formatDate(member.membership.startsAt)
                              : "—"}
                          </td>
                          <td className="px-4 py-4 text-xs text-[#5f6c66]">
                            {member.membership
                              ? formatDate(member.membership.endsAt)
                              : "—"}
                          </td>
                          <td className="px-4 py-4 text-right">
                            <Link
                              href={`/members/${member.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818]"
                            >
                              View
                              <ArrowRightIcon className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="mt-5 divide-y divide-[#f0eee7] lg:hidden">
                {pageMembers.map((member) => {
                  const status = member.membership
                    ? getEffectiveMembershipStatus(member.membership, now)
                    : null;
                  return (
                    <li key={member.id} className="py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#13201c]">
                            {member.fullName ?? formatMemberName(member.email)}
                          </p>
                          <p className="text-[11px] text-[#8a948f]">
                            {member.email}
                          </p>
                        </div>
                        {status ? (
                          <StatusBadge status={status} />
                        ) : (
                          <Badge tone="neutral">No plan</Badge>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-[#5f6c66]">
                        {member.membership?.planName ?? "No membership"} ·{" "}
                        {member.membership
                          ? `expires ${formatDate(member.membership.endsAt)}`
                          : "not assigned"}
                      </p>
                      <Link
                        href={`/members/${member.id}`}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#4f6818]"
                      >
                        Open member details
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-5 flex items-center justify-between gap-3">
                <p className="text-xs text-[#8a948f]">
                  Page {page} of {pageCount} · {filtered.length} members
                </p>
                <div className="flex gap-2">
                  {page > 1 ? (
                    <Link
                      href={hrefFor(page - 1)}
                      className={buttonClassName({
                        variant: "secondary",
                        size: "sm",
                      })}
                    >
                      Previous
                    </Link>
                  ) : null}
                  {page < pageCount ? (
                    <Link
                      href={hrefFor(page + 1)}
                      className={buttonClassName({
                        variant: "primary",
                        size: "sm",
                      })}
                    >
                      Next
                    </Link>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </SectionCard>

        <SectionCard
          title="Live gate scanner"
          description="Camera QR scanning or manual token paste."
          className="h-fit"
        >
          <GateScanner
            initialRecent={recentCheckIns.map((checkIn) => ({
              id: checkIn.id,
              memberEmail: checkIn.memberEmail,
              memberFullName: checkIn.memberFullName,
              membershipStatus: checkIn.membershipStatus,
              planName: checkIn.planName,
              checkedInAt: checkIn.checkedInAt.toISOString(),
            }))}
          />
        </SectionCard>
      </div>
    </div>
  );
}
