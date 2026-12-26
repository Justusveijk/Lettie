import { config } from "@/lib/config";
import { getPaymentProvider, paymentsReady } from "@/lib/deps";
import { goToPayment } from "@/lib/pay-redirect";
import { isPaying } from "@/lib/plan";
import { clampExtra } from "@/lib/seats";
import type { Family, User } from "@/lib/types";
import { ensureFamily } from "@/lib/web/accounts";
import { getWebDeps, type WebDeps } from "@/lib/web/deps";
import { inIphoneApp } from "@/lib/web/native";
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
  // Apple allows only its own payment in the iPhone app; the page there shows that instead.
  if (await inIphoneApp()) return Response.redirect(new URL("/app/abonnement", request.url), 303);
  const { family } = await ensureFamily(deps, me);
  const pack = form.get("kind") === "pack";
  // After a failed payment they may pay again; a running plan is never bought twice.
  if (!pack && (family.status === "active" || (family.provider === "apple" && isPaying(family)))) return Response.redirect(new URL("/app/abonnement", request.url), 303);
  try {
    return goToPayment(pack ? await packCheckout(deps, me, family) : await planCheckout(deps, me, family, form));
  } catch (err) {
    // The payment service is down or refuses: say so in plain words instead of an error page.
    deps.log?.("checkout_failed", { error: String(err).slice(0, 200) });
    return Response.redirect(new URL("/app/abonnement?fout=storing", request.url), 303);
  }
}

const back = () => `${config.baseUrl}/app/abonnement`;

/** A one-off payment for a few separate questions, shared by the family. */
async function packCheckout(deps: WebDeps, me: User, family: Family): Promise<string> {
  const { url } = await getPaymentProvider("EUR").createCheckout({
    family,
    email: family.payerEmail ?? me.email ?? null,
    redirectUrl: `${back()}?pakket=1`,
    cancelUrl: back(),
    kind: "pack",
  });
  deps.log?.("web_pack_checkout_started");
  return url;
}

async function planCheckout(deps: WebDeps, me: User, family: Family, form: FormData): Promise<string> {
  // Whoever pays now is the payer: they get the mails about payments and can add places.
  const email = me.email ?? family.payerEmail ?? null;
  if (email !== family.payerEmail) await deps.store.updateFamily(family.id, { payerEmail: email });
  const provider = getPaymentProvider("EUR");
  const { url, customerId } = await provider.createCheckout({
    family,
    email,
    redirectUrl: `${back()}?betaald=1`,
    cancelUrl: back(),
    interval: form.get("interval") === "year" ? "year" : "month",
    extraSeats: clampExtra(form.get("extra")),
  });
  if (customerId) await deps.store.updateFamily(family.id, { providerCustomerId: customerId, provider: provider.name });
  deps.log?.("web_checkout_started");
  return url;
}
