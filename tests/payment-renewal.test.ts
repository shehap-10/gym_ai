import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMembershipRenewalForActor,
  processStripeWebhookEvent,
  verifyStripeWebhook,
} from "@/server/access/payments";
import { ROLE } from "@/server/auth/roles";
import type { Session } from "@/server/auth/session";
import { closeDb, getDb } from "@/server/db";
import {
  memberships,
  membershipPlans,
  paymentAttempts,
} from "@/server/db/schema";
import { createTestUser, resetDb } from "./helpers/db";

const sessionFor = (user: {
  id: string;
  role: (typeof ROLE)[keyof typeof ROLE];
}): Session => ({ userId: user.id, role: user.role });

function fakeStripe(sessions: string[]) {
  const create = vi.fn(async () => {
    const id = sessions.shift();
    if (!id) throw new Error("No fake Stripe session available");
    return {
      id,
      url: `https://checkout.example/${id}`,
      payment_intent: null,
    };
  });
  return {
    checkout: { sessions: { create } },
    webhooks: {
      constructEvent: vi.fn(() => ({
          id: "evt_test",
          type: "checkout.session.completed",
          data: {
            object: {
              id: "cs_test",
              payment_status: "paid",
              payment_intent: "pi_test",
            },
          },
        })),
    },
  };
}

async function seedRenewal() {
  const member = await createTestUser({ email: "member@example.com" });
  const [plan] = await getDb()
    .insert(membershipPlans)
    .values({
      name: "Monthly",
      durationDays: 30,
      priceCents: 5000,
      isActive: true,
    })
    .returning();
  const now = new Date();
  const [membership] = await getDb()
    .insert(memberships)
    .values({
      memberId: member.id,
      planId: plan.id,
      planName: plan.name,
      priceCents: plan.priceCents,
      status: "ACTIVE",
      startsAt: new Date(now.getTime() - 24 * 60 * 60 * 1000),
      endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    })
    .returning();
  return {
    member,
    plan,
    membership,
    session: sessionFor(member),
  };
}

function completedEvent(sessionId: string, eventId: string) {
  return {
    id: eventId,
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        payment_status: "paid",
        payment_intent: `pi_${sessionId}`,
      },
    },
  };
}

function failedEvent(sessionId: string, eventId: string) {
  return {
    id: eventId,
    type: "checkout.session.async_payment_failed",
    data: {
      object: {
        id: sessionId,
        payment_status: "unpaid",
        payment_intent: `pi_${sessionId}`,
      },
    },
  };
}

describe("Stripe membership renewals", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("allows ten concurrent requests and repeated requests to claim one logical payment", async () => {
    const data = await seedRenewal();
    const stripe = fakeStripe(["cs_same"]);
    const key = crypto.randomUUID();

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        createMembershipRenewalForActor(
          data.session,
          { confirmed: true },
          key,
          stripe,
        ),
      ),
    );
    expect(new Set(results.map((item) => item.attemptId)).size).toBe(1);
    expect(new Set(results.map((item) => item.checkoutUrl)).size).toBe(1);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);

    const repeated = await createMembershipRenewalForActor(
      data.session,
      { confirmed: true },
      key,
      stripe,
    );
    expect(repeated).toEqual(results[0]);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
  });

  it("applies a successful webhook once across duplicate and concurrent delivery", async () => {
    const data = await seedRenewal();
    const stripe = fakeStripe(["cs_success"]);
    const attempt = await createMembershipRenewalForActor(
      data.session,
      { confirmed: true },
      crypto.randomUUID(),
      stripe,
    );
    const event = completedEvent("cs_success", "evt_success");

    await Promise.all(
      Array.from({ length: 5 }, () => processStripeWebhookEvent(event)),
    );
    await processStripeWebhookEvent(event);

    const [membership] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.id, data.membership.id));
    expect(membership.endsAt.getTime()).toBe(
      data.membership.endsAt.getTime() + 30 * 24 * 60 * 60 * 1000,
    );
    const [payment] = await getDb()
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, attempt.attemptId));
    expect(payment.status).toBe("SUCCEEDED");
    expect(payment.stripePaymentIntentId).toBe("pi_cs_success");
  });

  it("recovers a pending payment after interruption and webhook retry", async () => {
    const data = await seedRenewal();
    const stripe = fakeStripe(["cs_retry"]);
    const attempt = await createMembershipRenewalForActor(
      data.session,
      { confirmed: true },
      crypto.randomUUID(),
      stripe,
    );
    const event = completedEvent("cs_retry", "evt_retry");

    await processStripeWebhookEvent(event);
    await processStripeWebhookEvent(event);

    const [membership] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.id, data.membership.id));
    expect(membership.endsAt.getTime()).toBe(
      data.membership.endsAt.getTime() + 30 * 24 * 60 * 60 * 1000,
    );
    expect(attempt.checkoutUrl).toBe("https://checkout.example/cs_retry");
  });

  it("does not extend for failed payment and allows a fresh retry", async () => {
    const data = await seedRenewal();
    const stripe = fakeStripe(["cs_failed", "cs_retry"]);
    const failedAttempt = await createMembershipRenewalForActor(
      data.session,
      { confirmed: true },
      crypto.randomUUID(),
      stripe,
    );
    await processStripeWebhookEvent(
      failedEvent("cs_failed", "evt_failed"),
    );

    const [stillPending] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.id, data.membership.id));
    expect(stillPending.endsAt).toEqual(data.membership.endsAt);
    const [failedPayment] = await getDb()
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, failedAttempt.attemptId));
    expect(failedPayment.status).toBe("FAILED");

    await createMembershipRenewalForActor(
      data.session,
      { confirmed: true },
      crypto.randomUUID(),
      stripe,
    );
    await processStripeWebhookEvent(
      completedEvent("cs_retry", "evt_retry"),
    );
    const [extended] = await getDb()
      .select()
      .from(memberships)
      .where(eq(memberships.id, data.membership.id));
    expect(extended.endsAt.getTime()).toBe(
      data.membership.endsAt.getTime() + 30 * 24 * 60 * 60 * 1000,
    );
  });

  it("verifies Stripe webhook signatures before processing", () => {
    const stripe = fakeStripe([]);
    expect(
      verifyStripeWebhook(
        '{"id":"evt_test"}',
        "t=123,v1=signature",
        "whsec_test",
        stripe,
      ),
    ).toMatchObject({ id: "evt_test" });
    expect(stripe.webhooks.constructEvent).toHaveBeenCalledWith(
      '{"id":"evt_test"}',
      "t=123,v1=signature",
      "whsec_test",
    );
  });
});
