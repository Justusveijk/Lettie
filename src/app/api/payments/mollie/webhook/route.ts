import { getDeps, getPaymentProvider } from "@/lib/deps";
import { applyPaymentEvent } from "@/lib/engine";

/** Mollie calls this for every payment status change. Non-200 makes Mollie retry. */
export async function POST(request: Request) {
  const raw = await request.text();
  const provider = getPaymentProvider("EUR");
  if (provider.name !== "mollie") return new Response("Mollie not configured", { status: 503 });
  if (raw.length > 1000) return new Response("Bad request", { status: 400 });
  let event;
  try {
    // No signature from Mollie: the payment is fetched from Mollie's API, so a forged post learns nothing.
    event = await provider.handleWebhook(raw, request.headers);
  } catch (err) {
    // An unknown id (someone guessing) is not worth a retry; anything else is, so Mollie tries again.
    if ((err as { statusCode?: number })?.statusCode === 404) {
      getDeps().log?.("security_unknown_payment_webhook");
      return new Response("OK");
    }
    throw err;
  }
  await applyPaymentEvent(getDeps(), event, "mollie");
  return new Response("OK");
}
