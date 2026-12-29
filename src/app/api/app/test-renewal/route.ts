import { getDeps, getPaymentProvider, mollieMode } from "@/lib/deps";
import { goToPayment } from "@/lib/pay-redirect";
import { MollieProvider } from "@/lib/payments";
import { isPayer } from "@/lib/seats";
import { currentUser } from "@/lib/web/session";

/** Tries out a renewal with Mollie's test key. Doesn't exist once the live key is in. */
export async function POST(request: Request) {
  const provider = getPaymentProvider("EUR");
  if (mollieMode() !== "test" || !(provider instanceof MollieProvider)) return new Response("Not found", { status: 404 });
  const back = (why: string) => Response.redirect(new URL(`/app/proefbetaling?fout=${why}`, request.url), 303);
  const me = await currentUser();
  if (!me) return Response.redirect(new URL("/app/inloggen", request.url), 303);
  const deps = getDeps();
  const family = me.familyId ? await deps.store.getFamily(me.familyId) : null;
  if (!family || !isPayer(family, me)) return back("betaler");
  try {
    const url = await provider.startTestRenewal(family);
    return url ? goToPayment(url, me.lang) : back("abonnement");
  } catch (err) {
    deps.log?.("test_renewal_failed", { error: String(err).slice(0, 200) });
    return back("mollie");
  }
}
