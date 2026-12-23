import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRightIcon,
  CalendarIcon,
  MembershipIcon,
  TicketIcon,
} from "@/components/icons";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { buttonClassName } from "@/components/ui/button-styles";
import {
  AssignMembershipForm,
  CreatePlanForm,
  EditPlanForm,
  MembershipActionButton,
} from "@/features/operations/components/MembershipForms";
import { listMembersForActor } from "@/server/access/members";
import {
  listMembershipDetailsForActor,
  listMembershipPlansForActor,
} from "@/server/access/memberships";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import { membershipStatusFilterSchema } from "@/server/auth/validation";
import {
  formatDate,
  formatMemberName,
  formatMembershipTiming,
  formatShortDate,
} from "@/lib/format";
import {
  getEffectiveMembershipStatus,
  type EffectiveMembershipStatus,
} from "@/lib/membership";

export const metadata: Metadata = {
  title: "Memberships",
};

export const instant = false;

const DAY_MS = 24 * 60 * 60 * 1000;

type MembershipWithEffectiveStatus = Awaited<
  ReturnType<typeof listMembershipDetailsForActor>
>[number] & {
  effectiveStatus: EffectiveMembershipStatus;
};

function remainingPercent(
  membership: { startsAt: Date; endsAt: Date },
  now: Date,
): number {
  const total = membership.endsAt.getTime() - membership.startsAt.getTime();
  if (total <= 0) return 0;
  return Math.min(
    100,
    Math.max(
      0,
      Math.round(((membership.endsAt.getTime() - now.getTime()) / total) * 100),
    ),
  );
}

function daysLeft(endsAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / DAY_MS));
}

