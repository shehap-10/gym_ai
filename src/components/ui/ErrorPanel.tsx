"use client";

import { AlertTriangleIcon } from "@/components/icons";

export function ErrorPanel({
  title = "Something went wrong",
  description = "We couldn't load this view right now. Please try again.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[28px] border border-[#f0d7d0] bg-[#fffaf8] px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fbe7e1] text-[#c05237]">
        <AlertTriangleIcon className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-semibold tracking-tight text-[#13201c]">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-[#7f6e68]">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 rounded-full bg-[#13201c] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#22352f] active:scale-[0.98]"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
