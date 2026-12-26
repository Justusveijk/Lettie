import { productIds } from "./store-products";
import { config } from "./config";
import { applyPaymentEvent, type Deps } from "./engine";
import type { GooglePlay, GoogleProduct, GoogleSubscription } from "./google-play";
import type { PaymentProvider } from "./payments";
import { hasEnded, runsElsewhere } from "./plan";
import type { Family, User } from "./types";

/**
 * Paying in the Android app, the same way as in the iPhone app (apple.ts). Google's messages only
 * say "look again at this purchase", so every message and every receipt from a phone leads to the
 * same thing: ask Google how the purchase stands now, and make Lettie agree with that.
 */

const REVOKED_SECONDS = 2 * 366 * 24 * 3600;
const revokedKey = (orderId: string) => `google:revoked:${orderId}`;
const packPaymentId = (orderId: string) => `google_${orderId}`;

const intervalOf = (productId: string) => {
  const ids = productIds("google");
  return productId === ids.month ? "month" : productId === ids.year ? "year" : null;
};

const familyOf = async (deps: Deps, id: string | null) => (id ? await deps.store.getFamily(id.toLowerCase()) : null);

async function linkedFamily(deps: Deps, token: string): Promise<Family | null> {
  const f = await deps.store.getFamilyByProviderRef({ subscriptionId: token });
  return f?.provider === "google" ? f : null;
}

/** Makes the family's plan agree with what Google says about this subscription. Safe to repeat. */
async function sync(deps: Deps, play: GooglePlay, web: PaymentProvider, token: string, s: GoogleSubscription, family: Family): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const paid = !!s.expiresAt && new Date(s.expiresAt) > now;

  if ((s.state === "ACTIVE" || s.state === "CANCELED") && paid) {
    const same = family.provider === "google" && family.providerSubscriptionId === token && family.paidUntil && new Date(family.paidUntil) >= new Date(s.expiresAt!);
    if (!same || (s.state === "ACTIVE" && family.status !== "active")) {
      const linked = await linkedFamily(deps, token);
      if (linked && linked.id !== family.id) await deps.store.updateFamily(linked.id, { providerSubscriptionId: null });
      // They paid another way before: never charge the family twice.
      if (family.provider && family.provider !== "google") await web.cancel(family);
      await applyPaymentEvent(
        deps,
        {
          type: "activated",
          familyId: family.id,
          subscriptionId: token,
          interval: intervalOf(s.productId) ?? "month",
          extraSeats: 0, // the app sells the plan for four; extra people are only on the website
          paidAt: s.startedAt ?? undefined,
          paidUntil: s.expiresAt!,
        },
        "google",
      );
    }
    if (!s.acknowledged) await play.acknowledge("subscriptions", s.productId, token);
    // Stopped, but paid for: it works until the end.
    if (s.state === "CANCELED") await applyPaymentEvent(deps, { type: "cancelled", familyId: family.id }, "google");
    return;
  }

  // Bad news only counts for the plan that is running now, not for one it replaced.
  if (family.provider !== "google" || family.providerSubscriptionId !== token) return;
  if (s.state === "IN_GRACE_PERIOD" || s.state === "ON_HOLD") {
    await applyPaymentEvent(deps, { type: "past_due", familyId: family.id }, "google");
  } else if (s.state === "PAUSED" || s.state === "EXPIRED" || s.state === "CANCELED") {
    // Over earlier than what was paid for: Google took it back and returned the money.
    const early = !!family.paidUntil && new Date(family.paidUntil) > now && !paid;
    await applyPaymentEvent(deps, { type: early ? "refunded" : "cancelled", familyId: family.id }, "google");
  }
}

async function addPack(deps: Deps, play: GooglePlay, productId: string, token: string, p: GoogleProduct, family: Family): Promise<void> {
  const quantity = Math.min(10, Math.max(1, p.quantity));
  await applyPaymentEvent(
    deps,
    {
      type: "credits",
      familyId: family.id,
      paymentId: packPaymentId(p.orderId),
      questions: config.packQuestions * quantity,
      amountCents: config.packEurCents * quantity, // Google doesn't tell what was paid; the price is the same everywhere
    },
    "google",
  );
  if (!p.acknowledged) await play.acknowledge("products", productId, token);
}

// ---------------- from the phone ----------------

export type GoogleClaim = { ok: true; kind: "plan" | "pack" } | { ok: false; reason: "invalid" | "ended" | "other_account" | "waiting" };

