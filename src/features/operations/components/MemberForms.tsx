"use client";

import {
  registerMemberAction,
  setMemberActiveAction,
  updateMemberAction,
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

export function RegisterMemberForm() {
  return (
    <ActionForm
      action={registerMemberAction}
      submitLabel="Register member"
      successMessage="Member registered."
      resetOnSuccess
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" required />
        <Field label="Temporary password" name="password" type="password" required />
        <Field label="Full name" name="fullName" required />
        <Field label="Phone" name="phone" />
      </div>
    </ActionForm>
  );
}

export function EditMemberForm({
  memberId,
  email,
  fullName,
  phone,
}: {
  memberId: string;
  email: string;
  fullName: string | null;
  phone: string | null;
}) {
  const action = updateMemberAction.bind(null, memberId);
  return (
    <ActionForm
      action={action}
      submitLabel="Save member"
      successMessage="Member updated."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Email" name="email" type="email" defaultValue={email} />
        <Field label="Full name" name="fullName" defaultValue={fullName ?? ""} required />
        <Field label="Phone" name="phone" defaultValue={phone ?? ""} />
      </div>
    </ActionForm>
  );
}

export function MemberStatusButton({
  memberId,
  active,
}: {
  memberId: string;
  active: boolean;
}) {
  const action = setMemberActiveAction.bind(null, memberId, active);
  return (
    <ActionForm
      action={action}
      submitLabel={active ? "Reactivate" : "Deactivate"}
      successMessage={active ? "Member reactivated." : "Member deactivated."}
      confirmMessage={
        active
          ? "Reactivate this member?"
          : "Deactivate this member and cancel future confirmed bookings?"
      }
    />
  );
}
