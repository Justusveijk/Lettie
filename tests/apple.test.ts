import { afterEach, describe, expect, it } from "vitest";
import { claimApplePurchase, getAppleVerifier, handleAppleNotification, type AppleTransaction, type AppleVerifier } from "@/lib/apple";
import { createPendingFamily } from "@/lib/families";
import { creditsLeft } from "@/lib/limits";
import { MockPaymentProvider } from "@/lib/payments";
import { isPaying } from "@/lib/plan";
import { changeExtraSeats } from "@/lib/seats";
import type { User } from "@/lib/types";
import { requestEmailCode, verifyEmailCode } from "@/lib/web/accounts";
import { mayWithdraw } from "@/lib/web/payments";
import { setup } from "./helpers";

const NOW = "2027-01-10T09:00:00Z";
const ms = (iso: string) => new Date(iso).getTime();
const BUNDLE = "app.numinalabs.lettie";

/** Stands in for Apple's signature check: a "receipt" here is just the JSON it would contain. */
const verifier: AppleVerifier = {
  transaction: async (jws) => {
    if (jws === "forged") throw new Error("bad signature");
    return JSON.parse(jws);
  },
  notification: async (payload) => JSON.parse(payload),
};

class WatchedBank extends MockPaymentProvider {
  cancelled: string[] = [];
  async cancel(family?: { id: string }) {
    this.cancelled.push(family!.id);
  }
}

async function start() {
  const ctx = setup(NOW);
  const bank = new WatchedBank();
  const person = async (name: string, familyId?: string) => {
    const fam = familyId ?? (await createPendingFamily(ctx.store, { email: null, currency: "EUR" })).id;
    return ctx.store.createUser({
      id: crypto.randomUUID(), phone: "", email: `${name}@example.nl`, name, lang: "nl", consentAt: NOW, freeUsed: 0, familyId: fam,
      remindersOff: false, lastInboundAt: null, pendingMessage: null, createdAt: NOW, shareWithFamily: false,
    });
  };
  const kim = await person("kim");
  const tx = (over: Partial<AppleTransaction> = {}): AppleTransaction => ({
    transactionId: "100", originalTransactionId: "100", productId: `${BUNDLE}.family.month`, appAccountToken: kim.familyId!.toUpperCase(),
    purchaseDate: ms(NOW), expiresDate: ms("2027-02-10T09:00:00Z"), ...over,
  });
  const claim = (user: User, t: AppleTransaction) => claimApplePurchase(ctx.deps, verifier, bank, user, JSON.stringify(t));
  const apple = (type: string, t: AppleTransaction, subtype?: string) =>
    handleAppleNotification(ctx.deps, verifier, bank, JSON.stringify({ type, subtype, transaction: t }));
  const family = async (u: User = kim) => (await ctx.store.getFamily(u.familyId!))!;
  return { ...ctx, bank, person, kim, tx, claim, apple, family };
}

