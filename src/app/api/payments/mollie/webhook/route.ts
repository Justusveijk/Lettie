import { getDeps, getPaymentProvider } from "@/lib/deps";
import { applyPaymentEvent } from "@/lib/engine";

/** Mollie calls this for every payment status change. Non-200 makes Mollie retry. */
export async function POST(request: Request) {
  const raw = await request.text();
  const provider = getPaymentProvider("EUR");
  if (provider.name !== "mollie") return new Response("Mollie not configured", { status: 503 });
  const event = await provider.handleWebhook(raw, request.headers);
  await applyPaymentEvent(getDeps(), event, "mollie");
  return new Response("OK");
}
