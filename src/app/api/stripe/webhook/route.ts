import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  processStripeWebhookEvent,
  verifyStripeWebhook,
} from "@/server/access/payments";
import { getEnv } from "@/server/env";
import { errorResponse } from "@/server/http/errors";

export async function POST(request: Request) {
  try {
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      return NextResponse.json(
        { error: "Stripe signature is required" },
        { status: 400 },
      );
    }
    const webhookSecret = getEnv().STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return NextResponse.json(
        { error: "Stripe webhook is not configured" },
        { status: 500 },
      );
    }
    const rawBody = await request.text();
    const event = verifyStripeWebhook(
      rawBody,
      signature,
      webhookSecret,
    );
    await processStripeWebhookEvent(event);
    return NextResponse.json({ received: true });
  } catch (error) {
    if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
      return NextResponse.json(
        { error: "Invalid Stripe signature" },
        { status: 400 },
      );
    }
    return errorResponse(error);
  }
}
