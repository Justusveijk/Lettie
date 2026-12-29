import { afterEach, describe, expect, it } from "vitest";
import { applyPaymentEvent } from "@/lib/engine";
import { createPendingFamily } from "@/lib/families";
import { MollieProvider, planEurCents } from "@/lib/payments";
import { creditsLeft } from "@/lib/limits";
import { isPaying } from "@/lib/plan";
import { changeExtraSeats, seatsFor, seatsTaken } from "@/lib/seats";
import { addMonths } from "@/lib/time";
import { setup } from "./helpers";

const DAY = 24 * 3600 * 1000;
const at = (iso: string) => new Date(iso);

type Pay = Record<string, unknown> & { id: string };
/** A small in-memory Mollie: payments and subscriptions that keep what the code gave them. */
function fakeMollie(payments: Pay[]) {
  const subs: { id: string; status: string; metadata?: unknown; interval?: string; amount?: unknown; startDate?: string }[] = [];
  const checkouts: Record<string, unknown>[] = [];
  const provider = new MollieProvider("test_dummy");
  (provider as unknown as { mollie: unknown }).mollie = {
    customers: { create: async () => ({ id: "cst_1" }) },
    payments: {
      get: async (id: string) => payments.find((p) => p.id === id),
      create: async (p: Record<string, unknown>) => {
        checkouts.push(p);
        return { getCheckoutUrl: () => "https://mollie.test/pay", getChangePaymentStateUrl: () => "https://mollie.test/state" };
      },
    },
    customerPayments: { page: async () => payments },
    customerSubscriptions: {
      page: async () => subs,
      create: async (p: { metadata?: unknown; interval?: string; amount?: unknown; startDate?: string }) => {
        const s = { id: `sub_${subs.length + 1}`, status: "active", ...p };
        subs.push(s);
        return s;
      },
      update: async (id: string, p: Record<string, unknown>) => Object.assign(subs.find((x) => x.id === id)!, p),
      cancel: async (id: string) => {
        const s = subs.find((x) => x.id === id)!;
        if (s.status !== "active") throw new Error("The subscription has been canceled");
        s.status = "canceled";
      },
    },
  };
  return { provider, subs, checkouts };
}
const eur = (value: string) => ({ currency: "EUR", value });
const first = (familyId: string, over: Record<string, unknown> = {}): Pay => ({
  id: "tr_first", status: "paid", sequenceType: "first", customerId: "cst_1", amount: eur("12.99"),
  createdAt: "2027-01-10T09:00:00Z", paidAt: "2027-01-10T09:00:00Z", metadata: { familyId, kind: "first" }, ...over,
});
const monthly = (over: Record<string, unknown> = {}): Pay => ({
  id: "tr_feb", status: "paid", sequenceType: "recurring", customerId: "cst_1", subscriptionId: "sub_1", amount: eur("12.99"),
  createdAt: "2027-02-10T03:00:00Z", paidAt: "2027-02-12T03:00:00Z", metadata: {}, ...over,
});

async function paidFamily(payments: Pay[] = []) {
  const ctx = setup("2027-01-10T09:00:00Z");
  const fam = await createPendingFamily(ctx.store, { email: "kind@example.nl", currency: "EUR" });
  const all = [first(fam.id), ...payments];
  const m = fakeMollie(all);
  const hook = async (id: string) => applyPaymentEvent(ctx.deps, await m.provider.handleWebhook(`id=${id}`), "mollie");
  await hook("tr_first");
  const get = async () => (await ctx.store.getFamily(fam.id))!;
  return { ...ctx, ...m, all, hook, get, id: fam.id };
}

afterEach(() => {
  delete process.env.LETTIE_GRACE_DAYS;
});

