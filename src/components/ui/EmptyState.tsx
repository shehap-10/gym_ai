import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[28px] border border-dashed border-[#d9d7cd] bg-white/60 px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eef3e2] text-[#4e6a16]">
        {icon}
      </div>
      <h3 className="text-lg font-semibold tracking-tight text-[#13201c]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-[#78847e]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
