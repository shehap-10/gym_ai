"use server";

import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import {
  assignMembershipForActor,
  createMembershipPlanForActor,
  membershipActionForActor,
  updateMembershipPlanForActor,
} from "@/server/access/memberships";
import {
  createStaffForActor,
  setStaffActiveForActor,
  updateStaffForActor,
} from "@/server/access/staff";
import {
  cancelClassForActor,
  createClassesForActor,
  updateClassForActor,
} from "@/server/access/classes";
import {
  createMemberForActor,
  setMemberActiveForActor,
  updateMemberForActor,
} from "@/server/access/members";
import { manageBookingForActor } from "@/server/access/bookings";
import { createGateTokenForActor } from "@/server/access/gate";
import {
  updateOwnProfileForActor,
} from "@/server/access/profile";
import { AuthError, requireSession } from "@/server/auth/session";

type ActionResult = { ok: true } | { ok: false; error: string };

type GateTokenResult =
  | { ok: true; token: string; expiresAt: string }
  | { ok: false; error: string };

function stringValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function numberValue(formData: FormData, key: string): number {
  return Number(stringValue(formData, key));
}

function optionalString(formData: FormData, key: string): string | undefined {
  const value = stringValue(formData, key).trim();
  return value ? value : undefined;
}

function dateValue(formData: FormData, key: string): string | undefined {
  const value = optionalString(formData, key);
  return value ? new Date(value).toISOString() : undefined;
}

function actionError(error: unknown): ActionResult {
  if (error instanceof AuthError) return { ok: false, error: error.message };
  if (error instanceof ZodError) return { ok: false, error: "Invalid request" };
  console.error(error);
  return { ok: false, error: "Operation failed. Please try again." };
}

export async function registerMemberAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await createMemberForActor(session, {
      email: stringValue(formData, "email"),
      password: stringValue(formData, "password"),
      fullName: stringValue(formData, "fullName"),
      phone: optionalString(formData, "phone") ?? null,
    });
    revalidatePath("/members");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateMemberAction(
  memberId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await updateMemberForActor(session, memberId, {
      email: optionalString(formData, "email"),
      fullName: stringValue(formData, "fullName"),
      phone: optionalString(formData, "phone") ?? null,
    });
    revalidatePath("/members");
    revalidatePath(`/members/${memberId}`);
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function setMemberActiveAction(
  memberId: string,
  active: boolean,
  formData: FormData,
): Promise<ActionResult> {
  void formData;
  try {
    const session = await requireSession();
    await setMemberActiveForActor(session, memberId, { active });
    revalidatePath("/members");
    revalidatePath(`/members/${memberId}`);
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function createMembershipPlanAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await createMembershipPlanForActor(session, {
      name: stringValue(formData, "name"),
      description: stringValue(formData, "description"),
      durationDays: numberValue(formData, "durationDays"),
      priceCents: numberValue(formData, "priceCents"),
      benefits: stringValue(formData, "benefits")
        .split(",")
        .map((benefit) => benefit.trim())
        .filter(Boolean),
      isActive: formData.get("isActive") === "on",
    });
    revalidatePath("/memberships");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateMembershipPlanAction(
  planId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await updateMembershipPlanForActor(session, planId, {
      name: stringValue(formData, "name"),
      description: stringValue(formData, "description"),
      durationDays: numberValue(formData, "durationDays"),
      priceCents: numberValue(formData, "priceCents"),
      benefits: stringValue(formData, "benefits")
        .split(",")
        .map((benefit) => benefit.trim())
        .filter(Boolean),
      isActive: formData.get("isActive") === "on",
    });
    revalidatePath("/memberships");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function assignMembershipAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await assignMembershipForActor(session, {
      memberId: stringValue(formData, "memberId"),
      planId: stringValue(formData, "planId"),
      startsAt: dateValue(formData, "startsAt"),
    });
    revalidatePath("/memberships");
    revalidatePath("/members");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function membershipActionAction(
  membershipId: string,
  action: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const planId = optionalString(formData, "planId");
    await membershipActionForActor(
      session,
      membershipId,
      planId ? { action, planId } : { action },
    );
    revalidatePath("/memberships");
    revalidatePath("/members");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function createStaffAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await createStaffForActor(session, {
      email: stringValue(formData, "email"),
      password: stringValue(formData, "password"),
      fullName: stringValue(formData, "fullName"),
      phone: optionalString(formData, "phone") ?? null,
      role: stringValue(formData, "role"),
    });
    revalidatePath("/staff");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateStaffAction(
  staffId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await updateStaffForActor(session, staffId, {
      fullName: stringValue(formData, "fullName"),
      phone: optionalString(formData, "phone") ?? null,
      role: stringValue(formData, "role"),
    });
    revalidatePath("/staff");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function setStaffActiveAction(
  staffId: string,
  active: boolean,
  formData: FormData,
): Promise<ActionResult> {
  void formData;
  try {
    const session = await requireSession();
    await setStaffActiveForActor(session, staffId, { active });
    revalidatePath("/staff");
    revalidatePath("/classes");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function createClassAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await createClassesForActor(session, {
      name: stringValue(formData, "name"),
      description: stringValue(formData, "description"),
      instructorId: optionalString(formData, "instructorId") ?? null,
      startsAt: dateValue(formData, "startsAt"),
      durationMinutes: numberValue(formData, "durationMinutes"),
      capacity: numberValue(formData, "capacity"),
      repeatWeeks: numberValue(formData, "repeatWeeks"),
    });
    revalidatePath("/classes");
    revalidatePath("/dashboard");
    revalidatePath("/trainer");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateClassAction(
  classId: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await updateClassForActor(session, classId, {
      name: stringValue(formData, "name"),
      description: stringValue(formData, "description"),
      instructorId: optionalString(formData, "instructorId") ?? null,
      startsAt: dateValue(formData, "startsAt"),
      durationMinutes: numberValue(formData, "durationMinutes"),
      capacity: numberValue(formData, "capacity"),
    });
    revalidatePath("/classes");
    revalidatePath("/dashboard");
    revalidatePath("/bookings");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelClassAction(
  classId: string,
  formData: FormData,
): Promise<ActionResult> {
  void formData;
  try {
    const session = await requireSession();
    await cancelClassForActor(session, classId);
    revalidatePath("/classes");
    revalidatePath("/dashboard");
    revalidatePath("/bookings");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function manageBookingAction(
  bookingId: string,
  action: string,
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    const gymClassId = optionalString(formData, "gymClassId");
    await manageBookingForActor(
      session,
      bookingId,
      gymClassId ? { action, gymClassId } : { action },
    );
    revalidatePath("/bookings");
    revalidatePath("/classes");
    revalidatePath("/dashboard");
    revalidatePath("/trainer");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function updateProfileAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    const session = await requireSession();
    await updateOwnProfileForActor(session, {
      fullName: stringValue(formData, "fullName"),
      phone: optionalString(formData, "phone") ?? null,
    });
    revalidatePath("/profile");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (error) {
    return actionError(error);
  }
}

export async function refreshGateTokenAction(): Promise<GateTokenResult> {
  try {
    const session = await requireSession();
    const result = await createGateTokenForActor(session);
    return {
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt.toISOString(),
    };
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, error: error.message };
    }
    if (error instanceof ZodError) {
      return { ok: false, error: "Invalid request" };
    }
    console.error(error);
    return { ok: false, error: "Could not refresh gate token." };
  }
}
