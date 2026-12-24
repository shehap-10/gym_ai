"use client";

import { AlertTriangleIcon } from "@/components/icons";
import { buttonClassName } from "@/components/ui/button-styles";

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
    <div className="flex flex-col items-center justify-center rounded-[28px] border border-danger-line bg-danger-soft px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-hover text-danger">
        <AlertTriangleIcon className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-semibold tracking-tight text-[#13201c]">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-[#7f6e68]">{description}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={buttonClassName({
            variant: "primary",
            size: "md",
            className: "mt-5",
          })}
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
