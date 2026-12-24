import Link from "next/link";
import { LogoMark } from "@/components/icons";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md rounded-[32px] border border-[#e4e2d9] bg-white p-8 text-center shadow-[0_24px_70px_-45px_rgba(19,32,28,0.5)] sm:p-10">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#13201c] text-[#c7f464]">
          <LogoMark className="h-7 w-7" />
        </span>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a948f]">
          404 — Off the floor
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#13201c]">
          This page took a rest day.
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#6b7771]">
          The page you&apos;re looking for doesn&apos;t exist or may have been
          moved.
        </p>
        <Link
          href="/dashboard"
          className="mt-7 inline-flex items-center justify-center rounded-full bg-[#13201c] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#22352f] active:scale-[0.98]"
        >
          Back to dashboard
        </Link>
      </div>
    </main>
  );
}
