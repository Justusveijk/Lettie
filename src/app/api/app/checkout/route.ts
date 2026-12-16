import { config } from "@/lib/config";
import { getPaymentProvider } from "@/lib/deps";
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
  if (family.status === "active" || family.status === "past_due") {
    return Response.redirect(new URL("/app/abonnement", request.url), 303);
  }
  const email = family.payerEmail ?? me.email ?? null;
  if (!family.payerEmail && email) await deps.store.updateFamily(family.id, { payerEmail: email });
  const provider = getPaymentProvider("EUR");
  const back = `${config.baseUrl}/app/abonnement`;
  const { url, customerId } = await provider.createCheckout({
    family,
    email,
    redirectUrl: `${back}?betaald=1`,
    cancelUrl: back,
  });
  if (customerId) await deps.store.updateFamily(family.id, { providerCustomerId: customerId, provider: provider.name });
  deps.log?.("web_checkout_started");
  return Response.redirect(url, 303);
}
