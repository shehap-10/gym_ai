"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { buttonClassName } from "@/components/ui/button-styles";
import { formatCurrency } from "@/lib/format";

export function RenewMembershipButton({
  planName,
  amountCents,
}: {
  planName: string;
  amountCents: number;
}) {
  const router = useRouter();
  const keyRef = useRef<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !confirmed) return;
    setLoading(true);
    setError(null);
    keyRef.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/payments/renew", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": keyRef.current,
        },
        body: JSON.stringify({ confirmed: true }),
      });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      const payload = (await response.json()) as {
        checkoutUrl?: string;
        error?: string;
      };
      if (!response.ok || !payload.checkoutUrl) {
        setError(payload.error ?? "Could not start Stripe checkout.");
        setLoading(false);
        return;
      }
      window.location.assign(payload.checkoutUrl);
    } catch {
      setError("Network error. Retry with the same renewal attempt.");
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label className="flex items-start gap-3 text-xs leading-5 text-[#4e5b55]">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          required
          className="mt-0.5 h-4 w-4 rounded border-[#c9c6bb]"
        />
        <span>
          I confirm a {formatCurrency(amountCents)} renewal for the{" "}
          <strong>{planName}</strong> plan in Stripe test mode.
        </span>
      </label>
      <button
        type="submit"
        disabled={!confirmed || loading}
        className={buttonClassName({ variant: "primary", size: "sm" })}
      >
        {loading ? "Opening Stripe…" : "Renew membership"}
      </button>
      {error ? (
        <p role="alert" className="text-xs text-[#b34831]">
          {error}
        </p>
      ) : null}
    </form>
  );
}
