"use client";

import {
  assignMembershipAction,
  createMembershipPlanAction,
  membershipActionAction,
  updateMembershipPlanAction,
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
        className={`${operationFieldClassName} mt-1.5`}
      />
    </label>
  );
}

export function CreatePlanForm() {
  return (
    <ActionForm
      action={createMembershipPlanAction}
      submitLabel="Create plan"
      successMessage="Membership plan created."
      resetOnSuccess
    >
      <PlanFields />
    </ActionForm>
  );
}

export function EditPlanForm({
  planId,
  name,
  description,
  durationDays,
  priceCents,
  benefits,
  isActive,
}: {
  planId: string;
  name: string;
  description: string;
  durationDays: number;
  priceCents: number;
  benefits: string[];
  isActive: boolean;
}) {
  const action = updateMembershipPlanAction.bind(null, planId);
  return (
    <ActionForm
      action={action}
      submitLabel="Save plan"
      successMessage="Membership plan updated."
    >
      <PlanFields
        name={name}
        description={description}
        durationDays={durationDays}
        priceCents={priceCents}
        benefits={benefits}
        isActive={isActive}
      />
    </ActionForm>
  );
}

function PlanFields({
  name,
  description,
  durationDays,
  priceCents,
  benefits,
  isActive,
}: {
  name?: string;
  description?: string;
  durationDays?: number;
  priceCents?: number;
  benefits?: string[];
  isActive?: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Plan name" name="name" defaultValue={name} required />
      <Field
        label="Duration (days)"
        name="durationDays"
        type="number"
        defaultValue={durationDays?.toString()}
        required
      />
      <Field
        label="Price (cents)"
        name="priceCents"
        type="number"
        defaultValue={priceCents?.toString()}
        required
      />
      <Field
        label="Benefits (comma separated)"
        name="benefits"
        defaultValue={benefits?.join(", ")}
      />
      <label className="block text-xs font-medium text-[#4e5b55] sm:col-span-2">
        Description
        <textarea
          name="description"
          defaultValue={description}
          rows={3}
          className={`${operationFieldClassName} mt-1.5 h-auto py-3`}
        />
      </label>
      <label className="flex items-center gap-2 text-xs font-medium text-[#4e5b55]">
        <input
          name="isActive"
          type="checkbox"
          defaultChecked={isActive ?? true}
        />
        Plan is active
      </label>
    </div>
  );
}

export function AssignMembershipForm({
  members,
  plans,
}: {
  members: Array<{ id: string; email: string }>;
  plans: Array<{ id: string; name: string }>;
}) {
  return (
    <ActionForm
      action={assignMembershipAction}
      submitLabel="Assign plan"
      successMessage="Membership assigned."
      resetOnSuccess
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-xs font-medium text-[#4e5b55]">
          Member
          <select name="memberId" required className={`${operationFieldClassName} mt-1.5`}>
            <option value="">Select a member</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.email}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-medium text-[#4e5b55]">
          Plan
          <select name="planId" required className={`${operationFieldClassName} mt-1.5`}>
            <option value="">Select a plan</option>
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>
        <Field label="Starts at (optional)" name="startsAt" type="datetime-local" />
      </div>
    </ActionForm>
  );
}

export function MembershipActionButton({
  membershipId,
  action,
  label,
  confirmMessage,
}: {
  membershipId: string;
  action: "activate" | "suspend" | "expire" | "cancel" | "renew";
  label: string;
  confirmMessage: string;
}) {
  const serverAction = membershipActionAction.bind(null, membershipId, action);
  return (
    <ActionForm
      action={serverAction}
      submitLabel={label}
      successMessage={`${label} completed.`}
      confirmMessage={confirmMessage}
    />
  );
}
