import createMollieClient, { SequenceType, PaymentStatus, SubscriptionStatus, type MollieClient } from "@mollie/api-client";
import Stripe from "stripe";
import { config } from "./config";
import type { Family } from "./types";

export interface CheckoutRequest {
  family: Family;
  /** The family plan (default), or a one-off pack of separate questions. */
  kind?: "plan" | "pack";
  email: string | null;
  /** Where the payer lands after paying. */
  redirectUrl: string;
  cancelUrl: string;
}

export interface CheckoutResult {
  url: string;
  customerId?: string;
}

/** What a payment webhook means for a family. */
export type PaymentEvent =
  | { type: "activated"; familyId: string; customerId?: string; subscriptionId?: string }
  | { type: "past_due"; familyId?: string; customerId?: string; subscriptionId?: string }
  | { type: "cancelled"; familyId?: string; customerId?: string; subscriptionId?: string }
  /** A pack of separate questions was paid. paymentId makes it count once. */
  | { type: "credits"; familyId: string; paymentId: string; questions: number; amountCents: number }
  | { type: "ignored" };

export interface PaymentProvider {
  name: "mollie" | "stripe" | "mock";
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
  /** Parses and verifies a webhook. Throws on a bad signature. */
  handleWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent>;
  cancel(family: Family): Promise<void>;
}

const amount = (cents: number) => (cents / 100).toFixed(2);

// ---------------- Mollie (Netherlands: iDEAL/Wero first payment, then SEPA direct debit) ----------------

export class MollieProvider implements PaymentProvider {
  name = "mollie" as const;
  private mollie: MollieClient;

  constructor(apiKey: string) {
    this.mollie = createMollieClient({ apiKey });
  }

  private webhookUrl() {
    return `${config.baseUrl}/api/payments/mollie/webhook`;
  }

  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    if (req.kind === "pack") {
      // A one-off iDEAL payment: no customer, no mandate, nothing that charges again later.
      const payment = await this.mollie.payments.create({
        amount: { currency: "EUR", value: amount(config.packEurCents) },
        description: `Lettie, ${config.packQuestions} losse vragen`,
        redirectUrl: req.redirectUrl,
        cancelUrl: req.cancelUrl,
        webhookUrl: this.webhookUrl(),
        metadata: { familyId: req.family.id, kind: "pack", questions: config.packQuestions },
      });
      const url = payment.getCheckoutUrl();
      if (!url) throw new Error("Mollie gave no checkout URL");
      return { url };
    }
    const customerId =
      req.family.providerCustomerId ??
      (
        await this.mollie.customers.create({
          name: "Lettie gezin",
          email: req.email ?? undefined,
          metadata: { familyId: req.family.id },
        })
      ).id;
    const payment = await this.mollie.payments.create({
      amount: { currency: "EUR", value: amount(config.priceEurCents) },
      description: "Lettie gezinsabonnement, eerste maand",
      customerId,
      sequenceType: SequenceType.first,
      redirectUrl: req.redirectUrl,
      cancelUrl: req.cancelUrl,
      webhookUrl: this.webhookUrl(),
      metadata: { familyId: req.family.id, kind: "first" },
    });
    const url = payment.getCheckoutUrl();
    if (!url) throw new Error("Mollie gave no checkout URL");
    return { url, customerId };
  }

  /** Mollie posts only "id=tr_..."; the truth is fetched from the API, so no signature is needed. */
  async handleWebhook(rawBody: string): Promise<PaymentEvent> {
    const id = new URLSearchParams(rawBody).get("id");
    if (!id?.startsWith("tr_")) return { type: "ignored" };
    const payment = await this.mollie.payments.get(id);
    const meta = (payment.metadata ?? {}) as { familyId?: string; kind?: string; questions?: number };

    // A pack of separate questions (one-off). Checked first: it is not part of any subscription.
    if (meta.kind === "pack") {
      if (payment.status !== PaymentStatus.paid || !meta.familyId) return { type: "ignored" };
      const questions = Math.min(100, Math.max(1, Math.floor(Number(meta.questions) || config.packQuestions)));
      const amountCents = Math.round(Number(payment.amount.value) * 100);
      return { type: "credits", familyId: meta.familyId, paymentId: payment.id, questions, amountCents };
    }

    if (payment.sequenceType === SequenceType.first) {
      if (payment.status !== PaymentStatus.paid || !meta.familyId || !payment.customerId) return { type: "ignored" };
      // Mollie retries webhooks, and anyone can post a known payment id here. Create the monthly
      // subscription only once per customer, or a replay would charge the family twice a month.
      const existing = await this.mollie.customerSubscriptions.page({ customerId: payment.customerId });
      const live = [...existing].find((s) => s.status === SubscriptionStatus.active || s.status === SubscriptionStatus.pending);
      if (live) return { type: "activated", familyId: meta.familyId, customerId: payment.customerId, subscriptionId: live.id };
      // The first payment created a mandate. Start the monthly subscription one month from now.
      const start = new Date();
      start.setMonth(start.getMonth() + 1);
      const subscription = await this.mollie.customerSubscriptions.create({
        customerId: payment.customerId,
        amount: { currency: "EUR", value: amount(config.priceEurCents) },
        interval: "1 month",
        startDate: start.toISOString().slice(0, 10),
        description: `Lettie gezinsabonnement ${meta.familyId.slice(0, 8)}`,
        webhookUrl: this.webhookUrl(),
        metadata: { familyId: meta.familyId },
        idempotencyKey: `lettie-sub-${payment.id}`,
      });
      return { type: "activated", familyId: meta.familyId, customerId: payment.customerId, subscriptionId: subscription.id };
    }

    // Recurring payment from the subscription.
    const ref = { customerId: payment.customerId ?? undefined, subscriptionId: payment.subscriptionId ?? undefined };
    if (payment.status === PaymentStatus.failed || payment.status === PaymentStatus.expired) {
      return { type: "past_due", ...ref };
    }
    if (payment.status === PaymentStatus.paid) {
      return { type: "activated", familyId: meta.familyId ?? "", ...ref };
    }
    return { type: "ignored" };
  }

  async cancel(family: Family) {
    if (family.providerCustomerId && family.providerSubscriptionId) {
      await this.mollie.customerSubscriptions.cancel(family.providerSubscriptionId, {
        customerId: family.providerCustomerId,
      });
    }
  }
}

