import Link from "next/link";
import { cn } from "@/lib/cn";

export type FilterTabItem = {
  href: string;
  label: string;
  count?: number;
  active: boolean;
};

export function FilterTabs({ items }: { items: FilterTabItem[] }) {
  return (
    <nav
      aria-label="Filter results"
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-[22px] border border-[#e4e2d9] bg-white/80 p-1.5 shadow-[0_1px_2px_rgba(19,32,28,0.03)] sm:rounded-full"
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.active ? "page" : undefined}
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition",
            item.active
              ? "bg-[#13201c] text-white shadow-sm"
              : "text-[#66726c] hover:bg-[#f1f0e9] hover:text-[#13201c]",
          )}
        >
          {item.label}
          {item.count !== undefined ? (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                item.active
                  ? "bg-white/15 text-white/85"
                  : "bg-[#efeee7] text-[#6b7771]",
              )}
            >
              {item.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
