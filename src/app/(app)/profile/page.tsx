import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui/PageHeader";
import { SectionCard } from "@/components/ui/SectionCard";
import { ProfileForm } from "@/features/operations/components/ProfileForm";
import { getCurrentUserProfile } from "@/server/access/profile";
import { requirePageSession } from "@/server/auth/require-page-session";
import { formatRole } from "@/lib/format";

export const metadata: Metadata = { title: "Profile" };
export const instant = false;

export default async function ProfilePage() {
  await connection();
  const session = await requirePageSession();
  const profile = await getCurrentUserProfile(session);

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Update the permitted details on your gym account."
      />
      <SectionCard
        title="Personal details"
        description={`${formatRole(profile.role)} · ${profile.email}`}
      >
        <ProfileForm fullName={profile.fullName} phone={profile.phone} />
      </SectionCard>
    </div>
  );
}
