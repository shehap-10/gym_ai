"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClassName } from "@/components/ui/button-styles";
import { cn } from "@/lib/cn";

type Phase = "idle" | "confirm" | "loading";

export function CancelBookingButton({
  bookingId,
  size = "sm",
  className,
}: {
  bookingId: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    if (phase === "loading") return;
    setPhase("loading");
    setError(null);
    try {
      const response = await fetch(`/api/bookings/${bookingId}`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        router.replace("/login");
        router.refresh();
        return;
      }
      if (!response.ok) {
        let message = "We couldn't cancel this booking. Please try again.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // Keep the generic message.
        }
        setPhase("idle");
        setError(message);
        return;
      }
      setPhase("idle");
      router.refresh();
    } catch {
      setPhase("idle");
      setError("Network error. Please try again.");
    }
  }

  if (phase === "confirm") {
    return (
      <div className={cn("flex flex-col items-end gap-1.5", className)}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPhase("idle")}
            className={buttonClassName({ variant: "ghost", size: "sm" })}
          >
            Keep
          </button>
          <button
            type="button"
            onClick={handleCancel}
            className={buttonClassName({ variant: "danger", size: "sm" })}
          >
            Confirm cancel
          </button>
        </div>
        <p className="text-[11px] leading-4 text-[#8a948f]">
          This releases your seat.
        </p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-end gap-1.5", className)}>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setPhase("confirm");
        }}
        disabled={phase === "loading"}
        className={buttonClassName({ variant: "secondary", size })}
      >
        {phase === "loading" ? (
          <>
            <span
              className="animate-spin-slow h-3.5 w-3.5 rounded-full border-2 border-[#c9c6bb] border-t-[#13201c]"
              aria-hidden="true"
            />
            Cancelling…
          </>
        ) : (
          "Cancel"
        )}
      </button>
      {error ? (
        <p role="alert" className="max-w-[230px] text-right text-[11px] leading-4 text-[#b34831]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
