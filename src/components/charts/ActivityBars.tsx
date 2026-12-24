export type ActivityBarPoint = {
  date: string;
  label: string;
  count: number;
};

export function ActivityBars({ points }: { points: ActivityBarPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.count));
  const total = points.reduce((sum, point) => sum + point.count, 0);
  const peak = Math.max(...points.map((point) => point.count), 0);
  const gridLines = [1, 0.75, 0.5, 0.25, 0];

  return (
    <figure aria-label={`Booking activity over the last ${points.length} days, ${total} total bookings`}>
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-[28px] font-semibold tracking-[-0.04em] tabular-nums text-[#13201c]">
            {total}
          </p>
          <p className="text-xs text-[#7b8781]">
            bookings created in the last {points.length} days
          </p>
        </div>
        <span className="rounded-full bg-[#f0f5e3] px-2.5 py-1 text-[11px] font-semibold text-[#4d6718]">
          Peak {peak}/day
        </span>
      </div>

      <div className="relative h-44">
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {gridLines.map((ratio) => (
            <div key={ratio} className="flex items-center gap-3">
              <span className="w-5 shrink-0 text-right text-[10px] tabular-nums text-[#a0a9a4]">
                {Math.round(max * ratio)}
              </span>
              <span className="h-px flex-1 bg-[#eeece5]" />
            </div>
          ))}
        </div>
        <div className="relative flex h-full items-stretch gap-2 pl-8 sm:gap-4">
          {points.map((point, index) => {
            const heightPercent =
              point.count === 0 ? 0 : Math.max(6, (point.count / max) * 100);
            const isPeak = point.count === peak && peak > 0;
            return (
              <div
                key={point.date}
                className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
              >
                <span className="text-[10px] font-semibold tabular-nums text-[#7b8781] opacity-0 transition group-hover:opacity-100">
                  {point.count}
                </span>
                <div className="flex w-full flex-1 items-end justify-center">
                  <div
                    className={`w-full max-w-[34px] rounded-t-[10px] transition-all duration-500 ${
                      isPeak
                        ? "bg-[#13201c] group-hover:bg-[#22352f]"
                        : index === points.length - 1
                          ? "bg-[#a8d83a] group-hover:bg-[#93c429]"
                          : "bg-[#c7f464] group-hover:bg-[#b4e44f]"
                    }`}
                    style={{ height: `${heightPercent}%` }}
                    title={`${point.label}: ${point.count} bookings`}
                  />
                </div>
                <span className="text-[11px] font-medium text-[#8a948f]">
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </figure>
  );
}
