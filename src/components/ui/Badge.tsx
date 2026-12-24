import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "info"
  | "brand"
  | "dark";

const toneClasses: Record<BadgeTone, string> = {
  success: "bg-emerald-50 text-emerald-800 ring-emerald-600/15",
  warning: "bg-amber-50 text-amber-800 ring-amber-600/15",
  danger: "bg-rose-50 text-rose-800 ring-rose-600/15",
  neutral: "bg-stone-100 text-stone-700 ring-stone-500/15",
  info: "bg-sky-50 text-sky-800 ring-sky-600/15",
  brand: "bg-[#e8f9c4] text-[#334d0a] ring-[#a8d83a]/40",
  dark: "bg-[#13201c] text-[#f4f7f1] ring-white/10",
};

const dotClasses: Record<BadgeTone, string> = {
  success: "bg-emerald-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
  neutral: "bg-stone-400",
  info: "bg-sky-500",
  brand: "bg-[#7ba51a]",
  dark: "bg-[#c7f464]",
};

export function Badge({
  children,
  tone = "neutral",
  dot = false,
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none tracking-wide ring-1 ring-inset",
        toneClasses[tone],
        className,
      )}
    >
      {dot ? (
        <span
          className={cn("h-1.5 w-1.5 rounded-full", dotClasses[tone])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
