import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { recordAuditLog } from "@/server/audit/log";
import { getDb } from "@/server/db";
import { isPgUniqueViolation } from "@/server/db/errors";
import {
  memberships,
  membershipPlans,
  paymentAttempts,
  stripeWebhookEvents,
  type PaymentAttempt,
} from "@/server/db/schema";
import { getEnv } from "@/server/env";
import {
  assertPermission,
  PERMISSIONS,
} from "@/server/auth/permissions";
import { AuthError, type Session } from "@/server/auth/session";
import { ROLE } from "@/server/auth/roles";
import {
  idempotencyKeySchema,
  renewalConfirmationSchema,
} from "@/server/auth/validation";
import {
  getStripeClient,
  type StripeClientLike,
} from "@/server/payments/stripe";

const RENEWAL_OPERATION = "MEMBERSHIP_RENEWAL";
const STRIPE_CURRENCY = "usd";
const POLL_INTERVAL_MS = 25;
const POLL_ATTEMPTS = 20;

const stripeWebhookEventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  data: z.object({
    object: z.object({
      id: z.string().min(1),
      payment_status: z.string().optional(),
      payment_intent: z.string().nullable().optional(),
    }),
  }),
});

type StripeWebhookEvent = z.infer<typeof stripeWebhookEventSchema>;

function createRequestHash(input: {
  memberId: string;
  membershipId: string;
  planId: string;
  amountCents: number;
  durationDays: number;
  renewalStartsAt: Date;
  renewalEndsAt: Date;
}): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        operation: RENEWAL_OPERATION,
        memberId: input.memberId,
        membershipId: input.membershipId,
        planId: input.planId,
        amountCents: input.amountCents,
        durationDays: input.durationDays,
        renewalStartsAt: input.renewalStartsAt.toISOString(),
        renewalEndsAt: input.renewalEndsAt.toISOString(),
      }),
    )
    .digest("hex");
}

type ClaimedAttempt = {
  attemptId: string;
  checkoutUrl: string | null;
  status: PaymentAttempt["status"];
  isNew: boolean;
};

async function claimRenewalAttempt(
  actor: Session,
  idempotencyKey: string,
  now: Date,
): Promise<ClaimedAttempt> {
  return getDb().transaction(async (tx) => {
    const [membership] = await tx
      .select()
      .from(memberships)
      .where(eq(memberships.memberId, actor.userId))
      .orderBy(desc(memberships.createdAt))
      .limit(1)
      .for("update");
    if (!membership) throw new AuthError(404, "Membership not found");
    if (membership.status === "SUSPENDED") {
      throw new AuthError(409, "Suspended memberships cannot be renewed");
    }
    if (!membership.planId) {
      throw new AuthError(400, "A membership plan is required");
    }

    const [plan] = await tx
      .select()
      .from(membershipPlans)
      .where(eq(membershipPlans.id, membership.planId))
      .limit(1)
      .for("update");
    if (!plan) throw new AuthError(404, "Membership plan not found");
    if (!plan.isActive) {
      throw new AuthError(409, "Membership plan is inactive");
    }
    if (plan.priceCents <= 0) {
      throw new AuthError(400, "Membership plan is not payable");
    }

    const renewalStartsAt =
      membership.status === "ACTIVE" &&
      membership.endsAt.getTime() > now.getTime()
        ? membership.endsAt
        : now;
    const renewalEndsAt = new Date(
      renewalStartsAt.getTime() + plan.durationDays * 24 * 60 * 60 * 1000,
    );
    const requestHash = createRequestHash({
      memberId: actor.userId,
      membershipId: membership.id,
      planId: plan.id,
      amountCents: plan.priceCents,
      durationDays: plan.durationDays,
      renewalStartsAt,
      renewalEndsAt,
    });

    const [claim] = await tx
      .insert(paymentAttempts)
      .values({
        memberId: actor.userId,
        membershipId: membership.id,
        planId: plan.id,
        planName: plan.name,
        amountCents: plan.priceCents,
        currency: STRIPE_CURRENCY,
        durationDays: plan.durationDays,
        renewalStartsAt,
        renewalEndsAt,
        status: "PENDING",
        idempotencyKey,
        requestHash,
      })
      .onConflictDoNothing({
        target: [
          paymentAttempts.memberId,
          paymentAttempts.idempotencyKey,
        ],
      })
      .returning();

    if (claim) {
      return {
        attemptId: claim.id,
        checkoutUrl: claim.checkoutUrl,
        status: claim.status,
        isNew: true,
      };
    }

    const [existing] = await tx
      .select()
      .from(paymentAttempts)
      .where(
        and(
          eq(paymentAttempts.memberId, actor.userId),
          eq(paymentAttempts.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    if (!existing) {
      throw new Error("Payment idempotency key conflict could not be resolved");
    }
    if (existing.requestHash !== requestHash) {
      throw new AuthError(
        409,
        "Idempotency-Key was already used with a different renewal",
      );
    }
    if (existing.status === "FAILED") {
      throw new AuthError(
        409,
        "Payment attempt failed; use a new Idempotency-Key",
      );
    }
    return {
      attemptId: existing.id,
      checkoutUrl: existing.checkoutUrl,
      status: existing.status,
      isNew: false,
    };
  });
}

async function createCheckoutSession(
  attemptId: string,
  stripeClient: StripeClientLike,
): Promise<{ attemptId: string; checkoutUrl: string }> {
  const [attempt] = await getDb()
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.id, attemptId))
    .limit(1);
  if (!attempt) throw new AuthError(404, "Payment attempt not found");
  if (attempt.checkoutUrl) {
    return { attemptId: attempt.id, checkoutUrl: attempt.checkoutUrl };
  }
  if (attempt.status === "FAILED") {
    throw new AuthError(409, "Payment attempt failed");
  }

  const appUrl = getEnv().APP_URL;
  const session = await stripeClient.checkout.sessions.create(
    {
      mode: "payment",
      success_url: `${appUrl}/member?payment=success`,
      cancel_url: `${appUrl}/member?payment=cancelled`,
      client_reference_id: attempt.memberId,
      metadata: {
        paymentAttemptId: attempt.id,
        memberId: attempt.memberId,
        membershipId: attempt.membershipId,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: attempt.currency,
            unit_amount: attempt.amountCents,
            product_data: {
              name: `${attempt.planName} membership renewal`,
            },
          },
        },
      ],
    },
    { idempotencyKey: `renewal:${attempt.id}` },
  );
  if (!session.url) {
    throw new Error("Stripe Checkout session did not return a URL");
  }

  try {
    const [updated] = await getDb()
      .update(paymentAttempts)
      .set({
        stripeCheckoutSessionId: session.id,
        checkoutUrl: session.url,
        updatedAt: new Date(),
      })
      .where(eq(paymentAttempts.id, attempt.id))
      .returning();
    return { attemptId: updated.id, checkoutUrl: updated.checkoutUrl! };
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      const [existing] = await getDb()
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.stripeCheckoutSessionId, session.id))
        .limit(1);
      if (existing?.checkoutUrl) {
        return { attemptId: existing.id, checkoutUrl: existing.checkoutUrl };
      }
    }
    throw error;
  }
}

