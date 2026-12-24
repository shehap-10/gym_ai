"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from "@/components/icons";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);

    if (!email.trim() || !password) {
      setError("Enter your email and password to continue.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (!response.ok) {
        let message = "Unable to sign in. Please try again.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // Keep the generic message when the body is not JSON.
        }
        setError(message);
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-[#f0d0c8] bg-[#fff7f4] px-4 py-3 text-sm text-[#9f3d27]"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      ) : null}

      <div>
        <label
          htmlFor="email"
          className="mb-2 block text-[13px] font-semibold text-[#2f3d38]"
        >
          Email address
        </label>
        <div className="relative">
          <MailIcon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a948f]" />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@club.com"
            className="h-12 w-full rounded-2xl border border-[#dddbd1] bg-white pl-11 pr-4 text-sm text-[#13201c] shadow-[0_1px_2px_rgba(19,32,28,0.04)] outline-none transition placeholder:text-[#a3ada8] focus:border-[#7ba51a] focus:ring-4 focus:ring-[#c7f464]/25"
          />
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <label
            htmlFor="password"
            className="block text-[13px] font-semibold text-[#2f3d38]"
          >
            Password
          </label>
          <span className="text-xs text-[#8a948f]">Case sensitive</span>
        </div>
        <div className="relative">
          <LockIcon className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#8a948f]" />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            className="h-12 w-full rounded-2xl border border-[#dddbd1] bg-white pl-11 pr-12 text-sm text-[#13201c] shadow-[0_1px_2px_rgba(19,32,28,0.04)] outline-none transition placeholder:text-[#a3ada8] focus:border-[#7ba51a] focus:ring-4 focus:ring-[#c7f464]/25"
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted transition hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2"
          >
            {showPassword ? (
              <EyeOffIcon className="h-[18px] w-[18px]" />
            ) : (
              <EyeIcon className="h-[18px] w-[18px]" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="group flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink text-sm font-semibold text-white shadow-[0_18px_35px_-20px_rgba(19,32,28,0.9)] transition hover:bg-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting ? (
          <>
            <span
              className="animate-spin-slow h-4 w-4 rounded-full border-2 border-white/30 border-t-white"
              aria-hidden="true"
            />
            Signing in…
          </>
        ) : (
          <>
            Sign in
            <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </>
        )}
      </button>

      <div className="flex items-center gap-3 pt-1 text-[11px] text-[#8a948f]">
        <span className="h-px flex-1 bg-[#e4e2d9]" />
        <span>Protected by role-based access</span>
        <span className="h-px flex-1 bg-[#e4e2d9]" />
      </div>
    </form>
  );
}
