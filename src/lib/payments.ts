import createMollieClient, { SequenceType, PaymentStatus, SubscriptionStatus, type MollieClient } from "@mollie/api-client";
import Stripe from "stripe";
import { config } from "./config";
import { clampExtra } from "./seats";
import { addMonths } from "./time";
import type { BillingInterval, Family } from "./types";

export interface CheckoutRequest {
  family: Family;
  /** The family plan (default), or a one-off pack of separate questions. */
  kind?: "plan" | "pack";
  /** Pay per month (default) or per year. */
  interval?: BillingInterval;
  /** People on top of the ones in the plan. */
  extraSeats?: number;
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
  | {
      type: "activated";
      familyId: string;
      customerId?: string;
      subscriptionId?: string;
      /** A later payment of a running subscription (not a new sign-up): never revives a cancelled plan. */
      renewal?: boolean;
      interval?: BillingInterval;
      extraSeats?: number;
      paidAt?: string;
      /** The exact end of what was paid for, when the provider says so (Apple, Google). */
      paidUntil?: string;
      /** Who made this first payment: from now on they are the payer. */
      payerEmail?: string;
    }
  | { type: "past_due"; familyId?: string; customerId?: string; subscriptionId?: string }
  | { type: "cancelled"; familyId?: string; customerId?: string; subscriptionId?: string }
  /** A pack of separate questions was paid. paymentId makes it count once. */
  | { type: "credits"; familyId: string; paymentId: string; questions: number; amountCents: number }
  /** The plan's last payment was paid back in full: the plan stops now. */
  | { type: "refunded"; familyId?: string; customerId?: string; subscriptionId?: string }
  | { type: "credits_refunded"; paymentId: string }
  | { type: "ignored" };

export interface PaymentProvider {
  name: "mollie" | "stripe" | "mock";
  createCheckout(req: CheckoutRequest): Promise<CheckoutResult>;
  /** Parses and verifies a webhook. Throws on a bad signature. */
  handleWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent>;
  cancel(family: Family): Promise<void>;
  /** Changes what the running subscription debits from the next payment on. */
  setExtraSeats(family: Family, extraSeats: number): Promise<void>;
  /** What this family paid recently, looked up at the provider (safe to apply again). */
  findPayments(family: Family): Promise<PaymentEvent[]>;
  /** When the running plan was first paid, for the 14 days in which it can be undone. */
  contractStart(family: Family): Promise<Date | null>;
}

const amount = (cents: number) => (cents / 100).toFixed(2);

export const INTERVAL_MONTHS: Record<BillingInterval, number> = { month: 1, year: 12 };
/** What one payment costs: the family plan plus the extra people. */
export function planEurCents(interval: BillingInterval, extraSeats = 0): number {
  return interval === "year"
    ? config.priceYearEurCents + extraSeats * config.extraSeatYearEurCents
    : config.priceEurCents + extraSeats * config.extraSeatEurCents;
}

const isLive = (status: string) => status === SubscriptionStatus.active || status === SubscriptionStatus.pending;

// ---------------- Mollie (Netherlands: iDEAL/Wero first payment, then SEPA direct debit) ----------------

export class MollieProvider implements PaymentProvider {
  name = "mollie" as const;
  private mollie: MollieClient;

  /** Pretend payments only: the key is Mollie's test key. */
  private testKey: boolean;

