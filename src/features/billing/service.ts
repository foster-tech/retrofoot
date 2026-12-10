import Stripe from "stripe";

import { Entitlement, SubscriptionStatus, type PrismaClient } from "@/generated/prisma/client";

function subscriptionState(status: Stripe.Subscription.Status) {
  if (status === "active" || status === "trialing") {
    return { entitlement: Entitlement.PREMIUM, subscriptionStatus: SubscriptionStatus.ACTIVE };
  }
  if (status === "past_due" || status === "unpaid") {
    return { entitlement: Entitlement.FREE, subscriptionStatus: SubscriptionStatus.PAST_DUE };
  }
  return { entitlement: Entitlement.FREE, subscriptionStatus: SubscriptionStatus.CANCELED };
}

export async function processStripeEvent(database: PrismaClient, event: Stripe.Event) {
  if (await database.billingEvent.findUnique({ where: { providerEventId: event.id } })) return;

  await database.$transaction(async (transaction) => {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const userId = session.client_reference_id ?? session.metadata?.userId;
      if (userId && (session.payment_status === "paid" || session.payment_status === "no_payment_required")) {
        await transaction.user.update({
          where: { id: userId },
          data: {
            entitlement: Entitlement.PREMIUM,
            stripeCustomerId: typeof session.customer === "string" ? session.customer : undefined,
            subscriptionStatus: SubscriptionStatus.ACTIVE,
          },
        });
      }
    }

    if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;
      const userId = subscription.metadata.userId;
      if (userId) {
        await transaction.user.update({
          where: { id: userId },
          data: subscriptionState(subscription.status),
        });
      }
    }

    await transaction.billingEvent.create({
      data: { providerEventId: event.id, type: event.type },
    });
  });
}
