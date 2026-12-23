"use client";

import { ErrorPanel } from "@/components/ui/ErrorPanel";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  void error;
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-lg">
        <ErrorPanel
          title="We couldn't load this view"
          description="Something went wrong while fetching your club data. Your session is still active — try again."
          onRetry={reset}
        />
      </div>
    </div>
  );
}