describe("buying the plan in the iPhone app", () => {
  it("starts the plan once, however often the phone and Apple report it", async () => {
    const f = await start();
    expect(await f.claim(f.kim, f.tx())).toEqual({ ok: true, kind: "plan" });
    await f.apple("SUBSCRIBED", f.tx(), "INITIAL_BUY");
    await f.claim(f.kim, f.tx());
    const fam = await f.family();
    expect(fam).toMatchObject({ status: "active", provider: "apple", providerSubscriptionId: "100", interval: "month", payerEmail: "kim@example.nl" });
    expect(fam.paidUntil).toBe("2027-02-10T09:00:00.000Z");
    expect(f.email.outbox).toHaveLength(1);
    expect(f.email.outbox[0].text).toContain("reportaproblem.apple.com");
    expect(f.email.outbox[0].text).not.toContain("herroepen");
  });

  it("works when Apple's own message comes first, or the phone never reports", async () => {
    const f = await start();
    await f.apple("SUBSCRIBED", f.tx(), "INITIAL_BUY");
    expect(isPaying(await f.family(), new Date(NOW))).toBe(true);
  });

  it("refuses a forged, an old and somebody else's receipt", async () => {
    const f = await start();
    const other = await f.person("other");
    expect(await claimApplePurchase(f.deps, verifier, f.bank, f.kim, "forged")).toEqual({ ok: false, reason: "invalid" });
    expect(await f.claim(f.kim, f.tx({ productId: "com.other.app" }))).toEqual({ ok: false, reason: "invalid" });
    expect(await f.claim(f.kim, f.tx({ expiresDate: ms("2027-01-09T09:00:00Z") }))).toEqual({ ok: false, reason: "ended" });
    expect(await f.claim(other, f.tx())).toEqual({ ok: false, reason: "other_account" });
    await f.claim(f.kim, f.tx());
    expect(await f.claim(other, f.tx({ appAccountToken: other.familyId! }))).toEqual({ ok: false, reason: "other_account" });
    expect((await f.family(other)).status).toBe("pending");
  });

  it("stops the subscription through the bank, so nobody pays twice, and ignores later news about it", async () => {
    const f = await start();
    await f.store.updateFamily(f.kim.familyId!, { provider: "mollie", status: "past_due", providerCustomerId: "cst_1", pastDueSince: NOW });
    await f.claim(f.kim, f.tx());
    expect(f.bank.cancelled).toEqual([f.kim.familyId]);
    const { applyPaymentEvent } = await import("@/lib/engine");
    await applyPaymentEvent(f.deps, { type: "past_due", customerId: "cst_1" }, "mollie");
    expect(await f.family()).toMatchObject({ status: "active", provider: "apple" });
  });

  it("a message from Apple alone never replaces a plan that runs through the bank", async () => {
    const f = await start();
    await f.store.updateFamily(f.kim.familyId!, { provider: "mollie", status: "active", providerCustomerId: "cst_1" });
    await f.apple("SUBSCRIBED", f.tx());
    expect(f.bank.cancelled).toEqual([]);
    expect(await f.family()).toMatchObject({ status: "active", provider: "mollie" });
    await f.claim(f.kim, f.tx());
    expect(await f.family()).toMatchObject({ status: "active", provider: "apple" });
  });

  it("gives the plan to a new account after the old one was wiped", async () => {
    const f = await start();
    const again = await f.person("again");
    expect(await f.claim(again, f.tx({ appAccountToken: crypto.randomUUID() }))).toEqual({ ok: true, kind: "plan" });
  });
});

describe("what happens later at Apple", () => {
  const next = { transactionId: "101", purchaseDate: ms("2027-02-10T09:00:00Z"), expiresDate: ms("2027-03-10T09:00:00Z") };

  it("renews, and an old message that arrives late changes nothing", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    f.setNow("2027-02-10T09:01:00Z");
    await f.apple("DID_RENEW", f.tx(next));
    await f.apple("EXPIRED", f.tx(), "VOLUNTARY");
    expect(await f.family()).toMatchObject({ status: "active", paidUntil: "2027-03-10T09:00:00.000Z" });
  });

  it("cancelling keeps the plan until the end of the paid month, also when the phone reports again", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    await f.apple("DID_CHANGE_RENEWAL_STATUS", f.tx(), "AUTO_RENEW_DISABLED");
    await f.claim(f.kim, f.tx());
    const fam = await f.family();
    expect(fam.status).toBe("cancelled");
    expect(isPaying(fam, new Date("2027-02-10T08:00:00Z"))).toBe(true);
    expect(isPaying(fam, new Date("2027-02-10T10:00:00Z"))).toBe(false);
    await f.apple("DID_CHANGE_RENEWAL_STATUS", f.tx(), "AUTO_RENEW_ENABLED");
    expect((await f.family()).status).toBe("active");
  });

  it("a failed payment mails where to fix it: on the iPhone, not at our bank page", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    f.setNow("2027-02-10T09:01:00Z");
    f.email.outbox.length = 0;
    await f.apple("DID_FAIL_TO_RENEW", f.tx());
    expect((await f.family()).status).toBe("past_due");
    expect(f.email.outbox[0].text).toContain("Betaling en verzending");
    expect(f.email.outbox[0].text).not.toContain("Opnieuw betalen kan hier");
  });

  it("works again when Apple collects the money later, dated back to the first try", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    f.setNow("2027-02-10T09:01:00Z");
    await f.apple("DID_FAIL_TO_RENEW", f.tx());
    f.setNow("2027-02-13T09:00:00Z");
    await f.apple("DID_RENEW", f.tx(next), "BILLING_RECOVERY");
    expect(await f.family()).toMatchObject({ status: "active", pastDueSince: null, paidUntil: "2027-03-10T09:00:00.000Z" });
  });

  it("a refund stops the plan, and the old receipt can't start it again", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    await f.apple("REFUND", f.tx({ revocationDate: ms(NOW) }));
    expect(isPaying(await f.family(), new Date(NOW))).toBe(false);
    expect(await f.claim(f.kim, f.tx())).toEqual({ ok: false, reason: "ended" });
    await f.apple("SUBSCRIBED", f.tx(), "INITIAL_BUY");
    expect(isPaying(await f.family(), new Date(NOW))).toBe(false);
  });

  it("the plan stops by itself when Apple's message about the end never comes", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    expect(isPaying(await f.family(), new Date("2027-02-20T09:00:00Z"))).toBe(true);
    expect(isPaying(await f.family(), new Date("2027-02-25T09:00:00Z"))).toBe(false);
  });

  it("money back and extra people don't go through the website", async () => {
    const f = await start();
    await f.claim(f.kim, f.tx());
    expect(await mayWithdraw(f.deps, f.bank, await f.family(), f.kim)).toBe(false);
    expect(await changeExtraSeats(f.deps, f.bank, f.kim, 1)).toEqual({ ok: false, reason: "not_payer" });
  });
});

