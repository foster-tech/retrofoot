import { authorizeGameWrite } from "@/features/careers/write-request";
import { premiumTestModeEnabled } from "@/features/billing/premium-access";
import { getDatabaseClient } from "@/infrastructure/database/client";
import { getStripe } from "@/infrastructure/billing/stripe";

export async function POST(request: Request) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  if (premiumTestModeEnabled()) {
    return Response.json({ error: "PREMIUM_TEST_MODE" }, { status: 409 });
  }

  const price = process.env.STRIPE_PREMIUM_PRICE_ID;
  const origin = process.env.BETTER_AUTH_URL;
  if (!price || !origin) return Response.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503 });

  const user = await getDatabaseClient().user.findUnique({ where: { id: userId } });
  if (!user) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

  const session = await getStripe().checkout.sessions.create({
    cancel_url: `${origin}/conta?checkout=cancelled`,
    client_reference_id: userId,
    customer: user.stripeCustomerId ?? undefined,
    customer_email: user.stripeCustomerId ? undefined : user.email,
    line_items: [{ price, quantity: 1 }],
    metadata: { userId },
    mode: "subscription",
    subscription_data: { metadata: { userId } },
    success_url: `${origin}/conta?checkout=success`,
  });

  return Response.json({ url: session.url });
}
