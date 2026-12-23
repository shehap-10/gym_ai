export type ClassActionState = {
  alreadyBooked: boolean;
  disabledReason: string | null;
};

export function getClassActionState({
  alreadyBooked,
  hasActiveMembership,
  availableSeats,
}: {
  alreadyBooked: boolean;
  hasActiveMembership: boolean;
  availableSeats: number;
}): ClassActionState {
  if (alreadyBooked) return { alreadyBooked: true, disabledReason: null };
  if (availableSeats <= 0) {
    return { alreadyBooked: false, disabledReason: "Class full" };
  }
  if (!hasActiveMembership) {
    return { alreadyBooked: false, disabledReason: "Membership required" };
  }
  return { alreadyBooked: false, disabledReason: null };
}
