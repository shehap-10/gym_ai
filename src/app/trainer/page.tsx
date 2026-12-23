import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CalendarIcon, UsersIcon } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { CheckInButton } from "@/features/operations/components/BookingForms";
import {
  formatDate,
  formatMemberName,
  formatTimeRange,
} from "@/lib/format";
import {
  listAssignedClassesForTrainerForActor,
} from "@/server/access/trainer";
import { requirePageSession } from "@/server/auth/require-page-session";
import { ROLE } from "@/server/auth/roles";

export const metadata: Metadata = {
  title: "Trainer portal",
};

export const instant = false;

export default async function TrainerPortalPage() {
  await connection();
  const session = await requirePageSession();
  if (session.role !== ROLE.TRAINER) redirect("/dashboard");

  const classes = await listAssignedClassesForTrainerForActor(session);
  const now = new Date();
  const upcoming = classes.filter(
    (gymClass) =>
      gymClass.status === "SCHEDULED" &&
      gymClass.startsAt.getTime() > now.getTime(),
  );
  const completed = classes.filter(
    (gymClass) =>
      gymClass.status === "COMPLETED" ||
      gymClass.endsAt.getTime() <= now.getTime(),
  );

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Trainer portal"
        title="Assigned classes"
        description="Upcoming and completed sessions, capacity and the booked-member roster for each class."
      />

      <SectionCard
        title="Upcoming schedule"
        description="Only classes assigned to your authenticated trainer account."
      >
        {upcoming.length === 0 ? (
          <EmptyState
            icon={<CalendarIcon className="h-6 w-6" />}
            title="No upcoming assigned classes"
            description="The administrator can assign future classes to this trainer account."
          />
        ) : (
          <div className="space-y-4">
            {upcoming.map((gymClass) => (
              <TrainerClassCard
                key={gymClass.id}
                gymClass={gymClass}
                now={now}
              />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Completed schedule"
        description="Attendance history and roster status for finished classes."
      >
        {completed.length === 0 ? (
          <EmptyState
            icon={<UsersIcon className="h-6 w-6" />}
            title="No completed assigned classes"
            description="Finished classes and their rosters will appear here."
          />
        ) : (
          <div className="space-y-4">
            {completed.map((gymClass) => (
              <TrainerClassCard
                key={gymClass.id}
                gymClass={gymClass}
                now={now}
              />
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function TrainerClassCard({
  gymClass,
  now,
}: {
  gymClass: Awaited<
    ReturnType<typeof listAssignedClassesForTrainerForActor>
  >[number];
  now: Date;
}) {
  const checkInEligible =
    gymClass.status === "SCHEDULED" &&
    gymClass.startsAt.getTime() <= now.getTime() &&
    gymClass.endsAt.getTime() >= now.getTime();

  return (
    <article className="rounded-[22px] border border-[#eeece5] bg-[#fbfaf6] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold text-[#13201c]">
              {gymClass.name}
            </h3>
            <StatusBadge status={gymClass.status} />
          </div>
          <p className="mt-1 text-xs text-[#7b8781]">
            {formatDate(gymClass.startsAt)} ·{" "}
            {formatTimeRange(gymClass.startsAt, gymClass.endsAt)}
          </p>
          {gymClass.description ? (
            <p className="mt-2 text-xs leading-5 text-[#5f6c66]">
              {gymClass.description}
            </p>
          ) : null}
        </div>
        <Badge tone="neutral">
          {gymClass.bookedSeats}/{gymClass.capacity} booked
        </Badge>
      </div>

      <div className="mt-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
          Member roster
        </p>
        {gymClass.roster.length === 0 ? (
          <p className="mt-2 text-xs text-[#8a948f]">
            No members are currently booked for this class.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#eceae2] rounded-2xl border border-[#eeece5] bg-white">
            {gymClass.roster.map((entry) => (
              <li
                key={entry.bookingId}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-[#13201c]">
                    {entry.memberFullName ??
                      formatMemberName(entry.memberEmail)}
                  </p>
                  <p className="text-[11px] text-[#8a948f]">
                    {entry.memberEmail}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={entry.status} />
                  {checkInEligible && entry.status === "CONFIRMED" ? (
                    <CheckInButton bookingId={entry.bookingId} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
