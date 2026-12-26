import { createSign, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createPendingFamily } from "@/lib/families";
import { claimGooglePurchase, handleGoogleMessage, type GoogleMessage } from "@/lib/google";
import { verifyGoogleToken, type GooglePlay, type GoogleProduct, type GoogleSubscription } from "@/lib/google-play";
import { creditsLeft } from "@/lib/limits";
import { planTerms } from "@/lib/mails";
import { MockPaymentProvider } from "@/lib/payments";
import { isPaying } from "@/lib/plan";
import type { User } from "@/lib/types";
import { setup } from "./helpers";

const NOW = "2027-01-10T09:00:00Z";
const APP = "app.numinalabs.lettie";
const PACK = `${APP}.questions.pack`;
const TOKEN = "token-aaaaaaaaaa";

/** Stands in for Google: what it knows about each purchase, and what was acknowledged. */
class FakePlay implements GooglePlay {
  subs = new Map<string, GoogleSubscription>();
  packs = new Map<string, GoogleProduct>();
  acknowledged: string[] = [];
  subscription = async (t: string) => this.subs.get(t) ?? null;
  product = async (_: string, t: string) => this.packs.get(t) ?? null;
  acknowledge = async (_: string, __: string, t: string) => void this.acknowledged.push(t);
  isFromGoogle = async () => true;
}
class WatchedBank extends MockPaymentProvider {
  cancelled: string[] = [];
  async cancel(family?: { id: string }) {
    this.cancelled.push(family!.id);
  }
}

async function start() {
  const ctx = setup(NOW);
  const bank = new WatchedBank();
  const play = new FakePlay();
  const person = async (name: string) =>
    ctx.store.createUser({
      id: crypto.randomUUID(), phone: "", email: `${name}@example.nl`, name, lang: "nl", consentAt: NOW, freeUsed: 0,
      familyId: (await createPendingFamily(ctx.store, { email: null, currency: "EUR" })).id,
      remindersOff: false, lastInboundAt: null, pendingMessage: null, createdAt: NOW, shareWithFamily: false,
    });
  const kim = await person("kim");
  const sub = (over: Partial<GoogleSubscription> = {}, token = TOKEN) => {
    play.subs.set(token, { productId: `${APP}.family.month`, state: "ACTIVE", account: kim.familyId, startedAt: NOW, expiresAt: "2027-02-10T09:00:00Z", acknowledged: false, ...over });
  };
  const claim = (user: User = kim, token = TOKEN, product = `${APP}.family.month`) => claimGooglePurchase(ctx.deps, play, bank, user, product, token);
  const send = (m: GoogleMessage) => handleGoogleMessage(ctx.deps, play, bank, { packageName: APP, ...m });
  const changed = (token = TOKEN) => send({ subscriptionNotification: { purchaseToken: token } });
  const family = async (u: User = kim) => (await ctx.store.getFamily(u.familyId!))!;
  return { ...ctx, bank, play, person, kim, sub, claim, send, changed, family };
}

