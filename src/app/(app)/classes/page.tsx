import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterTabs } from "@/components/ui/FilterTabs";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { StatCard } from "@/components/ui/StatCard";
import { buttonClassName } from "@/components/ui/button-styles";
import { BookClassButton } from "@/features/classes/components/BookClassButton";
import { ClassCard } from "@/features/classes/components/ClassCard";
import {
  CancelClassButton,
  CreateClassForm,
  EditClassForm,
} from "@/features/operations/components/ClassForms";
import { getClassActionState } from "@/features/classes/booking-state";
import { listBookingDetailsForActor } from "@/server/access/bookings";
import {
  listAvailableClassesForActor,
  listClassesForManagementForActor,
} from "@/server/access/classes";
import { listInstructorsForActor } from "@/server/access/staff";
import { listMembershipDetailsForActor } from "@/server/access/memberships";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import {
  formatDayHeading,
  formatDate,
  formatTime,
} from "@/lib/format";
import { getEffectiveMembershipStatus } from "@/lib/membership";

export const metadata: Metadata = {
  title: "Classes",
};

export const instant = false;

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export default async function ClassesPage(
  props: PageProps<"/classes">,
) {
  await connection();
  const session = await requirePageSession();
  const params = await props.searchParams;
  const filter = params.availability === "open" ? "open" : "all";

  const canBook = hasPermission(session.role, PERMISSIONS.BOOKINGS_CREATE_OWN);
  const canManage = hasPermission(session.role, PERMISSIONS.CLASSES_MANAGE);
  const [
    allClasses,
    membershipDetails,
    bookingDetails,
    managementClasses,
    instructors,
  ] = await Promise.all([
    listAvailableClassesForActor(session),
    canBook ? listMembershipDetailsForActor(session) : Promise.resolve([]),
    canBook ? listBookingDetailsForActor(session) : Promise.resolve([]),
    canManage
      ? listClassesForManagementForActor(session)
      : Promise.resolve([]),
    canManage
      ? listInstructorsForActor(session)
      : Promise.resolve([]),
  ]);

  const now = new Date();
  const hasActiveMembership =
    membershipDetails.some(
      (membership) =>
        membership.status === "ACTIVE" &&
        getEffectiveMembershipStatus(membership, now) === "ACTIVE",
    );
  const bookedClassIds = new Set(
    bookingDetails
      .filter((booking) => booking.status === "CONFIRMED")
      .map((booking) => booking.classId),
  );

  const visibleClasses =
    filter === "open"
      ? allClasses.filter((gymClass) => gymClass.availableSeats > 0)
      : allClasses;
  const openSeats = allClasses.reduce(
    (sum, gymClass) => sum + gymClass.availableSeats,
    0,
  );
  const openClasses = allClasses.filter(
    (gymClass) => gymClass.availableSeats > 0,
  ).length;
  const nextClass = allClasses[0] ?? null;

  const groups: Array<{
    key: string;
    date: Date;
    classes: typeof allClasses;
  }> = [];
  for (const gymClass of visibleClasses) {
    const key = dayKey(gymClass.startsAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.classes.push(gymClass);
    } else {
      groups.push({ key, date: gymClass.startsAt, classes: [gymClass] });
    }
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Schedule"
        title="Class calendar"
        description={
          canBook
            ? "Every upcoming session with live capacity. Find your next class and reserve a seat."
            : "Live club schedule with capacity, booked seats and remaining spots for every upcoming session."
        }
        actions={
          <Link
            href="/bookings"
            className={buttonClassName({ variant: "secondary", size: "sm" })}
          >
            {canBook ? "My bookings" : "All bookings"}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        }
      />

      {canManage ? (
        <SectionCard
          title="Schedule administration"
          description="Create, reschedule and cancel gym classes."
        >
          <details className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
              Create a class
            </summary>
            <div className="mt-4">
              <CreateClassForm
                instructors={instructors.map((instructor) => ({
                  id: instructor.id,
                  email: instructor.email,
                }))}
              />
            </div>
          </details>
          <details className="mt-3 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
            <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
              Edit or cancel scheduled classes
            </summary>
            <div className="mt-4 space-y-4">
              {managementClasses
                .filter(
                  (gymClass) =>
                    gymClass.status === "SCHEDULED" &&
                    gymClass.startsAt.getTime() > now.getTime(),
                )
                .map((gymClass) => (
                  <div
                    key={gymClass.id}
                    className="rounded-2xl border border-[#e4e2d9] bg-white p-4"
                  >
                    <EditClassForm
                      classId={gymClass.id}
                      name={gymClass.name}
                      description={gymClass.description}
                      instructorId={gymClass.instructorId}
                      startsAt={gymClass.startsAt}
                      durationMinutes={Math.round(
                        (gymClass.endsAt.getTime() -
                          gymClass.startsAt.getTime()) /
                          60_000,
                      )}
                      capacity={gymClass.capacity}
                      instructors={instructors.map((instructor) => ({
                        id: instructor.id,
                        email: instructor.email,
                      }))}
                    />
                    <div className="mt-3">
                      <CancelClassButton classId={gymClass.id} />
                    </div>
                  </div>
                ))}
            </div>
          </details>
        </SectionCard>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Upcoming classes"
          value={allClasses.length}
          hint="Scheduled sessions ahead"
          icon={<CalendarIcon className="h-5 w-5" />}
          tone="ink"
          className="animate-fade-up"
        />
        <StatCard
          label="Seats open"
          value={openSeats}
          hint="Total available spots across the schedule"
          icon={<CheckCircleIcon className="h-5 w-5" />}
          tone="lime"
          className="animate-fade-up stagger-1"
        />
        <StatCard
          label="Next class"
          value={nextClass ? formatTime(nextClass.startsAt) : "—"}
          hint={
            nextClass
              ? `${nextClass.name} · ${formatDate(nextClass.startsAt)}`
              : "Nothing scheduled yet"
          }
          icon={<ArrowRightIcon className="h-5 w-5" />}
          className="animate-fade-up stagger-2"
        />
      </div>

      {canBook ? (
        hasActiveMembership ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d8e9b0] bg-[#f2f9e3] px-4 py-3">
            <p className="flex items-center gap-2 text-xs font-medium text-[#40591a]">
              <CheckCircleIcon className="h-4 w-4 shrink-0" />
              Your membership is active — pick a class and book your seat.
            </p>
            <Link
              href="/memberships"
              className="text-xs font-semibold text-[#40591a] underline-offset-2 hover:underline"
            >
              View membership
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f0e2c4] bg-[#fffaf0] px-4 py-3">
            <p className="flex items-center gap-2 text-xs font-medium text-[#7a5a17]">
              <AlertTriangleIcon className="h-4 w-4 shrink-0" />
              An active membership is required to book classes.
            </p>
            <Link
              href="/memberships"
              className="text-xs font-semibold text-[#7a5a17] underline-offset-2 hover:underline"
            >
              Check membership status
            </Link>
          </div>
        )
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          items={[
            {
              href: "/classes",
              label: "All classes",
              count: allClasses.length,
              active: filter === "all",
            },
            {
              href: "/classes?availability=open",
              label: "Seats open",
              count: openClasses,
              active: filter === "open",
            },
          ]}
        />
        <p className="text-xs text-[#8a948f]">
          Availability updates in real time from the booking system.
        </p>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="h-6 w-6" />}
          title={
            filter === "open"
              ? "No classes with open seats"
              : "No upcoming classes"
          }
          description={
            filter === "open"
              ? "Every scheduled class is currently full. Check the full schedule for any cancellations."
              : "Once classes are scheduled, they'll appear here with live capacity and instructor details."
          }
          action={
            filter === "open" ? (
              <Link
                href="/classes"
                className={buttonClassName({ variant: "secondary", size: "sm" })}
              >
                Show all classes
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.key} aria-label={formatDayHeading(group.date)}>
              <div className="mb-3 flex items-center justify-between gap-3 px-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold tracking-tight text-[#13201c]">
                    {formatDayHeading(group.date, now)}
                  </h2>
                  <Badge tone="neutral">
                    {group.classes.length}{" "}
                    {group.classes.length === 1 ? "class" : "classes"}
                  </Badge>
                </div>
              </div>
              <div className="space-y-3">
                {group.classes.map((gymClass) => {
                  if (!canBook) {
                    return (
                      <ClassCard key={gymClass.id} gymClass={gymClass} />
                    );
                  }
                  const state = getClassActionState({
                    alreadyBooked: bookedClassIds.has(gymClass.id),
                    hasActiveMembership,
                    availableSeats: gymClass.availableSeats,
                  });
                  return (
                    <ClassCard
                      key={gymClass.id}
                      gymClass={gymClass}
                      action={
                        state.alreadyBooked ? (
                          <Badge tone="success" dot>
                            You&apos;re booked
                          </Badge>
                        ) : (
                          <BookClassButton
                            classId={gymClass.id}
                            disabledReason={state.disabledReason}
                          />
                        )
                      }
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