/** The phone says "this was bought" (or "Aankopen herstellen"). Safe to send again and again. */
export async function claimGooglePurchase(deps: Deps, play: GooglePlay, web: PaymentProvider, user: User, productId: string, token: string): Promise<GoogleClaim> {
  const mine = user.familyId ? await deps.store.getFamily(user.familyId) : null;

  if (productId === productIds("google").pack) {
    const p = await play.product(productId, token);
    if (!p) return { ok: false, reason: "invalid" };
    if (!p.purchased || (await deps.store.peekLimit(revokedKey(p.orderId))) > 0) return { ok: false, reason: "ended" };
    // Only for the family it was bought for: otherwise one receipt could fill many accounts.
    if (!mine || p.account?.toLowerCase() !== mine.id) return { ok: false, reason: "other_account" };
    await addPack(deps, play, productId, token, p, mine);
    return { ok: true, kind: "pack" };
  }

  const s = await play.subscription(token);
  if (!s || !intervalOf(s.productId)) {
    deps.log?.("security_google_bad_receipt");
    return { ok: false, reason: "invalid" };
  }
  if (!mine) return { ok: false, reason: "other_account" };
  if (s.state === "PENDING") return { ok: false, reason: "waiting" };
  const now = deps.now?.() ?? new Date();
  if (!["ACTIVE", "CANCELED", "IN_GRACE_PERIOD"].includes(s.state) || !s.expiresAt || new Date(s.expiresAt) <= now) return { ok: false, reason: "ended" };
  for (const owner of [await linkedFamily(deps, token), await familyOf(deps, s.account)]) {
    if (owner && owner.id !== mine.id && !hasEnded(owner, now)) return { ok: false, reason: "other_account" };
  }
  const known = mine.provider === "google" && mine.providerSubscriptionId === token;
  // The last payment failed, so there is nothing yet to start a plan with.
  if (!known && s.state === "IN_GRACE_PERIOD") return { ok: false, reason: "waiting" };
  // Whoever starts the plan on their phone is the payer from now on.
  if (!known && user.email && user.email !== mine.payerEmail) await deps.store.updateFamily(mine.id, { payerEmail: user.email });
  await sync(deps, play, web, token, s, known ? mine : { ...mine, payerEmail: user.email ?? mine.payerEmail });
  return { ok: true, kind: "plan" };
}

// ---------------- from Google's server ----------------

export interface GoogleMessage {
  packageName?: string;
  subscriptionNotification?: { purchaseToken?: string };
  oneTimeProductNotification?: { purchaseToken?: string; sku?: string };
  voidedPurchaseNotification?: { purchaseToken?: string; orderId?: string; productType?: number };
}

/** Real-time developer notifications: "something changed about this purchase". */
export async function handleGoogleMessage(deps: Deps, play: GooglePlay, web: PaymentProvider, message: GoogleMessage): Promise<void> {
  if (message.packageName !== config.googlePackage) return;

  const voided = message.voidedPurchaseNotification;
  if (voided?.orderId && voided.productType === 2) {
    // A pack was paid back: it may never be handed in again.
    await deps.store.hitLimit(revokedKey(voided.orderId), REVOKED_SECONDS, 1);
    await applyPaymentEvent(deps, { type: "credits_refunded", paymentId: packPaymentId(voided.orderId) }, "google");
    return;
  }

  const pack = message.oneTimeProductNotification;
  if (pack?.purchaseToken && pack.sku === productIds("google").pack) {
    const p = await play.product(pack.sku, pack.purchaseToken);
    const family = await familyOf(deps, p?.account ?? null);
    if (p?.purchased && family && (await deps.store.peekLimit(revokedKey(p.orderId))) === 0) await addPack(deps, play, pack.sku, pack.purchaseToken, p, family);
    return;
  }

  const token = message.subscriptionNotification?.purchaseToken ?? voided?.purchaseToken;
  if (!token) return;
  const s = await play.subscription(token);
  if (!s || !intervalOf(s.productId)) return;
  const linked = await linkedFamily(deps, token);
  const now = deps.now?.() ?? new Date();
  const family = linked && !hasEnded(linked, now) ? linked : ((await familyOf(deps, s.account)) ?? linked);
  if (!family) {
    deps.log?.("payment_family_not_found", { type: s.state });
    return;
  }
  if (runsElsewhere(family, "google", now)) {
    deps.log?.("store_purchase_waits_for_phone", { store: "google" });
    return;
  }
  await sync(deps, play, web, token, s, family);
}
