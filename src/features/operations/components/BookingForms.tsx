"use client";

import { manageBookingAction } from "@/app/(app)/actions";
import {
  ActionForm,
  operationFieldClassName,
} from "./ActionForm";

export function CheckInButton({ bookingId }: { bookingId: string }) {
  const action = manageBookingAction.bind(null, bookingId, "check-in");
  return (
    <ActionForm
      action={action}
      submitLabel="Check in"
      successMessage="Member checked in."
      confirmMessage="Mark this member as attended?"
    />
  );
}

export function RescheduleBookingForm({
  bookingId,
  classes,
}: {
  bookingId: string;
  classes: Array<{ id: string; name: string }>;
}) {
  const action = manageBookingAction.bind(null, bookingId, "reschedule");
  return (
    <ActionForm
      action={action}
      submitLabel="Reschedule"
      successMessage="Booking rescheduled."
      confirmMessage="Move this booking to the selected class?"
    >
      <label className="block text-xs font-medium text-[#4e5b55]">
        Target class
        <select
          name="gymClassId"
          required
          className={`${operationFieldClassName} mt-1.5`}
        >
          <option value="">Select a class</option>
          {classes.map((gymClass) => (
            <option key={gymClass.id} value={gymClass.id}>
              {gymClass.name}
            </option>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
