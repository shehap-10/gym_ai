import type { Metadata } from "next";
import { connection } from "next/server";
import { MemberDashboard } from "@/features/dashboard/components/MemberDashboard";
import { StaffDashboard } from "@/features/dashboard/components/StaffDashboard";
import { getDashboardData } from "@/features/dashboard/queries";
import { requirePageSession } from "@/server/auth/require-page-session";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

export default async function DashboardPage() {
  await connection();
  const session = await requirePageSession();
  const data = await getDashboardData(session);

  return data.kind === "staff" ? (
    <StaffDashboard data={data} />
  ) : (
    <MemberDashboard data={data} />
  );
}
