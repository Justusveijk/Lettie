import { config } from "@/lib/config";
import { getPaymentProvider, paymentsReady } from "@/lib/deps";
import { clampExtra } from "@/lib/seats";
import { ensureFamily } from "@/lib/web/accounts";
import { getWebDeps } from "@/lib/web/deps";
import { currentUser } from "@/lib/web/session";

/** Web app: start (or restart) the family subscription for the signed-in user's family. */
export async function POST(request: Request) {
  const me = await currentUser();
  if (!me) return Response.redirect(new URL("/app/inloggen", request.url), 303);
  const form = await request.formData();
  if (!form.get("agree")) return Response.redirect(new URL("/app/abonnement?fout=akkoord", request.url), 303);
  const deps = getWebDeps();
  // Mollie isn't connected yet: say so, instead of sending someone to a page that doesn't exist.
  if (!paymentsReady("EUR")) return Response.redirect(new URL("/app/abonnement?fout=betalen", request.url), 303);
  const { family } = await ensureFamily(deps, me);
  const pack = form.get("kind") === "pack";
  if (pack) {
    // A one-off payment for a few separate questions, shared by the family.
    const back = `${config.baseUrl}/app/abonnement`;
    const { url } = await getPaymentProvider("EUR").createCheckout({
      family,
      email: family.payerEmail ?? me.email ?? null,
      redirectUrl: `${back}?pakket=1`,
      cancelUrl: back,
      kind: "pack",
    });
    deps.log?.("web_pack_checkout_started");
    return Response.redirect(url, 303);
  }
  // After a failed payment they may pay again; a running plan is never bought twice.
  if (family.status === "active") {
    return Response.redirect(new URL("/app/abonnement", request.url), 303);
  }
  // Whoever pays now is the payer: they get the mails about payments and can add places.
  const email = me.email ?? family.payerEmail ?? null;
  if (email !== family.payerEmail) await deps.store.updateFamily(family.id, { payerEmail: email });
  const provider = getPaymentProvider("EUR");
  const back = `${config.baseUrl}/app/abonnement`;
  const { url, customerId } = await provider.createCheckout({
    family,
    email,
    redirectUrl: `${back}?betaald=1`,
    cancelUrl: back,
    interval: form.get("interval") === "year" ? "year" : "month",
    extraSeats: clampExtra(form.get("extra")),
  });
  if (customerId) await deps.store.updateFamily(family.id, { providerCustomerId: customerId, provider: provider.name });
  deps.log?.("web_checkout_started");
  return Response.redirect(url, 303);
}
