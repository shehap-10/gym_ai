"use client";

import { updateProfileAction } from "@/app/(app)/actions";
import {
  ActionForm,
  operationFieldClassName,
} from "./ActionForm";

export function ProfileForm({
  fullName,
  phone,
}: {
  fullName: string | null;
  phone: string | null;
}) {
  return (
    <ActionForm
      action={updateProfileAction}
      submitLabel="Save profile"
      successMessage="Profile updated."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-medium text-[#4e5b55]">
          Full name
          <input
            name="fullName"
            defaultValue={fullName ?? ""}
            required
            className={`${operationFieldClassName} mt-1.5`}
          />
        </label>
        <label className="block text-xs font-medium text-[#4e5b55]">
          Phone
          <input
            name="phone"
            defaultValue={phone ?? ""}
            className={`${operationFieldClassName} mt-1.5`}
          />
        </label>
      </div>
    </ActionForm>
  );
}