describe("separate questions from the App Store", () => {
  const pack = { transactionId: "200", originalTransactionId: "200", productId: `${BUNDLE}.questions.pack`, expiresDate: undefined, price: 4990 };

  it("count once, only for the family that bought them, and leave when paid back", async () => {
    const f = await start();
    const other = await f.person("other");
    expect(await f.claim(f.kim, f.tx(pack))).toEqual({ ok: true, kind: "pack" });
    await f.apple("ONE_TIME_CHARGE", f.tx(pack));
    await f.claim(f.kim, f.tx(pack));
    expect(await creditsLeft(f.store, f.kim.familyId)).toBe(3);
    expect(f.email.outbox).toHaveLength(0); // no payer known yet: Apple sends the receipt
    expect(await f.claim(other, f.tx(pack))).toEqual({ ok: false, reason: "other_account" });
    await f.apple("REFUND", f.tx(pack));
    expect(await creditsLeft(f.store, f.kim.familyId)).toBe(0);
    expect(await f.claim(f.kim, f.tx(pack))).toEqual({ ok: false, reason: "ended" });
  });
});

describe("the real signature check", () => {
  it("refuses a receipt that Apple didn't sign", async () => {
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const fake = `${part({ alg: "ES256", x5c: ["AAAA", "AAAA", "AAAA"] })}.${part({ bundleId: BUNDLE, environment: "Sandbox", transactionId: "1" })}.AAAA`;
    await expect(getAppleVerifier().transaction(fake)).rejects.toThrow();
    // "Xcode" receipts are made on a developer's own computer and never signed by Apple.
    const xcode = `${part({ alg: "ES256" })}.${part({ bundleId: BUNDLE, environment: "Xcode", transactionId: "1" })}.AAAA`;
    await expect(getAppleVerifier().transaction(xcode)).rejects.toThrow();
  });
});

describe("the sign-in for Apple's reviewers", () => {
  afterEach(() => {
    delete process.env.LETTIE_REVIEW_EMAIL;
    delete process.env.LETTIE_REVIEW_CODE;
  });

  it("works with the fixed code, sends no mail, and changes nothing for others", async () => {
    process.env.LETTIE_REVIEW_EMAIL = "Review@numinalabs.app";
    process.env.LETTIE_REVIEW_CODE = "314159";
    const f = await start();
    const web = { store: f.store, analyzer: f.analyzer, transcriber: null, email: f.email, now: f.deps.now };
    await requestEmailCode(web, "review@numinalabs.app");
    expect(f.email.outbox).toHaveLength(0);
    expect((await verifyEmailCode(web, "review@numinalabs.app", "314159")).ok).toBe(true);
    await requestEmailCode(web, "someone@example.nl");
    expect(f.email.outbox).toHaveLength(1);
    expect((await verifyEmailCode(web, "someone@example.nl", "314159")).ok).toBe(false);
    // Once real people share the reviewer's family, the fixed code stops working.
    const account = (await f.store.getUserByEmail("review@numinalabs.app"))!;
    await f.store.updateUser(account.id, { familyId: f.kim.familyId });
    await requestEmailCode(web, "review@numinalabs.app");
    expect(f.email.outbox).toHaveLength(2);
    expect((await verifyEmailCode(web, "review@numinalabs.app", "314159")).ok).toBe(false);
  });
});