export default async function MembershipsPage(
  props: PageProps<"/memberships">,
) {
  await connection();
  const session = await requirePageSession();
  const params = await props.searchParams;
  const canReadAny = hasPermission(
    session.role,
    PERMISSIONS.MEMBERSHIPS_READ_ANY,
  );
  const canManage = hasPermission(
    session.role,
    PERMISSIONS.MEMBERSHIPS_MANAGE,
  );
  const [memberships, membershipPlans, members] = await Promise.all([
    listMembershipDetailsForActor(session),
    canManage
      ? listMembershipPlansForActor(session)
      : Promise.resolve([]),
    canManage
      ? listMembersForActor(session)
      : Promise.resolve([]),
  ]);
  const now = new Date();
  const enriched: MembershipWithEffectiveStatus[] = memberships.map(
    (membership) => ({
      ...membership,
      effectiveStatus: getEffectiveMembershipStatus(membership, now),
    }),
  );

  if (!canReadAny) {
    return (
      <MemberMembershipView memberships={enriched} now={now} />
    );
  }

  const statusParam = membershipStatusFilterSchema.safeParse(params.status);
  const statusFilter = statusParam.success ? statusParam.data : "ALL";
  const activeCount = enriched.filter(
    (membership) => membership.effectiveStatus === "ACTIVE",
  ).length;
  const expiredCount = enriched.filter(
    (membership) => membership.effectiveStatus === "EXPIRED",
  ).length;
  const cancelledCount = enriched.filter(
    (membership) => membership.effectiveStatus === "CANCELLED",
  ).length;
  const expiringCutoff = now.getTime() + 14 * DAY_MS;
  const expiringCount = enriched.filter(
    (membership) =>
      membership.effectiveStatus === "ACTIVE" &&
      membership.endsAt.getTime() <= expiringCutoff,
  ).length;

  const filtered = enriched.filter(
    (membership) =>
      statusFilter === "ALL" || membership.effectiveStatus === statusFilter,
  );

  const planMap = new Map<
    string,
    { planName: string; total: number; active: number }
  >();
  for (const membership of enriched) {
    const plan = planMap.get(membership.planName) ?? {
      planName: membership.planName,
      total: 0,
      active: 0,
    };
    plan.total += 1;
    if (membership.effectiveStatus === "ACTIVE") plan.active += 1;
    planMap.set(membership.planName, plan);
  }
  const plans = [...planMap.values()].sort(
    (left, right) => right.total - left.total,
  );

  const tabs = [
    {
      href: "/memberships",
      label: "All plans",
      count: enriched.length,
      active: statusFilter === "ALL",
    },
    {
      href: "/memberships?status=ACTIVE",
      label: "Active",
      count: activeCount,
      active: statusFilter === "ACTIVE",
    },
    {
      href: "/memberships?status=EXPIRED",
      label: "Expired",
      count: expiredCount,
      active: statusFilter === "EXPIRED",
    },
    {
      href: "/memberships?status=CANCELLED",
      label: "Cancelled",
      count: cancelledCount,
      active: statusFilter === "CANCELLED",
    },
  ];

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Memberships"
        title="Plans & membership status"
        description="See every plan at a glance, track active members and catch renewals before they lapse."
        actions={
          <Link
            href="/members"
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            Member directory
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        }
      />

      {canManage ? (
        <SectionCard
          title="Membership administration"
          description="Create plans, assign memberships and manage plan status."
        >
          <details className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
              Create membership plan
            </summary>
            <div className="mt-4">
              <CreatePlanForm />
            </div>
          </details>
          <details className="mt-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
              Assign a plan
            </summary>
            <div className="mt-4">
              <AssignMembershipForm
                members={members.map((member) => ({
                  id: member.id,
                  email: member.email,
                }))}
                plans={membershipPlans
                  .filter((plan) => plan.isActive)
                  .map((plan) => ({ id: plan.id, name: plan.name }))}
              />
            </div>
          </details>
          <details className="mt-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
              Edit membership plans
            </summary>
            <div className="mt-4 space-y-4">
              {membershipPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-[#e4e2d9] bg-white p-4"
                >
                  <EditPlanForm
                    planId={plan.id}
                    name={plan.name}
                    description={plan.description}
                    durationDays={plan.durationDays}
                    priceCents={plan.priceCents}
                    benefits={plan.benefits}
                    isActive={plan.isActive}
                  />
                </div>
              ))}
            </div>
          </details>
        </SectionCard>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Membership records"
          value={enriched.length}
          hint="Plans held across all members"
          icon={<MembershipIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up"
        />
        <StatCard
          label="Active now"
          value={activeCount}
          hint="In date and currently active"
          icon={<TicketIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Expiring in 14 days"
          value={expiringCount}
          hint="Active plans nearing their end date"
          icon={<CalendarIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-2"
        />
        <StatCard
          label="Expired or cancelled"
          value={expiredCount + cancelledCount}
          hint={`${expiredCount} expired · ${cancelledCount} cancelled`}
          icon={<MembershipIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-3"
        />
      </div>

      {plans.length > 0 ? (
        <section aria-labelledby="plans-heading">
          <div className="mb-3 flex items-end justify-between gap-3 px-1">
            <div>
              <h2
                id="plans-heading"
                className="text-[17px] font-semibold tracking-[-0.02em] text-[#13201c]"
              >
                Plans at a glance
              </h2>
              <p className="mt-0.5 text-[13px] text-[#7b8781]">
                Grouped from the plans attached to member records.
              </p>
            </div>
            <Badge tone="neutral">{plans.length} plans</Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan, index) => {
              const percent =
                plan.total > 0
                  ? Math.round((plan.active / plan.total) * 100)
                  : 0;
              return (
                <div
                  key={plan.planName}
                  className={`animate-fade-up rounded-[26px] border p-5 shadow-[0_1px_2px_rgba(19,32,28,0.03)] ${
                    index === 0
                      ? "border-transparent bg-[#13201c] text-white"
                      : "border-[#e4e2d9] bg-white text-[#13201c]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                        index === 0
                          ? "bg-[#c7f464] text-[#13201c]"
                          : "bg-[#eef5da] text-[#4c6a12]"
                      }`}
                    >
                      <MembershipIcon className="h-5 w-5" />
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        index === 0
                          ? "bg-white/10 text-[#c7f464]"
                          : "bg-[#f0f5e3] text-[#4d6718]"
                      }`}
                    >
                      {plan.active} active
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-[-0.02em]">
                    {plan.planName}
                  </h3>
                  <p
                    className={`mt-0.5 text-xs ${
                      index === 0 ? "text-white/50" : "text-[#8a948f]"
                    }`}
                  >
                    {plan.total} {plan.total === 1 ? "record" : "records"} ·{" "}
                    {percent}% active
                  </p>
                  <div
                    className={`mt-4 h-1.5 overflow-hidden rounded-full ${
                      index === 0 ? "bg-white/10" : "bg-[#eceae2]"
                    }`}
                  >
                    <div
                      className={`h-full rounded-full ${
                        index === 0 ? "bg-[#c7f464]" : "bg-[#a8d83a]"
                      }`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs items={tabs} />
        <p className="text-xs text-[#8a948f]">
          Showing {filtered.length} of {enriched.length} records
        </p>
      </div>

      {enriched.length === 0 ? (
        <EmptyState
          icon={<MembershipIcon className="h-6 w-6" />}
          title="No memberships yet"
          description="Once membership plans are attached to members, they'll appear here with status and expiration."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MembershipIcon className="h-6 w-6" />}
          title="No memberships with that status"
          description="Try another status filter to see the rest of the membership records."
          action={
            <Link
              href="/memberships"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Show all records
            </Link>
          }
        />
      ) : (
        <SectionCard
          title={`${filtered.length} ${filtered.length === 1 ? "membership" : "memberships"}`}
          description="Member plans with live status and expiration."
          bodyClassName="px-0 pb-0 pt-4 sm:px-0 sm:pb-0"
          className="animate-fade-up overflow-hidden"
        >
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#eeece5] bg-[#fbfaf6] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
                  <th className="px-6 py-3">Member</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Expiration</th>
                  {canManage ? <th className="px-6 py-3 text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0eee7]">
                {filtered.map((membership) => (
                  <tr
                    key={membership.id}
                    className="text-sm transition hover:bg-[#fbfaf6]"
                  >
                    <td className="px-6 py-4">
                      <Link
                        href={`/members/${membership.memberId}`}
                        className="flex items-center gap-3"
                      >
                        <Avatar
                          name={membership.memberEmail}
                          size="md"
                          className="ring-0"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-[#13201c] hover:underline">
                            {formatMemberName(membership.memberEmail)}
                          </p>
                          <p className="truncate text-[11px] text-[#8a948f]">
                            {membership.memberEmail}
                          </p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-4 font-semibold text-[#13201c]">
                      {membership.planName}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={membership.effectiveStatus} />
                    </td>
                    <td className="px-4 py-4 text-[12px] text-[#5f6c66]">
                      {formatShortDate(membership.startsAt)} →{" "}
                      {formatShortDate(membership.endsAt)}
                      <p className="text-[11px] text-[#8a948f]">
                        {formatDate(membership.startsAt)} –{" "}
                        {formatDate(membership.endsAt)}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-[13px] font-medium text-[#33413b]">
                        {formatMembershipTiming(
                          membership.effectiveStatus,
                          membership,
                          now,
                        )}
                      </p>
                      <p className="text-[11px] text-[#8a948f]">
                        {formatDate(membership.endsAt)}
                      </p>
                    </td>
                    {canManage ? (
                      <td className="px-6 py-4 text-right">
                        <MembershipActions membership={membership} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-[#f0eee7] lg:hidden">
            {filtered.map((membership) => (
              <li key={membership.id} className="px-4 py-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/members/${membership.memberId}`}
                    className="flex min-w-0 items-center gap-3"
                  >
                    <Avatar
                      name={membership.memberEmail}
                      size="sm"
                      className="ring-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#13201c]">
                        {formatMemberName(membership.memberEmail)}
                      </p>
                      <p className="truncate text-[11px] text-[#8a948f]">
                        {membership.planName}
                      </p>
                    </div>
                  </Link>
                  <StatusBadge status={membership.effectiveStatus} />
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-[#7b8781]">
                  <span>
                    {formatShortDate(membership.startsAt)} →{" "}
                    {formatShortDate(membership.endsAt)}
                  </span>
                  <span className="font-medium text-[#4e5b55]">
                    {formatMembershipTiming(
                      membership.effectiveStatus,
                      membership,
                      now,
                    )}
                  </span>
                </div>
                {canManage ? (
                  <div className="mt-3">
                    <MembershipActions membership={membership} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </div>
  );
}

function MembershipActions({
  membership,
}: {
  membership: MembershipWithEffectiveStatus;
}) {
  if (
    membership.effectiveStatus === "ACTIVE" ||
    membership.effectiveStatus === "UPCOMING"
  ) {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <MembershipActionButton
          membershipId={membership.id}
          action="suspend"
          label="Suspend"
          confirmMessage="Suspend this membership?"
        />
        <MembershipActionButton
          membershipId={membership.id}
          action="cancel"
          label="Cancel"
          confirmMessage="Cancel this membership?"
        />
      </div>
    );
  }
  if (membership.effectiveStatus === "SUSPENDED") {
    return (
      <div className="flex flex-wrap justify-end gap-2">
        <MembershipActionButton
          membershipId={membership.id}
          action="activate"
          label="Activate"
          confirmMessage="Activate this membership?"
        />
        <MembershipActionButton
          membershipId={membership.id}
          action="cancel"
          label="Cancel"
          confirmMessage="Cancel this membership?"
        />
      </div>
    );
  }
  return (
    <MembershipActionButton
      membershipId={membership.id}
      action="renew"
      label="Renew"
      confirmMessage="Renew this membership using its existing plan?"
    />
  );
}

function MemberMembershipView({
  memberships,
  now,
}: {
  memberships: MembershipWithEffectiveStatus[];
  now: Date;
}) {
  const current =
    memberships.find(
      (membership) => membership.effectiveStatus === "ACTIVE",
    ) ??
    memberships[0] ??
    null;
  const percent = current ? remainingPercent(current, now) : 0;
  const days = current ? daysLeft(current.endsAt, now) : 0;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Memberships"
        title="My membership"
        description="Your current plan, status and renewal dates — always up to date."
        actions={
          <Link
            href="/classes"
            className={buttonClassName({ variant: "primary", size: "sm" })}
          >
            Book a class
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        }
      />

      {current ? (
        <section className="hero-grain relative overflow-hidden rounded-[30px] p-6 text-white shadow-[0_30px_60px_-40px_rgba(19,32,28,0.9)] sm:p-8">
          <div
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-[#c7f464]/10 blur-3xl"
            aria-hidden="true"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
              <MembershipIcon className="h-3.5 w-3.5 text-[#c7f464]" />
              Current plan
            </span>
            <StatusBadge status={current.effectiveStatus} />
          </div>

          <div className="relative mt-7 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-lg">
              <h2 className="text-3xl font-semibold leading-tight tracking-[-0.04em] sm:text-[38px]">
                {current.planName}{" "}
                <span className="font-serif font-normal italic text-[#c7f464]">
                  membership
                </span>
              </h2>
              <p className="mt-3 text-sm leading-6 text-white/65">
                {current.effectiveStatus === "ACTIVE"
                  ? `You're covered until ${formatDate(current.endsAt)}. That's ${days} ${days === 1 ? "day" : "days"} remaining on your plan.`
                  : current.effectiveStatus === "UPCOMING"
                    ? `Your plan starts on ${formatDate(current.startsAt)}. Booking unlocks as soon as it begins.`
                    : current.effectiveStatus === "CANCELLED"
                      ? "This plan has been cancelled. Speak with the front desk to choose a new plan."
                      : `This plan ended on ${formatDate(current.endsAt)}. Renew at the front desk to keep booking classes.`}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5 text-xs text-white/55">
                <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5">
                  Starts {formatDate(current.startsAt)}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5">
                  Ends {formatDate(current.endsAt)}
                </span>
              </div>
            </div>
            {current.effectiveStatus === "ACTIVE" ? (
              <ProgressRing
                value={percent}
                size={118}
                strokeWidth={9}
                label={`${percent}% of membership remaining`}
                className="text-[#c7f464]"
              >
                <span className="flex flex-col items-center text-white">
                  <span className="text-xl font-semibold leading-none tabular-nums">
                    {days}
                  </span>
                  <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
                    days left
                  </span>
                </span>
              </ProgressRing>
            ) : null}
          </div>
        </section>
      ) : (
        <EmptyState
          icon={<MembershipIcon className="h-6 w-6" />}
          title="No membership on file"
          description="Ask the front desk to activate a plan for your account. Once it's live, you'll see your status and expiry dates here."
          action={
            <Link
              href="/classes"
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              Browse classes
            </Link>
          }
        />
      )}

      {memberships.length > 0 ? (
        <SectionCard
          title="Membership history"
          description="Every plan attached to your account, newest first."
        >
          <ul className="space-y-3">
            {memberships.map((membership) => {
              const remaining = remainingPercent(membership, now);
              return (
                <li
                  key={membership.id}
                  className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#13201c]">
                        {membership.planName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#8a948f]">
                        {formatDate(membership.startsAt)} →{" "}
                        {formatDate(membership.endsAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={membership.effectiveStatus} />
                      <span className="text-xs font-medium text-[#5f6c66]">
                        {formatMembershipTiming(
                          membership.effectiveStatus,
                          membership,
                          now,
                        )}
                      </span>
                    </div>
                  </div>
                  {membership.effectiveStatus === "ACTIVE" ? (
                    <div className="mt-3">
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#eceae2]">
                        <div
                          className="h-full rounded-full bg-[#a8d83a]"
                          style={{ width: `${remaining}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-[#8a948f]">
                        {remaining}% of plan remaining
                      </p>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}
