"use client";

import { useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { refreshGateTokenAction } from "@/app/(app)/actions";
import { CheckCircleIcon, TicketIcon } from "@/components/icons";
import { buttonClassName } from "@/components/ui/button-styles";

export function QrGateCard({
  initialToken,
  initialExpiresAt,
}: {
  initialToken: string;
  initialExpiresAt: string;
}) {
  const [token, setToken] = useState(initialToken);
  const [expiresAt, setExpiresAt] = useState(initialExpiresAt);
  const [seconds, setSeconds] = useState(60);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const refreshingRef = useRef(false);

  async function refresh() {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setError(null);
    const result = await refreshGateTokenAction();
    if (result.ok) {
      setToken(result.token);
      setExpiresAt(result.expiresAt);
      setSeconds(60);
    } else {
      setError(result.error);
    }
    refreshingRef.current = false;
    setRefreshing(false);
  }

  useEffect(() => {
    const update = () => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000),
      );
      setSeconds(remaining);
      if (remaining === 0) void refresh();
    };
    update();
    const interval = window.setInterval(update, 250);
    return () => window.clearInterval(interval);
  }, [expiresAt]);

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("Copy unavailable. Select the token below instead.");
    }
  }

  return (
    <div className="rounded-[26px] border border-[#e4e2d9] bg-white p-5 shadow-[0_1px_2px_rgba(19,32,28,0.03)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a948f]">
            QR gate access
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#13201c]">
            Your rotating gate key
          </h2>
        </div>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#eef5da] text-[#4c6a12]">
          <TicketIcon className="h-5 w-5" />
        </span>
      </div>

      <div className="mt-5 flex flex-col items-center">
        <div className="rounded-[22px] bg-white p-4 shadow-[inset_0_0_0_1px_rgba(19,32,28,0.08)]">
          <QRCode value={token} size={208} bgColor="#ffffff" fgColor="#13201c" />
        </div>
        <p
          aria-live="polite"
          className="mt-4 text-sm font-semibold tabular-nums text-[#33413b]"
        >
          Refreshes in {seconds}s
        </p>
        <p className="mt-1 text-center text-[11px] leading-4 text-[#8a948f]">
          This key expires automatically and cannot be reused at the gate.
        </p>
      </div>

      <div className="mt-5 flex flex-col gap-2">
        <button
          type="button"
          onClick={copyToken}
          className={buttonClassName({ variant: "secondary", size: "sm" })}
        >
          {copied ? (
            <>
              <CheckCircleIcon className="h-4 w-4" />
              Copied
            </>
          ) : (
            "Copy manual token"
          )}
        </button>
        <button
          type="button"
          disabled={refreshing}
          onClick={refresh}
          className={buttonClassName({ variant: "ghost", size: "sm" })}
        >
          {refreshing ? "Refreshing…" : "Refresh now"}
        </button>
      </div>

      <details className="mt-4 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
        <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
          Manual gate entry
        </summary>
        <code className="mt-3 block break-all text-[11px] leading-5 text-[#5f6c66]">
          {token}
        </code>
      </details>
      {error ? (
        <p role="alert" className="mt-3 text-xs text-[#b34831]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