// ---------------- Stripe (US web page: cards, Apple Pay) ----------------

export class StripeProvider implements PaymentProvider {
  name = "stripe" as const;
  private stripe: Stripe;

  constructor(
    secretKey: string,
    private priceId: string,
    private webhookSecret: string,
  ) {
    this.stripe = new Stripe(secretKey);
  }

  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    if (req.kind === "pack") {
      const session = await this.stripe.checkout.sessions.create({
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: req.family.currency === "USD" ? "usd" : "eur",
              unit_amount: req.family.currency === "USD" ? config.packUsdCents : config.packEurCents,
              product_data: { name: `Lettie: ${config.packQuestions} single questions` },
            },
          },
        ],
        customer_email: req.email ?? undefined,
        client_reference_id: req.family.id,
        metadata: { familyId: req.family.id, kind: "pack", questions: String(config.packQuestions) },
        success_url: req.redirectUrl,
        cancel_url: req.cancelUrl,
      });
      if (!session.url) throw new Error("Stripe gave no checkout URL");
      return { url: session.url };
    }
    const session = await this.stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: this.priceId, quantity: 1 }],
      customer_email: req.email ?? undefined,
      client_reference_id: req.family.id,
      metadata: { familyId: req.family.id },
      subscription_data: { metadata: { familyId: req.family.id } },
      success_url: req.redirectUrl,
      cancel_url: req.cancelUrl,
    });
    if (!session.url) throw new Error("Stripe gave no checkout URL");
    return { url: session.url };
  }

  async handleWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent> {
    const event = this.stripe.webhooks.constructEvent(rawBody, headers.get("stripe-signature") ?? "", this.webhookSecret);
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        const familyId = s.metadata?.familyId ?? s.client_reference_id;
        if (!familyId || s.payment_status === "unpaid") return { type: "ignored" };
        if (s.metadata?.kind === "pack") {
          const questions = Math.min(100, Math.max(1, Math.floor(Number(s.metadata.questions) || config.packQuestions)));
          return { type: "credits", familyId, paymentId: s.id, questions, amountCents: s.amount_total ?? 0 };
        }
        return {
          type: "activated",
          familyId,
          customerId: typeof s.customer === "string" ? s.customer : s.customer?.id,
          subscriptionId: typeof s.subscription === "string" ? s.subscription : s.subscription?.id,
        };
      }
      case "invoice.payment_failed": {
        const inv = event.data.object;
        return { type: "past_due", customerId: typeof inv.customer === "string" ? inv.customer : inv.customer?.id };
      }
      case "customer.subscription.deleted": {
        const sub = event.data.object;
        return { type: "cancelled", familyId: sub.metadata?.familyId, subscriptionId: sub.id };
      }
      default:
        return { type: "ignored" };
    }
  }

  async cancel(family: Family) {
    if (family.providerSubscriptionId) await this.stripe.subscriptions.cancel(family.providerSubscriptionId);
  }
}

// ---------------- Mock (local demo and tests) ----------------

export class MockPaymentProvider implements PaymentProvider {
  name = "mock" as const;
  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    const params = new URLSearchParams({ family: req.family.id, next: req.redirectUrl, ...(req.kind === "pack" ? { kind: "pack" } : {}) });
    return { url: `${config.baseUrl}/api/payments/mock/complete?${params}` };
  }
  async handleWebhook(rawBody: string): Promise<PaymentEvent> {
    const { familyId, kind, paymentId } = JSON.parse(rawBody) as { familyId: string; kind?: string; paymentId?: string };
    if (kind === "pack") {
      return { type: "credits", familyId, paymentId: paymentId ?? `mock_pay_${familyId}`, questions: config.packQuestions, amountCents: config.packEurCents };
    }
    return { type: "activated", familyId, customerId: `mock_cus_${familyId}`, subscriptionId: `mock_sub_${familyId}` };
  }
  async cancel() {}
}
