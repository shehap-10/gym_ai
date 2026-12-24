import { cn } from "@/lib/cn";

export function SkeletonBlock({ className }: { className?: string }) {
  return (
    <div
      className={cn("skeleton-shimmer rounded-2xl", className)}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton({
  cards = 4,
  rows = 5,
}: {
  cards?: number;
  rows?: number;
}) {
  return (
    <div
      className="space-y-7"
      role="status"
      aria-label="Loading page content"
    >
      <div className="space-y-3">
        <SkeletonBlock className="h-3 w-24 rounded-full" />
        <SkeletonBlock className="h-10 w-64 max-w-full" />
        <SkeletonBlock className="h-4 w-96 max-w-full" />
      </div>
      {cards > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: cards }, (_, index) => (
            <SkeletonBlock key={index} className="h-36 rounded-[26px]" />
          ))}
        </div>
      ) : null}
      <div className="grid gap-5 lg:grid-cols-2">
        <SkeletonBlock className="h-80 rounded-[28px]" />
        <SkeletonBlock className="h-80 rounded-[28px]" />
      </div>
      <div className="space-y-3 rounded-[28px] border border-[#e4e2d9] bg-white p-6">
        <SkeletonBlock className="h-5 w-40" />
        {Array.from({ length: rows }, (_, index) => (
          <SkeletonBlock key={index} className="h-14 rounded-2xl" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
