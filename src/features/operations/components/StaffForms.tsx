"use client";

import {
  createStaffAction,
  setStaffActiveAction,
  updateStaffAction,
} from "@/app/(app)/actions";
import {
  ActionForm,
  operationFieldClassName,
} from "./ActionForm";

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required = false,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-xs font-medium text-[#4e5b55]">
      {label}
      <input
        name={name}
        type={type}
        defaultValue={defaultValue}
        required={required}
        minLength={type === "password" ? 8 : undefined}
        className={`${operationFieldClassName} mt-1.5`}
      />
    </label>
  );
}

export function CreateStaffForm() {
  return (
    <ActionForm
      action={createStaffAction}
      submitLabel="Create account"
      successMessage="Staff account created."
      resetOnSuccess
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" required />
        <Field label="Temporary password" name="password" type="password" required />
        <Field label="Full name" name="fullName" required />
        <Field label="Phone" name="phone" />
        <label className="block text-xs font-medium text-[#4e5b55]">
          Role
          <select name="role" defaultValue="STAFF" className={`${operationFieldClassName} mt-1.5`}>
            <option value="STAFF">Staff</option>
            <option value="TRAINER">Trainer</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
      </div>
    </ActionForm>
  );
}

export function EditStaffForm({
  staffId,
  fullName,
  phone,
  role,
}: {
  staffId: string;
  fullName: string | null;
  phone: string | null;
  role: "ADMIN" | "STAFF" | "TRAINER";
}) {
  const action = updateStaffAction.bind(null, staffId);
  return (
    <ActionForm
      action={action}
      submitLabel="Save account"
      successMessage="Staff account updated."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name" name="fullName" defaultValue={fullName ?? ""} required />
        <Field label="Phone" name="phone" defaultValue={phone ?? ""} />
        <label className="block text-xs font-medium text-[#4e5b55]">
          Role
          <select name="role" defaultValue={role} className={`${operationFieldClassName} mt-1.5`}>
            <option value="STAFF">Staff</option>
            <option value="TRAINER">Trainer</option>
            <option value="ADMIN">Admin</option>
          </select>
        </label>
      </div>
    </ActionForm>
  );
}

export function StaffStatusButton({
  staffId,
  active,
}: {
  staffId: string;
  active: boolean;
}) {
  const action = setStaffActiveAction.bind(null, staffId, active);
  return (
    <ActionForm
      action={action}
      submitLabel={active ? "Reactivate" : "Deactivate"}
      successMessage={active ? "Account reactivated." : "Account deactivated."}
      confirmMessage={
        active
          ? "Reactivate this account?"
          : "Deactivate this account and remove it from future class assignments?"
      }
    />
  );
}