  constructor(apiKey: string) {
    this.testKey = apiKey.startsWith("test_");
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
    const interval = req.interval ?? "month";
    const extraSeats = clampExtra(req.extraSeats);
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
      amount: { currency: "EUR", value: amount(planEurCents(interval, extraSeats)) },
      description: `Lettie gezinsabonnement, ${interval === "year" ? "eerste jaar" : "eerste maand"}`,
      customerId,
      sequenceType: SequenceType.first,
      redirectUrl: req.redirectUrl,
      cancelUrl: req.cancelUrl,
      webhookUrl: this.webhookUrl(),
      metadata: { familyId: req.family.id, kind: "first", interval, extraSeats, ...(req.email ? { payer: req.email } : {}) },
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
    const meta = (payment.metadata ?? {}) as { familyId?: string; kind?: string; questions?: number; interval?: string; extraSeats?: number; payer?: string };
    // Mollie keeps status "paid" after a refund or a direct debit that was taken back (storneren).
    const cents = (a?: { value: string }) => Math.round(Number(a?.value ?? 0) * 100);
    const refunded = cents(payment.amountRefunded) > 0 && cents(payment.amountRefunded) >= cents(payment.amount);
    const chargedBack = cents(payment.amountChargedBack) > 0;

    // A pack of separate questions (one-off). Checked first: it is not part of any subscription.
    if (meta.kind === "pack") {
      if (payment.status !== PaymentStatus.paid || !meta.familyId) return { type: "ignored" };
      if (refunded || chargedBack) return { type: "credits_refunded", paymentId: payment.id };
      const questions = Math.min(100, Math.max(1, Math.floor(Number(meta.questions) || config.packQuestions)));
      const amountCents = cents(payment.amount);
      return { type: "credits", familyId: meta.familyId, paymentId: payment.id, questions, amountCents };
    }

    const ref = { customerId: payment.customerId ?? undefined, subscriptionId: payment.subscriptionId ?? undefined };
    const failed = payment.status === PaymentStatus.failed || payment.status === PaymentStatus.expired;
    const isFirst = payment.sequenceType === SequenceType.first;
    // Bad news about an old payment doesn't matter once a newer one was paid.
    if ((refunded || chargedBack || (failed && !isFirst)) && payment.customerId) {
      if (await this.paidSince(payment.customerId, payment.id, payment.createdAt)) return { type: "ignored" };
      if (refunded) {
        await this.cancelAll(payment.customerId);
        return { type: "refunded", familyId: meta.familyId, ...ref };
      }
      return { type: "past_due", familyId: meta.familyId, ...ref };
    }

    if (isFirst) {
      if (payment.status !== PaymentStatus.paid || !meta.familyId || !payment.customerId) return { type: "ignored" };
      const interval: BillingInterval = meta.interval === "year" ? "year" : "month";
      const extraSeats = clampExtra(meta.extraSeats);
      const done = { type: "activated" as const, familyId: meta.familyId, customerId: payment.customerId, interval, extraSeats, paidAt: payment.paidAt, ...(meta.payer ? { payerEmail: meta.payer } : {}) };
      // Mollie repeats webhooks (also after a partial refund), and anyone can post a known payment id
      // here. Each first payment starts one subscription, ever, or a replay would charge the family
      // twice, or start charging again after they cancelled.
      const existing = [...(await this.mollie.customerSubscriptions.page({ customerId: payment.customerId }))];
      const mine = existing.find((s) => (s.metadata as { paymentId?: string } | null)?.paymentId === payment.id);
      if (mine) return isLive(mine.status) ? { ...done, subscriptionId: mine.id } : { type: "ignored" };
      // Paying again (after a failed payment, or month to year) replaces the old subscription.
      await this.cancelAll(payment.customerId, payment.id);
      // The first payment created a mandate. The subscription takes over when that period ends.
      const start = addMonths(new Date(payment.paidAt ?? Date.now()), INTERVAL_MONTHS[interval]);
      const subscription = await this.mollie.customerSubscriptions.create({
        customerId: payment.customerId,
        // Debit the account that just paid. Without this Mollie may pick any account this family ever
        // paid from, for example that of a son who paid before his sister took over.
        ...(payment.mandateId ? { mandateId: payment.mandateId } : {}),
        amount: { currency: "EUR", value: amount(planEurCents(interval, extraSeats)) },
        interval: interval === "year" ? "12 months" : "1 month",
        startDate: start.toISOString().slice(0, 10),
        description: `Lettie gezinsabonnement ${meta.familyId.slice(0, 8)} ${payment.id}`,
        webhookUrl: this.webhookUrl(),
        metadata: { familyId: meta.familyId, paymentId: payment.id, interval },
        idempotencyKey: `lettie-sub-${payment.id}`,
      });
      return { ...done, subscriptionId: subscription.id };
    }

    // Recurring payment from the subscription.
    if (payment.status === PaymentStatus.paid) {
      return { type: "activated", familyId: meta.familyId ?? "", ...ref, renewal: true, paidAt: payment.paidAt };
    }
    return { type: "ignored" };
  }

  /** Was a newer plan payment of this customer paid (and kept)? */
  private async paidSince(customerId: string, paymentId: string, createdAt: string): Promise<boolean> {
    const payments = await this.mollie.customerPayments.page({ customerId, limit: 50 });
    return [...payments].some(
      (p) =>
        p.id !== paymentId &&
        p.status === PaymentStatus.paid &&
        new Date(p.createdAt) > new Date(createdAt) &&
        !Number(p.amountRefunded?.value ?? 0) &&
        !Number(p.amountChargedBack?.value ?? 0),
    );
  }