describe("a payment that fails", () => {
  it("keeps the plan for 14 days, then stops it", async () => {
    const f = await paidFamily([monthly({ status: "failed", paidAt: undefined })]);
    f.setNow("2027-02-14T09:00:00Z");
    await f.hook("tr_feb");
    const fam = await f.get();
    expect(fam.status).toBe("past_due");
    expect(isPaying(fam, at("2027-02-27T09:00:00Z"))).toBe(true);
    expect(isPaying(fam, at("2027-02-28T09:00:01Z"))).toBe(false);
  });

  it("a second failure doesn't restart the 14 days", async () => {
    const f = await paidFamily([monthly({ status: "failed" }), monthly({ id: "tr_mar", status: "failed", createdAt: "2027-03-10T03:00:00Z" })]);
    f.setNow("2027-02-14T09:00:00Z");
    await f.hook("tr_feb");
    f.setNow("2027-03-14T09:00:00Z");
    await f.hook("tr_mar");
    expect(isPaying(await f.get(), at("2027-03-14T10:00:00Z"))).toBe(false);
  });

  it("tells the payer once, with a link to pay", async () => {
    const f = await paidFamily([monthly({ status: "failed" })]);
    f.email.outbox.length = 0;
    await f.hook("tr_feb");
    await f.hook("tr_feb");
    expect(f.email.outbox).toHaveLength(1);
    expect(f.email.outbox[0].to).toBe("kind@example.nl");
    expect(f.email.outbox[0].text).toContain("/app/abonnement");
  });

  it("works again as soon as a payment comes in", async () => {
    const f = await paidFamily([monthly({ status: "failed" }), monthly({ id: "tr_mar", createdAt: "2027-03-10T03:00:00Z", paidAt: "2027-03-12T03:00:00Z" })]);
    await f.hook("tr_feb");
    await f.hook("tr_mar");
    const fam = await f.get();
    expect(fam.status).toBe("active");
    expect(fam.pastDueSince).toBeNull();
    // and a late repeat of the old failure changes nothing
    await f.hook("tr_feb");
    expect((await f.get()).status).toBe("active");
  });
});

describe("money that goes back", () => {
  it("a full refund ends the plan and the subscription", async () => {
    const f = await paidFamily();
    Object.assign(f.all[0], { amountRefunded: eur("12.99") });
    await f.hook("tr_first");
    expect(isPaying(await f.get(), at("2027-01-11T09:00:00Z"))).toBe(false);
    expect(f.subs.map((s) => s.status)).toEqual(["canceled"]);
  });

  it("a small refund changes nothing", async () => {
    const f = await paidFamily();
    Object.assign(f.all[0], { amountRefunded: eur("5.00") });
    await f.hook("tr_first");
    expect((await f.get()).status).toBe("active");
    expect(f.subs).toHaveLength(1);
  });

  it("refunding an old month leaves a family that paid since then alone", async () => {
    const f = await paidFamily([monthly()]);
    await f.hook("tr_feb");
    Object.assign(f.all[0], { amountRefunded: eur("12.99") });
    await f.hook("tr_first");
    expect((await f.get()).status).toBe("active");
    expect(f.subs[0].status).toBe("active");
  });

  it("a direct debit the bank took back counts as not paid", async () => {
    const f = await paidFamily([monthly()]);
    await f.hook("tr_feb");
    Object.assign(f.all[1], { amountChargedBack: eur("12.99") });
    await f.hook("tr_feb");
    expect((await f.get()).status).toBe("past_due");
  });

  it("a refunded pack takes its questions back", async () => {
    const f = await paidFamily([]);
    const pack: Pay = { id: "tr_pack", status: "paid", sequenceType: "oneoff", amount: eur("4.99"), metadata: { familyId: f.id, kind: "pack", questions: 3 } };
    f.all.push(pack);
    await f.hook("tr_pack");
    expect(await creditsLeft(f.store, f.id)).toBe(3);
    pack.amountRefunded = eur("4.99");
    await f.hook("tr_pack");
    await f.hook("tr_pack");
    expect(await creditsLeft(f.store, f.id)).toBe(0);
  });
});

