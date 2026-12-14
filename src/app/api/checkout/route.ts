import { config } from "@/lib/config";
import { getDeps, getPaymentProvider } from "@/lib/deps";
import { createPendingFamily } from "@/lib/families";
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
  const userToken = verifyToken<{ u: string }>(String(form.get("t") ?? ""));
  if (!form.get("agree")) return new Response("Accept the terms first", { status: 400 });

  const { store } = getDeps();
  const family = await createPendingFamily(store, { email, currency });
  if (userToken?.u) {
    const user = await store.getUser(userToken.u);
    if (user) await store.updateUser(user.id, { familyId: family.id });
  }

  const provider = getPaymentProvider(currency);
  const thanks = `${config.baseUrl}/${currency === "USD" ? "en/thanks" : "bedankt"}?f=${signToken({ f: family.id })}${userToken ? "&self=1" : ""}`;
  const back = `${config.baseUrl}/${currency === "USD" ? "en" : "betalen"}`;
  const { url, customerId } = await provider.createCheckout({ family, email, redirectUrl: thanks, cancelUrl: back });
  if (customerId) await store.updateFamily(family.id, { providerCustomerId: customerId, provider: provider.name });
  return Response.redirect(url, 303);
}