  /** `keep`: the payment whose own subscription stays, when two messages about it arrive at once. */
  private async cancelAll(customerId: string, keep?: string) {
    for (const s of [...(await this.mollie.customerSubscriptions.page({ customerId }))]) {
      if (keep && (s.metadata as { paymentId?: string } | null)?.paymentId === keep) continue;
      if (isLive(s.status)) await this.mollie.customerSubscriptions.cancel(s.id, { customerId });
    }
  }

  /** Looks up what is really running, so it also works when Mollie already ended the subscription. */
  async cancel(family: Family) {
    if (family.providerCustomerId) await this.cancelAll(family.providerCustomerId);
  }

  async setExtraSeats(family: Family, extraSeats: number) {
    if (!family.providerCustomerId || !family.providerSubscriptionId) throw new Error("no running subscription");
    await this.mollie.customerSubscriptions.update(family.providerSubscriptionId, {
      customerId: family.providerCustomerId,
      amount: { currency: "EUR", value: amount(planEurCents(family.interval ?? "month", extraSeats)) },
    });
  }

  /**
   * Tries out next month's debit today: the same kind of payment Mollie makes for the running
   * subscription, on the same account. Returns Mollie's page where you choose "paid" or "failed".
   * Test key only, so it can never take real money.
   */
  async startTestRenewal(family: Family): Promise<string | null> {
    if (!this.testKey) throw new Error("only with a Mollie test key");
    const customerId = family.providerCustomerId;
    if (!customerId) return null;
    const running = [...(await this.mollie.customerSubscriptions.page({ customerId }))].find((s) => isLive(s.status));
    if (!running) return null;
    const payment = await this.mollie.payments.create({
      amount: running.amount,
      description: "Lettie, proef van een verlenging",
      customerId,
      ...(running.mandateId ? { mandateId: running.mandateId } : {}),
      sequenceType: SequenceType.recurring,
      webhookUrl: this.webhookUrl(),
    });
    return payment.getChangePaymentStateUrl();
  }

  async findPayments(family: Family): Promise<PaymentEvent[]> {
    const mine = (p: { status: string; metadata: unknown }, kind: string) => {
      const meta = p.metadata as { familyId?: string; kind?: string } | null;
      return p.status === PaymentStatus.paid && meta?.familyId === family.id && meta.kind === kind;
    };
    // Newest first. Only the latest sign-up counts; older ones were replaced by it.
    const plan = family.providerCustomerId ? [...(await this.mollie.customerPayments.page({ customerId: family.providerCustomerId, limit: 50 }))].find((p) => mine(p, "first")) : undefined;
    const packs = [...(await this.mollie.payments.page({ limit: 50 }))].filter((p) => mine(p, "pack"));
    const events: PaymentEvent[] = [];
    for (const p of [...(plan ? [plan] : []), ...packs]) events.push(await this.handleWebhook(`id=${p.id}`));
    return events;
  }

  async contractStart(family: Family): Promise<Date | null> {
    if (!family.providerCustomerId) return null;
    const payments = await this.mollie.customerPayments.page({ customerId: family.providerCustomerId, limit: 50 });
    const first = [...payments].find((p) => p.sequenceType === SequenceType.first && p.status === PaymentStatus.paid);
    return first ? new Date(first.paidAt ?? first.createdAt) : null;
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
      case "invoice.paid": {
        // Also sent for the very first invoice; checkout.session.completed handles that one.
        const inv = event.data.object;
        if (inv.billing_reason !== "subscription_cycle") return { type: "ignored" };
        return { type: "activated", familyId: "", customerId: typeof inv.customer === "string" ? inv.customer : inv.customer?.id, renewal: true };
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

  async setExtraSeats(): Promise<void> {
    throw new Error("extra people are not sold in dollars yet");
  }
  async findPayments() {
    return [];
  }
  async contractStart() {
    return null;
  }
}

// ---------------- Mock (local demo and tests) ----------------

export class MockPaymentProvider implements PaymentProvider {
  name = "mock" as const;
  async createCheckout(req: CheckoutRequest): Promise<CheckoutResult> {
    const params = new URLSearchParams({ family: req.family.id, next: req.redirectUrl, ...(req.kind === "pack" ? { kind: "pack" } : { interval: req.interval ?? "month", extra: String(clampExtra(req.extraSeats)), ...(req.email ? { payer: req.email } : {}) }) });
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
  async setExtraSeats() {}
  async findPayments() {
    return [];
  }
  /** The demo has no payment list: count back from what was paid for. */
  async contractStart(family: Family) {
    return family.paidUntil ? addMonths(new Date(family.paidUntil), -INTERVAL_MONTHS[family.interval ?? "month"]) : null;
  }
}