async function waitForCheckoutSession(
  attemptId: string,
  stripeClient: StripeClientLike,
): Promise<{ attemptId: string; checkoutUrl: string }> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const [payment] = await getDb()
      .select({
        checkoutUrl: paymentAttempts.checkoutUrl,
        status: paymentAttempts.status,
      })
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, attemptId))
      .limit(1);
    if (payment?.checkoutUrl) {
      return { attemptId, checkoutUrl: payment.checkoutUrl };
    }
    if (payment?.status === "FAILED") {
      throw new AuthError(409, "Payment attempt failed");
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  return createCheckoutSession(attemptId, stripeClient);
}

export async function createMembershipRenewalForActor(
  actor: Session,
  input: unknown,
  idempotencyKey: string | null | undefined,
  stripeClient: StripeClientLike = getStripeClient(),
): Promise<{ attemptId: string; checkoutUrl: string }> {
  assertPermission(actor, PERMISSIONS.MEMBERSHIPS_RENEW_OWN);
  renewalConfirmationSchema.parse(input);
  const key = idempotencyKeySchema.parse(idempotencyKey);
  const claimed = await claimRenewalAttempt(actor, key, new Date());
  if (claimed.checkoutUrl) {
    return { attemptId: claimed.attemptId, checkoutUrl: claimed.checkoutUrl };
  }
  if (claimed.isNew) {
    return createCheckoutSession(claimed.attemptId, stripeClient);
  }
  return waitForCheckoutSession(claimed.attemptId, stripeClient);
}

function parseStripeWebhookEvent(event: unknown): StripeWebhookEvent {
  return stripeWebhookEventSchema.parse(event);
}

export function verifyStripeWebhook(
  rawBody: string,
  signature: string,
  webhookSecret: string,
  stripeClient: StripeClientLike = getStripeClient(),
): StripeWebhookEvent {
  return parseStripeWebhookEvent(
    stripeClient.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret,
    ),
  );
}

async function markWebhookProcessed(
  eventId: string,
  paymentAttemptId: string | null,
  processedAt: Date,
): Promise<void> {
  await getDb()
    .update(stripeWebhookEvents)
    .set({ paymentAttemptId, processedAt })
    .where(eq(stripeWebhookEvents.stripeEventId, eventId));
}