describe("cancelling", () => {
  it("keeps the plan until the end of what was paid, and never starts it again by itself", async () => {
    const f = await paidFamily([monthly()]);
    await f.provider.cancel(await f.get());
    await applyPaymentEvent(f.deps, { type: "cancelled", familyId: f.id }, "mollie");
    expect(isPaying(await f.get(), at("2027-02-09T09:00:00Z"))).toBe(true);
    expect(isPaying(await f.get(), at("2027-02-10T09:00:01Z"))).toBe(false);
    // Mollie repeats the first payment's webhook (it does so on a partial refund): no new subscription.
    await f.hook("tr_first");
    expect(f.subs).toHaveLength(1);
    expect((await f.get()).status).toBe("cancelled");
    // A debit that was already on its way clears later: that month is paid, but the plan stays cancelled.
    await f.hook("tr_feb");
    const fam = await f.get();
    expect(fam.status).toBe("cancelled");
    expect(isPaying(fam, at("2027-03-01T09:00:00Z"))).toBe(true);
  });

  it("works when Mollie already ended the subscription", async () => {
    const f = await paidFamily();
    f.subs[0].status = "canceled";
    await expect(f.provider.cancel(await f.get())).resolves.toBeUndefined();
  });
});

describe("the yearly plan", () => {
  it("charges the year price and renews every 12 months", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    const pay = first(fam.id, { metadata: { familyId: fam.id, kind: "first", interval: "year" } });
    const m = fakeMollie([pay]);
    await m.provider.createCheckout({ family: fam, email: null, redirectUrl: "https://x", cancelUrl: "https://x", interval: "year" });
    expect(m.checkouts[0]).toMatchObject({ amount: eur("129.00"), metadata: { interval: "year" } });
    await applyPaymentEvent(ctx.deps, await m.provider.handleWebhook("id=tr_first"), "mollie");
    expect(m.subs[0]).toMatchObject({ interval: "12 months", amount: eur("129.00"), startDate: "2028-01-10" });
    const saved = (await ctx.store.getFamily(fam.id))!;
    expect(saved.interval).toBe("year");
    expect(saved.paidUntil?.slice(0, 10)).toBe("2028-01-10");
  });

  it("someone who pays again after a failure gets one subscription, not two", async () => {
    const f = await paidFamily([monthly({ status: "failed" })]);
    await f.hook("tr_feb");
    f.all.push(first(f.id, { id: "tr_again", createdAt: "2027-02-20T09:00:00Z", paidAt: "2027-02-20T09:00:00Z", metadata: { familyId: f.id, kind: "first", interval: "year" } }));
    await f.hook("tr_again");
    await f.hook("tr_again");
    expect(f.subs.map((s) => s.status)).toEqual(["canceled", "active"]);
    expect((await f.get()).providerSubscriptionId).toBe("sub_2");
  });
});

describe("trying out a renewal with Mollie's test key", () => {
  const live = (provider: MollieProvider) => {
    const p = new MollieProvider("live_dummy");
    (p as unknown as { mollie: unknown }).mollie = (provider as unknown as { mollie: unknown }).mollie;
    return p;
  };

  it("debits the account the running plan is on, and says where to choose the outcome", async () => {
    const f = await paidFamily();
    // The son paid first; his sister took over, so her account (mandate) is the one to debit.
    f.all.push(first(f.id, { id: "tr_sister", mandateId: "mdt_sister", createdAt: "2027-01-11T09:00:00Z", paidAt: "2027-01-11T09:00:00Z" }));
    await f.hook("tr_sister");
    expect(await f.provider.startTestRenewal(await f.get())).toBe("https://mollie.test/state");
    expect(f.checkouts).toHaveLength(1);
    expect(f.checkouts[0]).toMatchObject({ sequenceType: "recurring", customerId: "cst_1", mandateId: "mdt_sister", amount: eur("12.99") });
    expect(f.checkouts[0].webhookUrl).toContain("/api/payments/mollie/webhook");
  });

  it("never debits anyone with a live key", async () => {
    const f = await paidFamily();
    await expect(live(f.provider).startTestRenewal(await f.get())).rejects.toThrow("test key");
    expect(f.checkouts).toHaveLength(0);
  });

  it("does nothing when no plan is running", async () => {
    const f = await paidFamily();
    await f.provider.cancel(await f.get());
    expect(await f.provider.startTestRenewal(await f.get())).toBeNull();
    expect(f.checkouts).toHaveLength(0);
  });
});

