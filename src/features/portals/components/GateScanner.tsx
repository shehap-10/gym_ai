"use client";

import { useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { CheckCircleIcon, CloseIcon } from "@/components/icons";
import { buttonClassName } from "@/components/ui/button-styles";
import { formatDateTime, formatMemberName } from "@/lib/format";

type RecentCheckIn = {
  id: string;
  memberEmail: string;
  memberFullName: string | null;
  membershipStatus: "ACTIVE" | "EXPIRED" | "CANCELLED" | "SUSPENDED";
  planName: string;
  checkedInAt: string;
};

type GateResult = {
  member: { id: string; email: string; fullName: string | null };
  membership: {
    id: string;
    planName: string;
    status: "ACTIVE";
    startsAt: string;
    endsAt: string;
  };
  checkedInAt: string;
};

export function GateScanner({
  initialRecent,
}: {
  initialRecent: RecentCheckIn[];
}) {
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [result, setResult] = useState<GateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recent, setRecent] = useState(initialRecent);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  async function validateToken(value: string) {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/gate/validate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: value }),
      });
      const payload = (await response.json()) as {
        result?: GateResult;
        error?: string;
      };
      const gateResult = payload.result;
      if (!response.ok || !gateResult) {
        setError(payload.error ?? "Gate token rejected.");
        return;
      }
      setResult(gateResult);
      setRecent((current) => [
        {
          id: `${gateResult.checkedInAt}-${gateResult.member.id}`,
          memberEmail: gateResult.member.email,
          memberFullName: gateResult.member.fullName,
          membershipStatus: "ACTIVE" as const,
          planName: gateResult.membership.planName,
          checkedInAt: gateResult.checkedInAt,
        },
        ...current,
      ].slice(0, 20));
    } catch {
      setError("Network error. Try the token again.");
    } finally {
      setLoading(false);
    }
  }

  async function stopCamera() {
    const scanner = scannerRef.current;
    if (!scanner) return;
    try {
      await scanner.stop();
      scanner.clear();
    } catch {
      // The camera may already have stopped after a successful scan.
    }
    scannerRef.current = null;
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode("gate-camera");
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        async (value) => {
          await validateToken(value);
          await stopCamera();
        },
        () => undefined,
      );
      setCameraActive(true);
    } catch {
      setCameraError("Camera unavailable. Use manual token entry.");
      await stopCamera();
    }
  }

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;
      if (scanner) {
        void scanner.stop().then(() => scanner.clear());
      }
    };
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <div id="gate-camera" className="min-h-[240px] rounded-[22px] bg-[#f7f6f1]" />
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className={buttonClassName({ variant: "primary", size: "sm" })}
          >
            {cameraActive ? "Stop camera" : "Start camera"}
          </button>
          {cameraActive ? (
            <span className="self-center text-xs text-[#5f6c66]">
              Point the camera at a member QR.
            </span>
          ) : null}
        </div>
        {cameraError ? (
          <p role="alert" className="mt-2 text-xs text-[#b34831]">
            {cameraError}
          </p>
        ) : null}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void validateToken(token);
        }}
        className="flex gap-2"
      >
        <label htmlFor="gate-token" className="sr-only">
          Gate token
        </label>
        <input
          id="gate-token"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required
          placeholder="Paste gate token"
          className="h-10 min-w-0 flex-1 rounded-full border border-[#e4e2d9] bg-white px-4 text-xs text-[#13201c] outline-none focus:border-[#7ba51a]"
        />
        <button
          type="submit"
          disabled={loading}
          className={buttonClassName({ variant: "secondary", size: "sm" })}
        >
          Validate
        </button>
      </form>

      {result ? (
        <div role="status" className="rounded-2xl border border-[#d8e9b0] bg-[#f2f9e3] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#40591a]">
            <CheckCircleIcon className="h-4 w-4" />
            Gate access allowed
          </p>
          <p className="mt-2 text-sm font-semibold text-[#13201c]">
            {formatMemberName(result.member.email)}
          </p>
          <p className="text-xs text-[#5f6c66]">
            {result.membership.planName} · Active
          </p>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-2xl border border-[#f0d0c7] bg-[#fff5f2] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-[#8f3927]">
            <CloseIcon className="h-4 w-4" />
            Gate access rejected
          </p>
          <p className="mt-1 text-xs text-[#8f3927]">{error}</p>
        </div>
      ) : null}

      <div>
        <h3 className="text-sm font-semibold text-[#13201c]">Recent check-ins</h3>
        <ul className="mt-3 space-y-2">
          {recent.map((item) => (
            <li key={item.id} className="rounded-2xl border border-[#eeece5] bg-[#fbfaf6] p-3">
              <p className="text-xs font-semibold text-[#13201c]">
                {item.memberFullName ?? formatMemberName(item.memberEmail)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#8a948f]">
                {item.planName} · {formatDateTime(new Date(item.checkedInAt))}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
