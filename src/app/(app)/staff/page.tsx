import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import {
  CreateStaffForm,
  EditStaffForm,
  StaffStatusButton,
} from "@/features/operations/components/StaffForms";
import { listStaffForActor } from "@/server/access/staff";
import {
  hasPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { requirePageSession } from "@/server/auth/require-page-session";
import { formatRole } from "@/lib/format";

export const metadata: Metadata = { title: "Staff" };
export const instant = false;

export default async function StaffPage() {
  await connection();
  const session = await requirePageSession();
  if (!hasPermission(session.role, PERMISSIONS.USERS_MANAGE)) {
    redirect("/dashboard");
  }

  const staff = await listStaffForActor(session);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Administration"
        title="Staff accounts"
        description="Create staff and administrator accounts, assign roles and deactivate accounts when needed."
      />

      <SectionCard title="Create account" description="Add a staff or administrator account.">
        <CreateStaffForm />
      </SectionCard>

      <SectionCard
        title={`${staff.length} accounts`}
        description="Administrative and staff users."
      >
        <ul className="divide-y divide-[#f0eee7]">
          {staff.map((account) => (
            <li key={account.id} className="py-5 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={account.email} size="md" />
                  <div>
                    <p className="text-sm font-semibold text-[#13201c]">
                      {account.email}
                    </p>
                    <p className="text-xs text-[#8a948f]">
                      {formatRole(account.role)}
                    </p>
                  </div>
                </div>
                <Badge tone={account.isActive ? "success" : "neutral"}>
                  {account.isActive ? "Active" : "Inactive"}
                </Badge>
              </div>
              <details className="mt-4 rounded-2xl border border-[#eeece5] bg-[#fbfaf6] px-4 py-3">
                <summary className="cursor-pointer text-xs font-semibold text-[#33413b]">
                  Edit account
                </summary>
                <div className="mt-4">
                  <EditStaffForm
                    staffId={account.id}
                    fullName={account.fullName}
                    phone={account.phone}
                    role={account.role as "ADMIN" | "STAFF" | "TRAINER"}
                  />
                </div>
              </details>
              <div className="mt-3">
                <StaffStatusButton
                  staffId={account.id}
                  active={!account.isActive}
                />
              </div>
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