describe("extra people", () => {
  it("the first four are included, each extra person costs 1.99 a month or 19.90 a year", async () => {
    expect(planEurCents("month", 0)).toBe(1299);
    expect(planEurCents("month", 2)).toBe(1697);
    expect(planEurCents("year", 1)).toBe(14890);
  });

  it("people chosen at checkout are paid for from the start", async () => {
    const ctx = setup();
    const fam = await createPendingFamily(ctx.store, { email: null, currency: "EUR" });
    const pay = first(fam.id, { amount: eur("16.97"), metadata: { familyId: fam.id, kind: "first", interval: "month", extraSeats: 2 } });
    const m = fakeMollie([pay]);
    await m.provider.createCheckout({ family: fam, email: null, redirectUrl: "https://x", cancelUrl: "https://x", extraSeats: 2 });
    expect(m.checkouts[0]).toMatchObject({ amount: eur("16.97"), metadata: { extraSeats: 2 } });
    await applyPaymentEvent(ctx.deps, await m.provider.handleWebhook("id=tr_first"), "mollie");
    expect(m.subs[0]).toMatchObject({ amount: eur("16.97") });
    expect(seatsFor((await ctx.store.getFamily(fam.id))!)).toBe(6);
  });

  async function appFamily() {
    const f = await paidFamily();
    const user = await f.store.createUser({
      id: "u1", phone: "", email: "kind@example.nl", name: "Kim", lang: "nl", consentAt: "2027-01-01T00:00:00Z", freeUsed: 0, familyId: f.id,
      remindersOff: false, lastInboundAt: null, pendingMessage: null, createdAt: "2027-01-01T00:00:00Z",
    });
    return { ...f, user };
  }

  it("the payer can add a place later; the debit follows from the next payment", async () => {
    const f = await appFamily();
    expect(await changeExtraSeats(f, f.provider, f.user, 1)).toEqual({ ok: true });
    expect(f.subs[0].amount).toEqual(eur("14.98"));
    expect((await f.get()).extraSeats).toBe(1);
    // the next monthly payment keeps the extra place
    f.all.push(monthly());
    await f.hook("tr_feb");
    expect((await f.get()).extraSeats).toBe(1);
  });

  it("nobody else can raise the payer's bill, and it stops at eight people", async () => {
    const f = await appFamily();
    expect(await changeExtraSeats(f, f.provider, { ...f.user, id: "u2", email: "ander@example.nl" }, 1)).toEqual({ ok: false, reason: "not_payer" });
    await f.store.updateFamily(f.id, { extraSeats: 4 });
    expect(await changeExtraSeats(f, f.provider, f.user, 1)).toEqual({ ok: false, reason: "max" });
    expect(f.subs[0].amount).toEqual(eur("12.99"));
  });

  it("a place in use can't be removed", async () => {
    const f = await appFamily();
    await f.store.updateFamily(f.id, { extraSeats: 1 });
    for (let i = 0; i < 5; i++) await f.store.createUser({ ...f.user, id: `p${i}`, email: `p${i}@example.nl` });
    expect(await seatsTaken(f.store, await f.get())).toBe(5); // Kim only pays, and takes no place
    expect(await changeExtraSeats(f, f.provider, f.user, -1)).toEqual({ ok: false, reason: "in_use" });
  });
});

describe("addMonths", () => {
  it("stays within the month", () => {
    expect(addMonths(at("2027-01-31T10:00:00Z"), 1).toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(addMonths(at("2027-01-10T10:00:00Z"), 12).getTime() - at("2027-01-10T10:00:00Z").getTime()).toBe(365 * DAY);
  });
});
