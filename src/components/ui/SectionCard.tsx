import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-[28px] border border-[#e4e2d9] bg-white shadow-[0_1px_2px_rgba(19,32,28,0.03),0_24px_55px_-42px_rgba(19,32,28,0.35)]",
        className,
      )}
    >
      {title || action ? (
        <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            {title ? (
              <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#13201c]">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-1 text-[13px] leading-5 text-[#7b8781]">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={cn("px-5 pb-5 pt-4 sm:px-6 sm:pb-6", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}
