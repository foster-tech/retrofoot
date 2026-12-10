import { processStripeEvent } from "@/features/billing/service";
import { getDatabaseClient } from "@/infrastructure/database/client";
import { getStripe } from "@/infrastructure/billing/stripe";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!signature || !secret) return Response.json({ error: "INVALID_SIGNATURE" }, { status: 400 });

  try {
    const event = getStripe().webhooks.constructEvent(await request.text(), signature, secret);
    await processStripeEvent(getDatabaseClient(), event);
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "INVALID_WEBHOOK" }, { status: 400 });
  }
}
