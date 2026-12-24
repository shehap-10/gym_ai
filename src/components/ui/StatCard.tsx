import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const toneStyles = {
  default: {
    card: "border-[#e4e2d9] bg-white text-[#13201c]",
    icon: "bg-[#f0f5e3] text-[#4c6a12]",
    label: "text-[#75817b]",
    hint: "text-[#7b8781]",
  },
  ink: {
    card: "border-transparent bg-[#13201c] text-white",
    icon: "bg-white/10 text-[#c7f464]",
    label: "text-white/55",
    hint: "text-white/55",
  },
  lime: {
    card: "border-transparent bg-[#c7f464] text-[#17240f]",
    icon: "bg-[#17240f]/10 text-[#213512]",
    label: "text-[#3d521f]",
    hint: "text-[#3d521f]",
  },
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: keyof typeof toneStyles;
  className?: string;
}) {
  const styles = toneStyles[tone];
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[26px] border p-5 shadow-[0_1px_2px_rgba(19,32,28,0.04),0_18px_40px_-30px_rgba(19,32,28,0.35)] sm:p-6",
        styles.card,
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <p className={cn("text-[11px] font-semibold uppercase tracking-[0.16em]", styles.label)}>
          {label}
        </p>
        {icon ? (
          <span
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
              styles.icon,
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p className="mt-5 text-3xl font-semibold tracking-[-0.04em] tabular-nums sm:text-[34px]">
        {value}
      </p>
      {hint ? <p className={cn("mt-1.5 text-xs leading-5", styles.hint)}>{hint}</p> : null}
      {tone === "ink" ? (
        <div
          className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[#c7f464]/15 blur-2xl"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}
