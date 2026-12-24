import { cn } from "@/lib/cn";
import { getInitials } from "@/lib/format";

const palettes = [
  "from-[#e2f8ad] to-[#b8df5b] text-[#1d3410]",
  "from-[#fbe0d5] to-[#f0a78c] text-[#4b1f12]",
  "from-[#d9e9f7] to-[#9fc6e8] text-[#12304a]",
  "from-[#ebe2f8] to-[#c2a7e8] text-[#33204f]",
  "from-[#f7ebc7] to-[#e7c96f] text-[#44340b]",
  "from-[#d8f0ea] to-[#9dd6c8] text-[#103a31]",
];

const sizeClasses = {
  sm: "h-8 w-8 text-[10px]",
  md: "h-10 w-10 text-xs",
  lg: "h-14 w-14 text-sm",
  xl: "h-20 w-20 text-lg",
};

function paletteFor(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return palettes[hash % palettes.length]!;
}

export function Avatar({
  name,
  size = "md",
  className,
  decorative = true,
}: {
  name: string;
  size?: keyof typeof sizeClasses;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold tracking-tight ring-2 ring-white",
        paletteFor(name),
        sizeClasses[size],
        className,
      )}
      aria-hidden={decorative ? "true" : undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
    >
      {getInitials(name)}
    </span>
  );
}
