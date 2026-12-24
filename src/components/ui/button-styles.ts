import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "lime" | "ghost" | "danger";
type ButtonSize = "sm" | "md" | "icon";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-ink text-white hover:bg-ink-soft shadow-[0_14px_30px_-20px_rgba(19,32,28,0.9)]",
  secondary:
    "border border-line bg-white text-ink-soft hover:border-line-hover hover:bg-canvas",
  lime:
    "bg-lime text-ink hover:bg-lime-hover active:bg-lime-pressed shadow-[0_14px_30px_-20px_rgba(123,165,26,0.9)]",
  ghost: "text-muted hover:bg-canvas hover:text-ink",
  danger:
    "border border-danger-line bg-danger-soft text-danger hover:bg-danger-hover",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  icon: "h-10 w-10 p-0",
};

export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    "inline-flex items-center justify-center rounded-full font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100",
    variants[variant],
    sizes[size],
    className,
  );
}
