import { cn } from "@/lib/cn";

type ButtonVariant = "primary" | "secondary" | "lime" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-[#13201c] text-white hover:bg-[#22352f] shadow-[0_14px_30px_-20px_rgba(19,32,28,0.9)]",
  secondary:
    "border border-[#e0ded4] bg-white text-[#24332e] hover:border-[#cfccc0] hover:bg-[#faf9f4]",
  lime: "bg-[#c7f464] text-[#13201c] hover:bg-[#d3f884] shadow-[0_14px_30px_-20px_rgba(123,165,26,0.9)]",
  ghost: "text-[#4e5b55] hover:bg-[#efeee7] hover:text-[#13201c]",
  danger:
    "border border-[#f0d0c8] bg-[#fff7f4] text-[#a5432c] hover:bg-[#fdece6]",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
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
    "inline-flex items-center justify-center rounded-full font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100",
    variants[variant],
    sizes[size],
    className,
  );
}
