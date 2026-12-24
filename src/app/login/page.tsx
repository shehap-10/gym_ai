import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  CalendarIcon,
  CheckCircleIcon,
  LogoMark,
  ShieldIcon,
  TicketIcon,
} from "@/components/icons";
import { getSession } from "@/server/auth/session";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
};

export const instant = false;

const highlights = [
  {
    icon: TicketIcon,
    title: "Real-time seat availability",
    description:
      "Every class shows live capacity, booked seats and remaining spots.",
  },
  {
    icon: CalendarIcon,
    title: "Frictionless bookings",
    description:
      "Members reserve their spot in one tap, with safe retries built in.",
  },
  {
    icon: ShieldIcon,
    title: "Role-aware by design",
    description:
      "Owners, front desk and members each get exactly the right view.",
  },
];

export default async function LoginPage() {
  await connection();
  const session = await getSession();
  if (session) redirect("/dashboard");

  return (
    <main className="grid min-h-screen flex-1 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="hero-grain relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          className="pointer-events-none absolute -right-28 top-24 h-96 w-96 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -right-10 top-40 h-64 w-64 rounded-full border border-[#c7f464]/20"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute bottom-[-9rem] left-[-6rem] h-80 w-80 rounded-full bg-[#c7f464]/10 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative flex items-center justify-between">
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#c7f464] text-[#13201c]">
              <LogoMark className="h-6 w-6" />
            </span>
            <span className="text-xl font-bold tracking-[-0.04em]">forma</span>
          </span>
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/65">
            Club operations
          </span>
        </div>

        <div className="relative max-w-xl py-16">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/75">
            <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#c7f464]" />
            Built for modern fitness clubs
          </p>
          <h1 className="text-5xl font-semibold leading-[1.04] tracking-[-0.045em] xl:text-[64px]">
            Run your club
            <br />
            like{" "}
            <span className="font-serif font-normal italic text-[#c7f464]">
              clockwork.
            </span>
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-7 text-white/65">
            One calm workspace for memberships, classes and bookings — so your
            team can focus on the people on the floor.
          </p>

          <div className="mt-10 space-y-5">
            {highlights.map((item) => (
              <div key={item.title} className="flex items-start gap-4">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.06] text-[#c7f464]">
                  <item.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-6 text-white/55">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-white/45">
          <CheckCircleIcon className="h-4 w-4 text-[#c7f464]" />
          Secure, HttpOnly sessions · Same-origin protected actions
        </div>
      </section>

      <section className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16 xl:px-24">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#13201c] text-[#c7f464]">
              <LogoMark className="h-6 w-6" />
            </span>
            <span className="text-xl font-bold tracking-[-0.04em] text-[#13201c]">
              forma
            </span>
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8a948f]">
            Welcome back
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#13201c] sm:text-4xl">
            Sign in to your club
          </h2>
          <p className="mt-2.5 text-sm leading-6 text-[#6b7771]">
            Enter the credentials provided by your club administrator.
          </p>

          <LoginForm />

          <p className="mt-8 text-center text-xs leading-5 text-[#8a948f]">
            Sessions are stored in a secure, HttpOnly cookie and expire after 7
            days.
          </p>
        </div>
      </section>
    </main>
  );
}
