import { getDeps, getPaymentProvider } from "@/lib/deps";
import { applyPaymentEvent } from "@/lib/engine";

export async function POST(request: Request) {
  const raw = await request.text();
  const provider = getPaymentProvider("USD");
  if (provider.name !== "stripe") return new Response("Stripe not configured", { status: 503 });
  let event;
  try {
    event = await provider.handleWebhook(raw, request.headers);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  await applyPaymentEvent(getDeps(), event, "stripe");
  return new Response("OK");
}
