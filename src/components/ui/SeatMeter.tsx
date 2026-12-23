import { cn } from "@/lib/cn";

export function SeatMeter({
  bookedSeats,
  capacity,
  availableSeats,
  compact = false,
  className,
}: {
  bookedSeats: number;
  capacity: number;
  availableSeats: number;
  compact?: boolean;
  className?: string;
}) {
  const percent = capacity > 0 ? Math.min(100, Math.round((bookedSeats / capacity) * 100)) : 0;
  const barColor =
    availableSeats === 0
      ? "bg-[#f17b62]"
      : availableSeats <= 2
        ? "bg-[#e8b34a]"
        : "bg-[#b9e455]";
  const textColor =
    availableSeats === 0
      ? "text-[#b94a33]"
      : availableSeats <= 2
        ? "text-[#93630f]"
        : "text-[#4f6818]";

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="font-medium text-[#5f6c66]">
          {bookedSeats} of {capacity} seats filled
        </span>
        <span className={cn("font-semibold tabular-nums", textColor)}>
          {availableSeats === 0 ? "Class full" : `${availableSeats} left`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#eceae2]">
        <div
          className={cn("h-full rounded-full transition-all duration-700 ease-out", barColor)}
          style={{ width: `${percent}%` }}
        />
      </div>
      {!compact ? (
        <p className="text-[11px] text-[#8a948f]">
          {availableSeats} of {capacity} seats open for booking
        </p>
      ) : null}
    </div>
  );
}
