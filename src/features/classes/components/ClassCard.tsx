import type { ReactNode } from "react";
import { DumbbellIcon } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { SeatMeter } from "@/components/ui/SeatMeter";
import type { GymClassWithAvailability } from "@/server/access/classes";
import { formatMemberName, formatTime } from "@/lib/format";

const tilePalettes = [
  "bg-[#eef5da] text-[#4c6a12]",
  "bg-[#fdf0e8] text-[#a15832]",
  "bg-[#e8f1f8] text-[#2f5e82]",
  "bg-[#f1ebf9] text-[#5a3b7e]",
];

function paletteFor(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return tilePalettes[hash % tilePalettes.length]!;
}

export function ClassCard({
  gymClass,
  action,
}: {
  gymClass: GymClassWithAvailability;
  action?: ReactNode;
}) {
  const instructorName = gymClass.instructorEmail
    ? formatMemberName(gymClass.instructorEmail)
    : "Forma team";
  const isFull = gymClass.availableSeats === 0;

  return (
    <article className="group rounded-[24px] border border-[#e4e2d9] bg-white p-4 shadow-[0_1px_2px_rgba(19,32,28,0.03)] transition duration-300 hover:-translate-y-0.5 hover:border-[#d6d4c8] hover:shadow-[0_20px_45px_-32px_rgba(19,32,28,0.45)] sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5 sm:w-[172px] sm:shrink-0">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${paletteFor(gymClass.name)}`}
            aria-hidden="true"
          >
            <DumbbellIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[15px] font-semibold tracking-tight text-[#13201c]">
              {formatTime(gymClass.startsAt)}
            </p>
            <p className="text-xs text-[#8a948f]">
              to {formatTime(gymClass.endsAt)}
            </p>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[#13201c]">
              {gymClass.name}
            </h3>
            {isFull ? (
              <Badge tone="danger">Full</Badge>
            ) : gymClass.availableSeats <= 2 ? (
              <Badge tone="warning" dot>
                {gymClass.availableSeats} left
              </Badge>
            ) : null}
          </div>
          <p className="mt-1 text-[13px] text-[#7b8781]">
            with {instructorName} ·{" "}
            <span className="capitalize">{instructorName === "Forma team" ? "club instructor" : "instructor"}</span>
          </p>
        </div>

        <div className="sm:w-48 sm:shrink-0">
          <SeatMeter
            bookedSeats={gymClass.bookedSeats}
            capacity={gymClass.capacity}
            availableSeats={gymClass.availableSeats}
            compact
          />
        </div>

        {action ? (
          <div className="flex shrink-0 items-center sm:justify-end">{action}</div>
        ) : null}
      </div>
    </article>
  );
}
