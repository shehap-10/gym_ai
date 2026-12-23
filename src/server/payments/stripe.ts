import "server-only";
import Stripe from "stripe";
import { getEnv } from "@/server/env";

export type StripeCheckoutSession = {
  id: string;
  url: string | null;
  payment_intent: string | { id: string } | null;
};

export type StripeClientLike = {
  checkout: {
    sessions: {
      create: (
        params: Stripe.Checkout.SessionCreateParams,
        options: Stripe.RequestOptions,
      ) => Promise<StripeCheckoutSession>;
    };
  };
  webhooks: {
    constructEvent: (
      rawBody: string,
      signature: string,
      secret: string,
    ) => unknown;
  };
};

export function getStripeClient(): Stripe {
  const secretKey = getEnv().STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("Stripe is not configured");
  return new Stripe(secretKey);
}
