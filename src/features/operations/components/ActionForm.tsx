"use client";

import {
  type FormEvent,
  type ReactNode,
  useRef,
  useState,
  useTransition,
} from "react";
import { buttonClassName } from "@/components/ui/button-styles";
import { cn } from "@/lib/cn";

export type ActionResult = { ok: true } | { ok: false; error: string };

export const operationFieldClassName =
  "h-11 w-full rounded-xl border border-[#e4e2d9] bg-white px-3.5 text-sm text-[#13201c] outline-none transition placeholder:text-[#a3ada8] focus:border-[#7ba51a] focus:ring-4 focus:ring-[#c7f464]/20";

export function ActionForm({
  action,
  children,
  submitLabel,
  successMessage,
  confirmMessage,
  resetOnSuccess = false,
  className,
}: {
  action: (formData: FormData) => Promise<ActionResult>;
  children?: ReactNode;
  submitLabel: string;
  successMessage: string;
  confirmMessage?: string;
  resetOnSuccess?: boolean;
  className?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    const formData = new FormData(event.currentTarget);
    setMessage(null);
    setIsError(false);
    startTransition(async () => {
      const result = await action(formData);
      if (result.ok) {
        setMessage(successMessage);
        setIsError(false);
        if (resetOnSuccess) formRef.current?.reset();
      } else {
        setMessage(result.error);
        setIsError(true);
      }
    });
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className={cn("space-y-4", className)}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className={buttonClassName({ variant: "primary", size: "sm" })}
        >
          {isPending ? "Saving…" : submitLabel}
        </button>
        {message ? (
          <p
            role={isError ? "alert" : "status"}
            className={cn(
              "text-xs",
              isError ? "text-[#b34831]" : "text-[#4f6818]",
            )}
          >
            {message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