async function processSuccessfulCheckout(
  event: StripeWebhookEvent,
): Promise<void> {
  const sessionId = event.data.object.id;
  const paymentIntentId = event.data.object.payment_intent;
  if (!paymentIntentId) {
    throw new Error("Stripe Checkout session has no payment intent");
  }

  await getDb().transaction(async (tx) => {
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.stripeCheckoutSessionId, sessionId))
      .limit(1)
      .for("update");
    if (!attempt) throw new AuthError(404, "Payment attempt not found");
    if (attempt.status === "SUCCEEDED") {
      await tx
        .update(stripeWebhookEvents)
        .set({
          paymentAttemptId: attempt.id,
          processedAt: new Date(),
        })
        .where(eq(stripeWebhookEvents.stripeEventId, event.id));
      return;
    }
    if (attempt.status === "FAILED") {
      throw new AuthError(409, "Payment attempt failed");
    }

    const [membership] = await tx
      .select()
      .from(memberships)
      .where(eq(memberships.id, attempt.membershipId))
      .limit(1)
      .for("update");
    if (!membership) throw new AuthError(404, "Membership not found");

    const now = new Date();
    await tx
      .update(memberships)
      .set({
        planId: attempt.planId,
        planName: attempt.planName,
        priceCents: attempt.amountCents,
        status: "ACTIVE",
        startsAt: attempt.renewalStartsAt,
        endsAt: attempt.renewalEndsAt,
        renewedAt: now,
        updatedAt: now,
      })
      .where(eq(memberships.id, membership.id));
    await tx
      .update(paymentAttempts)
      .set({
        status: "SUCCEEDED",
        stripePaymentIntentId: paymentIntentId,
        updatedAt: now,
      })
      .where(eq(paymentAttempts.id, attempt.id));
    await recordAuditLog(tx, {
      userId: attempt.memberId,
      role: ROLE.MEMBER,
    }, {
      action: "payment.succeeded",
      entityType: "payment_attempt",
      entityId: attempt.id,
      summary: `Completed Stripe renewal for ${attempt.planName}`,
      metadata: {
        membershipId: attempt.membershipId,
        stripeEventId: event.id,
        stripePaymentIntentId: paymentIntentId,
      },
    });
    await tx
      .update(stripeWebhookEvents)
      .set({
        paymentAttemptId: attempt.id,
        processedAt: now,
      })
      .where(eq(stripeWebhookEvents.stripeEventId, event.id));
  });
}

async function processFailedCheckout(event: StripeWebhookEvent): Promise<void> {
  const sessionId = event.data.object.id;
  await getDb().transaction(async (tx) => {
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.stripeCheckoutSessionId, sessionId))
      .limit(1)
      .for("update");
    if (!attempt) throw new AuthError(404, "Payment attempt not found");
    const now = new Date();
    if (attempt.status === "PENDING") {
      await tx
        .update(paymentAttempts)
        .set({
          status: "FAILED",
          failureReason: event.type,
          updatedAt: now,
        })
        .where(eq(paymentAttempts.id, attempt.id));
      await recordAuditLog(tx, {
        userId: attempt.memberId,
        role: ROLE.MEMBER,
      }, {
        action: "payment.failed",
        entityType: "payment_attempt",
        entityId: attempt.id,
        summary: `Stripe renewal failed (${event.type})`,
        metadata: { stripeEventId: event.id },
      });
    }
    await tx
      .update(stripeWebhookEvents)
      .set({
        paymentAttemptId: attempt.id,
        processedAt: now,
      })
      .where(eq(stripeWebhookEvents.stripeEventId, event.id));
  });
}

export async function processStripeWebhookEvent(eventInput: unknown): Promise<void> {
  const event = parseStripeWebhookEvent(eventInput);
  const [claimed] = await getDb()
    .insert(stripeWebhookEvents)
    .values({
      stripeEventId: event.id,
      eventType: event.type,
    })
    .onConflictDoNothing({ target: stripeWebhookEvents.stripeEventId })
    .returning();
  if (!claimed) {
    const [existing] = await getDb()
      .select()
      .from(stripeWebhookEvents)
      .where(eq(stripeWebhookEvents.stripeEventId, event.id))
      .limit(1);
    if (existing?.processedAt) return;
  }

  if (
    (event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded") &&
    event.data.object.payment_status === "paid"
  ) {
    await processSuccessfulCheckout(event);
    return;
  }
  if (
    event.type === "checkout.session.async_payment_failed" ||
    event.type === "checkout.session.expired"
  ) {
    await processFailedCheckout(event);
    return;
  }
  await markWebhookProcessed(event.id, null, new Date());
}
