import { config } from "@/lib/config";
import { getDeps, getPaymentProvider, paymentsReady } from "@/lib/deps";
import { clampExtra } from "@/lib/seats";
import { createPendingFamily, moveToFamily } from "@/lib/families";
import { goToPayment } from "@/lib/pay-redirect";
import { ipKey, LIMITS, withinLimit } from "@/lib/limits";
import { signToken, verifyToken } from "@/lib/privacy";

/**
 * Starts a family subscription. Two ways in:
 *  - from the chat paywall link (?t=<signed user token>): the subscriber is that WhatsApp user;
 *  - from the website (pay for a parent): no user yet; the thank-you page gives a START link.
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const currency = form.get("currency") === "USD" ? "USD" : "EUR";
  const emailRaw = String(form.get("email") ?? "").trim();
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw) ? emailRaw : null;
  const userToken = verifyToken<{ u: string }>(String(form.get("t") ?? ""), "pay");
  if (!form.get("agree")) return new Response("Accept the terms first", { status: 400 });

  // Paying on the website for a parent ends in a WhatsApp link. Until WhatsApp works, that goes through the app.
  if (!userToken && currency === "EUR" && !config.whatsappReady) return Response.redirect(`${config.baseUrl}/app/inloggen`, 303);
  if (!paymentsReady(currency)) return Response.redirect(`${config.baseUrl}/${currency === "USD" ? "en" : "betalen"}?fout=betalen`, 303);

  const { store, log } = getDeps();
  // Each checkout makes a family and a payment-provider customer: cap it per network address.
  const { window, limit } = LIMITS.checkoutsPerIpPerHour;
  if (!(await withinLimit(store, `checkout:${ipKey(request.headers)}`, window, limit))) {
    log?.("security_rate_limited", { gate: "checkout" });
    return new Response("Too many attempts. Please try again later.", { status: 429 });
  }
  // A pack of separate questions is only for the person asking (from the chat link), and goes to
  // their own family, so the whole family can use the questions.
  const pack = form.get("kind") === "pack";
  const user = userToken?.u ? await store.getUser(userToken.u) : null;
  if (pack && !user) return new Response("Losse vragen koopt u vanuit WhatsApp of de app.", { status: 400 });
  // Someone already in a family (invited, or with bought questions) pays for that family, so nobody
  // is moved out of it and bought questions aren't left behind.
  const current = user?.familyId ? await store.getFamily(user.familyId) : null;
  // A running plan is never bought twice, and an old payment link never moves anyone out of a paid family.
  if (current?.status === "active" && !pack) {
    return Response.redirect(`${config.baseUrl}/betalen?t=${encodeURIComponent(String(form.get("t")))}&fout=actief`, 303);
  }
  const family = current ?? (await createPendingFamily(store, { email, currency }));
  if (user) await moveToFamily(store, user, family.id);

  const provider = getPaymentProvider(currency);
  const thanks = `${config.baseUrl}/${currency === "USD" ? "en/thanks" : "bedankt"}?f=${signToken({ f: family.id, exp: Math.floor(Date.now() / 1000) + 365 * 24 * 3600 }, "thanks")}${userToken ? "&self=1" : ""}${pack ? "&pakket=1" : ""}`;
  const back = `${config.baseUrl}/${currency === "USD" ? "en" : "betalen"}${userToken ? `?t=${encodeURIComponent(String(form.get("t")))}` : ""}`;
  try {
    const { url, customerId } = await provider.createCheckout({
      family, email, redirectUrl: thanks, cancelUrl: back, kind: pack ? "pack" : "plan",
      interval: form.get("interval") === "year" ? "year" : "month",
      extraSeats: clampExtra(form.get("extra")),
    });
    if (customerId) await store.updateFamily(family.id, { providerCustomerId: customerId, provider: provider.name });
    return goToPayment(url, currency === "USD" ? "en" : "nl");
  } catch (err) {
    log?.("checkout_failed", { error: String(err).slice(0, 200) });
    return Response.redirect(`${back}${back.includes("?") ? "&" : "?"}fout=betalen`, 303);
  }
}
