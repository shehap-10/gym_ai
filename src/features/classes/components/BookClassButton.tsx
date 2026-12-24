"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CheckCircleIcon } from "@/components/icons";
import { buttonClassName } from "@/components/ui/button-styles";
import { cn } from "@/lib/cn";

type Status = "idle" | "loading" | "success" | "error";

export function BookClassButton({
  classId,
  disabledReason,
  size = "sm",
  className,
}: {
  classId: string;
  disabledReason?: string | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const router = useRouter();
  const keyRef = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function handleBook() {
    if (status === "loading" || status === "success" || disabledReason) return;
    setStatus("loading");
    setMessage(null);

    // Reuse the same key when retrying after a network failure.
    keyRef.current ??= crypto.randomUUID();

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": keyRef.current,
        },
        body: JSON.stringify({ gymClassId: classId }),
      });

      if (response.status === 401) {
        router.replace("/login");
        router.refresh();
        return;
      }

      if (!response.ok) {
        keyRef.current = null;
        let errorMessage = "We couldn't book this class. Please try again.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) errorMessage = payload.error;
        } catch {
          // Keep the generic message.
        }
        setStatus("error");
        setMessage(errorMessage);
        return;
      }

      keyRef.current = null;
      setStatus("success");
      setMessage("Seat confirmed — see you in class.");
      router.refresh();
    } catch {
      // Keep keyRef so the retry is idempotent.
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  if (status === "success") {
    return (
      <div className={cn("flex flex-col items-end gap-1.5", className)}>
        <span
          role="status"
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#e8f9c4] px-3.5 text-xs font-semibold text-[#334d0a]"
        >
          <CheckCircleIcon className="h-4 w-4" />
          Booked
        </span>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-end gap-1.5", className)}>
      <button
        type="button"
        onClick={handleBook}
        disabled={Boolean(disabledReason) || status === "loading"}
        title={disabledReason ?? undefined}
        className={buttonClassName({
          variant: disabledReason ? "secondary" : "primary",
          size,
        })}
      >
        {status === "loading" ? (
          <>
            <span
              className="animate-spin-slow h-3.5 w-3.5 rounded-full border-2 border-white/30 border-t-white"
              aria-hidden="true"
            />
            Reserving…
          </>
        ) : (
          disabledReason ?? "Book class"
        )}
      </button>
      {message ? (
        <p
          role={status === "error" ? "alert" : "status"}
          className={cn(
            "max-w-[230px] text-right text-[11px] leading-4",
            status === "error" ? "text-[#b34831]" : "text-[#4f6818]",
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