describe("buying the plan in the Android app", () => {
  it("starts the plan and tells Google it was received", async () => {
    const { claim, sub, play, family, changed } = await start();
    sub();
    expect(await claim()).toEqual({ ok: true, kind: "plan" });
    expect(await family()).toMatchObject({ status: "active", provider: "google", interval: "month", payerEmail: "kim@example.nl", paidUntil: "2027-02-10T09:00:00.000Z" });
    expect(play.acknowledged).toEqual([TOKEN]);
    expect(planTerms(await family())).toContain("Google Play");
    await changed();
    expect((await family()).paidUntil).toBe("2027-02-10T09:00:00.000Z");
  });

  it("works when only Google's message comes", async () => {
    const { sub, changed, family, play } = await start();
    sub();
    await changed();
    expect((await family()).status).toBe("active");
    expect(play.acknowledged).toEqual([TOKEN]);
  });

  it("refuses a made-up, an unpaid, an old and somebody else's purchase", async () => {
    const { claim, sub, person, family } = await start();
    expect(await claim()).toMatchObject({ reason: "invalid" });
    sub({ state: "PENDING" });
    expect(await claim()).toMatchObject({ reason: "waiting" });
    sub({ state: "EXPIRED", expiresAt: "2027-01-01T00:00:00Z" });
    expect(await claim()).toMatchObject({ reason: "ended" });
    sub({ productId: "other.app.plan" });
    expect(await claim()).toMatchObject({ reason: "invalid" });
    sub();
    expect(await claim(await person("eve"))).toMatchObject({ reason: "other_account" });
    expect((await family()).status).toBe("pending");
  });

  it("stops the subscription through the bank, so nobody pays twice", async () => {
    const { store, claim, sub, kim, bank } = await start();
    await store.updateFamily(kim.familyId!, { status: "past_due", provider: "mollie", pastDueSince: NOW, providerSubscriptionId: "sub_1" });
    sub();
    await claim();
    expect(bank.cancelled).toEqual([kim.familyId]);
  });

  it("an unpaid purchase or a message alone never touches a plan that runs through the bank", async () => {
    const { store, claim, sub, kim, bank, changed, family } = await start();
    await store.updateFamily(kim.familyId!, { status: "active", provider: "mollie", payerEmail: "son@example.nl", providerCustomerId: "cst_1" });
    sub({ state: "IN_GRACE_PERIOD" });
    expect(await claim()).toMatchObject({ reason: "waiting" });
    sub();
    await changed();
    expect(bank.cancelled).toEqual([]);
    expect(await family()).toMatchObject({ status: "active", provider: "mollie", payerEmail: "son@example.nl" });
    await claim();
    expect(await family()).toMatchObject({ provider: "google", payerEmail: "kim@example.nl" });
  });

  it("renews; cancelling keeps what was paid for; a refund stops it", async () => {
    const { claim, sub, changed, family } = await start();
    sub();
    await claim();
    sub({ expiresAt: "2027-03-10T09:00:00Z" });
    await changed();
    expect((await family()).paidUntil).toBe("2027-03-10T09:00:00.000Z");
    sub({ state: "CANCELED", expiresAt: "2027-03-10T09:00:00Z" });
    await changed();
    expect((await family()).status).toBe("cancelled");
    expect(isPaying(await family(), new Date(NOW))).toBe(true);
    // Changed their mind in the Play Store.
    sub({ expiresAt: "2027-03-10T09:00:00Z" });
    await changed();
    expect((await family()).status).toBe("active");
    sub({ state: "EXPIRED", expiresAt: NOW });
    await changed();
    expect(isPaying(await family(), new Date(NOW))).toBe(false);
  });

  it("a failed payment is a warning first, and heals", async () => {
    const { claim, sub, changed, family } = await start();
    sub();
    await claim();
    sub({ state: "IN_GRACE_PERIOD", expiresAt: "2027-02-17T09:00:00Z" });
    await changed();
    expect((await family()).status).toBe("past_due");
    sub({ expiresAt: "2027-03-10T09:00:00Z" });
    await changed();
    expect(await family()).toMatchObject({ status: "active", pastDueSince: null });
  });

  it("news about a replaced subscription changes nothing, and other apps' messages are ignored", async () => {
    const { claim, sub, changed, family, send, kim } = await start();
    sub();
    await claim();
    sub({}, "token-bbbbbbbbbb");
    await claim(kim, "token-bbbbbbbbbb");
    sub({ state: "EXPIRED", expiresAt: NOW });
    await changed();
    sub({ state: "EXPIRED", expiresAt: NOW }, "token-bbbbbbbbbb");
    await send({ packageName: "some.other.app", subscriptionNotification: { purchaseToken: "token-bbbbbbbbbb" } });
    expect((await family()).status).toBe("active");
  });
});

describe("packs of questions in the Android app", () => {
  it("count once, only for the family that bought them, and leave when paid back", async () => {
    const { claim, play, kim, store, send, person } = await start();
    play.packs.set(TOKEN, { orderId: "GPA.1", purchased: true, account: kim.familyId, quantity: 1, acknowledged: false });
    expect(await claim(await person("eve"), TOKEN, PACK)).toMatchObject({ reason: "other_account" });
    expect(await claim(kim, TOKEN, PACK)).toEqual({ ok: true, kind: "pack" });
    await claim(kim, TOKEN, PACK);
    await send({ oneTimeProductNotification: { purchaseToken: TOKEN, sku: PACK } });
    const bought = await creditsLeft(store, kim.familyId!);
    expect(bought).toBe(3);
    await send({ voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: "GPA.1", productType: 2 } });
    expect(await creditsLeft(store, kim.familyId!)).toBe(0);
    expect(await claim(kim, TOKEN, PACK)).toMatchObject({ reason: "ended" });
  });
});

describe("Google's signature on its messages", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const keys = [{ ...publicKey.export({ format: "jwk" }), kid: "k1" }];
  const expected = { audience: "https://x.nl/hook", email: "push@x.iam.gserviceaccount.com" };
  const good = { iss: "https://accounts.google.com", aud: expected.audience, email: expected.email, email_verified: true, exp: Date.now() / 1000 + 600 };
  const jwt = (claims: object, alg = "RS256") => {
    const body = [{ alg, kid: "k1" }, claims].map((p) => Buffer.from(JSON.stringify(p)).toString("base64url")).join(".");
    return `${body}.${createSign("RSA-SHA256").update(body).sign(privateKey, "base64url")}`;
  };

  it("accepts only a valid token for this address and this sender", () => {
    expect(verifyGoogleToken(jwt(good), keys, expected)).toBe(true);
    for (const bad of [{ aud: "https://other" }, { email: "someone@else.com" }, { exp: 1 }, { iss: "https://evil" }, { email_verified: false }])
      expect(verifyGoogleToken(jwt({ ...good, ...bad }), keys, expected)).toBe(false);
    expect(verifyGoogleToken(jwt(good, "none"), keys, expected)).toBe(false);
    const [h, , s] = jwt(good).split(".");
    expect(verifyGoogleToken(`${h}.${Buffer.from(JSON.stringify({ ...good, x: 1 })).toString("base64url")}.${s}`, keys, expected)).toBe(false);
    expect(verifyGoogleToken("rubbish", keys, expected)).toBe(false);
  });
});
