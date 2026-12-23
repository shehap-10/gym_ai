export function MembershipDonut({
  active,
  expired,
  cancelled,
  total,
}: {
  active: number;
  expired: number;
  cancelled: number;
  total: number;
}) {
  const safeTotal = Math.max(total, 1);
  const activePct = (active / safeTotal) * 100;
  const expiredPct = (expired / safeTotal) * 100;
  const cancelledPct = Math.max(0, 100 - activePct - expiredPct);
  const gradient =
    total === 0
      ? "conic-gradient(#eceae2 0% 100%)"
      : `conic-gradient(#b9e455 0% ${activePct}%, #e8b34a ${activePct}% ${activePct + expiredPct}%, #f17b62 ${activePct + expiredPct}% ${activePct + expiredPct + cancelledPct}%)`;

  const legend = [
    { label: "Active", value: active, color: "#b9e455" },
    { label: "Expired", value: expired, color: "#e8b34a" },
    { label: "Cancelled", value: cancelled, color: "#f17b62" },
  ];

  return (
    <div className="flex flex-col items-center gap-7 sm:flex-row sm:justify-between">
      <div
        className="relative flex h-40 w-40 shrink-0 items-center justify-center rounded-full"
        role="img"
        aria-label={`${active} active, ${expired} expired and ${cancelled} cancelled memberships out of ${total}`}
        style={{ background: gradient }}
      >
        <div className="flex h-[112px] w-[112px] flex-col items-center justify-center rounded-full bg-white shadow-[inset_0_0_0_1px_rgba(19,32,28,0.04)]">
          <span className="text-3xl font-semibold tracking-[-0.04em] tabular-nums text-[#13201c]">
            {total}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a948f]">
            total
          </span>
        </div>
      </div>
      <ul className="w-full space-y-3 sm:max-w-[190px]">
        {legend.map((item) => (
          <li
            key={item.label}
            className="flex items-center justify-between gap-4 rounded-2xl bg-[#faf9f4] px-3.5 py-2.5"
          >
            <span className="flex items-center gap-2.5 text-sm font-medium text-[#4a5751]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
            <span className="text-sm font-semibold tabular-nums text-[#13201c]">
              {item.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
