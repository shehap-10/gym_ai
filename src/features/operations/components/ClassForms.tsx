"use client";

import {
  cancelClassAction,
  createClassAction,
  updateClassAction,
} from "@/app/(app)/actions";
import {
  ActionForm,
  operationFieldClassName,
} from "./ActionForm";

function localDateTime(value: Date): string {
  const offset = value.getTimezoneOffset() * 60_000;
  return new Date(value.getTime() - offset).toISOString().slice(0, 16);
}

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

export function CreateClassForm({
  instructors,
}: {
  instructors: Array<{ id: string; email: string }>;
}) {
  return (
    <ActionForm
      action={createClassAction}
      submitLabel="Create class"
      successMessage="Class scheduled."
      resetOnSuccess
    >
      <ClassFields instructors={instructors} />
    </ActionForm>
  );
}

export function EditClassForm({
  classId,
  name,
  description,
  instructorId,
  startsAt,
  durationMinutes,
  capacity,
  instructors,
}: {
  classId: string;
  name: string;
  description: string;
  instructorId: string | null;
  startsAt: Date;
  durationMinutes: number;
  capacity: number;
  instructors: Array<{ id: string; email: string }>;
}) {
  const action = updateClassAction.bind(null, classId);
  return (
    <ActionForm
      action={action}
      submitLabel="Save class"
      successMessage="Class updated."
    >
      <ClassFields
        instructors={instructors}
        name={name}
        description={description}
        instructorId={instructorId}
        startsAt={startsAt}
        durationMinutes={durationMinutes}
        capacity={capacity}
      />
    </ActionForm>
  );
}

function ClassFields({
  instructors,
  name,
  description,
  instructorId,
  startsAt,
  durationMinutes,
  capacity,
}: {
  instructors: Array<{ id: string; email: string }>;
  name?: string;
  description?: string;
  instructorId?: string | null;
  startsAt?: Date;
  durationMinutes?: number;
  capacity?: number;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Class name" name="name" defaultValue={name} required />
      <label className="block text-xs font-medium text-[#4e5b55]">
        Instructor
        <select
          name="instructorId"
          defaultValue={instructorId ?? ""}
          className={`${operationFieldClassName} mt-1.5`}
        >
          <option value="">Unassigned</option>
          {instructors.map((instructor) => (
            <option key={instructor.id} value={instructor.id}>
              {instructor.email}
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Starts at"
        name="startsAt"
        type="datetime-local"
        defaultValue={startsAt ? localDateTime(startsAt) : undefined}
        required
      />
      <Field
        label="Duration (minutes)"
        name="durationMinutes"
        type="number"
        defaultValue={durationMinutes?.toString()}
        required
      />
      <Field
        label="Capacity"
        name="capacity"
        type="number"
        defaultValue={capacity?.toString()}
        required
      />
      {startsAt === undefined ? (
        <Field
          label="Repeat weekly for"
          name="repeatWeeks"
          type="number"
          defaultValue="0"
          required
        />
      ) : null}
      <label className="block text-xs font-medium text-[#4e5b55] sm:col-span-2">
        Description
        <textarea
          name="description"
          defaultValue={description}
          rows={3}
          className={`${operationFieldClassName} mt-1.5 h-auto py-3`}
        />
      </label>
    </div>
  );
}

export function CancelClassButton({ classId }: { classId: string }) {
  const action = cancelClassAction.bind(null, classId);
  return (
    <ActionForm
      action={action}
      submitLabel="Cancel class"
      successMessage="Class cancelled."
      confirmMessage="Cancel this class and cancel all confirmed bookings?"
    />
  );
}
